package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

var publisherTokenPattern = regexp.MustCompile(`^ting_pub_[A-Za-z0-9_-]{43}$`)
var publisherHashPattern = regexp.MustCompile(`^[a-f0-9]{64}$`)

func publisherOrigin(raw string, allowLoopback bool) (*url.URL, error) {
	u, err := url.Parse(raw)
	if err != nil || u == nil || u.Opaque != "" || u.User != nil || u.Hostname() == "" || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || u.RawPath != "" || (u.Path != "" && u.Path != "/") {
		return nil, errors.New("publisher base must be an HTTPS origin")
	}
	if u.Scheme == "https" {
		return u, nil
	}
	if allowLoopback && u.Scheme == "http" {
		return localURL(raw)
	}
	return nil, errors.New("publisher base must be an HTTPS origin")
}

// The API grants 120 calls per credential per minute. Leave room for
// status checks. Never infer that a grant may safely be replayed after a 429.
const requestWindow = time.Minute + time.Second
const publisherBurst = 110

type pacedTransport struct {
	*http.Transport
	mu      sync.Mutex
	history [publisherBurst]time.Time
	next    int
}

func (t *pacedTransport) reserve(now time.Time) time.Duration {
	t.mu.Lock()
	defer t.mu.Unlock()
	if delay := t.history[t.next].Add(requestWindow).Sub(now); delay > 0 {
		return delay
	}
	t.history[t.next] = now
	t.next = (t.next + 1) % len(t.history)
	return 0
}

// Wait before client.Do, outside the timeout for an individual HTTP request.
func (t *pacedTransport) wait(ctx context.Context) error {
	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		delay := t.reserve(time.Now())
		if delay == 0 {
			return nil
		}
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
}

func publisherClient(in io.Reader, origin *url.URL) (*http.Client, string, error) {
	return publisherClientContext(context.Background(), in, origin)
}

