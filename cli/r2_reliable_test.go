package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestR2TransferResumableReconcileAckAndSpeeds(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const upload = "22222222-2222-4222-8222-222222222222"
	const other = "33333333-3333-4333-8333-333333333333"
	const partBytes = 5 * 1024 * 1024
	const totalBytes = 3*partBytes + 1024 // 4 parts

	tmp := t.TempDir()
	srcPath := filepath.Join(tmp, "game.bin")
	data := bytes.Repeat([]byte("A"), totalBytes)
	data[0] = 'M'
	data[1] = 'Z'
	if err := os.WriteFile(srcPath, data, 0600); err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(data)
	fileSha := hex.EncodeToString(sum[:])

	var mu sync.Mutex
	stored := map[int64]string{1: `"etag-1"`} // Simulate part 1 already stored before restart
	activeGrants := map[int64]time.Time{}
	const grantTTL = 30 * time.Millisecond
	pruneGrants := func() {
		now := time.Now()
		for p, exp := range activeGrants {
			if now.After(exp) {
				delete(activeGrants, p)
			}
		}
	}
	var acked []int64
	var putCount atomic.Int32
	var expiredOnce atomic.Bool
	var disconnectOnce atomic.Bool

	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			json.NewEncoder(w).Encode(map[string]any{
				"id": upload, "game": game, "channel": "test", "state": "open",
				"totalBytes": totalBytes, "partBytes": partBytes, "partCount": 4,
				"sha256": fileSha, "maxActiveGrants": 4, "activeGrantFences": []any{},
			})
			return
		}
		var req struct {
			Action string `json:"action"`
			Part   int64  `json:"part"`
			ETag   string `json:"etag"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		mu.Lock()
		defer mu.Unlock()
		switch req.Action {
		case "reconcile-parts":
			var up []int64
			for p := range stored {
				up = append(up, p)
				delete(activeGrants, p)
			}
			json.NewEncoder(w).Encode(map[string]any{
				"status": "ok", "uploadedParts": up, "activeGrantFences": []any{},
				"totalBytes": totalBytes, "partBytes": partBytes, "partCount": 4,
			})
		case "grant":
			pruneGrants()
			if _, exists := activeGrants[req.Part]; len(activeGrants) >= 4 || exists {
				w.WriteHeader(http.StatusConflict)
				return
			}
			activeGrants[req.Part] = time.Now().Add(grantTTL)
			secSize := int64(partBytes)
			if req.Part == 4 {
				secSize = 1024
			}
			signed := fmt.Sprintf("https://%s.r2.cloudflarestorage.com/bucket/staging/%s/%s/%s/%s?partNumber=%d&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%%3Bhost&X-Amz-Signature=sig",
				strings.Repeat("a", 32), other, game, upload, other, req.Part)
			json.NewEncoder(w).Encode(map[string]any{
				"status": "issued", "url": signed, "partNumber": req.Part, "expectedBytes": secSize,
			})
		case "ack":
			if _, ok := stored[req.Part]; !ok {
				w.WriteHeader(http.StatusConflict)
				return
			}
			delete(activeGrants, req.Part)
			acked = append(acked, req.Part)
			json.NewEncoder(w).Encode(map[string]any{"status": "acknowledged", "partNumber": req.Part, "etag": stored[req.Part]})
		default:
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer api.Close()

	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		pNumStr := r.URL.Query().Get("partNumber")
		var pNum int64
		fmt.Sscanf(pNumStr, "%d", &pNum)
		putCount.Add(1)
		if pNum == 2 && expiredOnce.CompareAndSwap(false, true) {
			_, _ = io.Copy(io.Discard, r.Body)
			return &http.Response{StatusCode: http.StatusForbidden, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
		}
		if pNum == 3 && disconnectOnce.CompareAndSwap(false, true) {
			_, _ = io.Copy(io.Discard, r.Body)
			return nil, fmt.Errorf("simulated network reset")
		}
		_, err := io.Copy(io.Discard, r.Body)
		if err != nil {
			return nil, err
		}
		etag := fmt.Sprintf(`"etag-%d"`, pNum)
		mu.Lock()
		stored[pNum] = etag
		mu.Unlock()
		h := make(http.Header)
		h.Set("ETag", etag)
		return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader("")), Header: h}, nil
	})}

	origin, _ := url.Parse(api.URL)
	f, err := os.Open(srcPath)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	plan, _ := validateServerPlan(totalBytes, partBytes, 4)
	var diag bytes.Buffer
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := transferR2PartsResumable(ctx, api.Client(), storage, origin, "tok", game, "test", upload, f, plan, func() bool { return true }, 2, 10*time.Millisecond, &diag); err != nil {
		t.Fatalf("expected resumable transfer to succeed: %v\ndiag=%s", err, diag.String())
	}
	mu.Lock()
	defer mu.Unlock()
	if len(stored) != 4 || len(acked) < 3 {
		t.Fatalf("unexpected state: stored=%v acked=%v diag=%s", stored, acked, diag.String())
	}
	if !strings.Contains(diag.String(), "Reconciled 1/4 already-uploaded") {
		t.Fatalf("expected resume skip message in diag: %s", diag.String())
	}
	if !strings.Contains(diag.String(), "100.0%") || putCount.Load() != 5 {
		t.Fatalf("expected three new parts, two retried PUTs and complete progress: %d PUTs, %s", putCount.Load(), diag.String())
	}
}

func TestResumableTransferRequiresConfirmation(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const upload = "22222222-2222-4222-8222-222222222222"
	const object = "33333333-3333-4333-8333-333333333333"
	file := filepath.Join(t.TempDir(), "game.bin")
	if err := os.WriteFile(file, []byte("abc"), 0600); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name                                    string
		grantFailure, ackStatus                 int
		ackBody                                 string
		confirmedOn, wantGrants, wantReconciles int32
		success                                 bool
	}{
		{"late grant recovery", 409, 0, "", 2, 1, 2, true},
		{"last grant recovery", 409, 0, "", 6, 5, 6, true},
		{"busy grant unconfirmed", 409, 0, "", 0, 5, 6, false},
		{"grant denied", 402, 0, "", 2, 1, 1, false},
		{"grant rate limited", 429, 0, "", 2, 1, 1, false},
		{"ack lost", 0, 503, "", 2, 1, 2, true},
		{"ack connection closed", 0, -1, "", 2, 1, 2, true},
		{"ack unconfirmed", 0, 503, "", 0, 1, 2, false},
		{"etag rejected", 0, 409, `{"status":"mismatch"}`, 2, 1, 1, false},
		{"ack denied", 0, 403, "", 2, 1, 1, false},
		{"ack rate limited", 0, 429, "", 2, 1, 1, false},
		{"wrong part", 0, 200, `{"status":"acknowledged","partNumber":2}`, 2, 1, 1, false},
		{"wrong etag", 0, 200, `{"status":"acknowledged","partNumber":1,"etag":"other"}`, 2, 1, 1, false},
		{"quoted etag", 0, 200, `{"status":"acknowledged","partNumber":1,"etag":"fixture"}`, 0, 1, 1, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var grants, acks, puts, reconciles atomic.Int32
			api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				var body struct{ Action, ETag string }
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
					t.Error(err)
					return
				}
				switch body.Action {
				case "grant":
					grants.Add(1)
					if tc.grantFailure != 0 {
						if tc.grantFailure == 429 {
							w.Header().Set("Retry-After", "17")
						}
						w.WriteHeader(tc.grantFailure)
						return
					}
					signed := fmt.Sprintf("https://%s.r2.cloudflarestorage.com/bucket/staging/%s/%s/%s/%s?partNumber=1&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%%3Bhost&X-Amz-Signature=sig",
						strings.Repeat("a", 32), object, game, upload, object)
					json.NewEncoder(w).Encode(map[string]any{"status": "issued", "url": signed, "partNumber": 1, "expectedBytes": 3})
				case "ack":
					acks.Add(1)
					if body.ETag != `"fixture"` {
						t.Errorf("expected storage ETag, got %q", body.ETag)
					}
					if tc.ackStatus == -1 {
						panic(http.ErrAbortHandler)
					}
					if tc.ackStatus == 429 {
						w.Header().Set("Retry-After", "17")
					}
					w.WriteHeader(tc.ackStatus)
					io.WriteString(w, tc.ackBody)
				case "reconcile-parts":
					pass := reconciles.Add(1)
					if pass == 1 && tc.grantFailure != 0 {
						w.WriteHeader(http.StatusServiceUnavailable)
					} else if pass == tc.confirmedOn {
						io.WriteString(w, `{"status":"ok","uploadedParts":[1]}`)
					} else {
						io.WriteString(w, `{"status":"ok","uploadedParts":[]}`)
					}
				default:
					t.Errorf("unexpected action %q", body.Action)
				}
			}))
			defer api.Close()
			storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
				puts.Add(1)
				io.Copy(io.Discard, r.Body)
				h := make(http.Header)
				h.Set("ETag", `"fixture"`)
				return &http.Response{StatusCode: http.StatusOK, Body: http.NoBody, Header: h}, nil
			})}
			f, err := os.Open(file)
			if err != nil {
				t.Fatal(err)
			}
			defer f.Close()
			origin, _ := url.Parse(api.URL)
			plan, _ := planMultipart(3)
			var diag bytes.Buffer
			err = transferR2PartsResumable(context.Background(), api.Client(), storage, origin, "tok", game, "test", upload, f, plan, func() bool { return true }, 1, time.Millisecond, &diag)
			wantPuts := int32(1)
			if tc.grantFailure != 0 {
				wantPuts = 0
			}
			verified := strings.Contains(diag.String(), "100.0%")
			resumed := strings.Contains(diag.String(), "Reconciled 1/1")
			if (tc.ackStatus == 429 || tc.grantFailure == 429) && (err == nil || !strings.Contains(err.Error(), "retry after 17 seconds")) {
				t.Fatalf("missing publisher retry delay: %v", err)
			}
			if (err == nil) != tc.success || grants.Load() != tc.wantGrants || reconciles.Load() != tc.wantReconciles ||
				acks.Load() != wantPuts || puts.Load() != wantPuts || verified != (tc.success && wantPuts == 1) || resumed != (tc.success && wantPuts == 0) {
				t.Fatalf("err=%v grants=%d acks=%d puts=%d reconciles=%d progress=%s", err, grants.Load(), acks.Load(), puts.Load(), reconciles.Load(), diag.String())
			}
		})
	}
}

func TestR2CreateOptionalPartSizeAndEstimatedMbpsFlags(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const reqID = "22222222-2222-4222-8222-222222222222"
	const uploadID = "33333333-3333-4333-8333-333333333333"
	for _, tc := range []struct {
		name string
		mbps float64
		mib  int64
	}{
		{"0.5Mbps", 0.5, 8},
		{"1Mbps", 1.0, 8},
		{"2Mbps", 2.0, 16},
		{"10Mbps", 10.0, 32},
		{"100Mbps", 100.0, 64},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var got map[string]any
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				_ = json.NewDecoder(r.Body).Decode(&got)
				json.NewEncoder(w).Encode(map[string]any{"status": "pending", "id": uploadID})
			}))
			defer srv.Close()
			args := []string{
				"upload", "create",
				"-base", srv.URL, "-allow-loopback",
				"-game", game, "-request-id", reqID,
				"-bytes", "100", "-sha256", strings.Repeat("a", 64),
				"-part-size-mib", fmt.Sprintf("%d", tc.mib),
				"-estimated-mbps", fmt.Sprintf("%.1f", tc.mbps),
			}
			err := run(args, strings.NewReader("ting_pub_"+strings.Repeat("b", 43)), io.Discard)
			if err != nil {
				t.Fatalf("create failed: %v", err)
			}
			if int64(got["partBytes"].(float64)) != tc.mib*1024*1024 {
				t.Fatalf("expected partBytes=%d, got %v", tc.mib*1024*1024, got["partBytes"])
			}
			if got["estimatedMbps"].(float64) != tc.mbps {
				t.Fatalf("expected estimatedMbps=%v, got %v", tc.mbps, got["estimatedMbps"])
			}
		})
	}
}
