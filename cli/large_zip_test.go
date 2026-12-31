package main

import (
	"archive/zip"
	"crypto/sha256"
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

type zeroStream struct{}

func (zeroStream) Read(p []byte) (int, error) { clear(p); return len(p), nil }

// Opt-in: writes over 4 GiB of synthetic extracted data to an isolated test directory.
func TestLargeZip64Extraction(t *testing.T) {
	if os.Getenv("TING_RUN_LARGE_ZIP") != "1" {
		t.Skip("set TING_RUN_LARGE_ZIP=1 to write a synthetic 4 GiB output")
	}
	const size int64 = (1 << 32) + 1
	root := t.TempDir()
	archive := filepath.Join(root, "synthetic.zip")
	output := filepath.Join(root, "extracted")
	f, err := os.Create(archive)
	if err != nil {
		t.Fatal(err)
	}
	writer := zip.NewWriter(f)
	entry, err := writer.CreateHeader(&zip.FileHeader{Name: "game.exe", Method: zip.Deflate})
	if err != nil {
		t.Fatal(err)
	}
	expected := sha256.New()
	created := time.Now()
	n, err := io.CopyBuffer(io.MultiWriter(entry, expected), io.LimitReader(zeroStream{}, size), make([]byte, 1024*1024))
	if err != nil || n != size {
		t.Fatalf("create %d: %v", n, err)
	}
	if err = writer.Close(); err != nil {
		t.Fatal(err)
	}
	if err = f.Close(); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(archive)
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("generated ZIP: %d bytes; expanded: %d bytes; elapsed: %s", info.Size(), size, time.Since(created))
	inspect, err := zip.OpenReader(archive)
	if err != nil {
		t.Fatal(err)
	}
	if len(inspect.File) != 1 || inspect.File[0].UncompressedSize64 != uint64(size) || inspect.File[0].UncompressedSize != ^uint32(0) {
		inspect.Close()
		t.Fatal("archive did not contain a ZIP64-sized entry")
	}
	if err = inspect.Close(); err != nil {
		t.Fatal(err)
	}

	rejected := filepath.Join(root, "over-limit")
	if _, err = unpackZip(archive, rejected, 64*1024*1024, size-1, 10); err == nil {
		t.Fatal("accepted extracted-byte limit below ZIP64 entry size")
	}
	if _, err = os.Stat(rejected); !os.IsNotExist(err) {
		t.Fatalf("created destination for rejected archive: %v", err)
	}
	started := time.Now()
	if count, err := unpackZip(archive, output, 64*1024*1024, size, 10); err != nil || count != 1 {
		t.Fatalf("extract %d: %v", count, err)
	}
	t.Logf("extracted ZIP64 entry in %s", time.Since(started))
	extracted, err := os.Open(filepath.Join(output, "game.exe"))
	if err != nil {
		t.Fatal(err)
	}
	actual := sha256.New()
	n, err = io.CopyBuffer(actual, extracted, make([]byte, 1024*1024))
	if err != nil || n != size {
		extracted.Close()
		t.Fatalf("verify %d: %v", n, err)
	}
	if err = extracted.Close(); err != nil {
		t.Fatal(err)
	}
	t.Logf("verified SHA-256: %x", actual.Sum(nil))
	if string(actual.Sum(nil)) != string(expected.Sum(nil)) {
		t.Fatal("extracted SHA-256 differs from source stream")
	}
}
