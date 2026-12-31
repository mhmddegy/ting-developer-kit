package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestR2DraftActions(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	const requestID = "33333333-3333-4333-8333-333333333333"
	token := "ting_pub_" + strings.Repeat("a", 43)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			t.Error("incorrect authorization")
		}
		if r.URL.Path == "/api/v1/publisher/drafts" {
			var body struct {
				Game, Channel, RequestID string
				Inventory                struct {
					Executable string
					Files      []struct{ Path string }
				}
			}
			if r.Method != "POST" || json.NewDecoder(r.Body).Decode(&body) != nil || body.Game != game || body.Channel != "test" || body.RequestID != requestID || body.Inventory.Executable != "game.exe" || len(body.Inventory.Files) != 1 {
				t.Error("invalid create request")
			}
			io.WriteString(w, `{"status":"open","id":"`+draft+`"}`)
			return
		}
		if r.URL.Path != "/api/v1/publisher/drafts/"+draft {
			t.Error("unexpected path")
			http.Error(w, "bad", 400)
			return
		}
		if r.Method == "GET" {
			if r.URL.Query().Get("game") != game || r.URL.Query().Get("channel") != "test" {
				t.Error("invalid status scope")
			}
			io.WriteString(w, `{"id":"`+draft+`","channel":"test","platform":"linux-x64","state":"open","totalBytes":1,"files":[{"path":"game.exe","size":1,"attached":false}],"releaseId":null}`)
			return
		}
		var body map[string]string
		if json.NewDecoder(r.Body).Decode(&body) != nil || body["game"] != game || body["channel"] != "test" {
			t.Error("invalid action request")
		}
		switch body["action"] {
		case "attach":
			if body["path"] != "game.exe" {
				t.Error("invalid path")
			}
			io.WriteString(w, `{"status":"missing"}`)
		case "seal":
			io.WriteString(w, `{"status":"sealed","snapshotId":"`+requestID+`","sha256":"`+strings.Repeat("a", 64)+`"}`)
		case "publish":
			io.WriteString(w, `{"status":"published","releaseId":"`+requestID+`"}`)
		case "cancel":
			w.WriteHeader(http.StatusNoContent)
		default:
			t.Error("unknown action")
		}
	}))
	defer server.Close()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "game.exe"), fixturePE(), 0600); err != nil {
		t.Fatal(err)
	}
	common := []string{"-base", server.URL, "-allow-loopback", "-game", game}
	for _, action := range []string{"create", "status", "attach", "seal", "publish", "cancel"} {
		t.Run(action, func(t *testing.T) {
			args := append([]string{"draft", action}, common...)
			if action == "create" {
				args = append(args, "-request-id", requestID, "-dir", dir, "-executable", "game.exe")
			} else {
				args = append(args, "-draft", draft)
			}
			if action == "attach" {
				args = append(args, "-path", "game.exe")
			}
			var output bytes.Buffer
			if err := run(args, strings.NewReader(token+"\n"), &output); err != nil {
				t.Fatal(err)
			}
			if !json.Valid(output.Bytes()) || strings.Contains(output.String(), token) {
				t.Fatalf("invalid or sensitive output: %s", output.String())
			}
		})
	}
}

func TestR2DraftRejectsUnsafeInputsAndRedirect(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	token := "ting_pub_" + strings.Repeat("a", 43)
	if _, err := publisherOrigin("http://example.com", true); err == nil {
		t.Fatal("accepted non-loopback HTTP")
	}
	if _, err := publisherOrigin("https://user@example.com", false); err == nil {
		t.Fatal("accepted URL credentials")
	}
	if err := run([]string{"draft", "attach", "-game", game, "-draft", draft, "-path", "../outside"}, strings.NewReader(token), io.Discard); err == nil {
		t.Fatal("accepted unsafe path")
	}
	var redirected bool
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { redirected = true }))
	defer target.Close()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, target.URL, http.StatusFound) }))
	defer server.Close()
	err := run([]string{"draft", "status", "-base", server.URL, "-allow-loopback", "-game", game, "-draft", draft}, strings.NewReader(token), io.Discard)
	if err == nil || redirected || strings.Contains(err.Error(), token) {
		t.Fatal("redirect followed or token exposed")
	}
}

