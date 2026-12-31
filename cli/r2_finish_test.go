package main

import (
	"bytes"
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

func TestR2FinishWaitsForFenceAndMeasurement(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const job = "33333333-3333-4333-8333-333333333333"
	gets, completes, measures := 0, 0, 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			gets++
			state := "open"
			fences := []map[string]any{}
			if gets == 1 {
				fences = append(fences, map[string]any{"partNumber": 1, "expiresAt": "2026-12-03T12:00:00Z"})
			}
			if completes > 0 {
				state = "staged"
			}
			if measures > 0 {
				state = "measuring"
			}
			if measures > 0 && gets >= 5 {
				state = "measured"
			}
			json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": state, "totalBytes": 3, "partBytes": 8388608, "partCount": 1, "sha256": strings.Repeat("a", 64), "activeGrantFences": fences})
			return
		}
		var body map[string]any
		json.NewDecoder(r.Body).Decode(&body)
		switch body["action"] {
		case "complete":
			completes++
			if gets < 2 {
				t.Error("completed before fence cleared")
			}
			io.WriteString(w, `{"status":"staged"}`)
		case "measure":
			measures++
			w.WriteHeader(202)
			io.WriteString(w, `{"status":"queued","jobId":"`+job+`"}`)
		default:
			t.Error("unexpected action")
		}
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	var out bytes.Buffer
	if err := finishR2Upload(ctx, server.Client(), origin, "test-token", game, "test", id, time.Millisecond, &out, io.Discard); err != nil {
		t.Fatal(err)
	}
	if completes != 1 || measures != 1 || !strings.Contains(out.String(), `"status":"measured"`) {
		t.Fatalf("unexpected workflow: %d %d %s", completes, measures, out.String())
	}
}

func TestR2FinishStopsOnUnknownOrFailedState(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const job = "33333333-3333-4333-8333-333333333333"
	for _, tc := range []struct {
		state  string
		failed bool
	}{{"completion_unknown", false}, {"staged", true}} {
		t.Run(tc.state, func(t *testing.T) {
			writes := 0
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != "GET" {
					writes++
					return
				}
				var measurement any
				if tc.failed {
					measurement = map[string]any{"id": job, "state": "failed"}
				}
				json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": tc.state, "totalBytes": 3, "partBytes": 8388608, "partCount": 1, "sha256": strings.Repeat("a", 64), "activeGrantFences": []any{}, "measurementJob": measurement})
			}))
			defer server.Close()
			origin, _ := url.Parse(server.URL)
			if err := finishR2Upload(context.Background(), server.Client(), origin, "test-token", game, "test", id, time.Millisecond, io.Discard, io.Discard); err == nil || writes != 0 {
				t.Fatal("unsafe state was retried")
			}
		})
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := finishR2Upload(ctx, http.DefaultClient, &url.URL{}, "", game, "test", id, time.Millisecond, io.Discard, io.Discard); err == nil {
		t.Fatal("cancelled context accepted")
	}
}

func TestR2FinishDeadlineCancelsInFlightRequest(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { <-r.Context().Done() }))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	started := time.Now()
	err := finishR2Upload(ctx, server.Client(), origin, "test-token", "11111111-1111-4111-8111-111111111111", "test", "22222222-2222-4222-8222-222222222222", time.Millisecond, io.Discard, io.Discard)
	if err == nil || time.Since(started) > time.Second {
		t.Fatal("deadline did not cancel request")
	}
}

func TestR2FinishWaitsForQueuedMeasurement(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const job = "33333333-3333-4333-8333-333333333333"
	gets, writes := 0, 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			writes++
			return
		}
		gets++
		state := "staged"
		if gets >= 3 {
			state = "measured"
		}
		json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": state, "totalBytes": 3, "partBytes": 8388608, "partCount": 1, "sha256": strings.Repeat("a", 64), "activeGrantFences": []any{}, "measurementJob": map[string]any{"id": job, "state": "pending"}})
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := finishR2Upload(ctx, server.Client(), origin, "token", game, "test", id, time.Millisecond, io.Discard, io.Discard); err != nil || writes != 0 {
		t.Fatalf("queued measurement was re-enqueued: %v %d", err, writes)
	}
}
