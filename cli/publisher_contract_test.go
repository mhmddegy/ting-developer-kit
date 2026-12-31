package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const sampleGame = "11111111-1111-4111-8111-111111111111"
const sampleDraft = "22222222-2222-4222-8222-222222222222"
const sampleRequest = "33333333-3333-4333-8333-333333333333"

func fixtureInput() io.Reader { return strings.NewReader("ting_pub_" + strings.Repeat("a", 43) + "\n") }

func TestProductionPublishMatchesDraftCreate(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "Game.exe"), fixturePE(), 0600); err != nil {
		t.Fatal(err)
	}
	var first []byte
	var creates int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		if r.URL.Path == "/api/v1/publisher/drafts" {
			creates++
			if first == nil {
				first = raw
			} else if !bytes.Equal(first, raw) {
				t.Error("draft and publish payloads differ")
			}
			var d draftCreate
			if json.Unmarshal(raw, &d) != nil || d.ReleaseName != "نشر 🚀" || d.ReleaseNotes != "行一\n行二" || d.Platform != "windows-x64" || len(d.Inventory.Files) != 1 {
				t.Error("metadata or inventory missing")
			}
			fmt.Fprintf(w, `{"id":"%s","status":"open"}`, sampleDraft)
			return
		}
		var action struct{ Action string }
		if json.Unmarshal(raw, &action) != nil {
			t.Error("bad body")
			return
		}
		switch action.Action {
		case "attach":
			fmt.Fprintf(w, `{"status":"attached","promotionId":"%s"}`, sampleGame)
		case "seal":
			fmt.Fprintf(w, `{"status":"sealed","snapshotId":"%s","sha256":"%s"}`, sampleGame, strings.Repeat("a", 64))
		case "publish":
			fmt.Fprintf(w, `{"status":"published","releaseId":"%s"}`, sampleRequest)
		default:
			t.Error("unexpected action")
		}
	}))
	defer srv.Close()
	flags := []string{"-base", srv.URL, "-allow-loopback", "-game", sampleGame, "-request-id", sampleRequest, "-dir", root, "-executable", "Game.exe", "-release-name", " نشر 🚀 ", "-release-notes", "行一\r\n行二"}
	for _, cmd := range [][]string{{"draft", "create"}, {"publish"}} {
		var out, errout bytes.Buffer
		if code := runCLI(append(cmd, flags...), fixtureInput(), &out, &errout); code != 0 {
			t.Fatalf("exit %d %s", code, errout.String())
		}
		var result map[string]any
		if json.Unmarshal(out.Bytes(), &result) != nil || result["platform"] != "windows-x64" || result["channel"] != "test" {
			t.Fatal(out.String())
		}
		if cmd[0] == "publish" && (result["draftId"] != sampleDraft || result["game"] != sampleGame || result["releaseId"] != sampleRequest) {
			t.Fatal(out.String())
		}
	}
	if creates != 2 {
		t.Fatal("missing draft request")
	}
}

func TestStatusPreservesMetadataAndRejectsIgnoredFlags(t *testing.T) {
	called := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called++
		fmt.Fprintf(w, `{"id":"%s","channel":"test","state":"open","platform":"macos-arm64","releaseName":"新版本","releaseNotes":"إصدار","files":[]}`, sampleDraft)
	}))
	defer server.Close()
	flags := []string{"-base", server.URL, "-allow-loopback", "-game", sampleGame, "-draft", sampleDraft}
	for _, op := range []string{"status", "seal", "cancel", "publish", "attach"} {
		for _, bad := range []string{"-platform", "-working-directory", "-release-name", "-dir"} {
			args := append([]string{"draft", op}, flags...)
			if err := run(append(args, bad, "windows-x64"), fixtureInput(), io.Discard); err == nil {
				t.Errorf("accepted %s for %s", bad, op)
			}
		}
	}
	var out bytes.Buffer
	if err := run(append([]string{"draft", "status"}, flags...), fixtureInput(), &out); err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if called != 1 || json.Unmarshal(out.Bytes(), &got) != nil || got["platform"] != "macos-arm64" || got["releaseName"] != "新版本" || got["releaseNotes"] != "إصدار" {
		t.Fatal(called, out.String())
	}
}

