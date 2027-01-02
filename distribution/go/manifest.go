package updater

import (
	"bytes"
	"context"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"

	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/mhmddegy/ting-developer-kit/distribution/go/internal/config"
	"github.com/mhmddegy/ting-developer-kit/distribution/go/internal/shared"
)

const (
	// MaxEnvelopeBytes limits downloaded manifest envelopes to 4 MiB.
	MaxEnvelopeBytes = 4 * 1024 * 1024
	maxManifestFiles = 10000
	maxPathBytes     = 240
	inactivityWait   = 60 * time.Second
	// SubscriptionPausedMessage is the player-friendly message returned for HTTP 402 responses.
	SubscriptionPausedMessage = "Downloads are temporarily paused by the game publisher. Please try again later or contact the game developer."
)

var (
	ErrPaused   = errors.New(SubscriptionPausedMessage)
	ErrBusy     = errors.New("game or installation already running")
	uuidLowerRe = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
	sha256HexRe = regexp.MustCompile(`^[0-9a-fA-F]{64}$`)
	amzDateRe   = regexp.MustCompile(`^[0-9]{8}T[0-9]{6}Z$`)
	amzExpRe    = regexp.MustCompile(`^[0-9]{1,3}$`)
	amzSigRe    = regexp.MustCompile(`^[a-f0-9]{64}$`)
)

// Only retain the validated release object ID. A transport error can include
// the entire short-lived download grant in its URL and nested cause.
type StorageError struct{ ObjectID string }

func (e *StorageError) Error() string { return "release storage unavailable" }

// Envelope is the signed release wrapper fetched from channelUrl.
type Envelope struct {
	Version   int    `json:"version"`
	Algorithm string `json:"algorithm"`
	KeyID     string `json:"keyId"`
	Payload   string `json:"payload"`
	Signature string `json:"signature"`
}

type GameFile = shared.GameFile

// Manifest describes a verified Ting.gg release.
type Manifest struct {
	Version          int        `json:"version"`
	ProjectID        string     `json:"projectId"`
	ReleaseID        string     `json:"releaseId"`
	Channel          string     `json:"channel"`
	Platform         string     `json:"platform,omitempty"`
	Files            []GameFile `json:"files"`
	Executable       string     `json:"executable"`
	WorkingDirectory string     `json:"workingDirectory"`
}

// InstallationIdentity binds an install directory to a project and signing key fingerprint.
type InstallationIdentity struct {
	ProjectID      string `json:"projectId"`
	KeyID          string `json:"keyId"`
	KeyFingerprint string `json:"keyFingerprint"`
}

// Keep untrusted manifest fields out of player-facing errors.
type manifestError struct{ cause error }

func (e *manifestError) Error() string { return "game release verification failed" }
func (e *manifestError) Unwrap() error { return e.cause }

// IsManifestError distinguishes a rejected release from a failed transfer.
func IsManifestError(err error) bool {
	var rejected *manifestError
	return errors.As(err, &rejected)
}

type TransferProgress = shared.TransferProgress

type transferOptions struct {
	Policy *config.DeliveryPolicy
	gate   *Control
	onRead func(int64)
}

func NewNoRedirectHTTPClient(timeout time.Duration) *http.Client { return shared.Client(timeout) }

// VerifyManifestEnvelope verifies an RSA-SHA256 signed envelope and its inner manifest.
func VerifyManifestEnvelope(envelopeBytes []byte, publicKeyPEM, expectedKeyID string) (*Manifest, string, error) {
	manifest, fingerprint, err := verifyManifestEnvelope(envelopeBytes, publicKeyPEM, expectedKeyID)
	if err != nil {
		return nil, "", &manifestError{err}
	}
	return manifest, fingerprint, nil
}

