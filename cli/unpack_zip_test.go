package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

type zipFixture struct {
	name, content string
	mode          os.FileMode
}

func makeZip(t *testing.T, entries []zipFixture) []byte {
	t.Helper()
	var b bytes.Buffer
	w := zip.NewWriter(&b)
	for _, e := range entries {
		h := &zip.FileHeader{Name: e.name, Method: zip.Deflate}
		if e.mode != 0 {
			h.SetMode(e.mode)
		}
		if strings.HasSuffix(e.name, "/") {
			h.Method = zip.Store
		}
		f, err := w.CreateHeader(h)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = f.Write([]byte(e.content)); err != nil {
			t.Fatal(err)
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}
func testUnpack(t *testing.T, data []byte, archiveLimit, outputLimit int64, entries int) (string, error) {
	t.Helper()
	parent := t.TempDir()
	src := filepath.Join(parent, "build.zip")
	if err := os.WriteFile(src, data, 0600); err != nil {
		t.Fatal(err)
	}
	dest := filepath.Join(parent, "output")
	_, err := unpackZip(src, dest, archiveLimit, outputLimit, entries)
	return dest, err
}
func TestUnpackZipValidAndLimits(t *testing.T) {
	data := makeZip(t, []zipFixture{{"bin/", "", 0}, {"bin/game.exe", "fixture", 0}, {"data/empty.dat", "", 0}})
	dest, err := testUnpack(t, data, int64(len(data)), 7, 10)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dest, incompleteZipMarker)); !os.IsNotExist(err) {
		t.Fatalf("successful extraction retained marker: %v", err)
	}
	got, err := os.ReadFile(filepath.Join(dest, "bin", "game.exe"))
	if err != nil || string(got) != "fixture" {
		t.Fatalf("file %q %v", got, err)
	}
	if info, err := os.Stat(filepath.Join(dest, "data", "empty.dat")); err != nil || info.Size() != 0 {
		t.Fatalf("empty file %v %v", info, err)
	}
	for _, tc := range []struct {
		archive, output int64
		entries         int
	}{{int64(len(data)) - 1, 7, 10}, {int64(len(data)), 6, 10}, {int64(len(data)), 7, 2}, {int64(len(data)), 7, 3}} {
		dest, err := testUnpack(t, data, tc.archive, tc.output, tc.entries)
		if err == nil {
			t.Fatalf("accepted limits %+v", tc)
		}
		if _, err = os.Stat(dest); !os.IsNotExist(err) {
			t.Fatalf("output created before validation: %v", err)
		}
	}
}
func TestUnpackZipRejectsUnsafeEntriesBeforeCreatingOutput(t *testing.T) {
	for _, entries := range [][]zipFixture{{{"../escape.exe", "x", 0}}, {{".TING-UNPACK-INCOMPLETE", "x", 0}}, {{".ting-unpack-incomplete/game.exe", "x", 0}}, {{"A.exe", "x", 0}, {"a.EXE", "y", 0}}, {{"bin", "x", 0}, {"bin/game.exe", "y", 0}}, {{"A/x.exe", "x", 0}, {"a/y.exe", "y", 0}}, {{"CON.txt", "x", 0}}, {{"link", "x", os.ModeSymlink | 0777}}, {{"nested//file.exe", "x", 0}}} {
		data := makeZip(t, entries)
		dest, err := testUnpack(t, data, 1<<20, 1<<20, 100)
		if err == nil {
			t.Fatalf("accepted %+v", entries)
		}
		if _, err = os.Stat(dest); !os.IsNotExist(err) {
			t.Fatalf("created destination: %v", err)
		}
	}
}
func TestUnpackZipRejectsTamperingAndExistingDestination(t *testing.T) {
	data := makeZip(t, []zipFixture{{"game.exe", "fixture", 0}})
	end := bytes.LastIndex(data, []byte{'P', 'K', 5, 6})
	if end < 0 {
		t.Fatal("missing footer")
	}
	bad := bytes.Clone(data)
	binary.LittleEndian.PutUint16(bad[end+10:], 10001)
	binary.LittleEndian.PutUint16(bad[end+8:], 10001)
	if _, _, err := preflightZip(bytes.NewReader(bad), int64(len(bad))); err == nil {
		t.Fatal("accepted oversized directory count")
	}
	bad = bytes.Clone(data)
	binary.LittleEndian.PutUint32(bad[end+12:], maxZipDirectory+1)
	if _, _, err := preflightZip(bytes.NewReader(bad), int64(len(bad))); err == nil {
		t.Fatal("accepted oversized directory")
	}
	parent := t.TempDir()
	archive := filepath.Join(parent, "x.zip")
	os.WriteFile(archive, data, 0600)
	dest := filepath.Join(parent, "output")
	os.Mkdir(dest, 0700)
	os.WriteFile(filepath.Join(dest, "keep"), []byte("unchanged"), 0600)
	if _, err := unpackZip(archive, dest, 1<<20, 1<<20, 100); err == nil {
		t.Fatal("accepted existing directory")
	}
	if got, _ := os.ReadFile(filepath.Join(dest, "keep")); string(got) != "unchanged" {
		t.Fatal("existing file changed")
	}
}
func TestUnpackZipRejectsCorruptContent(t *testing.T) {
	var b bytes.Buffer
	w := zip.NewWriter(&b)
	f, err := w.CreateHeader(&zip.FileHeader{Name: "game.exe", Method: zip.Store})
	if err != nil {
		t.Fatal(err)
	}
	f.Write([]byte("unique fixture bytes"))
	w.Close()
	data := b.Bytes()
	at := bytes.Index(data, []byte("unique fixture bytes"))
	if at < 0 {
		t.Fatal("missing content")
	}
	data[at] ^= 1
	dest, err := testUnpack(t, data, 1<<20, 1<<20, 100)
	if err == nil || !strings.Contains(err.Error(), "partial extraction") {
		t.Fatalf("expected corrupt partial error: %v", err)
	}
	if _, err = os.Stat(dest); err != nil {
		t.Fatal("partial directory should be retained for inspection")
	}
	if _, err = os.Stat(filepath.Join(dest, incompleteZipMarker)); err != nil {
		t.Fatal("partial output lacks incomplete marker")
	}
	if _, err = inspectFolder(dest, 1<<20, 100, 100); err == nil {
		t.Fatal("partial output was accepted for preparation")
	}

}
func TestZip64DirectoryPreflight(t *testing.T) {
	data := makeZip(t, []zipFixture{{"game.exe", "fixture", 0}})
	end := bytes.LastIndex(data, []byte{'P', 'K', 5, 6})
	footer := bytes.Clone(data[end:])
	count := uint64(binary.LittleEndian.Uint16(footer[10:]))
	size := uint64(binary.LittleEndian.Uint32(footer[12:]))
	offset := uint64(binary.LittleEndian.Uint32(footer[16:]))
	var z [56]byte
	binary.LittleEndian.PutUint32(z[0:], 0x06064b50)
	binary.LittleEndian.PutUint64(z[4:], 44)
	binary.LittleEndian.PutUint64(z[24:], count)
	binary.LittleEndian.PutUint64(z[32:], count)
	binary.LittleEndian.PutUint64(z[40:], size)
	binary.LittleEndian.PutUint64(z[48:], offset)
	var loc [20]byte
	binary.LittleEndian.PutUint32(loc[0:], 0x07064b50)
	binary.LittleEndian.PutUint64(loc[8:], uint64(end))
	binary.LittleEndian.PutUint32(loc[16:], 1)
	binary.LittleEndian.PutUint16(footer[8:], 0xffff)
	binary.LittleEndian.PutUint16(footer[10:], 0xffff)
	binary.LittleEndian.PutUint32(footer[12:], 0xffffffff)
	binary.LittleEndian.PutUint32(footer[16:], 0xffffffff)
	combined := append(bytes.Clone(data[:end]), z[:]...)
	combined = append(combined, loc[:]...)
	optional := append(bytes.Clone(combined), data[end:]...)
	if _, _, err := preflightZip(bytes.NewReader(optional), int64(len(optional))); err != nil {
		t.Fatal(err)
	}
	optional[len(optional)-12]++
	if _, _, err := preflightZip(bytes.NewReader(optional), int64(len(optional))); err == nil {
		t.Fatal("conflicting directory counts")
	}
	combined = append(combined, footer...)
	dest, err := testUnpack(t, combined, 1<<20, 1<<20, 100)
	if err != nil {
		t.Fatal(err)
	}
	if result, err := os.ReadFile(filepath.Join(dest, "game.exe")); err != nil || string(result) != "fixture" {
		t.Fatalf("ZIP64 extraction: %q %v", result, err)
	}
}
func TestClassicZipDirectorySizeBoundary(t *testing.T) {
	for _, size := range []int{65534, 65535, 65536} {
		var entries []zipFixture
		for i := 0; i < 1000; i++ {
			n := 15
			if i < size-65000 {
				n++
			}
			entries = append(entries, zipFixture{fmt.Sprintf("%04d", i) + strings.Repeat("x", n), "a", 0})
		}
		data := makeZip(t, entries)
		if binary.LittleEndian.Uint32(data[len(data)-10:]) != uint32(size) {
			t.Fatal("wrong test directory size")
		}
		if _, err := guardedZipReader(bytes.NewReader(data), int64(len(data)), 1000); err != nil {
			t.Fatal(size, err)
		}
	}
}
func TestUnpackZipRejectsEncryptedEntries(t *testing.T) {
	data := makeZip(t, []zipFixture{{"game.exe", "fixture", 0}})
	central := bytes.Index(data, []byte{'P', 'K', 1, 2})
	if central < 0 {
		t.Fatal("central directory missing")
	}
	binary.LittleEndian.PutUint16(data[central+8:], binary.LittleEndian.Uint16(data[central+8:])|1)
	dest, err := testUnpack(t, data, 1<<20, 1<<20, 100)
	if err == nil {
		t.Fatal("accepted encrypted entry")
	}
	if _, err = os.Stat(dest); !os.IsNotExist(err) {
		t.Fatal("created destination for encrypted entry")
	}
}
func TestZipMetadataSnapshotPinsDirectory(t *testing.T) {
	data := makeZip(t, []zipFixture{{"game.exe", "fixture", 0}})
	count, offset, err := preflightZip(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatal(err)
	}
	snapshot := &zipMetadataSnapshot{source: bytes.NewReader(data), offset: offset, suffix: bytes.Clone(data[offset:])}
	footer := bytes.LastIndex(data, []byte{'P', 'K', 5, 6})
	binary.LittleEndian.PutUint16(data[footer+8:], 10001)
	binary.LittleEndian.PutUint16(data[footer+10:], 10001)
	verified, verifiedOffset, err := preflightZip(snapshot, int64(len(data)))
	if err != nil || verified != count || verifiedOffset != offset {
		t.Fatalf("snapshot changed: %d %d %v", verified, verifiedOffset, err)
	}
	reader, err := zip.NewReader(snapshot, int64(len(data)))
	if err != nil || len(reader.File) != 1 || reader.File[0].Name != "game.exe" {
		t.Fatalf("snapshot parse: %v", err)
	}
}
func FuzzZipDirectoryValidation(f *testing.F) {
	var seed bytes.Buffer
	writer := zip.NewWriter(&seed)
	entry, err := writer.Create("game.exe")
	if err != nil {
		f.Fatal(err)
	}
	if _, err = entry.Write([]byte("synthetic")); err != nil {
		f.Fatal(err)
	}
	if err = writer.Close(); err != nil {
		f.Fatal(err)
	}
	f.Add(seed.Bytes())
	f.Add([]byte("not a zip"))
	f.Fuzz(func(t *testing.T, data []byte) {
		if len(data) > 1024*1024 {
			t.Skip()
		}
		reader := bytes.NewReader(data)
		count, offset, err := preflightZip(reader, int64(len(data)))
		if err != nil {
			return
		}
		if count < 1 || count > maxPrepareEntries || offset < 0 || offset >= int64(len(data)) {
			t.Fatal("invalid accepted directory bounds")
		}
		if _, err := guardedZipReader(reader, int64(len(data)), maxPrepareEntries); err != nil {
			return
		}
	})
}

