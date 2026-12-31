package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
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

func TestR2PublishReusesContentAndPublishes(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	const promotion = "44444444-4444-4444-8444-444444444444"
	const release = "55555555-5555-4555-8555-555555555555"
	var actions []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/publisher/drafts" {
			var x struct {
				RequestID string         `json:"requestId"`
				Inventory draftInventory `json:"inventory"`
			}
			if json.NewDecoder(r.Body).Decode(&x) != nil || x.RequestID != request || x.Inventory.Executable != "game.exe" || len(x.Inventory.Files) != 2 {
				t.Error("invalid draft inventory")
			}
			io.WriteString(w, `{"status":"open","id":"`+draft+`"}`)
			return
		}
		if r.URL.Path != "/api/v1/publisher/drafts/"+draft {
			t.Error("unexpected upload for reusable file")
			return
		}
		var x map[string]any
		json.NewDecoder(r.Body).Decode(&x)
		action, _ := x["action"].(string)
		actions = append(actions, action)
		switch action {
		case "attach":
			if x["path"] == "empty.txt" {
				io.WriteString(w, `{"status":"empty"}`)
			} else {
				io.WriteString(w, `{"status":"attached","promotionId":"`+promotion+`"}`)
			}
		case "seal":
			io.WriteString(w, `{"status":"sealed","snapshotId":"`+promotion+`","sha256":"`+strings.Repeat("a", 64)+`"}`)
		case "publish":
			io.WriteString(w, `{"status":"published","releaseId":"`+release+`"}`)
		default:
			t.Error("unexpected action")
		}
	}))
	defer server.Close()
	root := t.TempDir()
	os.WriteFile(filepath.Join(root, "game.exe"), fixturePE(), 0600)
	os.WriteFile(filepath.Join(root, "empty.txt"), nil, 0600)
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	var out bytes.Buffer
	if err := publishR2Folder(ctx, server.Client(), server.Client(), origin, "token", game, "test", request, root, "game.exe", ".", time.Millisecond, &out, io.Discard); err != nil {
		t.Fatal(err)
	}
	if strings.Join(actions, ",") != "attach,attach,seal,publish" || !strings.Contains(out.String(), release) {
		t.Fatalf("unexpected workflow %v %s", actions, out.String())
	}
}

func TestR2PublishStopsWhenSourceChanges(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	root := t.TempDir()
	file := filepath.Join(root, "game.exe")
	os.WriteFile(file, fixturePE(), 0600)
	uploads := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/publisher/drafts" {
			os.WriteFile(file, []byte("xyz"), 0600)
			io.WriteString(w, `{"status":"open","id":"`+draft+`"}`)
			return
		}
		if r.URL.Path == "/api/v1/publisher/drafts/"+draft {
			io.WriteString(w, `{"status":"missing"}`)
			return
		}
		uploads++
	}))
	defer server.Close()
	origin, _ := url.Parse(server.URL)
	if err := publishR2Folder(context.Background(), server.Client(), server.Client(), origin, "token", game, "test", request, root, "game.exe", ".", time.Millisecond, io.Discard, io.Discard); err == nil || uploads != 0 {
		t.Fatal("changed source reached upload")
	}
}