func TestReleaseMetadataMatchesWebUTF16(t *testing.T) {
	for n, normalize := range map[int]func(string) (string, error){120: normalizeCLIReleaseName, 2000: normalizeCLIReleaseNotes} {
		if got, err := normalize("\ufeff\u3000\u0085更新\n\ufeff"); err != nil || got != "\u0085更新" {
			t.Fatalf("API trim mismatch %q %v", got, err)
		}
		exact := strings.Repeat("🚀", n/2)
		if v, err := normalize(exact); err != nil || v != exact {
			t.Fatal("exact boundary rejected", n)
		}
		if _, err := normalize(exact + "a"); err == nil {
			t.Fatal("accepted overlong field", n)
		}
	}
}

func TestManifestBudgetMatchesWebFixture(t *testing.T) {
	// Reproduce the draft manifest envelope budget for short and long paths.
	if deliveryURLBytes+2 != 115 || deliveryURLBytes+2 > maxDeliveryURLBytes {
		t.Fatal("delivery URL budget drift")
	}
	budget, longBudget := manifestHeaderBytes, manifestHeaderBytes
	for i := 0; i < 10000; i++ {
		path := fmt.Sprintf("asset%04d.dat", i)
		longPath := fmt.Sprintf("d/%s/p-%05d.bin", strings.Repeat("a", 210), i)
		if i == 0 {
			path = "Game.exe"
			longPath = path
		}
		budget = addManifestFile(budget, path, 0)
		longBudget = addManifestFile(longBudget, longPath, 0)
		// 7,098 long entries need 4,193,972 bytes. One more needs 4,194,564.
		if !manifestFits(budget) || manifestFits(longBudget) != (i < 7098) {
			t.Fatal("boundary mismatch", i+1)
		}
	}
	if 4*((budget+2)/3)+envelopeMetadataBytes != 3095036 {
		t.Fatal("10,000-file inventory wire budget drift")
	}
	if addManifestFile(4096, "A&B", 9) != addManifestFile(4096, "A-B", 9) {
		t.Fatal("HTML escaping changed wire budget")
	}
}

func TestPacingReservesHeadroomAndHonorsCancellation(t *testing.T) {
	pace := new(pacedTransport)
	now := time.Now()
	for i := 0; i < publisherBurst; i++ {
		if pace.reserve(now) != 0 {
			t.Fatal("early limit")
		}
	}
	if pace.reserve(now) != requestWindow {
		t.Fatal("missing throttle")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if pace.wait(ctx) == nil {
		t.Fatal("wait ignored deadline")
	}
	if pace.reserve(now.Add(requestWindow)) != 0 {
		t.Fatal("expired slot still blocked")
	}
}

func TestAdvisoryMessagesNeverEchoArbitraryText(t *testing.T) {
	for _, s := range []string{"private diagnostic", "example 中文", "Bearer value", "https://example.invalid/?signature=example"} {
		raw, _ := json.Marshal(map[string]string{"message": s})
		if extractPublisherErrorMessage(bytes.NewReader(raw)) != "" {
			t.Fatal("forwarded arbitrary server message")
		}
	}
}

func TestBlockedStdinRespectsDeadline(t *testing.T) {
	r, w := io.Pipe()
	defer r.Close()
	defer w.Close()
	origin, _ := publisherOrigin("https://example.invalid", false)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	if _, _, err := publisherClientContext(ctx, r, origin); err == nil || !strings.Contains(err.Error(), "timed out") {
		t.Fatal(err)
	}
}

func BenchmarkPrepareFolder(b *testing.B) {
	root := b.TempDir()
	block := bytes.Repeat([]byte("TingQA01"), 1<<20)
	for i := 0; i < 16; i++ {
		if err := os.WriteFile(filepath.Join(root, fmt.Sprintf("asset-%02d.dat", i)), block, 0600); err != nil {
			b.Fatal(err)
		}
	}
	size := int64(len(block) * 16)
	b.SetBytes(size)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := inspectFolder(root, size, 16, 16); err != nil {
			b.Fatal(err)
		}
	}
}

func TestMacPublishingPaused(t *testing.T) {
	for _, platform := range []string{"macos-arm64", "macos-x64"} {
		_, err := normalizeTargetPlatform(platform)
		if err == nil {
			t.Fatal("Mac release accepted")
		}
		seen := map[string]bool{}
		for i := range cliLocales {
			var out bytes.Buffer
			cliLanguage(i).diagnose(err, "publish", "", &out)
			if !bytes.Contains(out.Bytes(), []byte("PLATFORM_COMING_SOON")) || !bytes.Contains(out.Bytes(), []byte("macOS")) {
				t.Fatal(out.String())
			}
			seen[out.String()] = true
		}
		if len(seen) != len(cliLocales) {
			t.Fatal(seen)
		}
	}
}
