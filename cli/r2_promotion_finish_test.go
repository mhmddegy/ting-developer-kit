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

func TestR2PromotionFinishWorkflow(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const source = "33333333-3333-4333-8333-333333333333"
	const job = "44444444-4444-4444-8444-444444444444"
	state, sourceState := "pending", "measured"
	parts := []int{}
	var actions []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			if state == "measuring" {
				state = "measured"
			}
			json.NewEncoder(w).Encode(map[string]any{"id": id, "state": state, "sourceId": source, "sourceState": sourceState, "totalBytes": 3, "sha256": strings.Repeat("a", 64), "partBytes": 8388608, "partCount": 1, "readyParts": parts})
			return
		}
		var body map[string]any
		json.NewDecoder(r.Body).Decode(&body)
		action, _ := body["action"].(string)
		actions = append(actions, action)
		switch action {
		case "start":
			state = "copying"
			io.WriteString(w, `{"status":"copying"}`)
		case "copy":
			if body["part"] != float64(1) {
				t.Error("wrong part")
			}
			parts = append(parts, 1)
			io.WriteString(w, `{"status":"ready"}`)
		case "complete":
			state = "copied"
			io.WriteString(w, `{"status":"copied"}`)
		case "measure":
			state = "measuring"
			w.WriteHeader(202)
			io.WriteString(w, `{"status":"queued","jobId":"`+job+`"}`)
		case "finalize":
			sourceState = "cleaned"
			io.WriteString(w, `{"status":"cleaned"}`)
		default:
			t.Error("unexpected action")
		}
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	var out bytes.Buffer
	if err := finishR2Promotion(ctx, server.Client(), origin, "token", game, "test", id, time.Millisecond, &out, io.Discard); err != nil {
		t.Fatal(err)
	}
	if strings.Join(actions, ",") != "start,copy,complete,measure,finalize" || !strings.Contains(out.String(), `"status":"ready"`) {
		t.Fatalf("unexpected sequence: %v %s", actions, out.String())
	}
}

func TestR2PromotionFinishStopsOnUncertainState(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const source = "33333333-3333-4333-8333-333333333333"
	writes := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			writes++
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"id": id, "state": "completion_unknown", "sourceId": source, "sourceState": "measured", "totalBytes": 3, "sha256": strings.Repeat("a", 64), "partBytes": 8388608, "partCount": 1, "readyParts": []int{1}})
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	if err := finishR2Promotion(context.Background(), server.Client(), origin, "token", game, "test", id, time.Millisecond, io.Discard, io.Discard); err == nil || writes != 0 {
		t.Fatal("uncertain promotion retried")
	}
}

func TestR2PromotionFinishDoesNotWaitAfterLastReadyPart(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const source = "33333333-3333-4333-8333-333333333333"
	state, sourceState := "copying", "measured"
	parts := []int{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			json.NewEncoder(w).Encode(map[string]any{"id": id, "state": state, "sourceId": source, "sourceState": sourceState, "totalBytes": 3, "sha256": strings.Repeat("a", 64), "partBytes": 8388608, "partCount": 1, "readyParts": parts})
			return
		}
		var body struct {
			Action string `json:"action"`
		}
		json.NewDecoder(r.Body).Decode(&body)
		switch body.Action {
		case "copy":
			parts = append(parts, 1)
			io.WriteString(w, `{"status":"ready"}`)
		case "complete":
			state = "measured"
			io.WriteString(w, `{"status":"copied"}`)
		case "finalize":
			sourceState = "cleaned"
			io.WriteString(w, `{"status":"cleaned"}`)
		default:
			t.Error("unexpected action")
		}
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := finishR2Promotion(ctx, server.Client(), origin, "token", game, "test", id, 10*time.Second, io.Discard, io.Discard); err != nil {
		t.Fatalf("final ready part unnecessarily waited: %v", err)
	}
}

func TestR2PromotionFinishWaitsForQueuedMeasurement(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const source = "33333333-3333-4333-8333-333333333333"
	const job = "44444444-4444-4444-8444-444444444444"
	gets, writes := 0, 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			writes++
			return
		}
		gets++
		state, sourceState := "copied", "measured"
		if gets >= 3 {
			state, sourceState = "measured", "cleaned"
		}
		json.NewEncoder(w).Encode(map[string]any{"id": id, "state": state, "sourceId": source, "sourceState": sourceState, "totalBytes": 3, "sha256": strings.Repeat("a", 64), "partBytes": 8388608, "partCount": 1, "readyParts": []int{1}, "measurementJob": map[string]any{"id": job, "state": "pending"}})
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := finishR2Promotion(ctx, server.Client(), origin, "token", game, "test", id, time.Millisecond, io.Discard, io.Discard); err != nil || writes != 0 {
		t.Fatalf("queued measurement was re-enqueued: %v %d", err, writes)
	}
}
