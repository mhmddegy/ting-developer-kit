package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"
)

// Opt-in Linux fixture: sparse synthetic bytes exercise >4 GiB arithmetic without
// requiring a real game build. It does not test upload, extraction, or storage.
func TestLargeSparsePreparation(t *testing.T) {
	if os.Getenv("TING_RUN_LARGE_PREPARE") != "1" {
		t.Skip("set TING_RUN_LARGE_PREPARE=1 in an isolated Linux test environment")
	}
	if runtime.GOOS != "linux" {
		t.Skip("the sparse fixture and memory measurement require Linux")
	}
	const size int64 = 5*1024*1024*1024 + 123
	root := t.TempDir()
	file := filepath.Join(root, "game.exe")
	f, err := os.OpenFile(file, os.O_CREATE|os.O_RDWR|os.O_EXCL, 0600)
	if err != nil {
		t.Fatal(err)
	}
	if err = f.Truncate(size); err != nil {
		f.Close()
		t.Fatal(err)
	}
	if _, err = f.WriteAt([]byte("Ting synthetic"), 0); err != nil {
		f.Close()
		t.Fatal(err)
	}
	if _, err = f.WriteAt([]byte("end"), size-3); err != nil {
		f.Close()
		t.Fatal(err)
	}
	if err = f.Close(); err != nil {
		t.Fatal(err)
	}
	started := time.Now()
	got, err := inspectFolder(root, size, 1, 1)
	if err != nil {
		t.Fatal(err)
	}
	elapsed := time.Since(started)
	if got.TotalBytes != size || len(got.Files) != 1 || got.Files[0].Size != size {
		t.Fatalf("wrong large inventory: %+v", got)
	}
	if _, err = inspectFolder(root, size-1, 1, 1); err == nil || !strings.Contains(err.Error(), "byte limit") {
		t.Fatalf("large-file limit not enforced: %v", err)
	}
	output, err := exec.Command("sha256sum", file).Output()
	if err != nil {
		t.Fatal(err)
	}
	digest := strings.Fields(string(output))
	if len(digest) < 1 || got.Files[0].SHA256 != digest[0] {
		t.Fatal("large-file hash differs from sha256sum")
	}
	status, err := os.ReadFile("/proc/self/status")
	if err != nil {
		t.Fatal(err)
	}
	var peakKiB int64
	for _, line := range strings.Split(string(status), "\n") {
		if strings.HasPrefix(line, "VmHWM:") {
			parts := strings.Fields(line)
			if len(parts) >= 2 {
				peakKiB, err = strconv.ParseInt(parts[1], 10, 64)
				if err != nil {
					t.Fatal(err)
				}
			}
		}
	}
	if peakKiB <= 0 || peakKiB > 256*1024 {
		t.Fatalf("unexpected peak resident memory: %d KiB", peakKiB)
	}
	t.Logf("synthetic sparse bytes=%d prepare_elapsed=%s peak_rss_kib=%d sha256=%s", size, elapsed, peakKiB, got.Files[0].SHA256)
}
