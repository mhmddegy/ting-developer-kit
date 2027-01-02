package shared

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestLockSurvivesContentionButNotProcessExit(t *testing.T) {
	if path := os.Getenv("TING_TEST_LOCK_PATH"); path != "" {
		f, err := Lock(path)
		check(t, err)
		defer f.Close()
		os.Exit(0) // deliberately skip Close
	}
	path := filepath.Join(t.TempDir(), "lock")
	first, err := Lock(path)
	check(t, err)
	if second, err := Lock(path); err == nil {
		second.Close()
		t.Fatal("simultaneous acquisition")
	}
	check(t, first.Close())
	cmd := exec.Command(os.Args[0], "-test.run=^TestLockSurvivesContentionButNotProcessExit$")
	cmd.Env = append(os.Environ(), "TING_TEST_LOCK_PATH="+path)
	check(t, cmd.Start())
	select {
	case <-Reap(cmd):
		if !cmd.ProcessState.Success() {
			t.Fatal("fixture process failed")
		}
	case <-time.After(10 * time.Second):
		_ = cmd.Process.Kill()
		t.Fatal("child was not reaped")
	}
	final, err := Lock(path)
	check(t, err)
	check(t, final.Close())
}

func TestRecoverActivationBoundaries(t *testing.T) {
	for _, phase := range []string{"staging", "renamed-old", "renamed-stage", "renamed-inventory", "invalid-receipt"} {
		t.Run(phase, func(t *testing.T) {
			work := t.TempDir()
			target := filepath.Join(work, "game")
			backup := filepath.Join(work, "backup")
			stage := filepath.Join(work, "stage")
			pending := filepath.Join(work, "managed.pending")
			managed := filepath.Join(work, "managed.json")
			marker := filepath.Join(work, "activating")
			check(t, os.Mkdir(target, 0755))
			check(t, os.Mkdir(stage, 0755))
			check(t, os.WriteFile(filepath.Join(target, "save"), []byte("original"), 0644))
			check(t, os.WriteFile(filepath.Join(stage, "save"), []byte("copy"), 0644))
			check(t, os.WriteFile(managed, []byte("old"), 0644))
			check(t, os.WriteFile(pending, []byte("next"), 0644))
			wantInventory, wantSave := "old", "original"
			if phase != "staging" {
				check(t, os.Rename(target, backup))
				digest := sha256.Sum256([]byte("next"))
				if phase == "invalid-receipt" {
					digest[0] ^= 1
				}
				check(t, os.WriteFile(marker, digest[:], 0600))
				if phase != "renamed-old" {
					check(t, os.Rename(stage, target))
					wantInventory, wantSave = "next", "copy"
					if phase == "renamed-inventory" {
						check(t, os.Rename(pending, managed))
					}
				}
			}
			if phase == "invalid-receipt" {
				if Recover(target, work) == nil {
					t.Fatal("invalid receipt accepted")
				}
				_, err := os.Stat(backup)
				check(t, err)
				return
			}
			check(t, Recover(target, work))
			check(t, Recover(target, work))
			for path, want := range map[string]string{managed: wantInventory, filepath.Join(target, "save"): wantSave} {
				got, err := os.ReadFile(path)
				check(t, err)
				if string(got) != want {
					t.Fatalf("%s: got %q, want %q", path, got, want)
				}
			}
			for _, p := range []string{stage, backup, pending, marker} {
				if _, err := os.Stat(p); !os.IsNotExist(err) {
					t.Fatal("retained", p)
				}
			}
		})
	}
}

func TestApplyDedupUnchangedAndSameSizeRepair(t *testing.T) {
	work := t.TempDir()
	target := filepath.Join(work, "game")
	digest := sha256.Sum256([]byte("abc"))
	file := GameFile{Path: "game", Sha256: hex.EncodeToString(digest[:]), Size: 3}
	other := file
	other.Path = "data/blob"
	count := 0
	download := func(ctx context.Context, f GameFile, dest, partials string, report func(string, int64)) error {
		count++
		report(f.Path, 3)
		return os.WriteFile(dest, []byte("abc"), 0644)
	}
	apply := func(exists bool) {
		prune := func(string, map[string]string, map[string]struct{}) error { return nil }
		check(t, Apply(context.Background(), target, work, file.Path, []GameFile{file, other}, 6, exists, map[string]string{file.Path: file.Path, other.Path: other.Path}, nil, download, prune))
	}
	apply(false)
	if count != 1 {
		t.Fatalf("duplicate requests: %d", count)
	}
	save := filepath.Join(target, "save")
	check(t, os.WriteFile(save, []byte("progress"), 0644))
	before, err := os.Stat(save)
	check(t, err)
	apply(true)
	after, err := os.Stat(save)
	check(t, err)
	if count != 1 || !os.SameFile(before, after) {
		t.Fatal("unchanged game restaged")
	}
	check(t, os.WriteFile(filepath.Join(target, "game"), []byte("bad"), 0755))
	blob, err := os.ReadFile(filepath.Join(target, "data", "blob"))
	check(t, err)
	if string(blob) != "abc" {
		t.Fatal("duplicate file is linked to original")
	}
	apply(true)
	game, err := os.ReadFile(filepath.Join(target, "game"))
	check(t, err)
	if count != 1 {
		t.Fatal("known-good duplicate downloaded again")
	}
	if string(game) != "abc" {
		t.Fatal("same-size corruption not repaired")
	}
}

func TestSnapshotDetectsSaveTimeChangeOnlyOnUnmanagedPaths(t *testing.T) {
	root := t.TempDir()
	managed := map[string]string{"game": "Game", "slot": "Slot"}
	game := filepath.Join(root, "Game")
	// The spelling differs from the inventory. A player owns this file.
	save := filepath.Join(root, "slot")
	check(t, os.WriteFile(game, []byte("game"), 0755))
	check(t, os.WriteFile(save, []byte("save"), 0600))
	before, err := snapshotTree(t.Context(), root, managed)
	check(t, err)
	date := time.Date(2025, 2, 3, 4, 5, 6, 0, time.UTC)
	check(t, os.Chtimes(game, time.Time{}, date))
	check(t, ensureTreeUnchanged(t.Context(), root, before, managed))
	check(t, os.Chtimes(save, time.Time{}, date))
	if err := ensureTreeUnchanged(t.Context(), root, before, managed); err == nil {
		t.Fatal("would overwrite a save timestamp changed during installation")
	}
}

func TestTransferDeadlines(t *testing.T) {
	if Client(0).Timeout != 0 || transferTransport.ResponseHeaderTimeout <= 0 || transferTransport.TLSHandshakeTimeout <= 0 {
		t.Fatal("unexpected transfer timeouts")
	}
}

func BenchmarkUnchanged256MiB(b *testing.B) {
	root := b.TempDir()
	game := filepath.Join(root, "game")
	f, err := os.OpenFile(game, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0755)
	if err != nil {
		b.Fatal(err)
	}
	h := sha256.New()
	block := make([]byte, 1024*1024)
	for i := 0; i < 256; i++ {
		block[0] = byte(i)
		if _, err = f.Write(block); err != nil {
			b.Fatal(err)
		}
		h.Write(block)
	}
	if err = f.Close(); err != nil {
		b.Fatal(err)
	}
	files := []GameFile{{Path: "game", Size: 256 << 20, Sha256: hex.EncodeToString(h.Sum(nil))}}
	managed := map[string]string{"game": "game"}
	b.SetBytes(files[0].Size)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		same, err := unchanged(context.Background(), root, "game", files, managed)
		if !same || err != nil {
			b.Fatalf("unexpected verification %t: %v", same, err)
		}
	}
}