func verifyManifestEnvelope(envelopeBytes []byte, publicKeyPEM, expectedKeyID string) (*Manifest, string, error) {
	if !utf8.Valid(envelopeBytes) || len(envelopeBytes) == 0 || len(envelopeBytes) > MaxEnvelopeBytes {
		return nil, "", errors.New("invalid manifest envelope size")
	}
	expectedKeyID = strings.TrimSpace(expectedKeyID)
	if expectedKeyID == "" || len(expectedKeyID) > 100 || hasControlOrNull(expectedKeyID) {
		return nil, "", errors.New("invalid expected keyId")
	}

	if err := requireExactJSONFields(envelopeBytes, []string{"version", "algorithm", "keyId", "payload", "signature"}, 8); err != nil {
		return nil, "", fmt.Errorf("invalid manifest envelope: %w", err)
	}

	var env Envelope
	if err := json.Unmarshal(envelopeBytes, &env); err != nil {
		return nil, "", errors.New("malformed manifest envelope JSON")
	}
	if env.Version != 1 || env.Algorithm != "RSA-SHA256" || env.KeyID != expectedKeyID {
		return nil, "", errors.New("untrusted manifest envelope")
	}

	payloadBytes, err := decodeCanonicalBase64URL(env.Payload)
	if err != nil {
		return nil, "", errors.New("invalid envelope payload encoding")
	}
	sigBytes, err := decodeCanonicalBase64URL(env.Signature)
	if err != nil {
		return nil, "", errors.New("invalid envelope signature encoding")
	}

	pubKey, fingerprint, err := config.ParseAndValidateRSAPublicKeyPEM(publicKeyPEM)
	if err != nil {
		return nil, "", err
	}

	digest := sha256.Sum256(payloadBytes)
	if err := rsa.VerifyPKCS1v15(pubKey, crypto.SHA256, digest[:], sigBytes); err != nil {
		return nil, "", errors.New("invalid manifest signature")
	}

	if !utf8.Valid(payloadBytes) {
		return nil, "", errors.New("invalid UTF-8")
	}
	if err := validateManifestJSONStructure(payloadBytes); err != nil {
		return nil, "", err
	}

	var manifest Manifest
	if err := json.Unmarshal(payloadBytes, &manifest); err != nil {
		return nil, "", errors.New("malformed manifest payload JSON")
	}
	if err := ValidateManifest(&manifest); err != nil {
		return nil, "", err
	}

	return &manifest, fingerprint, nil
}

// ValidateManifest checks manifest semantics, paths, hashes, executable, and workingDirectory.
func ValidateManifest(m *Manifest) error {
	if m == nil {
		return errors.New("nil manifest")
	}
	if m.Version != 1 {
		return errors.New("unsupported manifest version")
	}
	if strings.TrimSpace(m.ProjectID) == "" || strings.TrimSpace(m.ReleaseID) == "" || strings.TrimSpace(m.Channel) == "" {
		return errors.New("missing release identity")
	}
	if m.Platform == "" {
		m.Platform = config.WindowsPlatform
	}
	if m.Channel != "stable" || m.Platform != runtime.GOOS+"-x64" || !uuidLowerRe.MatchString(m.ReleaseID) || !uuidLowerRe.MatchString(m.ProjectID) {
		return errors.New("invalid release target")
	}
	if m.Platform == config.WindowsPlatform && !strings.EqualFold(filepath.Ext(m.Executable), ".exe") {
		return errors.New("expected Windows executable")
	}
	if len(m.Files) == 0 || len(m.Files) > maxManifestFiles {
		return errors.New("unsupported or empty manifest file list")
	}

	seenLower := make(map[string]struct{}, len(m.Files))
	exactSet := make(map[string]struct{}, len(m.Files))
	for _, f := range m.Files {
		if err := ValidateRelativePath(f.Path); err != nil {
			return err
		}
		lower := strings.ToLower(f.Path)
		if _, dup := seenLower[lower]; dup {
			return fmt.Errorf("duplicate or case-colliding file path: %s", f.Path)
		}
		seenLower[lower] = struct{}{}
		exactSet[f.Path] = struct{}{}

		if f.Size < 0 || f.Size > 150_000_000_000 {
			return fmt.Errorf("invalid file size: %s", f.Path)
		}
		if !sha256HexRe.MatchString(f.Sha256) {
			return fmt.Errorf("invalid sha256 for %s", f.Path)
		}
		if err := ValidateSourceURL(f.URL); err != nil {
			return fmt.Errorf("invalid file url for %s: %w", f.Path, err)
		}
	}

	for path := range seenLower {
		for idx := strings.IndexByte(path, '/'); idx >= 0; {
			prefix := path[:idx]
			if _, conflict := seenLower[prefix]; conflict {
				return fmt.Errorf("file path collides with directory prefix: %s", path)
			}
			next := strings.IndexByte(path[idx+1:], '/')
			if next < 0 {
				break
			}
			idx += 1 + next
		}
	}

	if err := ValidateRelativePath(m.Executable); err != nil {
		return fmt.Errorf("unsafe executable path: %w", err)
	}
	if _, ok := exactSet[m.Executable]; !ok {
		return errors.New("executable must be an included file in manifest")
	}

	if m.WorkingDirectory != "." {
		if err := ValidateRelativePath(m.WorkingDirectory); err != nil {
			return fmt.Errorf("unsafe workingDirectory: %w", err)
		}
		prefix := m.WorkingDirectory + "/"
		hasChild := false
		for _, f := range m.Files {
			if strings.HasPrefix(f.Path, prefix) {
				hasChild = true
				break
			}
		}
		if !hasChild {
			return errors.New("workingDirectory must contain at least one included file")
		}
	}

	return nil
}

