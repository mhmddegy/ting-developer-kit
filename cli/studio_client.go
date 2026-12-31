package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

const (
	defaultStudioOrigin      = "https://ting.gg"
	maxStudioJSONResponse    = 4 * 1024 * 1024
	maxStudioPackageBytes    = 25 * 1024 * 1024
	maxStudioExtractBytes    = 32 * 1024 * 1024
	maxStudioExtractEntries  = 500
	maxStudioWidgetBundleLen = 131072
)

var (
	studioTokenPattern  = regexp.MustCompile(`^ting_stu_[A-Za-z0-9_-]{16,128}$`)
	studioSecretPattern = regexp.MustCompile(`(?i)(ting_(?:pub|stu)_[A-Za-z0-9_-]+|Bearer\s+[A-Za-z0-9._~+/-]+=*)`)

	errStudioTokenFlag = errors.New("tokens must never be passed as command-line flags; use TING_AGENT_TOKEN or -token-stdin")
	errStudioToken     = errors.New("provide a valid scoped Ting Studio token via TING_AGENT_TOKEN or -token-stdin")
)

type studioAPIError struct {
	Status  int
	Code    string
	Message string
	Body    json.RawMessage
}

func (e *studioAPIError) Error() string {
	code := e.Code
	if code == "" {
		code = "studio_api_error"
	}
	msg := redactStudioSecrets(e.Message)
	if msg == "" {
		return fmt.Sprintf("studio request returned HTTP %d (%s)", e.Status, code)
	}
	return fmt.Sprintf("studio request returned HTTP %d (%s): %s", e.Status, code, msg)
}

func redactStudioSecrets(s string) string {
	if s == "" {
		return ""
	}
	return studioSecretPattern.ReplaceAllString(s, "[REDACTED_TOKEN]")
}

// rejectTokenFlags enforces the security invariant that tokens are NEVER accepted
// via CLI flags (preventing process-list and shell-history exposure).
func rejectTokenFlags(args []string) error {
	for _, raw := range args {
		if raw == "--" {
			break
		}
		if !strings.HasPrefix(raw, "-") {
			continue
		}
		name, _, _ := strings.Cut(raw, "=")
		lower := strings.ToLower(strings.TrimLeft(name, "-"))
		switch lower {
		case "token", "agent-token", "api-token", "studio-token", "publisher-token", "bearer":
			return errStudioTokenFlag
		}
	}
	return nil
}

func studioOrigin(raw string, allowLoopback bool) (*url.URL, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		if envBase := strings.TrimSpace(os.Getenv("TING_API_BASE")); envBase != "" {
			trimmed = envBase
		} else {
			trimmed = defaultStudioOrigin
		}
	}
	u, err := url.Parse(trimmed)
	if err != nil || u == nil || u.Opaque != "" || u.User != nil || u.Hostname() == "" || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || u.RawPath != "" || (u.Path != "" && u.Path != "/") {
		return nil, errors.New("studio base must be an HTTPS origin")
	}
	if u.Scheme == "https" {
		return u, nil
	}
	if allowLoopback && u.Scheme == "http" {
		return localURL(trimmed)
	}
	return nil, errors.New("studio base must be an HTTPS origin")
}

func readStudioTokenLine(ctx context.Context, in io.Reader) (string, error) {
	if in == nil {
		return "", errStudioToken
	}
	read := func() string {
		value, err := bufio.NewReader(io.LimitReader(in, 256)).ReadString('\n')
		if err != nil && err != io.EOF {
			return ""
		}
		return strings.TrimSpace(strings.TrimSuffix(strings.TrimSuffix(value, "\n"), "\r"))
	}
	var token string
	if ctx.Done() == nil {
		token = read()
	} else {
		done := make(chan string, 1)
		go func() { done <- read() }()
		select {
		case token = <-done:
		case <-ctx.Done():
			return "", errors.New("studio token read interrupted or timed out")
		}
	}
	if !studioTokenPattern.MatchString(token) {
		return "", errStudioToken
	}
	return token, nil
}

