package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestR2PromotionCommands(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	const source = "33333333-3333-4333-8333-333333333333"
	const req = "44444444-4444-4444-8444-444444444444"
	token := "ting_pub_" + strings.Repeat("a", 43)
	var copied []float64
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			t.Error("missing credential")
		}
		if r.URL.Path == "/api/v1/publisher/promotions" {
			var x map[string]any
			json.NewDecoder(r.Body).Decode(&x)
			if x["requestId"] != req || x["sourceId"] != source {
				t.Error("invalid create")
			}
			io.WriteString(w, `{"status":"pending","id":"`+id+`"}`)
			return
		}
		if r.URL.Path != "/api/v1/publisher/promotions/"+id {
			t.Error("invalid path")
			return
		}
		if r.Method == "GET" {
			if r.URL.Query().Get("game") != game || r.URL.Query().Get("channel") != "test" {
				t.Error("invalid scope")
			}
			io.WriteString(w, `{"id":"`+id+`","state":"copying","sourceId":"`+source+`","sourceState":"measured","totalBytes":8388609,"sha256":"`+strings.Repeat("a", 64)+`","partBytes":8388608,"partCount":2,"readyParts":[1],"measurementJob":null}`)
			return
		}
		var x map[string]any
		json.NewDecoder(r.Body).Decode(&x)
		if x["game"] != game || x["channel"] != "test" {
			t.Error("invalid action scope")
		}
		switch x["action"] {
		case "copy":
			copied = append(copied, x["part"].(float64))
			io.WriteString(w, `{"status":"ready"}`)
		case "measure":
			w.WriteHeader(202)
			io.WriteString(w, `{"status":"queued","jobId":"`+req+`","jobState":"pending"}`)
		case "finalize":
			io.WriteString(w, `{"status":"cleaned"}`)
		default:
			io.WriteString(w, `{"status":"copying"}`)
		}
	}))
	defer server.Close()
	for _, action := range []string{"create", "status", "start", "copy", "copy-all", "complete", "reconcile", "measure", "finalize", "cancel"} {
		t.Run(action, func(t *testing.T) {
			args := []string{"promotion", action, "-base", server.URL, "-allow-loopback", "-game", game}
			if action == "create" {
				args = append(args, "-source", source, "-request-id", req)
			} else {
				args = append(args, "-promotion", id)
			}
			if action == "copy" {
				args = append(args, "-part", "1")
			}
			var out bytes.Buffer
			if err := run(args, strings.NewReader(token), &out); err != nil {
				t.Fatal(err)
			}
			if !json.Valid(out.Bytes()) || strings.Contains(out.String(), token) {
				t.Fatal("invalid output")
			}
		})
	}
	if len(copied) != 2 || copied[0] != 1 || copied[1] != 2 {
		t.Fatalf("copy-all failed to resume from ready prefix: %v", copied)
	}
}

func TestR2PromotionRejectsInvalidReadyParts(t *testing.T) {
	const game = "11111111-1111-4111-8111-111111111111"
	const id = "22222222-2222-4222-8222-222222222222"
	called := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			called = true
		}
		io.WriteString(w, `{"id":"`+id+`","state":"copying","sourceId":"`+game+`","sourceState":"measured","totalBytes":8388609,"sha256":"`+strings.Repeat("a", 64)+`","partBytes":8388608,"partCount":2,"readyParts":[2]}`)
	}))
	defer server.Close()
	err := run([]string{"promotion", "copy-all", "-base", server.URL, "-allow-loopback", "-game", game, "-promotion", id}, strings.NewReader("ting_pub_"+strings.Repeat("a", 43)), io.Discard)
	if err == nil || called {
		t.Fatal("invalid ready list accepted")
	}
}