// ValidateRelativePath rejects absolute paths, backslashes, traversal segments, null bytes, and control characters.
func ValidateRelativePath(p string) error {
	if p == "" || strings.TrimSpace(p) == "" || len(p) > maxPathBytes || !utf8.ValidString(p) {
		return errors.New("unsafe relative path")
	}
	if strings.ContainsRune(p, '\x00') || strings.ContainsRune(p, '\\') || strings.HasPrefix(p, "/") || strings.HasSuffix(p, "/") {
		return fmt.Errorf("unsafe relative path: %q", p)
	}
	for _, seg := range strings.Split(p, "/") {
		if !filepath.IsLocal(seg) || strings.ContainsAny(seg, ":*?\"<>|") || strings.HasSuffix(seg, ".") || strings.HasSuffix(seg, " ") || seg == "" || seg == "." || seg == ".." {
			return fmt.Errorf("unsafe relative path segment in %q", p)
		}
		for _, r := range seg {
			if r < 32 || r == 127 {
				return fmt.Errorf("control character in path %q", p)
			}
		}
	}
	return nil
}

// ValidateSourceURL permits only HTTPS URLs without userinfo.
func ValidateSourceURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u == nil || !u.IsAbs() || u.User != nil {
		return errors.New("invalid source URL")
	}
	if strings.EqualFold(u.Scheme, "https") {
		if u.Hostname() == "" {
			return errors.New("missing host in source URL")
		}
		return nil
	}
	return errors.New("only HTTPS URLs are allowed")
}

// IsR2ReleaseSource checks whether rawURL matches {deliveryOrigin}/api/v1/releases/{releaseId}/objects/{objectId}.
func IsR2ReleaseSource(rawURL string, policy config.DeliveryPolicy, releaseID string) (string, bool) {
	if !uuidLowerRe.MatchString(releaseID) || strings.Contains(rawURL, "%") {
		return "", false
	}
	u, err := url.Parse(rawURL)
	if err != nil || u == nil || !u.IsAbs() || !strings.EqualFold(u.Scheme, "https") {
		return "", false
	}
	if u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return "", false
	}
	origin, err := url.Parse(policy.DeliveryOrigin)
	if err != nil || origin == nil {
		return "", false
	}
	if !strings.EqualFold(u.Hostname(), origin.Hostname()) || effectivePort(u) != effectivePort(origin) {
		return "", false
	}
	prefix := "/api/v1/releases/" + releaseID + "/objects/"
	if !strings.HasPrefix(u.Path, prefix) {
		return "", false
	}
	objectID := strings.TrimPrefix(u.Path, prefix)
	if objectID != "empty" && !uuidLowerRe.MatchString(objectID) {
		return "", false
	}
	return objectID, true
}