func publisherClientContext(ctx context.Context, in io.Reader, origin *url.URL) (*http.Client, string, error) {
	if in == nil {
		return nil, "", errors.New("provide a publisher token on stdin")
	}
	read := func() string {
		value, err := bufio.NewReader(io.LimitReader(in, 128)).ReadString('\n')
		if err != nil && err != io.EOF {
			return ""
		}
		return strings.TrimSuffix(strings.TrimSuffix(value, "\n"), "\r")
	}
	var token string
	if ctx.Done() == nil {
		token = read()
	} else {
		// Stdin may be a pipe whose writer hasn't provided a line yet. The command
		// exits on timeout. Don't block the reader on delivery after cancellation.
		done := make(chan string, 1)
		go func() { done <- read() }()
		select {
		case token = <-done:
		case <-ctx.Done():
			return nil, "", errors.New("publisher token read interrupted or timed out")
		}
	}

	if !publisherTokenPattern.MatchString(token) {
		return nil, "", errors.New("invalid publisher token")
	}
	transport := &http.Transport{Proxy: nil, TLSHandshakeTimeout: 10 * time.Second, ResponseHeaderTimeout: 30 * time.Second}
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
	return &http.Client{Transport: &pacedTransport{Transport: transport}, Timeout: 45 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, token, nil
}

func publisherRequest(client *http.Client, origin *url.URL, token, method, requestPath string, query url.Values, body any, result any) error {
	return publisherRequestContext(context.Background(), client, origin, token, method, requestPath, query, body, result)
}

func publisherRequestContext(ctx context.Context, client *http.Client, origin *url.URL, token, method, requestPath string, query url.Values, body any, result any) error {
	if !(requestPath == "/api/v1/publisher/drafts" || strings.HasPrefix(requestPath, "/api/v1/publisher/drafts/") || requestPath == "/api/v1/publisher/uploads" || strings.HasPrefix(requestPath, "/api/v1/publisher/uploads/") || requestPath == "/api/v1/publisher/promotions" || strings.HasPrefix(requestPath, "/api/v1/publisher/promotions/")) {
		return errors.New("publisher destination rejected")
	}
	var data []byte
	var err error
	if body != nil {
		data, err = json.Marshal(body)
		if err != nil || len(data) > 2*1024*1024 {
			return errors.New("publisher request exceeds metadata limit")
		}
	}
	target := origin.ResolveReference(&url.URL{Path: requestPath, RawQuery: query.Encode()})
	if target.Scheme != origin.Scheme || target.Host != origin.Host {
		return errors.New("publisher destination rejected")
	}
	return publisherRequestWithRateLimit(ctx, client, token, method, target, data, body != nil, result, canRetryPublisherRateLimit(method, requestPath, data))
}

// Retry only reads and operations whose server contracts are idempotent. A
// 429 can come from an intermediary, so it does not by itself prove that a
// non-idempotent operation was not admitted by the origin.
func canRetryPublisherRateLimit(method, path string, data []byte) bool {
	if method == http.MethodGet {
		return true
	}
	if method != http.MethodPost {
		return false
	}
	var payload struct {
		RequestID string `json:"requestId"`
		Action    string `json:"action"`
	}
	if json.Unmarshal(data, &payload) != nil {
		return false
	}
	if (path == "/api/v1/publisher/uploads" || path == "/api/v1/publisher/promotions" || path == "/api/v1/publisher/drafts") && uploadID.MatchString(payload.RequestID) {
		return true
	}
	return strings.HasPrefix(path, "/api/v1/publisher/drafts/") && (payload.Action == "attach" || payload.Action == "seal" || payload.Action == "publish" || payload.Action == "cancel")
}

func extractPublisherErrorMessage(body io.Reader) string {
	if body == nil {
		return ""
	}
	raw, err := io.ReadAll(io.LimitReader(body, 4096))
	if err != nil || len(raw) == 0 {
		return ""
	}
	var payload struct {
		Error   string `json:"error"`
		Message string `json:"message"`
	}
	if json.Unmarshal(raw, &payload) != nil {
		return ""
	}
	msg := payload.Error
	if msg == "" {
		msg = payload.Message
	}
	if msg == "" {
		return ""
	}
	// Only forward known public messages. Even a short arbitrary upstream
	// string can contain credentials or control sequences in a CI log.
	switch msg {
	case "Workspace subscription is paused", "Storage quota exceeded for workspace", "Invalid target platform":
		return msg
	default:
		return ""
	}
}

// Preserve the status separately from the safe diagnostic. A transport failure
// has no HTTP status and can leave a completed operation without a response.
type publisherRequestError struct {
	status  int
	message string
}

func (e *publisherRequestError) Error() string { return e.message }

func publisherRequestWithRateLimit(ctx context.Context, client *http.Client, token, method string, target *url.URL, data []byte, hasBody bool, result any, retrySafe bool) error {
	for attempt := 0; ; attempt++ {
		if pace, ok := client.Transport.(*pacedTransport); ok {
			if err := pace.wait(ctx); err != nil {
				return errors.New("publisher rate-limit wait interrupted; inspect state")
			}
		}
		req, err := http.NewRequestWithContext(ctx, method, target.String(), bytes.NewReader(data))
		if err != nil {
			return errors.New("could not prepare publisher request")
		}
		req.Header.Set("Authorization", "Bearer "+token)
		if hasBody {
			req.Header.Set("Content-Type", "application/json")
		}
		response, err := client.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return errors.New("publisher request interrupted or timed out; inspect state")
			}
			return &publisherRequestError{0, "publisher request failed; its outcome may be unknown"}
		}
		if response.StatusCode == http.StatusTooManyRequests {
			response.Body.Close()
			seconds, err := strconv.Atoi(response.Header.Get("Retry-After"))
			if err != nil || seconds < 1 || seconds > 60 {
				return &publisherRequestError{response.StatusCode, "publisher rate limited; inspect state before retrying"}
			}
			if !retrySafe || attempt >= 2 {
				return &publisherRequestError{response.StatusCode, fmt.Sprintf("publisher rate limited; retry after %d seconds and inspect state", seconds)}
			}
			timer := time.NewTimer(time.Duration(seconds) * time.Second)
			select {
			case <-ctx.Done():
				timer.Stop()
				return errors.New("publisher rate-limit wait interrupted; inspect state")
			case <-timer.C:
			}
			continue
		}
		defer response.Body.Close()
		if response.StatusCode == http.StatusNoContent && result == nil {
			return nil
		}
		if response.StatusCode != http.StatusOK && response.StatusCode != http.StatusAccepted {
			if msg := extractPublisherErrorMessage(response.Body); msg != "" {
				return &publisherRequestError{response.StatusCode, fmt.Sprintf("publisher request returned HTTP %d: %s", response.StatusCode, msg)}
			}
			return &publisherRequestError{response.StatusCode, fmt.Sprintf("publisher request returned HTTP %d; inspect state before retrying", response.StatusCode)}
		}
		if result == nil {
			return fmt.Errorf("publisher request returned HTTP %d; inspect state before retrying", response.StatusCode)
		}
		raw, err := io.ReadAll(io.LimitReader(response.Body, 4*1024*1024+1))
		if err != nil {
			return &publisherRequestError{0, "invalid publisher response"}
		}
		if len(raw) > 4*1024*1024 || json.Unmarshal(raw, result) != nil {
			return errors.New("invalid publisher response")
		}
		return nil
	}
}