func TestUnpackZipProgressUsesDiagnostics(t *testing.T) {
	data := makeZip(t, []zipFixture{{"game.exe", "synthetic fixture", 0}, {"empty.dat", "", 0}})
	root := t.TempDir()
	archive := filepath.Join(root, "build.zip")
	if err := os.WriteFile(archive, data, 0600); err != nil {
		t.Fatal(err)
	}
	for _, enabled := range []bool{false, true} {
		dest := filepath.Join(root, fmt.Sprintf("output-%t", enabled))
		args := []string{"unpack-zip", "-archive", archive, "-dest", dest}
		if enabled {
			args = append(args, "-progress")
		}
		var out, diagnostic bytes.Buffer
		if err := runWithDiagnostics(args, nil, &out, &diagnostic); err != nil {
			t.Fatal(err)
		}
		if strings.TrimSpace(out.String()) != `{"files":2}` {
			t.Fatalf("unexpected stdout %q", out.String())
		}
		if enabled {
			if !strings.Contains(diagnostic.String(), `Extracting "game.exe": 17 / 17 bytes (not yet verified)`) {
				t.Fatalf("unexpected progress %q", diagnostic.String())
			}
		} else if diagnostic.Len() != 0 {
			t.Fatalf("unexpected diagnostics %q", diagnostic.String())
		}
	}
	var reported bytes.Buffer
	progress := &unpackProgress{reader: io.LimitReader(zeroStream{}, 64*1024*1024+1), out: &reported, path: "large.bin", total: 64*1024*1024 + 1, next: 64 * 1024 * 1024}
	if _, err := io.Copy(io.Discard, progress); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(reported.String(), "67108864 / 67108865") || !strings.Contains(reported.String(), "67108865 / 67108865") {
		t.Fatalf("missing periodic progress %q", reported.String())
	}
}