func isStdinInteractive(in io.Reader) bool {
	f, ok := in.(*os.File)
	if !ok {
		return false
	}
	info, err := f.Stat()
	if err != nil {
		return false
	}
	return (info.Mode() & os.ModeCharDevice) != 0
}

func resolveStudioToken(ctx context.Context, in io.Reader, forceStdin bool) (string, error) {
	if forceStdin {
		return readStudioTokenLine(ctx, in)
	}
	if envTok := strings.TrimSpace(os.Getenv("TING_AGENT_TOKEN")); envTok != "" {
		if !studioTokenPattern.MatchString(envTok) {
			return "", errStudioToken
		}
		return envTok, nil
	}
	if in != nil && !isStdinInteractive(in) {
		return readStudioTokenLine(ctx, in)
	}
	return "", errStudioToken
}

type studioClient struct {
	http   *http.Client
	origin *url.URL
	token  string
}

func newStudioClient(ctx context.Context, base string, allowLoopback bool, in io.Reader, tokenStdin bool) (*studioClient, error) {
	origin, err := studioOrigin(base, allowLoopback)
	if err != nil {
		return nil, err
	}
	token, err := resolveStudioToken(ctx, in, tokenStdin)
	if err != nil {
		return nil, err
	}
	transport := &http.Transport{
		Proxy:                 nil,
		TLSHandshakeTimeout:   10 * time.Second,
		ResponseHeaderTimeout: 30 * time.Second,
	}
	if origin.Scheme == "http" {
		transport.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(address)
			if err != nil {
				return nil, errors.New("invalid loopback destination")
			}
			dialer := &net.Dialer{Timeout: 10 * time.Second}
			if host == "localhost" {
				return dialer.DialContext(ctx, network, net.JoinHostPort("127.0.0.1", port))
			}
			if ip := net.ParseIP(host); ip == nil || !ip.IsLoopback() {
				return nil, errors.New("non-loopback destination rejected")
			}
			return dialer.DialContext(ctx, network, address)
		}
	}
	return &studioClient{
		http: &http.Client{
			Transport: transport,
			Timeout:   60 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
		origin: origin,
		token:  token,
	}, nil
}

func (c *studioClient) tokenPrefix() string {
	if len(c.token) <= 17 {
		return "ting_stu_..."
	}
	return c.token[:17] + "..."
}

func (c *studioClient) doRaw(
	ctx context.Context,
	method string,
	reqPath string,
	query url.Values,
	headers map[string]string,
	contentType string,
	rawBody []byte,
	maxRespBytes int64,
) ([]byte, http.Header, int, error) {
	if !strings.HasPrefix(reqPath, "/api/v1/studio/") && reqPath != "/api/v1/studio" {
		return nil, nil, 0, errors.New("studio API destination rejected")
	}
	target := c.origin.ResolveReference(&url.URL{Path: reqPath, RawQuery: query.Encode()})
	if target.Scheme != c.origin.Scheme || target.Host != c.origin.Host {
		return nil, nil, 0, errors.New("studio API destination rejected")
	}

	var bodyReader io.Reader
	if rawBody != nil {
		bodyReader = bytes.NewReader(rawBody)
	}
	req, err := http.NewRequestWithContext(ctx, method, target.String(), bodyReader)
	if err != nil {
		return nil, nil, 0, errors.New(redactStudioSecrets(err.Error()))
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Accept", "application/json, application/zip")
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	for k, v := range headers {
		if strings.TrimSpace(v) != "" {
			req.Header.Set(k, v)
		}
	}

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, nil, 0, errors.New(redactStudioSecrets(err.Error()))
	}
	defer resp.Body.Close()

	if maxRespBytes <= 0 {
		maxRespBytes = maxStudioJSONResponse
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxRespBytes+1))
	if err != nil {
		return nil, resp.Header, resp.StatusCode, errors.New(redactStudioSecrets(err.Error()))
	}
	if int64(len(data)) > maxRespBytes {
		return nil, resp.Header, resp.StatusCode, errors.New("studio response exceeds byte limit")
	}

	if resp.StatusCode == http.StatusAccepted || resp.StatusCode >= 400 {
		var errEnv struct {
			Code    string `json:"code"`
			Error   string `json:"error"`
			Message string `json:"message"`
		}
		_ = json.Unmarshal(data, &errEnv)
		msg := errEnv.Error
		if msg == "" {
			msg = errEnv.Message
		}
		return data, resp.Header, resp.StatusCode, &studioAPIError{
			Status:  resp.StatusCode,
			Code:    errEnv.Code,
			Message: redactStudioSecrets(msg),
			Body:    data,
		}
	}
	return data, resp.Header, resp.StatusCode, nil
}

