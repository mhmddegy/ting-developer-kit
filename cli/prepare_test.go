package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPrepareHashAndChanges(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "bin"), 0700); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(root, "bin", "game.exe")
	if err := os.WriteFile(file, []byte("fixture"), 0600); err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := run([]string{"prepare", "-dir", root}, nil, &out); err != nil {
		t.Fatal(err)
	}
	var got preparedFolder
	if err := json.Unmarshal(out.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256([]byte("fixture"))
	if got.TotalBytes != 7 || len(got.Files) != 1 || got.Files[0].Path != "bin/game.exe" || got.Files[0].SHA256 != hex.EncodeToString(sum[:]) {
		t.Fatalf("unexpected manifest: %+v", got)
	}
	if err := os.WriteFile(file, []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	changed, err := inspectFolder(root, 100, 10, 10)
	if err != nil {
		t.Fatal(err)
	}
	if changed.Files[0].SHA256 == got.Files[0].SHA256 {
		t.Fatal("changed content did not change hash")
	}
}

func TestPreparationLimitBound(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "game.exe"), []byte("fixture"), 0600); err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := run([]string{"prepare", "-dir", root, "-max-bytes", "150000000000"}, nil, &out); err != nil {
		t.Fatalf("preparation rejected maximum bound: %v", err)
	}
	if err := run([]string{"prepare", "-dir", root, "-max-bytes", "150000000001"}, nil, io.Discard); err == nil {
		t.Fatalf("preparation accepted byte limit above maximum bound")
	}
}

func TestPrepareProgressDoesNotCorruptJSON(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "game.exe"), []byte("fixture"), 0600); err != nil {
		t.Fatal(err)
	}
	var out, diagnostic bytes.Buffer
	if err := runWithDiagnostics([]string{"prepare", "-dir", root, "-progress"}, nil, &out, &diagnostic); err != nil {
		t.Fatal(err)
	}
	var result preparedFolder
	if err := json.Unmarshal(out.Bytes(), &result); err != nil || result.TotalBytes != 7 {
		t.Fatalf("invalid JSON inventory: %v", err)
	}
	if !strings.Contains(diagnostic.String(), `Hashed "game.exe": 7 / 7 bytes`) {
		t.Fatalf("missing progress: %q", diagnostic.String())
	}
	out.Reset()
	diagnostic.Reset()
	if err := runWithDiagnostics([]string{"prepare", "-dir", root}, nil, &out, &diagnostic); err != nil || diagnostic.Len() != 0 {
		t.Fatalf("unexpected default diagnostics: %v %q", err, diagnostic.String())
	}
}

func TestPrepareUnsafeNames(t *testing.T) {
	for _, name := range []string{"../escape", "/absolute", "a\\b", "C:/file", "CON.txt", "LPT3 .txt", "CONIN$", "a.", "a ", "dir//file", "file:stream", "naïve.txt"} {
		if safeRelative(name) {
			t.Errorf("accepted %q", name)
		}
	}
	for _, name := range []string{"a.txt", "data/file name.bin", "bin/game.exe"} {
		if !safeRelative(name) {
			t.Errorf("rejected %q", name)
		}
	}
}

func TestPrepareLimitsAndLinks(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "a"), []byte("1234"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "b"), []byte("5678"), 0600); err != nil {
		t.Fatal(err)
	}
	for _, limits := range []struct {
		bytes          int64
		files, entries int
	}{{7, 3, 3}, {10, 1, 3}, {10, 3, 1}, {maxPrepareBytes + 1, 3, 3}} {
		if _, err := inspectFolder(root, limits.bytes, limits.files, limits.entries); err == nil {
			t.Errorf("accepted limits %+v", limits)
		}
	}
	link := filepath.Join(root, "link")
	if err := os.Symlink(filepath.Join(root, "a"), link); err != nil {
		t.Logf("symlink creation unavailable: %v", err)
	} else if _, err := inspectFolder(root, 100, 10, 10); err == nil {
		t.Fatal("accepted symlink")
	}
}

func TestPrepareCaseCollision(t *testing.T) {
	root := t.TempDir()
	a := filepath.Join(root, "Foo.txt")
	b := filepath.Join(root, "foo.txt")
	if err := os.WriteFile(a, []byte("a"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(b, []byte("b"), 0600); err != nil {
		t.Fatal(err)
	}
	ai, _ := os.Stat(a)
	bi, _ := os.Stat(b)
	if os.SameFile(ai, bi) {
		t.Skip("filesystem is case-insensitive")
	}
	if _, err := inspectFolder(root, 100, 10, 10); err == nil {
		t.Fatal("accepted case collision")
	}
}

func TestPrepareLimitsMatchPlatformConfig(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "contracts", "cli-limits.json"))
	if err != nil {
		t.Fatalf("failed to read canonical contracts/cli-limits.json: %v", err)
	}
	var cfg struct {
		GbBytes int64 `json:"gbBytes"`
		Uploads struct {
			MaxBuildGb          int64 `json:"maxBuildGb"`
			MaxFolderFiles      int   `json:"maxFolderFiles"`
			MaxEnvelopeBytes    int   `json:"maxEnvelopeBytes"`
			MaxDeliveryURLBytes int   `json:"maxDeliveryUrlJsonBytes"`
			MaxMultipartParts   int64 `json:"maxMultipartParts"`
			ChunkBytes          int64 `json:"browserChunkBytes"`
		} `json:"uploads"`
	}
	if err := json.Unmarshal(raw, &cfg); err != nil {
		t.Fatalf("failed to parse contracts/cli-limits.json: %v", err)
	}
	if cfg.Uploads.MaxEnvelopeBytes != maxEnvelopeBytes || cfg.Uploads.MaxDeliveryURLBytes != maxDeliveryURLBytes || cfg.Uploads.MaxMultipartParts != multipartMaxParts || cfg.Uploads.ChunkBytes != multipartPreferredPart {
		t.Fatal("publisher limits differ from cli-limits.json")
	}
	expectedMaxBytes := cfg.Uploads.MaxBuildGb * cfg.GbBytes
	if maxPrepareBytes != expectedMaxBytes {
		t.Fatalf("maxPrepareBytes=%d drifts from contracts/cli-limits.json (%d)", maxPrepareBytes, expectedMaxBytes)
	}
	if maxPrepareEntries != cfg.Uploads.MaxFolderFiles {
		t.Fatalf("maxPrepareEntries=%d drifts from contracts/cli-limits.json (%d)", maxPrepareEntries, cfg.Uploads.MaxFolderFiles)
	}
}
