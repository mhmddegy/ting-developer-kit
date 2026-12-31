package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

var r2Host = regexp.MustCompile(`^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$`)
var r2Bucket = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$`)

// Signed storage URLs are bearer credentials. Never return them in errors or output.
func validR2PartURL(raw, game, upload string, part int64) bool {
	u, e := url.Parse(raw)
	if e != nil || u.Scheme != "https" || u.User != nil || u.Port() != "" || u.Fragment != "" || u.RawPath != "" || !r2Host.MatchString(u.Hostname()) {
		return false
	}
	p := strings.Split(u.Path, "/")
	if len(p) != 7 || !r2Bucket.MatchString(p[1]) || p[2] != "staging" || !uploadID.MatchString(p[3]) || !strings.EqualFold(p[4], game) || !strings.EqualFold(p[5], upload) || !uploadID.MatchString(p[6]) {
		return false
	}
	q, err := url.ParseQuery(u.RawQuery)
	if err != nil {
		return false
	}
	for _, key := range []string{"partNumber", "uploadId", "X-Amz-Date", "X-Amz-Expires", "X-Amz-SignedHeaders", "X-Amz-Signature"} {
		if len(q[key]) != 1 || q.Get(key) == "" {
			return false
		}
	}
	return q.Get("partNumber") == strconv.FormatInt(part, 10) && q.Get("X-Amz-Expires") == "300" && q.Get("X-Amz-SignedHeaders") == "content-length;host"
}

func putR2Part(client *http.Client, raw string, source io.Reader, length int64) error {
	return putR2PartContext(context.Background(), client, raw, source, length)
}
func putR2PartWithEtagContext(ctx context.Context, client *http.Client, raw string, source io.Reader, length int64) (string, int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, raw, source)
	if err != nil {
		return "", 0, errors.New("invalid storage grant")
	}
	req.ContentLength = length
	response, err := client.Do(req)
	if err != nil {
		return "", 0, errors.New("part transfer failed; outcome may be unknown")
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", response.StatusCode, fmt.Errorf("storage rejected part (HTTP %d); outcome may be unknown", response.StatusCode)
	}
	return strings.TrimSpace(response.Header.Get("ETag")), response.StatusCode, nil
}
func putR2PartContext(ctx context.Context, client *http.Client, raw string, source io.Reader, length int64) error {
	_, _, err := putR2PartWithEtagContext(ctx, client, raw, source, length)
	return err
}

func newUploadStorageClient() *http.Client {
	return &http.Client{Transport: &http.Transport{Proxy: nil, TLSHandshakeTimeout: 10 * time.Second, ResponseHeaderTimeout: 30 * time.Second}, Timeout: 5 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

func uploadR2PartWithStorage(client, storage *http.Client, origin *url.URL, token, game, channel, id, name string, number int64, out, diagnostic io.Writer) error {
	return uploadR2PartWithStorageContext(context.Background(), client, storage, origin, token, game, channel, id, name, number, out, diagnostic)
}
func uploadR2PartWithStorageContext(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, id, name string, number int64, out, diagnostic io.Writer) error {
	state, err := getUploadStatusContext(ctx, client, origin, token, game, channel, id)
	if err != nil {
		return err
	}
	if state.State != "open" {
		return errors.New("upload status is invalid or not open")
	}
	if number != 0 {
		plan, err := validateServerPlan(state.TotalBytes, state.PartBytes, state.PartCount)
		if err != nil {
			return err
		}
		if _, err := plan.part(number); err != nil {
			return err
		}
	}
	src, err := openUploadSource(ctx, name, state.TotalBytes, diagnostic)
	if err != nil {
		return err
	}
	defer src.file.Close()
	return sendUploadSource(ctx, client, storage, origin, token, game, channel, id, src, state, number, out, diagnostic, 0)
}

func uploadR2TransferResumableContext(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, id, name string, concurrency int, out, diagnostic io.Writer) error {
	state, err := getUploadStatusContext(ctx, client, origin, token, game, channel, id)
	if err != nil {
		return err
	}
	if state.State != "open" {
		return errors.New("upload status is invalid or not open")
	}
	src, err := openUploadSource(ctx, name, state.TotalBytes, diagnostic)
	if err != nil {
		return err
	}
	defer src.file.Close()
	plan, err := validateServerPlan(state.TotalBytes, state.PartBytes, state.PartCount)
	if err != nil || src.info.Size() != state.TotalBytes || src.hash != state.SHA256 || !src.unchanged() {
		return errors.New("source file does not match upload SHA-256")
	}
	if err := transferR2PartsResumable(ctx, client, storage, origin, token, game, channel, id, src.file, plan, src.unchanged, concurrency, 5*time.Second, diagnostic); err != nil {
		return err
	}
	hash, err := src.digest(ctx, nil)
	if err != nil || hash != src.hash {
		return errors.New("source changed during transfer; staged content remains unverified")
	}
	return json.NewEncoder(out).Encode(map[string]any{"status": "sent", "parts": plan.PartCount, "bytes": plan.TotalBytes})
}

func reconcileUploadedParts(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id string) (map[int64]bool, bool) {
	var resp struct {
		Status        string  `json:"status"`
		UploadedParts []int64 `json:"uploadedParts"`
	}
	err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/uploads/"+id, nil, map[string]any{"game": game, "channel": channel, "action": "reconcile-parts"}, &resp)
	if err != nil || resp.Status != "ok" {
		return nil, false
	}
	done := make(map[int64]bool, len(resp.UploadedParts))
	for _, p := range resp.UploadedParts {
		if p >= 1 {
			done[p] = true
		}
	}
	return done, true
}

// A grant conflict can mean a previous PUT finished. An acknowledgment
// conflict rejects the part itself. ListParts cannot prove an ETag match.
func canReconcilePartError(err error, grant bool) bool {
	var requestErr *publisherRequestError
	if !errors.As(err, &requestErr) {
		return false
	}
	status := requestErr.status
	// Propagate publisher rate limits instead of issuing another POST before Retry-After.
	return status == 0 || status == http.StatusRequestTimeout ||
		status >= 500 || (grant && status == http.StatusConflict)
}

func ackUploadedPart(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id string, part int64, etag string) error {
	payload := map[string]any{"game": game, "channel": channel, "action": "ack", "part": part}
	if etag != "" {
		payload["etag"] = etag
	}
	var resp struct {
		Status     string `json:"status"`
		PartNumber int64  `json:"partNumber"`
		ETag       string `json:"etag"`
	}
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/uploads/"+id, nil, payload, &resp); err != nil {
		return err
	}
	if resp.Status != "acknowledged" || resp.PartNumber != part ||
		(etag != "" && resp.ETag != "" && strings.Trim(resp.ETag, "\"") != strings.Trim(etag, "\"")) {
		return errors.New("invalid part acknowledgment")
	}
	return nil
}

// Concurrent request bodies can report progress to the same non-thread-safe writer.
type transferDiagnostic struct {
	mu  sync.Mutex
	out io.Writer
}

func (d *transferDiagnostic) Write(p []byte) (int, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.out.Write(p)
}

// transferR2PartsResumable reconciles already-stored R2 parts via ListParts, skips
// completed parts on resume, requests presigned URLs JIT, verifies & acknowledges
// each part ETag immediately to release grant slots, uses exponential backoff with
// jitter on transient failures / expired grants, dynamically throttles concurrency
// to 1 on slow (<2 Mbps) or unstable links, and prints EWMA throughput + ETA.
func transferR2PartsResumable(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, id string, f *os.File, plan multipartPlan, check func() bool, maxConcurrency int, retryBase time.Duration, diagnostic io.Writer) error {
	if maxConcurrency < 1 {
		maxConcurrency = 1
	}
	if maxConcurrency > 4 {
		maxConcurrency = 4
	}
	if retryBase <= 0 {
		retryBase = time.Second
	}
	path := "/api/v1/publisher/uploads/" + id
	doneMap, reconciled := reconcileUploadedParts(ctx, client, origin, token, game, channel, id)
	var pending []int64
	var completedBytes int64
	for p := int64(1); p <= plan.PartCount; p++ {
		if reconciled && doneMap[p] {
			if sec, err := plan.part(p); err == nil {
				completedBytes += sec.Size
			}
			continue
		}
		pending = append(pending, p)
	}
	completedParts := plan.PartCount - int64(len(pending))
	reportReconciled := func() {
		fmt.Fprintf(diagnostic, "Reconciled %d/%d already-uploaded part(s) from storage; resuming remaining %d part(s)\n", completedParts, plan.PartCount, plan.PartCount-completedParts)
	}
	if completedParts > 0 {
		reportReconciled()
	}
	if len(pending) == 0 {
		return nil
	}

	diagnostic = &transferDiagnostic{out: diagnostic}
	var mu sync.Mutex
	var ewmaBytesPerSec float64
	var slowMode atomic.Bool
	if maxConcurrency == 1 {
		slowMode.Store(true)
	}
	var firstErr error
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	setErr := func(err error) {
		mu.Lock()
		if firstErr == nil {
			firstErr = err
			cancel()
		}
		mu.Unlock()
	}

	updateProgress := func(partNum int64, partSize int64, dur time.Duration) {
		mu.Lock()
		defer mu.Unlock()
		completedParts++
		completedBytes += partSize
		bps := float64(partSize) / max(dur.Seconds(), 0.001)
		if ewmaBytesPerSec == 0 {
			ewmaBytesPerSec = bps
		} else {
			ewmaBytesPerSec = 0.35*bps + 0.65*ewmaBytesPerSec
		}
		mbps := (ewmaBytesPerSec * 8) / 1_000_000
		if mbps > 0 && mbps < 2.0 {
			slowMode.Store(true)
		}
		remaining := plan.TotalBytes - completedBytes
		etaSec := 0.0
		if ewmaBytesPerSec > 0 && remaining > 0 {
			etaSec = float64(remaining) / ewmaBytesPerSec
		}
		pct := (float64(completedBytes) / float64(plan.TotalBytes)) * 100
		fmt.Fprintf(diagnostic, "Verified part %d/%d (%.1f%% · %.2f MiB/s · ETA %.0fs)\n", partNum, plan.PartCount, pct, ewmaBytesPerSec/(1024*1024), etaSec)
	}

	uploadOne := func(number int64) error {
		section, err := plan.part(number)
		if err != nil {
			return err
		}
		const maxAttempts = 5
		for attempt := 0; attempt < maxAttempts; attempt++ {
			if ctx.Err() != nil {
				return errors.New("transfer interrupted or timed out; inspect upload status")
			}
			if !check() {
				return errors.New("source changed during transfer; staged content remains unverified")
			}
			var grant struct {
				Status        string `json:"status"`
				URL           string `json:"url"`
				PartNumber    int64  `json:"partNumber"`
				ExpectedBytes int64  `json:"expectedBytes"`
				ExpiresAt     string `json:"expiresAt"`
			}
			grantErr := publisherRequestContext(ctx, client, origin, token, http.MethodPost, path, nil, map[string]any{"game": game, "channel": channel, "action": "grant", "part": number}, &grant)
			if grantErr != nil {
				if !canReconcilePartError(grantErr, true) {
					return fmt.Errorf("part %d: %w", number, grantErr)
				}
				if stored, ok := reconcileUploadedParts(ctx, client, origin, token, game, channel, id); ok && stored[number] {
					// An earlier transfer supplied these bytes. Do not inflate throughput.
					mu.Lock()
					completedParts++
					completedBytes += section.Size
					reportReconciled()
					mu.Unlock()
					return nil
				}
				if attempt+1 < maxAttempts {
					slowMode.Store(true)
					backoff := time.Duration(1<<uint(min(attempt, 4))) * retryBase
					jitter := time.Duration(rand.Int63n(int64(max(retryBase/2, time.Millisecond))))
					t := time.NewTimer(backoff + jitter)
					select {
					case <-ctx.Done():
						t.Stop()
						return errors.New("transfer interrupted or timed out; inspect upload status")
					case <-t.C:
					}
					continue
				}
				return fmt.Errorf("part %d: %w; retry after outstanding grants expire", number, grantErr)
			}
			if grant.Status != "issued" || grant.PartNumber != number || grant.ExpectedBytes != section.Size || !validR2PartURL(grant.URL, game, id, number) {
				return errors.New("invalid storage grant")
			}
			if !check() {
				return errors.New("source changed during transfer; staged content remains unverified")
			}
			t0 := time.Now()
			reader := &progressReader{reader: io.NewSectionReader(f, section.Offset, section.Size), out: diagnostic, total: section.Size, next: 1024 * 1024}
			etag, status, putErr := putR2PartWithEtagContext(ctx, storage, grant.URL, reader, section.Size)
			dur := time.Since(t0)
			if putErr != nil {
				// Retry transient network errors, 408/429/5xx, and 403 expired grants after reconciling storage state.
				retryable := status == 0 || status == http.StatusRequestTimeout || status == http.StatusTooManyRequests || status >= 500 || status == http.StatusForbidden
				if retryable && attempt+1 < maxAttempts {
					slowMode.Store(true)
					if recMap, ok := reconcileUploadedParts(ctx, client, origin, token, game, channel, id); ok && recMap[number] {
						updateProgress(number, section.Size, dur)
						return nil
					}
					backoff := time.Duration(1<<uint(min(attempt, 4))) * retryBase
					jitter := time.Duration(rand.Int63n(int64(max(retryBase/2, time.Millisecond))))
					t := time.NewTimer(backoff + jitter)
					select {
					case <-ctx.Done():
						t.Stop()
						return errors.New("transfer interrupted or timed out; inspect upload status")
					case <-t.C:
					}
					continue
				}
				return fmt.Errorf("part %d: %w", number, putErr)
			}
			if !check() {
				return errors.New("source changed during transfer; staged content remains unverified")
			}
			if ackErr := ackUploadedPart(ctx, client, origin, token, game, channel, id, number, etag); ackErr != nil {
				if !canReconcilePartError(ackErr, false) {
					return fmt.Errorf("part %d was not acknowledged: %w", number, ackErr)
				}
				if stored, ok := reconcileUploadedParts(ctx, client, origin, token, game, channel, id); !ok || !stored[number] {
					return fmt.Errorf("part %d was not acknowledged; inspect upload status before retrying", number)
				}
			}
			updateProgress(number, section.Size, dur)
			return nil
		}
		return fmt.Errorf("part %d: retry budget exhausted", number)
	}

	jobs := make(chan int64, len(pending))
	for _, p := range pending {
		jobs <- p
	}
	close(jobs)

	var wg sync.WaitGroup
	for w := 0; w < maxConcurrency; w++ {
		wg.Add(1)
		workerIdx := w
		go func() {
			defer wg.Done()
			// A worker must finish any part it takes. Retire before dequeuing.
			for ctx.Err() == nil && (workerIdx == 0 || !slowMode.Load()) {
				number, ok := <-jobs
				if !ok {
					return
				}
				if err := uploadOne(number); err != nil {
					setErr(err)
					return
				}
			}
		}()
	}
	wg.Wait()
	if firstErr != nil {
		return firstErr
	}
	if ctx.Err() != nil || completedBytes != plan.TotalBytes {
		return errors.New("transfer interrupted or incomplete; inspect upload status")
	}
	return nil
}

func sendUploadSource(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, id string, src *uploadSource, state r2UploadStatus, number int64, out, diagnostic io.Writer, fenceInterval time.Duration) error {
	plan, err := validateServerPlan(state.TotalBytes, state.PartBytes, state.PartCount)
	if err != nil || state.State != "open" || src.info.Size() != state.TotalBytes || src.hash != state.SHA256 || !src.unchanged() {
		return errors.New("source file does not match upload SHA-256")
	}
	first, last := number, number
	if number == 0 {
		first, last = 1, plan.PartCount
	}
	if err := transferR2PartsWithFenceWait(ctx, client, storage, origin, token, game, channel, id, src.file, plan, first, last, src.unchanged, diagnostic, fenceInterval); err != nil {
		return err
	}
	if number == 0 {
		hash, err := src.digest(ctx, nil)
		if err != nil || hash != src.hash {
			return errors.New("source changed during transfer; staged content remains unverified")
		}
		return json.NewEncoder(out).Encode(map[string]any{"status": "sent", "parts": plan.PartCount, "bytes": plan.TotalBytes})
	}
	section, _ := plan.part(number)
	return json.NewEncoder(out).Encode(map[string]any{"status": "sent", "part": number, "bytes": section.Size})
}

// Restarting a transfer resends every part: grant fences are not evidence of stored bytes.
func transferR2Parts(client, storage *http.Client, origin *url.URL, token, game, channel, id string, f *os.File, plan multipartPlan, first, last int64, check func() bool, diagnostic io.Writer) error {
	return transferR2PartsContext(context.Background(), client, storage, origin, token, game, channel, id, f, plan, first, last, check, diagnostic)
}
func transferR2PartsContext(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, id string, f *os.File, plan multipartPlan, first, last int64, check func() bool, diagnostic io.Writer) error {
	return transferR2PartsWithFenceWait(ctx, client, storage, origin, token, game, channel, id, f, plan, first, last, check, diagnostic, 0)
}
func transferR2PartsWithFenceWait(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, id string, f *os.File, plan multipartPlan, first, last int64, check func() bool, diagnostic io.Writer, fenceInterval time.Duration) error {
	path := "/api/v1/publisher/uploads/" + id
	for number := first; number <= last; number++ {
		if fenceInterval > 0 {
			for {
				state, err := getUploadStatusContext(ctx, client, origin, token, game, channel, id)
				if err != nil {
					return err
				}
				if state.State != "open" || state.TotalBytes != plan.TotalBytes || state.PartBytes != plan.PartBytes || state.PartCount != plan.PartCount {
					return errors.New("upload state changed; inspect status")
				}
				blocked := len(state.ActiveGrantFences) >= *state.MaxActiveGrants
				for _, fence := range state.ActiveGrantFences {
					if fence.PartNumber == number {
						blocked = true
					}
				}
				if !blocked {
					break
				}
				timer := time.NewTimer(fenceInterval)
				select {
				case <-ctx.Done():
					timer.Stop()
					return errors.New("transfer interrupted or timed out; inspect upload status")
				case <-timer.C:
				}
			}
		}
		section, err := plan.part(number)
		if err != nil {
			return err
		}
		if !check() {
			return errors.New("source changed during transfer; staged content remains unverified")
		}
		var grant struct {
			Status, URL               string
			PartNumber, ExpectedBytes int64
			ExpiresAt                 string
		}
		if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, path, nil, map[string]any{"game": game, "channel": channel, "action": "grant", "part": number}, &grant); err != nil {
			return fmt.Errorf("part %d: %w; retry after outstanding grants expire", number, err)
		}
		if grant.Status != "issued" || grant.PartNumber != number || grant.ExpectedBytes != section.Size || !validR2PartURL(grant.URL, game, id, number) {
			return errors.New("invalid storage grant")
		}
		if !check() {
			return errors.New("source changed during transfer; staged content remains unverified")
		}
		reader := &progressReader{reader: io.NewSectionReader(f, section.Offset, section.Size), out: diagnostic, total: section.Size, next: 1024 * 1024}
		if err := putR2PartContext(ctx, storage, grant.URL, reader, section.Size); err != nil {
			return fmt.Errorf("part %d: %w", number, err)
		}
		if !check() {
			return errors.New("source changed during transfer; staged content remains unverified")
		}
		fmt.Fprintf(diagnostic, "Storage accepted part %d/%d; content remains unverified\n", number, plan.PartCount)
	}
	return nil
}
