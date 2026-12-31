package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

// This adapter is compiled only into the test binary. The production client
// never rewrites signed storage URLs or permits loopback storage destinations.
func TestLocalR2Transfer(t *testing.T) {
	if os.Getenv("TING_TEST_LOCAL_R2_TRANSFER") != "1" {
		t.Skip("local integration is opt-in")
	}
	game, id, file := os.Getenv("TING_TEST_GAME"), os.Getenv("TING_TEST_UPLOAD"), os.Getenv("TING_TEST_FILE")
	if !uploadID.MatchString(game) || !uploadID.MatchString(id) || file == "" {
		t.Fatal("invalid fixture configuration")
	}
	line, err := bufio.NewReader(io.LimitReader(os.Stdin, 128)).ReadString('\n')
	if err != nil {
		t.Fatal("missing fixture token")
	}
	token := strings.TrimSpace(line)
	if !publisherTokenPattern.MatchString(token) {
		t.Fatal("invalid fixture token")
	}
	origin, _ := url.Parse("http://127.0.0.1:3133")
	api, _, err := publisherClient(strings.NewReader(token), origin)
	if err != nil {
		t.Fatal(err)
	}
	defer api.CloseIdleConnections()
	transport := &http.Transport{Proxy: nil}
	defer transport.CloseIdleConnections()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Hostname() != strings.Repeat("a", 32)+".r2.cloudflarestorage.com" || !strings.HasPrefix(r.URL.Path, "/ting-http-9de2e7ed40a24a0d9f30c625149c97ef/staging/") || r.Header.Get("Authorization") != "" {
			t.Fatal("unexpected fixture storage destination")
		}
		clone := r.Clone(r.Context())
		u := *r.URL
		u.Scheme = "http"
		u.Host = "127.0.0.1:4566"
		clone.URL = &u
		clone.Host = u.Host
		return transport.RoundTrip(clone)
	}), CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	if err := uploadR2PartWithStorage(api, storage, origin, token, game, "test", id, file, 0, io.Discard, io.Discard); err != nil {
		t.Fatal(err)
	}
}

func TestLocalR2Publish(t *testing.T) {
	if os.Getenv("TING_TEST_LOCAL_R2_PUBLISH") != "1" {
		t.Skip("local integration is opt-in")
	}
	game, request, dir := os.Getenv("TING_TEST_GAME"), os.Getenv("TING_TEST_REQUEST"), os.Getenv("TING_TEST_DIR")
	if !uploadID.MatchString(game) || !uploadID.MatchString(request) || dir == "" {
		t.Fatal("invalid fixture configuration")
	}
	line, err := bufio.NewReader(io.LimitReader(os.Stdin, 128)).ReadString('\n')
	if err != nil {
		t.Fatal("missing fixture token")
	}
	token := strings.TrimSpace(line)
	if !publisherTokenPattern.MatchString(token) {
		t.Fatal("invalid fixture token")
	}
	transport := &http.Transport{Proxy: nil}
	defer transport.CloseIdleConnections()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Hostname() != strings.Repeat("a", 32)+".r2.cloudflarestorage.com" || !strings.HasPrefix(r.URL.Path, "/ting-http-9de2e7ed40a24a0d9f30c625149c97ef/staging/") || r.Header.Get("Authorization") != "" {
			t.Fatal("unexpected fixture storage destination")
		}
		clone := r.Clone(r.Context())
		u := *r.URL
		u.Scheme = "http"
		u.Host = "127.0.0.1:4566"
		clone.URL = &u
		clone.Host = u.Host
		return transport.RoundTrip(clone)
	}), CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	var output bytes.Buffer
	args := []string{"-base", "http://127.0.0.1:3133", "-allow-loopback", "-game", game, "-channel", "stable", "-request-id", request, "-dir", dir, "-executable", "game.exe", "-max-seconds", "35"}
	if err := runR2PublishWithStorage(args, strings.NewReader(token+"\n"), &output, io.Discard, storage, 250*time.Millisecond); err != nil {
		t.Fatal(err)
	}
	var result struct {
		Status    string `json:"status"`
		ReleaseID string `json:"releaseId"`
	}
	if json.Unmarshal(output.Bytes(), &result) != nil || result.Status != "published" || !uploadID.MatchString(result.ReleaseID) {
		t.Fatal("invalid publication result")
	}
}

func TestLocalR2Stage(t *testing.T) {
	if os.Getenv("TING_TEST_LOCAL_R2_STAGE") != "1" {
		t.Skip("local integration is opt-in")
	}
	game, request, file := os.Getenv("TING_TEST_GAME"), os.Getenv("TING_TEST_REQUEST"), os.Getenv("TING_TEST_FILE")
	if !uploadID.MatchString(game) || !uploadID.MatchString(request) || file == "" {
		t.Fatal("invalid fixture configuration")
	}
	line, err := bufio.NewReader(io.LimitReader(os.Stdin, 128)).ReadString('\n')
	if err != nil {
		t.Fatal("missing fixture token")
	}
	token := strings.TrimSpace(line)
	if !publisherTokenPattern.MatchString(token) {
		t.Fatal("invalid fixture token")
	}
	origin, _ := url.Parse("http://127.0.0.1:3133")
	api, _, err := publisherClient(strings.NewReader(token), origin)
	if err != nil {
		t.Fatal(err)
	}
	defer api.CloseIdleConnections()
	transport := &http.Transport{Proxy: nil}
	defer transport.CloseIdleConnections()
	storage := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Hostname() != strings.Repeat("a", 32)+".r2.cloudflarestorage.com" || !strings.HasPrefix(r.URL.Path, "/ting-http-9de2e7ed40a24a0d9f30c625149c97ef/staging/") || r.Header.Get("Authorization") != "" {
			t.Fatal("unexpected fixture storage destination")
		}
		clone := r.Clone(r.Context())
		u := *r.URL
		u.Scheme = "http"
		u.Host = "127.0.0.1:4566"
		clone.URL = &u
		clone.Host = u.Host
		return transport.RoundTrip(clone)
	}), CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	if err := stageR2Upload(ctx, api, storage, origin, token, game, "test", request, file, 250*time.Millisecond, io.Discard, io.Discard); err != nil {
		t.Fatal(err)
	}
}