func (c *studioClient) doJSON(
	ctx context.Context,
	method string,
	reqPath string,
	query url.Values,
	headers map[string]string,
	body any,
) (map[string]any, http.Header, int, error) {
	var raw []byte
	var contentType string
	if body != nil {
		var err error
		raw, err = json.Marshal(body)
		if err != nil {
			return nil, nil, 0, errors.New("failed to encode request JSON")
		}
		if len(raw) > maxStudioJSONResponse {
			return nil, nil, 0, errors.New("studio request exceeds metadata limit")
		}
		contentType = "application/json"
	}
	data, respHeaders, status, err := c.doRaw(ctx, method, reqPath, query, headers, contentType, raw, maxStudioJSONResponse)
	if err != nil {
		return nil, respHeaders, status, err
	}
	var decoded map[string]any
	if len(bytes.TrimSpace(data)) == 0 {
		decoded = map[string]any{"ok": true}
	} else if uErr := json.Unmarshal(data, &decoded); uErr != nil {
		return nil, respHeaders, status, errors.New("studio response is not valid JSON")
	}
	return decoded, respHeaders, status, nil
}

func writeStudioJSON(out io.Writer, value any) error {
	enc := json.NewEncoder(out)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	return enc.Encode(value)
}

func validateSafeRelZipPath(name string) (string, error) {
	if name == "" || strings.Contains(name, "\\") || strings.ContainsRune(name, 0) {
		return "", errors.New("unsafe ZIP path")
	}
	cleaned := path.Clean(name)
	if cleaned == "." || cleaned == ".." || strings.HasPrefix(cleaned, "/") || strings.HasPrefix(cleaned, "../") || strings.Contains(cleaned, "/../") {
		return "", errors.New("unsafe ZIP path traversal")
	}
	if len(cleaned) >= 2 && cleaned[1] == ':' {
		return "", errors.New("unsafe ZIP drive path")
	}
	for _, seg := range strings.Split(cleaned, "/") {
		if seg == "" || seg == "." || seg == ".." || seg == ".git" {
			return "", errors.New("unsafe ZIP path segment")
		}
	}
	return cleaned, nil
}