// IsR2StorageTarget validates a single-hop presigned R2 redirect target scoped to account, bucket, workspace, game, and objectId.
func IsR2StorageTarget(rawURL string, policy config.DeliveryPolicy, objectID string) bool {
	if rawURL == "" || len(rawURL) > 16384 {
		return false
	}
	u, err := url.Parse(rawURL)
	if err != nil || u == nil || !u.IsAbs() || !strings.EqualFold(u.Scheme, "https") {
		return false
	}
	if u.Port() != "" || u.User != nil || u.Fragment != "" || strings.Contains(u.Path, "%") {
		return false
	}
	expectedHost := policy.AccountID + ".r2.cloudflarestorage.com"
	if !strings.EqualFold(u.Hostname(), expectedHost) {
		return false
	}

	// Production R2 content key uses /<bucket>/content/<workspace>/<project>/<object>;
	// also allow /<bucket>/workspaces/<workspace>/<project>/<object> if scoped identically.
	contentPath := "/" + policy.Bucket + "/content/" + policy.WorkspaceID + "/" + policy.ProjectID + "/" + objectID
	workspacesPath := "/" + policy.Bucket + "/workspaces/" + policy.WorkspaceID + "/" + policy.ProjectID + "/" + objectID
	if u.Path != contentPath && u.Path != workspacesPath {
		return false
	}

	fields := make(map[string]string, 8)
	if u.RawQuery == "" {
		return false
	}
	for _, pair := range strings.Split(u.RawQuery, "&") {
		k, v, ok := strings.Cut(pair, "=")
		if !ok {
			return false
		}
		dk, err1 := url.QueryUnescape(k)
		dv, err2 := url.QueryUnescape(v)
		if err1 != nil || err2 != nil {
			return false
		}
		lk := strings.ToLower(dk)
		if _, dup := fields[lk]; dup {
			return false
		}
		fields[lk] = dv
	}

	if fields["x-amz-algorithm"] != "AWS4-HMAC-SHA256" {
		return false
	}
	if !amzSigRe.MatchString(fields["x-amz-signature"]) {
		return false
	}
	if fields["x-amz-credential"] == "" {
		return false
	}
	if !amzDateRe.MatchString(fields["x-amz-date"]) {
		return false
	}
	expStr := fields["x-amz-expires"]
	if !amzExpRe.MatchString(expStr) {
		return false
	}
	exp, err := strconv.Atoi(expStr)
	if err != nil || exp < 1 || exp > 300 {
		return false
	}
	if fields["x-amz-signedheaders"] != "host" {
		return false
	}
	return true
}

// FetchAndVerifyManifest fetches the signed manifest envelope from channelURL and verifies it.
func FetchAndVerifyManifest(ctx context.Context, client *http.Client, channelURL, publicKeyPEM, expectedKeyID, expectedProjectID string) (*Manifest, string, error) {
	if err := ValidateSourceURL(channelURL); err != nil {
		return nil, "", err
	}
	if client == nil {
		client = NewNoRedirectHTTPClient(60 * time.Second)
	}
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, channelURL, nil)
	if err != nil {
		return nil, "", err
	}
	resp, err := client.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return nil, "", ctx.Err()
		}
		return nil, "", errors.New("release channel unavailable")
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusPaymentRequired {
		return nil, "", ErrPaused
	}
	if resp.StatusCode == 404 {
		return nil, "", errNoRelease
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, "", fmt.Errorf("channel endpoint returned HTTP %d", resp.StatusCode)
	}
	if resp.ContentLength > MaxEnvelopeBytes {
		return nil, "", &manifestError{errors.New("manifest envelope exceeds maximum size")}
	}
	reader := &inactivityReader{body: resp.Body, cancel: cancel, timeout: inactivityWait}
	raw, err := io.ReadAll(io.LimitReader(reader, MaxEnvelopeBytes+1))
	if err != nil {
		return nil, "", err
	}
	manifest, fp, err := VerifyManifestEnvelope(raw, publicKeyPEM, expectedKeyID)
	if err != nil {
		return nil, "", err
	}
	if expectedProjectID != "" && manifest.ProjectID != expectedProjectID {
		return nil, "", &manifestError{errors.New("manifest projectId does not match expected projectId")}
	}
	return manifest, fp, nil
}

