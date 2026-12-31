package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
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

func TestPreparedUploadValidatesBeforeReservation(t *testing.T) {
	path := filepath.Join(t.TempDir(), "game.bin")
	if err := os.WriteFile(path, []byte("new"), 0600); err != nil {
		t.Fatal(err)
	}
	stale := sha256.Sum256([]byte("old"))
	expected := preparedFile{Path: "game.bin", Size: 3, SHA256: hex.EncodeToString(stale[:])}
	origin, _ := url.Parse("https://example.invalid")
	client := &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		t.Fatal("attempted reservation for modified source")
		return nil, nil
	})}
	err := stagePreparedUpload(context.Background(), client, client, origin, "token", "game", "test", "request", path, expected, time.Millisecond, io.Discard, io.Discard)
	if err == nil || !strings.Contains(err.Error(), "source file changed") {
		t.Fatalf("expected inventory mismatch, got %v", err)
	}
}

func TestVerifiedUploadSourceDetectsReplacement(t *testing.T) {
	path := filepath.Join(t.TempDir(), "source")
	if err := os.WriteFile(path, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	src, err := openUploadSource(context.Background(), path, 3, io.Discard)
	if err != nil {
		t.Fatal(err)
	}
	defer src.file.Close()
	if err := os.WriteFile(path, []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	if src.unchanged() {
		t.Fatal("source change missed")
	}
	if _, err := src.digest(context.Background(), nil); err == nil {
		t.Fatal("final verification accepted changed source")
	}
}

func TestTransferDeadlineCancelsStatus(t *testing.T) {
	const id = "11111111-1111-4111-8111-111111111111"
	for _, args := range [][]string{
		{"upload", "part", "-upload", id, "-file", "sample", "-part", "1"},
		{"upload", "transfer", "-upload", id, "-file", "sample"},
		{"promotion", "copy-all", "-promotion", id},
	} {
		t.Run(args[1], func(t *testing.T) {
			t.Parallel()
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != http.MethodGet {
					t.Error("unexpected mutation")
				}
				select {
				case <-r.Context().Done():
				case <-time.After(5 * time.Second):
					t.Error("deadline did not cancel request")
				}
			}))
			defer srv.Close()
			args = append(args, "-base", srv.URL, "-allow-loopback", "-game", id, "-max-seconds", "1")
			err := run(args, strings.NewReader("ting_pub_"+strings.Repeat("a", 43)), io.Discard)
			if err == nil || !strings.Contains(err.Error(), "timed out") {
				t.Fatalf("expected timeout, got %v", err)
			}
		})
	}
}