func TestR2DraftMultiOSPlatformAndNonExeExecutable(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	const requestID = "33333333-3333-4333-8333-333333333333"
	token := "ting_pub_" + strings.Repeat("b", 43)

	var seenPlatform, seenExecutable string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Platform  string `json:"platform"`
			Inventory struct {
				Executable string `json:"executable"`
			} `json:"inventory"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, `{"error":"bad json"}`, http.StatusBadRequest)
			return
		}
		seenPlatform = body.Platform
		seenExecutable = body.Inventory.Executable
		io.WriteString(w, `{"status":"open","id":"`+draft+`"}`)
	}))
	defer server.Close()

	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "bin"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "bin", "mygame"), []byte("#!/bin/sh\n"), 0700); err != nil {
		t.Fatal(err)
	}

	// Non-.exe on linux-x64 succeeds and sends "platform":"linux-x64"
	var out bytes.Buffer
	err := run([]string{
		"draft", "create",
		"-base", server.URL, "-allow-loopback",
		"-game", game, "-channel", "test",
		"--platform", "linux-x64",
		"-request-id", requestID, "-dir", dir, "-executable", "bin/mygame",
	}, strings.NewReader(token+"\n"), &out)
	if err != nil {
		t.Fatalf("linux-x64 non-exe draft failed: %v", err)
	}
	if seenPlatform != "linux-x64" || seenExecutable != "bin/mygame" {
		t.Fatalf("unexpected platform=%q executable=%q", seenPlatform, seenExecutable)
	}

	// Non-.exe on default windows-x64 must fail
	err = run([]string{
		"draft", "create",
		"-base", server.URL, "-allow-loopback",
		"-game", game, "-channel", "test",
		"-request-id", requestID, "-dir", dir, "-executable", "bin/mygame",
	}, strings.NewReader(token+"\n"), io.Discard)
	if err == nil {
		t.Fatal("expected non-.exe on windows-x64 to be rejected")
	}

	// Path traversal on linux-x64 must still be rejected
	err = run([]string{
		"draft", "create",
		"-base", server.URL, "-allow-loopback",
		"-game", game, "-channel", "test",
		"--platform", "linux-x64",
		"-request-id", requestID, "-dir", dir, "-executable", "../escape",
	}, strings.NewReader(token+"\n"), io.Discard)
	if err == nil {
		t.Fatal("expected path traversal on linux-x64 to be rejected")
	}

	// Invalid platform must be rejected
	err = run([]string{
		"draft", "create",
		"-base", server.URL, "-allow-loopback",
		"-game", game, "-channel", "test",
		"--platform", "amiga-68k",
		"-request-id", requestID, "-dir", dir, "-executable", "bin/mygame",
	}, strings.NewReader(token+"\n"), io.Discard)
	if err == nil {
		t.Fatal("expected invalid platform to be rejected")
	}
}

func TestPublisherRequestDisplaysJsonErrorFor400_402_409(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const draft = "22222222-2222-4222-8222-222222222222"
	token := "ting_pub_" + strings.Repeat("c", 43)

	cases := []struct {
		name   string
		status int
		body   string
		want   string
	}{
		{"402 paused", http.StatusPaymentRequired, `{"error":"Workspace subscription is paused"}`, "HTTP 402: Workspace subscription is paused"},
		{"409 quota", http.StatusConflict, `{"error":"Storage quota exceeded for workspace"}`, "HTTP 409: Storage quota exceeded for workspace"},
		{"400 invalid", http.StatusBadRequest, `{"error":"Invalid target platform"}`, "HTTP 400: Invalid target platform"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(tc.status)
				io.WriteString(w, tc.body)
			}))
			defer server.Close()

			err := run([]string{
				"draft", "status",
				"-base", server.URL, "-allow-loopback",
				"-game", game, "-draft", draft,
			}, strings.NewReader(token+"\n"), io.Discard)
			if err == nil {
				t.Fatalf("expected error for HTTP %d", tc.status)
			}
			if !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("got error %q, want substring %q", err.Error(), tc.want)
			}
		})
	}
}