func downloadFile(
	ctx context.Context,
	file GameFile,
	dest string,
	partials string,
	releaseID string,
	opts transferOptions,
	sourceClient *http.Client,
	storageClient *http.Client,
	advance func(string, int64),
) error {
	partial := filepath.Join(partials, strings.ToLower(file.Sha256)+".part")
	if info, err := os.Lstat(partial); err == nil {
		if !info.Mode().IsRegular() || multipleLinks(info, partial) {
			return errors.New("invalid partial download")
		}
	} else if !os.IsNotExist(err) {
		return err
	}

	var offset int64
	if info, err := os.Stat(partial); err == nil {
		offset = info.Size()
		if offset > file.Size {
			_ = os.Remove(partial)
			offset = 0
		} else if offset == file.Size {
			if ok, err := shared.ValidFile(ctx, partial, file); err != nil {
				return err
			} else if ok {
				if err := os.Rename(partial, dest); err != nil {
					return err
				}
				advance(file.Path, file.Size)
				return nil
			}
			_ = os.Remove(partial)
			offset = 0
		}
	}

	var reported int64
	report := func(done int64) {
		delta := done - reported
		reported = done
		advance(file.Path, delta)
	}
	report(offset)

	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	resp, err := SendReleaseFileRequest(ctx, file.URL, releaseID, offset, opts.Policy, sourceClient, storageClient)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	switch resp.StatusCode {
	case http.StatusPartialContent:
		if offset == 0 {
			return fmt.Errorf("unexpected 206 Partial Content for full request: %s", file.Path)
		}
		if err := validateContentRange(resp.Header.Get("Content-Range"), offset, file.Size); err != nil {
			return fmt.Errorf("%s: %w", file.Path, err)
		}
		if resp.ContentLength >= 0 && resp.ContentLength != file.Size-offset {
			return fmt.Errorf("content length mismatch: %s", file.Path)
		}
	case http.StatusOK:
		offset = 0
		report(0)
		if resp.ContentLength >= 0 && resp.ContentLength != file.Size {
			return fmt.Errorf("content length mismatch: %s", file.Path)
		}
	case http.StatusNoContent:
		if file.Size != 0 {
			return fmt.Errorf("unexpected 204 No Content for non-empty file: %s", file.Path)
		}
		offset = 0
	case http.StatusPaymentRequired:
		return ErrPaused
	default:
		return fmt.Errorf("unexpected download HTTP %d for %s", resp.StatusCode, file.Path)
	}

	flags := os.O_CREATE | os.O_WRONLY
	if offset == 0 {
		flags |= os.O_TRUNC
	} else {
		flags |= os.O_APPEND
	}
	out, err := os.OpenFile(partial, flags, 0o644)
	if err != nil {
		return err
	}

	buf := make([]byte, 64*1024)
	reader := &inactivityReader{body: resp.Body, cancel: cancel, timeout: inactivityWait}
	written := offset
	lastReport := time.Now()
	for {
		if err := opts.gate.wait(ctx); err != nil {
			_ = out.Close()
			return err
		}
		n, readErr := reader.Read(buf)
		if n > 0 {
			opts.onRead(int64(n))
			written += int64(n)
			if written > file.Size {
				_ = out.Close()
				_ = os.Remove(partial)
				return fmt.Errorf("content exceeds declared size: %s", file.Path)
			}
			if _, wErr := out.Write(buf[:n]); wErr != nil {
				_ = out.Close()
				return wErr
			}
			if written == file.Size || time.Since(lastReport) >= 100*time.Millisecond {
				report(written)
				lastReport = time.Now()
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			_ = out.Close()
			return readErr
		}
	}
	if err := out.Close(); err != nil {
		return err
	}
	if written != file.Size {
		return fmt.Errorf("download interrupted before completion: %s (%d/%d bytes)", file.Path, written, file.Size)
	}
	if reported != written {
		report(written)
	}

	valid, err := shared.ValidFile(ctx, partial, file)
	if err != nil {
		return err
	}
	if !valid {
		_ = os.Remove(partial)
		return fmt.Errorf("content integrity failure: %s", file.Path)
	}
	return os.Rename(partial, dest)
}

// SendReleaseFileRequest issues a release object GET request with optional Range and validates a single-hop R2 redirect.
func SendReleaseFileRequest(
	ctx context.Context,
	sourceURL string,
	releaseID string,
	offset int64,
	policy *config.DeliveryPolicy,
	sourceClient *http.Client,
	storageClient *http.Client,
) (*http.Response, error) {
	if offset < 0 {
		return nil, errors.New("invalid transfer offset")
	}
	if sourceClient == nil {
		sourceClient = NewNoRedirectHTTPClient(0)
	}
	if storageClient == nil {
		storageClient = NewNoRedirectHTTPClient(0)
	}

	if policy == nil {
		return nil, errors.New("missing policy")
	}
	objectID, isR2 := IsR2ReleaseSource(sourceURL, *policy, releaseID)
	if !isR2 {
		return nil, errors.New("invalid delivery source")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, sourceURL, nil)
	if err != nil {
		return nil, err
	}
	if offset > 0 {
		req.Header.Set("Range", fmt.Sprintf("bytes=%d-", offset))
	}
	resp, err := sourceClient.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, &StorageError{ObjectID: objectID}
	}

	if resp.StatusCode != http.StatusFound && resp.StatusCode != http.StatusTemporaryRedirect {
		return resp, nil
	}

	loc := resp.Header.Get("Location")
	_ = resp.Body.Close()

	if !isR2 || policy == nil {
		return nil, errors.New("unexpected redirect from non-R2 release source")
	}
	if !IsR2StorageTarget(loc, *policy, objectID) {
		return nil, errors.New("unsafe release storage redirect target")
	}

	storageReq, err := http.NewRequestWithContext(ctx, http.MethodGet, loc, nil)
	if err != nil {
		return nil, err
	}
	if offset > 0 {
		storageReq.Header.Set("Range", fmt.Sprintf("bytes=%d-", offset))
	}
	// Fresh cookie-free storageClient drops any Authorization/Cookie/Referer from sourceClient.
	storageResp, err := storageClient.Do(storageReq)
	if err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, &StorageError{ObjectID: objectID}
	}
	return storageResp, nil
}