// Both end-to-end publish and draft create use the same flags, wire payload
// and preflight. Request IDs bind the metadata as well as the file inventory.
type draftCreate struct {
	Game         string         `json:"game"`
	Channel      string         `json:"channel"`
	Platform     string         `json:"platform"`
	RequestID    string         `json:"requestId"`
	ReleaseName  string         `json:"releaseName,omitempty"`
	ReleaseNotes string         `json:"releaseNotes,omitempty"`
	Inventory    draftInventory `json:"inventory"`
}
type draftCreated struct {
	Status string `json:"status"`
	ID     string `json:"id"`
}
type draftOptions struct {
	draftCreate
	root string
}

func (o *draftOptions) flags(f *flag.FlagSet) {
	f.StringVar(&o.Game, "game", "", "game UUID")
	f.StringVar(&o.Channel, "channel", "test", "test or stable")
	f.StringVar(&o.Platform, "platform", "windows-x64", "target platform")
	f.StringVar(&o.RequestID, "request-id", "", "idempotency UUID")
	f.StringVar(&o.root, "dir", "", "trusted folder")
	f.StringVar(&o.Inventory.Executable, "executable", "", "relative executable")
	f.StringVar(&o.Inventory.WorkingDirectory, "working-directory", ".", "relative working directory")
	f.StringVar(&o.ReleaseName, "release-name", "", "optional release name (1-120 UTF-16 units)")
	f.StringVar(&o.ReleaseNotes, "release-notes", "", "optional release notes (up to 2000 UTF-16 units)")
}
func (o *draftOptions) validate() error {
	if !uploadID.MatchString(o.Game) || !uploadID.MatchString(o.RequestID) || (o.Channel != "test" && o.Channel != "stable") || o.root == "" || o.Inventory.Executable == "" {
		return errors.New("provide game, request UUID, folder, executable, channel and deadline")
	}
	var err error
	if o.Platform, err = normalizeTargetPlatform(o.Platform); err != nil {
		return err
	}
	if o.ReleaseName, err = normalizeCLIReleaseName(o.ReleaseName); err != nil {
		return err
	}
	o.ReleaseNotes, err = normalizeCLIReleaseNotes(o.ReleaseNotes)
	return err
}
func (o *draftOptions) create(ctx context.Context, client *http.Client, origin *url.URL, token string, diagnostic io.Writer) (draftCreated, error) {
	var result draftCreated
	folder, err := inspectFolderWithProgressContext(ctx, filepath.Clean(o.root), maxPrepareBytes, maxPrepareEntries, maxPrepareEntries, diagnostic, o.Inventory.Executable, o.Platform)
	if err != nil {
		return result, err
	}
	exe, working, err := draftPathsForPlatform(folder.Files, o.Inventory.Executable, o.Inventory.WorkingDirectory, o.Platform)
	if err != nil {
		return result, err
	}
	o.Inventory = draftInventory{Version: 1, Files: folder.Files, Executable: exe, WorkingDirectory: working}
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/drafts", nil, o.draftCreate, &result); err != nil {
		return result, err
	}
	if !uploadID.MatchString(result.ID) || !map[string]bool{"open": true, "sealed": true, "published": true, "cancelled": true, "revoked": true}[result.Status] {
		return result, errors.New("invalid publisher response")
	}
	return result, nil
}

