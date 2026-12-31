package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestR2StageWorkflow(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	const object = "44444444-4444-4444-8444-444444444444"
	const job = "55555555-5555-4555-8555-555555555555"
	const hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
	state := "pending"
	fence := false
	var actions []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/publisher/uploads" {
			var x map[string]any
			json.NewDecoder(r.Body).Decode(&x)
			if x["requestId"] != request || x["bytes"] != float64(3) || x["sha256"] != hash {
				t.Error("invalid reservation")
			}
			io.WriteString(w, `{"status":"pending","id":"`+id+`"}`)
			return
		}
		if r.Method == "GET" {
			fences := []map[string]any{}
			if fence {
				fences = append(fences, map[string]any{"partNumber": 1, "expiresAt": "2026-12-03T12:00:00Z"})
				fence = false
			}
			if state == "measuring" {
				state = "measured"
			}
			json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": state, "totalBytes": 3, "partBytes": 8388608, "partCount": 1, "sha256": hash, "activeGrantFences": fences})
			return
		}
		var x map[string]any
		json.NewDecoder(r.Body).Decode(&x)
		action, _ := x["action"].(string)
		actions = append(actions, action)
		switch action {
		case "start":
			state = "open"
			io.WriteString(w, `{"status":"open"}`)
		case "grant":
			signed := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/bucket/staging/" + object + "/" + game + "/" + id + "/" + object + "?partNumber=1&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=secret"
			json.NewEncoder(w).Encode(map[string]any{"status": "issued", "url": signed, "partNumber": 1, "expectedBytes": 3})
		case "reconcile-parts":
			json.NewEncoder(w).Encode(map[string]any{"status": "ok", "uploadedParts": []int64{}, "activeGrantFences": []any{}})
		case "ack":
			fence = false
			json.NewEncoder(w).Encode(map[string]any{"status": "acknowledged", "partNumber": x["part"]})
		case "complete":
			state = "staged"
			io.WriteString(w, `{"status":"staged"}`)
		case "measure":
			state = "measuring"
			w.WriteHeader(202)
			io.WriteString(w, `{"status":"queued","jobId":"`+job+`"}`)
		default:
			t.Error("unexpected action")
		}
	}))
	defer server.Close()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		data, _ := io.ReadAll(r.Body)
		if string(data) != "abc" || r.Header.Get("Authorization") != "" {
			t.Error("bad storage transfer")
		}
		fence = true
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
	})}
	file := filepath.Join(t.TempDir(), "file.bin")
	if err := os.WriteFile(file, []byte("abc"), 0600); err != nil {
		t.Fatal(err)
	}
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	var out, diagnostic bytes.Buffer
	if err := stageR2Upload(ctx, server.Client(), storage, origin, "token", game, "test", request, file, time.Millisecond, &out, &diagnostic); err != nil {
		t.Fatal(err)
	}
	if strings.Join(actions, ",") != "start,reconcile-parts,grant,ack,complete,measure" || !strings.Contains(out.String(), `"status":"measured"`) || !strings.Contains(diagnostic.String(), id) {
		t.Fatalf("unexpected stage: %v %s", actions, out.String())
	}
}

func TestR2StageStopsOnAmbiguousState(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	const hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
	mutations := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/publisher/uploads" {
			io.WriteString(w, `{"status":"completion_unknown","id":"`+id+`"}`)
			return
		}
		if r.Method != "GET" {
			mutations++
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": "completion_unknown", "totalBytes": 3, "partBytes": 8388608, "partCount": 1, "sha256": hash, "activeGrantFences": []int{}})
	}))
	defer server.Close()
	file := filepath.Join(t.TempDir(), "file.bin")
	os.WriteFile(file, []byte("abc"), 0600)
	origin, _ := url.Parse(server.URL)
	if err := stageR2Upload(context.Background(), server.Client(), server.Client(), origin, "token", game, "test", request, file, time.Millisecond, io.Discard, io.Discard); err == nil || mutations != 0 {
		t.Fatal("ambiguous upload retried")
	}
}

func TestR2StageWaitsForGrantCapacity(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const object = "33333333-3333-4333-8333-333333333333"
	plan, _ := planMultipart(5 * multipartPreferredPart)
	gets, grants := 0, 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			gets++
			fences := []map[string]any{}
			if gets == 1 {
				for n := 1; n <= 4; n++ {
					fences = append(fences, map[string]any{"partNumber": n, "expiresAt": "2026-12-03T12:00:00Z"})
				}
			}
			json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": "open", "totalBytes": plan.TotalBytes, "partBytes": plan.PartBytes, "partCount": plan.PartCount, "sha256": strings.Repeat("a", 64), "activeGrantFences": fences})
			return
		}
		grants++
		if gets < 2 {
			t.Error("grant issued before capacity available")
		}
		signed := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/bucket/staging/" + object + "/" + game + "/" + id + "/" + object + "?partNumber=5&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=secret"
		json.NewEncoder(w).Encode(map[string]any{"status": "issued", "url": signed, "partNumber": 5, "expectedBytes": multipartPreferredPart})
	}))
	defer server.Close()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		io.Copy(io.Discard, r.Body)
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
	})}
	f, err := os.CreateTemp(t.TempDir(), "source")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := f.Truncate(plan.TotalBytes); err != nil {
		t.Fatal(err)
	}
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := transferR2PartsWithFenceWait(ctx, server.Client(), storage, origin, "token", game, "test", id, f, plan, 5, 5, func() bool { return true }, io.Discard, time.Millisecond); err != nil {
		t.Fatal(err)
	}
	if gets != 2 || grants != 1 {
		t.Fatalf("unexpected requests: %d %d", gets, grants)
	}
}

func TestR2StageUsesServerGrantCapacity(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const object = "33333333-3333-4333-8333-333333333333"
	plan, _ := planMultipart(5 * multipartPreferredPart)
	gets, grants := 0, 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			gets++
			fences := []map[string]any{}
			for n := 1; n <= 4; n++ {
				fences = append(fences, map[string]any{"partNumber": n, "expiresAt": "2026-12-03T12:00:00Z"})
			}
			json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": "open", "totalBytes": plan.TotalBytes, "partBytes": plan.PartBytes, "partCount": plan.PartCount, "sha256": strings.Repeat("a", 64), "maxActiveGrants": 8, "activeGrantFences": fences})
			return
		}
		grants++
		signed := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/bucket/staging/" + object + "/" + game + "/" + id + "/" + object + "?partNumber=5&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=secret"
		json.NewEncoder(w).Encode(map[string]any{"status": "issued", "url": signed, "partNumber": 5, "expectedBytes": multipartPreferredPart})
	}))
	defer server.Close()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		io.Copy(io.Discard, r.Body)
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
	})}
	f, err := os.CreateTemp(t.TempDir(), "source")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := f.Truncate(plan.TotalBytes); err != nil {
		t.Fatal(err)
	}
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := transferR2PartsWithFenceWait(ctx, server.Client(), storage, origin, "token", game, "test", id, f, plan, 5, 5, func() bool { return true }, io.Discard, time.Millisecond); err != nil {
		t.Fatal(err)
	}
	if gets != 1 || grants != 1 {
		t.Fatalf("server capacity ignored: %d %d", gets, grants)
	}
}