func extractStudioZipSafe(zipBytes []byte, outDir string) ([]string, int64, error) {
	if len(zipBytes) == 0 || len(zipBytes) > maxStudioPackageBytes {
		return nil, 0, errors.New("ZIP archive exceeds byte limit")
	}
	readerAt := bytes.NewReader(zipBytes)
	if _, _, err := preflightZip(readerAt, int64(len(zipBytes))); err != nil {
		return nil, 0, err
	}
	zr, err := zip.NewReader(readerAt, int64(len(zipBytes)))
	if err != nil {
		return nil, 0, errors.New("invalid ZIP archive")
	}
	if len(zr.File) == 0 || len(zr.File) > maxStudioExtractEntries {
		return nil, 0, errors.New("ZIP archive exceeds entry limit")
	}
	if err := os.MkdirAll(outDir, 0755); err != nil {
		return nil, 0, err
	}
	absRoot, err := filepath.Abs(outDir)
	if err != nil {
		return nil, 0, err
	}

	var files []string
	var totalWritten int64
	seen := make(map[string]bool)

	for _, f := range zr.File {
		if f.Mode()&os.ModeSymlink != 0 {
			return nil, 0, errors.New("ZIP archive contains symlink")
		}
		if f.FileInfo().IsDir() || strings.HasSuffix(f.Name, "/") {
			continue
		}
		rel, err := validateSafeRelZipPath(f.Name)
		if err != nil {
			return nil, 0, err
		}
		lower := strings.ToLower(rel)
		if seen[lower] {
			return nil, 0, errors.New("ZIP archive contains duplicate path collision")
		}
		seen[lower] = true

		dest := filepath.Join(absRoot, filepath.FromSlash(rel))
		relCheck, err := filepath.Rel(absRoot, dest)
		if err != nil || strings.HasPrefix(relCheck, "..") || filepath.IsAbs(relCheck) {
			return nil, 0, errors.New("unsafe ZIP extraction path")
		}
		if err := os.MkdirAll(filepath.Dir(dest), 0755); err != nil {
			return nil, 0, err
		}

		rc, err := f.Open()
		if err != nil {
			return nil, 0, err
		}
		remaining := maxStudioExtractBytes - totalWritten
		if remaining <= 0 {
			rc.Close()
			return nil, 0, errors.New("ZIP archive exceeds extracted byte limit")
		}
		content, err := io.ReadAll(io.LimitReader(rc, remaining+1))
		rc.Close()
		if err != nil {
			return nil, 0, err
		}
		if int64(len(content)) > remaining {
			return nil, 0, errors.New("ZIP archive exceeds extracted byte limit")
		}
		if err := os.WriteFile(dest, content, 0644); err != nil {
			return nil, 0, err
		}
		totalWritten += int64(len(content))
		files = append(files, rel)
	}
	sort.Strings(files)
	return files, totalWritten, nil
}

func packStudioDirZip(dir string) ([]byte, []string, error) {
	info, err := os.Lstat(dir)
	if err != nil || !info.IsDir() {
		return nil, nil, errors.New("root must be an existing directory")
	}
	var entries []struct {
		rel  string
		full string
	}
	var totalBytes int64
	err = filepath.WalkDir(dir, func(p string, d os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if p == dir {
			return nil
		}
		if d.Type()&os.ModeSymlink != 0 {
			return errors.New("link or reparse point rejected")
		}
		relOS, err := filepath.Rel(dir, p)
		if err != nil {
			return err
		}
		rel := filepath.ToSlash(relOS)
		base := d.Name()
		if base == ".git" || base == ".env" || strings.HasPrefix(base, ".env.") || strings.HasSuffix(base, ".pem") || strings.HasSuffix(base, ".key") {
			return privatePath(rel)
		}
		if d.IsDir() {
			return nil
		}
		if !d.Type().IsRegular() {
			return errors.New("non-regular file rejected")
		}
		fi, err := d.Info()
		if err != nil {
			return err
		}
		totalBytes += fi.Size()
		if totalBytes > maxStudioPackageBytes {
			return errors.New("package exceeds byte limit")
		}
		if len(entries) >= maxStudioExtractEntries {
			return errors.New("package exceeds entry limit")
		}
		entries = append(entries, struct {
			rel  string
			full string
		}{rel: rel, full: p})
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	if len(entries) == 0 {
		return nil, nil, errors.New("folder contains no files")
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].rel < entries[j].rel })

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	var names []string
	for _, entry := range entries {
		data, err := os.ReadFile(entry.full)
		if err != nil {
			zw.Close()
			return nil, nil, err
		}
		hdr := &zip.FileHeader{
			Name:     entry.rel,
			Method:   zip.Deflate,
			Modified: time.Unix(0, 0).UTC(),
		}
		w, err := zw.CreateHeader(hdr)
		if err != nil {
			zw.Close()
			return nil, nil, err
		}
		if _, err := w.Write(data); err != nil {
			zw.Close()
			return nil, nil, err
		}
		names = append(names, entry.rel)
	}
	if err := zw.Close(); err != nil {
		return nil, nil, err
	}
	return buf.Bytes(), names, nil
}

func sha256HexBytes(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