func runR2Draft(args []string, in io.Reader, out, diagnostic io.Writer) error {
	if len(args) == 0 {
		return errors.New("choose create, status, attach, seal, cancel, or publish")
	}
	action := args[0]
	if !map[string]bool{"create": true, "status": true, "attach": true, "seal": true, "cancel": true, "publish": true}[action] {
		return errors.New("unknown publisher draft action")
	}
	flags := flag.NewFlagSet("draft "+action, flag.ContinueOnError)
	flags.SetOutput(diagnostic)
	base := flags.String("base", "https://ting.gg", "publisher API origin")
	allowLoopback := flags.Bool("allow-loopback", false, "allow HTTP loopback for local tests")
	var opts draftOptions
	var draftID, path string
	if action == "create" {
		opts.flags(flags)
	} else {
		flags.StringVar(&opts.Game, "game", "", "game UUID")
		flags.StringVar(&opts.Channel, "channel", "test", "test or stable")
		flags.StringVar(&draftID, "draft", "", "draft UUID")
		if action == "attach" {
			flags.StringVar(&path, "path", "", "relative file path")
		}
	}
	if err := flags.Parse(args[1:]); err != nil {
		return err
	}
	if flags.NArg() != 0 || !uploadID.MatchString(opts.Game) || (opts.Channel != "test" && opts.Channel != "stable") {
		return errors.New("provide a game UUID and test or stable channel")
	}
	if action == "create" {
		if err := opts.validate(); err != nil {
			return err
		}
	} else if !uploadID.MatchString(draftID) || (action == "attach" && !safeRelative(path)) {
		return errors.New("provide a draft UUID and a safe path only for attach")
	}
	origin, err := publisherOrigin(*base, *allowLoopback)
	if err != nil {
		return err
	}
	client, token, err := publisherClient(in, origin)
	if err != nil {
		return err
	}
	defer client.CloseIdleConnections()
	if action == "create" {
		result, err := opts.create(context.Background(), client, origin, token, diagnostic)
		if err != nil {
			return err
		}
		return json.NewEncoder(out).Encode(struct {
			draftCreated
			Channel  string `json:"channel"`
			Platform string `json:"platform"`
		}{result, opts.Channel, opts.Platform})
	}
	requestPath := "/api/v1/publisher/drafts/" + draftID
	var targetPlatform string
	if action == "status" || action == "publish" {

		var result struct {
			ID           string  `json:"id"`
			Channel      string  `json:"channel"`
			Platform     string  `json:"platform,omitempty"`
			ReleaseName  *string `json:"releaseName"`
			ReleaseNotes *string `json:"releaseNotes"`
			State        string  `json:"state"`
			TotalBytes   int64   `json:"totalBytes"`
			ReleaseID    *string `json:"releaseId"`
			Files        []struct {
				Path     string `json:"path"`
				Size     int64  `json:"size"`
				Attached bool   `json:"attached"`
			} `json:"files"`
		}
		if err := publisherRequest(client, origin, token, http.MethodGet, requestPath, url.Values{"game": {opts.Game}, "channel": {opts.Channel}}, nil, &result); err != nil {
			return err
		}
		if !strings.EqualFold(result.ID, draftID) || result.Channel != opts.Channel || !map[string]bool{"open": true, "sealed": true, "published": true, "cancelled": true, "revoked": true}[result.State] || result.TotalBytes < 0 || result.TotalBytes > maxPrepareBytes || len(result.Files) > maxPrepareEntries || (result.ReleaseID != nil && !uploadID.MatchString(*result.ReleaseID)) {
			return errors.New("invalid publisher response")
		}
		for _, file := range result.Files {
			if !safeRelative(file.Path) || file.Size < 0 || file.Size > maxPrepareBytes {
				return errors.New("invalid publisher response")
			}
		}
		if (result.Platform != "" || action == "publish") && !validTargetPlatforms[result.Platform] &&
			!(action != "publish" && (result.Platform == "macos-x64" || result.Platform == "macos-arm64")) {
			return errors.New("invalid publisher response")
		}
		if action == "status" {
			return json.NewEncoder(out).Encode(result)
		}
		targetPlatform = result.Platform
	}
	payload := map[string]any{"game": opts.Game, "channel": opts.Channel, "action": action}
	if action == "attach" {
		payload["path"] = path
	}
	if action == "cancel" {
		if err := publisherRequest(client, origin, token, http.MethodPost, requestPath, nil, payload, nil); err != nil {
			return err
		}
		return json.NewEncoder(out).Encode(map[string]string{"status": "cancelled"})
	}
	var result struct {
		Status      string `json:"status"`
		PromotionID string `json:"promotionId,omitempty"`
		SnapshotID  string `json:"snapshotId,omitempty"`
		SHA256      string `json:"sha256,omitempty"`
		ReleaseID   string `json:"releaseId,omitempty"`
	}
	if err := publisherRequest(client, origin, token, http.MethodPost, requestPath, nil, payload, &result); err != nil {
		return err
	}
	switch action {
	case "attach":
		if !(result.Status == "empty" || result.Status == "missing" || result.Status == "attached" && uploadID.MatchString(result.PromotionID)) {
			return errors.New("invalid publisher response")
		}
	case "seal":
		if result.Status != "sealed" || !uploadID.MatchString(result.SnapshotID) || !publisherHashPattern.MatchString(result.SHA256) {
			return errors.New("invalid publisher response")
		}
	case "publish":
		if result.Status != "published" || !uploadID.MatchString(result.ReleaseID) {
			return errors.New("invalid publisher response")
		}
	}
	if action == "publish" {
		return json.NewEncoder(out).Encode(publicationReceipt{result.Status, result.ReleaseID, opts.Game, opts.Channel, targetPlatform, draftID})
	}
	return json.NewEncoder(out).Encode(result)
}