func validateContentRange(header string, expectedFrom, totalSize int64) error {
	if !strings.HasPrefix(header, "bytes ") {
		return errors.New("invalid Content-Range unit")
	}
	rest := strings.TrimPrefix(header, "bytes ")
	rangePart, totalPart, ok := strings.Cut(rest, "/")
	if !ok {
		return errors.New("malformed Content-Range header")
	}
	fromStr, toStr, ok := strings.Cut(rangePart, "-")
	if !ok {
		return errors.New("malformed Content-Range byte span")
	}
	from, err1 := strconv.ParseInt(fromStr, 10, 64)
	to, err2 := strconv.ParseInt(toStr, 10, 64)
	total, err3 := strconv.ParseInt(totalPart, 10, 64)
	if err1 != nil || err2 != nil || err3 != nil {
		return errors.New("non-numeric Content-Range header")
	}
	if from != expectedFrom || to != totalSize-1 || total != totalSize {
		return errors.New("unexpected Content-Range bounds")
	}
	return nil
}

func rejectSymlinksInAncestors(dir string) error {
	cur := filepath.Clean(dir)
	for {
		info, err := os.Lstat(cur)
		if err != nil {
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("installation parent contains a symlink: %s", cur)
		}
		parent := filepath.Dir(cur)
		if parent == cur {
			return nil
		}
		cur = parent
	}
}

func rejectSymlink(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("unexpected symlink at %s", path)
	}
	return nil
}

func writeFileExclusive(path string, data []byte, perm os.FileMode) error {
	f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, perm)
	if err != nil {
		return err
	}
	if _, err := f.Write(data); err != nil {
		_ = f.Close()
		return err
	}
	return f.Close()
}

