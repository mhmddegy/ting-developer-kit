package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestR2UploadControl(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	hash := strings.Repeat("a", 64)
	token := "ting_pub_" + strings.Repeat("b", 43)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			t.Error("wrong token")
		}
		if r.URL.Path == "/api/v1/publisher/uploads" {
			var body map[string]any
			if json.NewDecoder(r.Body).Decode(&body) != nil || body["requestId"] != request || body["sha256"] != hash || body["bytes"] != float64(10) {
				t.Error("bad create payload")
			}
			io.WriteString(w, `{"status":"pending","id":"`+id+`"}`)
			return
		}
		if r.URL.Path != "/api/v1/publisher/uploads/"+id {
			t.Error("bad path")
			return
		}
		if r.Method == "GET" {
			if r.URL.Query().Get("game") != game || r.URL.Query().Get("channel") != "test" {
				t.Error("bad scope")
			}
			io.WriteString(w, `{"id":"`+id+`","game":"`+game+`","channel":"test","state":"open","totalBytes":10,"partBytes":8388608,"partCount":1,"sha256":"`+hash+`","activeGrantFences":[{"partNumber":1,"expiresAt":"2026-12-03T12:00:00Z"}],"measurementJob":null}`)
			return
		}
		var body map[string]string
		if json.NewDecoder(r.Body).Decode(&body) != nil || body["game"] != game || body["channel"] != "test" {
			t.Error("bad action")
		}
		if body["action"] == "measure" {
			w.WriteHeader(202)
			io.WriteString(w, `{"status":"queued","jobId":"`+request+`","jobState":"pending"}`)
		} else {
			io.WriteString(w, `{"status":"open"}`)
		}
	}))
	defer server.Close()
	for _, action := range []string{"create", "status", "start", "complete", "reconcile", "measure", "cancel"} {
		t.Run(action, func(t *testing.T) {
			args := []string{"upload", action, "-base", server.URL, "-allow-loopback", "-game", game}
			if action == "create" {
				args = append(args, "-request-id", request, "-bytes", "10", "-sha256", hash)
			} else {
				args = append(args, "-upload", id)
			}
			var out bytes.Buffer
			if err := run(args, strings.NewReader(token), &out); err != nil {
				t.Fatal(err)
			}
			if !json.Valid(out.Bytes()) || strings.Contains(out.String(), token) {
				t.Fatal("invalid or sensitive output")
			}
			if action == "measure" && !strings.Contains(out.String(), `"jobState":"pending"`) {
				t.Fatal("missing job state")
			}
		})
	}
}

func TestR2UploadCreateFromFile(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const request = "33333333-3333-4333-8333-333333333333"
	requests := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests++
		var body map[string]any
		if json.NewDecoder(r.Body).Decode(&body) != nil || body["bytes"] != float64(3) || body["sha256"] != "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" || body["requestId"] != request {
			t.Error("incorrect file inventory")
		}
		io.WriteString(w, `{"status":"pending","id":"`+id+`"}`)
	}))
	defer server.Close()
	file := filepath.Join(t.TempDir(), "fixture.bin")
	if err := os.WriteFile(file, []byte("abc"), 0600); err != nil {
		t.Fatal(err)
	}
	args := []string{"upload", "create", "-base", server.URL, "-allow-loopback", "-game", game, "-request-id", request, "-file", file}
	token := "ting_pub_" + strings.Repeat("b", 43)
	var out bytes.Buffer
	if err := run(args, strings.NewReader(token), &out); err != nil {
		t.Fatal(err)
	}
	if !json.Valid(out.Bytes()) || requests != 1 {
		t.Fatal("reservation not created")
	}
	if err := run(append(args, "-bytes", "3"), strings.NewReader(token), io.Discard); err == nil || requests != 1 {
		t.Fatal("mixed file and supplied metadata accepted")
	}
	if err := os.WriteFile(file, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := run(args, strings.NewReader(token), io.Discard); err == nil || requests != 1 {
		t.Fatal("empty file reserved")
	}
}

func TestR2UploadRejectsInconsistentStatus(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `{"id":"`+id+`","game":"`+game+`","channel":"test","state":"open","totalBytes":10,"partBytes":1,"partCount":1,"sha256":"`+strings.Repeat("a", 64)+`"}`)
	}))
	defer server.Close()
	err := run([]string{"upload", "status", "-base", server.URL, "-allow-loopback", "-game", game, "-upload", id}, strings.NewReader("ting_pub_"+strings.Repeat("b", 43)), io.Discard)
	if err == nil {
		t.Fatal("accepted inconsistent multipart plan")
	}
}

func TestR2UploadRejectsInvalidGrantLimit(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	for _, limit := range []int{0, 3, 257} {
		t.Run(fmt.Sprint(limit), func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				json.NewEncoder(w).Encode(map[string]any{"id": id, "game": game, "channel": "test", "state": "open", "totalBytes": 3, "partBytes": 8388608, "partCount": 1, "sha256": strings.Repeat("a", 64), "maxActiveGrants": limit, "activeGrantFences": []int{}})
			}))
			defer server.Close()
			err := run([]string{"upload", "status", "-base", server.URL, "-allow-loopback", "-game", game, "-upload", id}, strings.NewReader("ting_pub_"+strings.Repeat("b", 43)), io.Discard)
			if err == nil {
				t.Fatal("invalid grant limit accepted")
			}
		})
	}
}