func TestPublishRequestIDsAreStableAndScoped(t *testing.T) {
	a := publishRequestID("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "test", "upload", "abc")
	b := publishRequestID("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "test", "promotion", "abc")
	if !uploadID.MatchString(a) || !uploadID.MatchString(b) || a == b || a != publishRequestID("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "test", "upload", "abc") {
		t.Fatal("invalid operation IDs")
	}
}

func TestR2PublishStagesMissingContent(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	const upload = "44444444-4444-4444-8444-444444444444"
	const promotion = "55555555-5555-4555-8555-555555555555"
	const release = "66666666-6666-4666-8666-666666666666"
	exe := fixturePE()
	hash := fmt.Sprintf("%x", sha256.Sum256(exe))
	uploadState, promotionState, sourceState := "pending", "pending", "measured"
	ready := []int{}
	attached := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		if r.Method == "POST" {
			json.NewDecoder(r.Body).Decode(&body)
		}
		switch r.URL.Path {
		case "/api/v1/publisher/drafts":
			io.WriteString(w, `{"status":"open","id":"`+draft+`"}`)
		case "/api/v1/publisher/drafts/" + draft:
			switch body["action"] {
			case "attach":
				if attached {
					io.WriteString(w, `{"status":"attached","promotionId":"`+promotion+`"}`)
				} else {
					io.WriteString(w, `{"status":"missing"}`)
				}
			case "seal":
				io.WriteString(w, `{"status":"sealed","snapshotId":"`+promotion+`","sha256":"`+strings.Repeat("a", 64)+`"}`)
			case "publish":
				io.WriteString(w, `{"status":"published","releaseId":"`+release+`"}`)
			}
		case "/api/v1/publisher/uploads":
			io.WriteString(w, `{"status":"pending","id":"`+upload+`"}`)
		case "/api/v1/publisher/uploads/" + upload:
			if r.Method == "GET" {
				if uploadState == "measuring" {
					uploadState = "measured"
				}
				json.NewEncoder(w).Encode(map[string]any{"id": upload, "game": game, "channel": "test", "state": uploadState, "totalBytes": len(exe), "partBytes": 8388608, "partCount": 1, "sha256": hash, "activeGrantFences": []int{}})
				return
			}
			switch body["action"] {
			case "reconcile-parts":
				io.WriteString(w, `{"status":"ok","uploadedParts":[]}`)
			case "ack":
				io.WriteString(w, `{"status":"acknowledged","partNumber":1}`)
			case "start":
				uploadState = "open"
				io.WriteString(w, `{"status":"open"}`)
			case "grant":
				signed := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/bucket/staging/" + promotion + "/" + game + "/" + upload + "/" + promotion + "?partNumber=1&uploadId=id&X-Amz-Date=date&X-Amz-Expires=300&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=secret"
				json.NewEncoder(w).Encode(map[string]any{"status": "issued", "url": signed, "partNumber": 1, "expectedBytes": len(exe)})
			case "complete":
				uploadState = "staged"
				io.WriteString(w, `{"status":"staged"}`)
			case "measure":
				uploadState = "measuring"
				w.WriteHeader(202)
				io.WriteString(w, `{"status":"queued","jobId":"`+release+`"}`)
			}
		case "/api/v1/publisher/promotions":
			io.WriteString(w, `{"status":"pending","id":"`+promotion+`"}`)
		case "/api/v1/publisher/promotions/" + promotion:
			if r.Method == "GET" {
				if promotionState == "measuring" {
					promotionState = "measured"
				}
				json.NewEncoder(w).Encode(map[string]any{"id": promotion, "state": promotionState, "sourceId": upload, "sourceState": sourceState, "totalBytes": len(exe), "sha256": hash, "partBytes": 8388608, "partCount": 1, "readyParts": ready})
				return
			}
			switch body["action"] {
			case "start":
				promotionState = "copying"
				io.WriteString(w, `{"status":"copying"}`)
			case "copy":
				ready = append(ready, 1)
				io.WriteString(w, `{"status":"ready"}`)
			case "complete":
				promotionState = "copied"
				io.WriteString(w, `{"status":"copied"}`)
			case "measure":
				promotionState = "measuring"
				w.WriteHeader(202)
				io.WriteString(w, `{"status":"queued","jobId":"`+release+`"}`)
			case "finalize":
				sourceState = "cleaned"
				attached = true
				io.WriteString(w, `{"status":"cleaned"}`)
			}
		default:
			t.Error("unexpected endpoint")
		}
	}))
	defer server.Close()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		data, _ := io.ReadAll(r.Body)
		if !bytes.Equal(data, exe) || r.Header.Get("Authorization") != "" {
			t.Error("invalid storage request")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
	})}
	root := t.TempDir()
	os.WriteFile(filepath.Join(root, "game.exe"), exe, 0600)
	origin, _ := url.Parse(server.URL)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	var out bytes.Buffer
	if err := publishR2Folder(ctx, server.Client(), storage, origin, "token", game, "test", request, root, "game.exe", ".", time.Millisecond, &out, io.Discard); err != nil {
		t.Fatal(err)
	}
	if !attached || !strings.Contains(out.String(), release) {
		t.Fatal("publication did not finish")
	}
}