func decodeCanonicalBase64URL(raw string) ([]byte, error) {
	if raw == "" {
		return nil, errors.New("empty base64url")
	}
	decoded, err := base64.RawURLEncoding.Strict().DecodeString(raw)
	if err != nil {
		return nil, err
	}
	if base64.RawURLEncoding.EncodeToString(decoded) != raw {
		return nil, errors.New("non-canonical base64url")
	}
	return decoded, nil
}

func requireExactJSONFields(data []byte, required []string, maxDepth int) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()
	if err := checkObjectFields(dec, required, 1, maxDepth); err != nil {
		return err
	}
	if _, err := dec.Token(); err != io.EOF {
		return errors.New("trailing JSON data")
	}
	return nil
}

func validateManifestJSONStructure(data []byte) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()
	tok, err := dec.Token()
	if err != nil {
		return errors.New("invalid manifest JSON")
	}
	if delim, ok := tok.(json.Delim); !ok || delim != '{' {
		return errors.New("manifest must be a JSON object")
	}
	reqManifest := map[string]struct{}{
		"version":          {},
		"projectId":        {},
		"releaseId":        {},
		"channel":          {},
		"files":            {},
		"executable":       {},
		"workingDirectory": {},
	}
	optManifest := map[string]struct{}{
		"platform": {},
	}
	seen := make(map[string]struct{}, len(reqManifest)+len(optManifest))
	for dec.More() {
		kTok, err := dec.Token()
		if err != nil {
			return errors.New("invalid manifest key")
		}
		key, ok := kTok.(string)
		if !ok {
			return errors.New("manifest keys must be strings")
		}
		_, isReq := reqManifest[key]
		_, isOpt := optManifest[key]
		if !isReq && !isOpt {
			return fmt.Errorf("unexpected manifest field %q", key)
		}
		if _, dup := seen[key]; dup {
			return fmt.Errorf("duplicate manifest field %q", key)
		}
		seen[key] = struct{}{}
		if key == "files" {
			arrTok, err := dec.Token()
			if err != nil {
				return errors.New("invalid files field")
			}
			if arrDelim, ok := arrTok.(json.Delim); !ok || arrDelim != '[' {
				return errors.New("files must be an array")
			}
			count := 0
			for dec.More() {
				count++
				if count > maxManifestFiles {
					return errors.New("manifest files exceed maximum count")
				}
				if err := checkObjectFields(dec, []string{"path", "url", "sha256", "size"}, 3, 8); err != nil {
					return err
				}
			}
			endArr, err := dec.Token()
			if err != nil {
				return errors.New("unterminated files array")
			}
			if endDelim, ok := endArr.(json.Delim); !ok || endDelim != ']' {
				return errors.New("expected closing array bracket")
			}
			if count == 0 {
				return errors.New("manifest files cannot be empty")
			}
		} else {
			vTok, err := dec.Token()
			if err != nil || vTok == nil {
				return fmt.Errorf("invalid or null value for manifest field %q", key)
			}
			if _, isDelim := vTok.(json.Delim); isDelim {
				return fmt.Errorf("unexpected nested value for manifest field %q", key)
			}
			if key == "platform" {
				pStr, ok := vTok.(string)
				if !ok || strings.TrimSpace(pStr) == "" {
					return errors.New("manifest platform must be a non-empty string")
				}
			}
		}
	}
	endObj, err := dec.Token()
	if err != nil {
		return errors.New("unterminated manifest object")
	}
	if d, ok := endObj.(json.Delim); !ok || d != '}' {
		return errors.New("expected closing object brace")
	}
	for reqKey := range reqManifest {
		if _, ok := seen[reqKey]; !ok {
			return errors.New("missing manifest field")
		}
	}
	if _, err := dec.Token(); err != io.EOF {
		return errors.New("trailing manifest JSON")
	}
	return nil
}

