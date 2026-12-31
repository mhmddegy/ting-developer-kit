package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestPublisherRateLimitRetriesSafeOperations(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if calls == 1 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(429)
			return
		}
		io.WriteString(w, `{"status":"open"}`)
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	var result map[string]any
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := publisherRequestContext(ctx, server.Client(), origin, "token", http.MethodGet, "/api/v1/publisher/drafts", nil, nil, &result); err != nil || calls != 2 || result["status"] != "open" {
		t.Fatalf("safe retry failed: %v %d", err, calls)
	}
}

func TestPublisherRateLimitDoesNotReplayGrant(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Retry-After", "3")
		w.WriteHeader(429)
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	var result map[string]any
	err := publisherRequestContext(context.Background(), server.Client(), origin, "secret", http.MethodPost, "/api/v1/publisher/uploads/11111111-1111-4111-8111-111111111111", nil, map[string]any{"action": "grant", "part": 1}, &result)
	if err == nil || calls != 1 || !strings.Contains(err.Error(), "3 seconds") || strings.Contains(err.Error(), "secret") {
		t.Fatal("grant was replayed or error exposed sensitive data")
	}
}

func TestPublisherRateLimitWaitIsCancellable(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Retry-After", "60")
		w.WriteHeader(429)
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	var result map[string]any
	started := time.Now()
	err := publisherRequestContext(ctx, server.Client(), origin, "token", http.MethodGet, "/api/v1/publisher/drafts", nil, nil, &result)
	if err == nil || calls != 1 || time.Since(started) > time.Second {
		t.Fatal("rate-limit wait ignored deadline")
	}
}

func TestPublisherRateLimitClassification(t *testing.T) {
	makeJSON := func(x any) []byte { b, _ := json.Marshal(x); return b }
	id := "11111111-1111-4111-8111-111111111111"
	if !canRetryPublisherRateLimit("POST", "/api/v1/publisher/uploads", makeJSON(map[string]string{"requestId": id})) || !canRetryPublisherRateLimit("POST", "/api/v1/publisher/drafts/"+id, makeJSON(map[string]string{"action": "publish"})) {
		t.Fatal("idempotent operation not recognized")
	}
	for _, action := range []string{"start", "grant", "complete", "measure"} {
		if canRetryPublisherRateLimit("POST", "/api/v1/publisher/uploads/"+id, makeJSON(map[string]string{"action": action})) {
			t.Fatalf("unsafe action classified retryable: %s", action)
		}
	}
}

func TestPublisherRateLimitPreservesIdempotentCreate(t *testing.T) {
	const request = "11111111-1111-4111-8111-111111111111"
	calls := 0
	var bodies []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		data, _ := io.ReadAll(r.Body)
		bodies = append(bodies, string(data))
		if calls == 1 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(429)
			return
		}
		io.WriteString(w, `{"status":"pending","id":"`+request+`"}`)
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	var result map[string]any
	if err := publisherRequestContext(ctx, server.Client(), origin, "token", http.MethodPost, "/api/v1/publisher/uploads", nil, map[string]any{"requestId": request, "bytes": 3}, &result); err != nil || calls != 2 || bodies[0] != bodies[1] {
		t.Fatal("idempotent create was not repeated identically")
	}
}