// The helper pauses after the marker is written and a file has been opened.
type pauseExtraction struct{}

func (pauseExtraction) Write(p []byte) (int, error) {
	fmt.Fprintln(os.Stdout, "ready")
	<-time.After(time.Hour)
	return len(p), nil
}
func TestInterruptedZipHelper(t *testing.T) {
	if os.Getenv("TING_UNPACK_TEST_HELPER") != "1" {
		t.Skip("subprocess helper")
	}
	_, err := unpackZipWithProgress(os.Getenv("TING_UNPACK_TEST_ARCHIVE"), os.Getenv("TING_UNPACK_TEST_DEST"), 1<<20, 1<<20, 100, pauseExtraction{})
	if err != nil {
		t.Fatal(err)
	}
}
func TestInterruptedZipRetainsMarker(t *testing.T) {
	root := t.TempDir()
	archive := filepath.Join(root, "fixture.zip")
	destination := filepath.Join(root, "output")
	if err := os.WriteFile(archive, makeZip(t, []zipFixture{{"game.exe", "synthetic", 0}}), 0600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(os.Args[0], "-test.run=^TestInterruptedZipHelper$")
	cmd.Env = append(os.Environ(), "TING_UNPACK_TEST_HELPER=1", "TING_UNPACK_TEST_ARCHIVE="+archive, "TING_UNPACK_TEST_DEST="+destination)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err = cmd.Start(); err != nil {
		t.Fatal(err)
	}
	ready := make(chan string, 1)
	go func() { line, _ := bufio.NewReader(stdout).ReadString('\n'); ready <- line }()
	select {
	case line := <-ready:
		if strings.TrimSpace(line) != "ready" {
			cmd.Process.Kill()
			cmd.Wait()
			t.Fatalf("unexpected helper output %q", line)
		}
	case <-time.After(10 * time.Second):
		cmd.Process.Kill()
		cmd.Wait()
		t.Fatal("helper did not reach extraction")
	}
	if err = cmd.Process.Kill(); err != nil {
		t.Fatal(err)
	}
	_ = cmd.Wait()
	if _, err = os.Stat(filepath.Join(destination, incompleteZipMarker)); err != nil {
		t.Fatal("interrupted output lacks marker")
	}
	if _, err = inspectFolder(destination, 1<<20, 100, 100); err == nil {
		t.Fatal("interrupted output was accepted for preparation")
	}
}

type waitForZipDeadline struct{ ctx context.Context }

func (w waitForZipDeadline) Write(p []byte) (int, error) { <-w.ctx.Done(); return len(p), nil }

type cancelOnZipProgress struct{ cancel context.CancelFunc }

func (w cancelOnZipProgress) Write(p []byte) (int, error) { w.cancel(); return len(p), nil }
func TestUnpackZipCancellationRetainsMarker(t *testing.T) {
	root := t.TempDir()
	archive := filepath.Join(root, "fixture.zip")
	if err := os.WriteFile(archive, makeZip(t, []zipFixture{{"game.exe", "synthetic", 0}}), 0600); err != nil {
		t.Fatal(err)
	}
	early, cancelEarly := context.WithCancel(context.Background())
	cancelEarly()
	untouched := filepath.Join(root, "untouched")
	if _, err := unpackZipContext(early, archive, untouched, 1<<20, 1<<20, 100, nil); !errors.Is(err, context.Canceled) {
		t.Fatalf("early cancellation: %v", err)
	}
	if _, err := os.Stat(untouched); !os.IsNotExist(err) {
		t.Fatal("cancelled before start created output")
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	partial := filepath.Join(root, "partial")
	if _, err := unpackZipContext(ctx, archive, partial, 1<<20, 1<<20, 100, cancelOnZipProgress{cancel}); !errors.Is(err, context.Canceled) {
		t.Fatalf("interrupted extraction: %v", err)
	}
	if _, err := os.Stat(filepath.Join(partial, incompleteZipMarker)); err != nil {
		t.Fatal("cancelled output lacks marker")
	}
	if _, err := inspectFolder(partial, 1<<20, 100, 100); err == nil {
		t.Fatal("cancelled folder was accepted")
	}
	deadline, stop := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer stop()
	timed := filepath.Join(root, "timed")
	if _, err := unpackZipContext(deadline, archive, timed, 1<<20, 1<<20, 100, waitForZipDeadline{deadline}); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("deadline: %v", err)
	}
	if _, err := os.Stat(filepath.Join(timed, incompleteZipMarker)); err != nil {
		t.Fatal("timed-out output lacks marker")
	}
	for _, seconds := range []string{"0", "86401", "-1"} {
		dest := filepath.Join(root, "bad-"+seconds)
		if err := runWithDiagnostics([]string{"unpack-zip", "-archive", archive, "-dest", dest, "-max-seconds", seconds}, nil, io.Discard, io.Discard); err == nil {
			t.Fatalf("accepted deadline %s", seconds)
		}
		if _, err := os.Stat(dest); !os.IsNotExist(err) {
			t.Fatal("invalid deadline created output")
		}
	}
}

type interruptHandshake struct{}

func (interruptHandshake) Write(p []byte) (int, error) {
	fmt.Fprintln(os.Stdout, "ready")
	_, err := bufio.NewReader(os.Stdin).ReadString('\n')
	return len(p), err
}
func TestUnpackZipSignalHelper(t *testing.T) {
	if os.Getenv("TING_UNPACK_SIGNAL_HELPER") != "1" {
		t.Skip("subprocess helper")
	}
	err := runWithDiagnostics([]string{"unpack-zip", "-archive", os.Getenv("TING_UNPACK_SIGNAL_ARCHIVE"), "-dest", os.Getenv("TING_UNPACK_SIGNAL_DEST"), "-progress"}, nil, io.Discard, interruptHandshake{})
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("interrupt was not propagated: %v", err)
	}
}
func TestUnpackZipInterrupt(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("os.Process.Signal interrupt is not supported on Windows")
	}
	root := t.TempDir()
	archive := filepath.Join(root, "fixture.zip")
	dest := filepath.Join(root, "output")
	if err := os.WriteFile(archive, makeZip(t, []zipFixture{{"game.exe", "synthetic", 0}}), 0600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(os.Args[0], "-test.run=^TestUnpackZipSignalHelper$")
	cmd.Env = append(os.Environ(), "TING_UNPACK_SIGNAL_HELPER=1", "TING_UNPACK_SIGNAL_ARCHIVE="+archive, "TING_UNPACK_SIGNAL_DEST="+dest)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	stdin, err := cmd.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err = cmd.Start(); err != nil {
		t.Fatal(err)
	}
	ready := make(chan string, 1)
	go func() { line, _ := bufio.NewReader(stdout).ReadString('\n'); ready <- line }()
	select {
	case line := <-ready:
		if strings.TrimSpace(line) != "ready" {
			cmd.Process.Kill()
			cmd.Wait()
			t.Fatalf("unexpected helper output %q", line)
		}
	case <-time.After(10 * time.Second):
		cmd.Process.Kill()
		cmd.Wait()
		t.Fatal("helper did not reach extraction")
	}
	if err = cmd.Process.Signal(os.Interrupt); err != nil {
		cmd.Process.Kill()
		cmd.Wait()
		t.Fatal(err)
	}
	time.Sleep(100 * time.Millisecond)
	if _, err = io.WriteString(stdin, "continue\n"); err != nil {
		cmd.Process.Kill()
		cmd.Wait()
		t.Fatal(err)
	}
	stdin.Close()
	if err = cmd.Wait(); err != nil {
		t.Fatalf("helper failed after interrupt: %v", err)
	}
	if _, err = os.Stat(filepath.Join(dest, incompleteZipMarker)); err != nil {
		t.Fatal("interrupted extraction lacks marker")
	}
}