func checkObjectFields(dec *json.Decoder, required []string, depth, maxDepth int) error {
	if depth > maxDepth {
		return errors.New("JSON depth exceeded")
	}
	tok, err := dec.Token()
	if err != nil {
		return errors.New("invalid JSON object")
	}
	if d, ok := tok.(json.Delim); !ok || d != '{' {
		return errors.New("expected JSON object")
	}
	allowed := make(map[string]struct{}, len(required))
	for _, f := range required {
		allowed[f] = struct{}{}
	}
	seen := make(map[string]struct{}, len(required))
	for dec.More() {
		kTok, err := dec.Token()
		if err != nil {
			return errors.New("invalid object key")
		}
		key, ok := kTok.(string)
		if !ok {
			return errors.New("object key must be string")
		}
		if _, ok := allowed[key]; !ok {
			return fmt.Errorf("unexpected field %q", key)
		}
		if _, dup := seen[key]; dup {
			return fmt.Errorf("duplicate field %q", key)
		}
		seen[key] = struct{}{}
		vTok, err := dec.Token()
		if err != nil || vTok == nil {
			return fmt.Errorf("invalid or null value for %q", key)
		}
		if _, isDelim := vTok.(json.Delim); isDelim {
			return fmt.Errorf("unexpected nested value for %q", key)
		}
	}
	endTok, err := dec.Token()
	if err != nil {
		return errors.New("unterminated JSON object")
	}
	if d, ok := endTok.(json.Delim); !ok || d != '}' {
		return errors.New("expected closing brace")
	}
	if len(seen) != len(allowed) {
		return errors.New("missing required field")
	}
	return nil
}

func effectivePort(u *url.URL) string {
	if p := u.Port(); p != "" {
		return p
	}
	if strings.EqualFold(u.Scheme, "https") {
		return "443"
	}
	return "80"
}

func hasControlOrNull(s string) bool {
	for _, r := range s {
		if r < 32 || r == 127 {
			return true
		}
	}
	return false
}

// A request-context cancellation interrupts a blocked net/http body read.
// Reuse one timer for the response, disarmed while writing or hashing on disk.
type inactivityReader struct {
	body    io.Reader
	cancel  context.CancelCauseFunc
	timeout time.Duration
	timer   *time.Timer
}

var errInactive = errors.New("download timed out due to inactivity")

func (r *inactivityReader) Read(p []byte) (int, error) {
	if r.timer == nil {
		r.timer = time.AfterFunc(r.timeout, func() { r.cancel(errInactive) })
	} else {
		r.timer.Reset(r.timeout)
	}
	n, err := r.body.Read(p)
	if !r.timer.Stop() {
		return n, errInactive
	}
	return n, err
}

func pruneObsoleteManagedFiles(stageDir string, previousManaged map[string]string, nextManaged map[string]struct{}) error {
	if len(previousManaged) == 0 {
		return nil
	}
	cleanStage := filepath.Clean(stageDir)
	stagePrefix := cleanStage + string(filepath.Separator)
	for lowPath, origPath := range previousManaged {
		if _, keep := nextManaged[strings.ToLower(lowPath)]; keep {
			continue
		}
		if err := ValidateRelativePath(origPath); err != nil {
			return fmt.Errorf("unsafe managed file path %q: %w", origPath, err)
		}
		fullPath := filepath.Clean(filepath.Join(cleanStage, filepath.FromSlash(origPath)))
		if !strings.HasPrefix(fullPath, stagePrefix) {
			return fmt.Errorf("unsafe managed file path outside stage: %s", origPath)
		}
		info, err := os.Lstat(fullPath)
		if err != nil {
			if os.IsNotExist(err) {
				continue
			}
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("links in an existing installation are not supported: %s", fullPath)
		}
		if !info.IsDir() {
			if err := os.Remove(fullPath); err != nil && !os.IsNotExist(err) {
				return err
			}
		}
		for dir := filepath.Dir(fullPath); strings.HasPrefix(dir, stagePrefix); dir = filepath.Dir(dir) {
			dirInfo, statErr := os.Lstat(dir)
			if statErr != nil || !dirInfo.IsDir() || dirInfo.Mode()&os.ModeSymlink != 0 {
				break
			}
			entries, readErr := os.ReadDir(dir)
			if readErr != nil || len(entries) > 0 {
				break
			}
			if rmErr := os.Remove(dir); rmErr != nil {
				break
			}
		}
	}
	return nil
}
