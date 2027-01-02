package shared

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

type contextReader struct {
	ctx    context.Context
	reader io.Reader
}

var ErrUnmanaged = errors.New("update would replace unmanaged files")

func (r contextReader) Read(buf []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.reader.Read(buf)
}

// ValidFile checks a regular file against the signed size and digest.
func ValidFile(ctx context.Context, path string, file GameFile) (bool, error) {
	info, err := os.Lstat(path)
	if err != nil || info.Mode()&os.ModeSymlink != 0 || !info.Mode().IsRegular() {
		return false, err
	}
	if info.Size() != file.Size {
		return false, nil
	}
	f, err := os.Open(path)
	if err != nil {
		return false, err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, contextReader{ctx, f}); err != nil {
		return false, err
	}
	expected, err := hex.DecodeString(file.Sha256)
	if err != nil {
		return false, err
	}
	return hmac.Equal(h.Sum(nil), expected), nil
}

// Verify every signed byte before the fast path. Path identity alone is not
// sufficient. Avoid cloning and hashing the player's saves on an unchanged play.
func unchanged(ctx context.Context, target, executable string, files []GameFile, managed map[string]string) (bool, error) {
	if len(managed) != len(files) {
		return false, nil
	}
	for _, file := range files {
		if managed[strings.ToLower(file.Path)] != file.Path {
			return false, nil
		}
		path := filepath.Join(target, filepath.FromSlash(file.Path))
		for parent := filepath.Dir(path); parent != target; parent = filepath.Dir(parent) {
			if parent == filepath.Dir(parent) {
				return false, errors.New("invalid managed path")
			}
			if err := rejectSymlinkIfExists(parent); err != nil {
				return false, err
			}
		}
		if ok, err := ValidFile(ctx, path, file); !ok || err != nil {
			if os.IsNotExist(err) {
				return false, nil
			}
			return false, err
		}
	}
	if runtime.GOOS != "windows" {
		info, err := os.Lstat(filepath.Join(target, filepath.FromSlash(executable)))
		if err != nil {
			return false, err
		}
		if info.Mode().Perm()&0100 == 0 {
			return false, nil
		}
	}
	return true, ctx.Err()
}

// Apply receives a verified manifest and validated inventory with the workspace locked.
func Apply(
	ctx context.Context, target, work, executable string,
	files []GameFile, totalBytes int64, targetExists bool, managed map[string]string,
	progress func(TransferProgress), download Download,
	prune func(string, map[string]string, map[string]struct{}) error,
) error {
	stage := filepath.Join(work, "stage")
	backup := filepath.Join(work, "backup")
	pendingPath := filepath.Join(work, "managed.pending")
	managedPath := filepath.Join(work, "managed.json")
	if targetExists {
		same, err := unchanged(ctx, target, executable, files, managed)
		if err != nil {
			return err
		}
		if same {
			return nil
		}
	}
	cleanupStage := true
	defer func() {
		if cleanupStage {
			_ = os.Remove(filepath.Join(work, "activating"))
			_ = os.Remove(pendingPath)
			_ = os.RemoveAll(stage)
		}
	}()

	var err error
	var originalTree map[string]treeEntry
	if targetExists {
		if err := copyTree(ctx, target, stage, "", managed); err != nil {
			return err
		}
		originalTree, err = snapshotTree(ctx, stage, managed)
		if err != nil {
			return err
		}
	} else {
		if err := os.MkdirAll(stage, 0o755); err != nil {
			return err
		}
	}

	// Ownership comes from the exact path recorded in the previous inventory.
	// A folded index lookup alone cannot distinguish Game from a player's game.
	// Prune only regular files observed in the snapshot, before creating parent
	// directories. This lets a managed file become a directory and vice versa.
	managedList := make([]string, 0, len(files))
	keep := make(map[string]struct{}, len(files))
	for _, f := range files {
		key := strings.ToLower(f.Path)
		if managed[key] == f.Path {
			keep[key] = struct{}{}
		}
		managedList = append(managedList, f.Path)
	}
	if targetExists {
		obsolete := make(map[string]string)
		for key, path := range managed {
			if _, ok := keep[key]; ok {
				continue
			}
			if entry, ok := originalTree[filepath.FromSlash(path)]; ok && !entry.isDir {
				obsolete[key] = path
			}
		}
		if err := prune(stage, obsolete, keep); err != nil {
			return err
		}
	}

	var reusedBytes int64
	verified := map[string]string{}
	tasks := make([]downloadTask, 0, len(files))

	for _, f := range files {
		if err := ctx.Err(); err != nil {
			return err
		}
		dest := filepath.Join(stage, filepath.FromSlash(f.Path))
		if err := os.MkdirAll(filepath.Dir(dest), 0o755); err != nil {
			return err
		}
		if targetExists {
			info, err := os.Lstat(dest)
			if err == nil {
				if !info.Mode().IsRegular() || managed[strings.ToLower(f.Path)] != f.Path {
					return ErrUnmanaged
				}
			} else if !os.IsNotExist(err) {
				return err
			}
		}
		if entry, exists := originalTree[filepath.FromSlash(f.Path)]; exists && !entry.isDir && entry.size == f.Size && strings.EqualFold(entry.hash, f.Sha256) {
			verified[strings.ToLower(f.Sha256)] = dest
			reusedBytes += f.Size
			continue
		}
		tasks = append(tasks, downloadTask{file: f, dest: dest})
	}

	// A new path may refer to content already present elsewhere in the signed tree.
	pendingTasks := tasks[:0]
	for _, task := range tasks {
		src := verified[strings.ToLower(task.file.Sha256)]
		if src == "" {
			pendingTasks = append(pendingTasks, task)
			continue
		}
		if err := copyRegularFile(ctx, src, task.dest, 0644); err != nil {
			return err
		}
		if ok, err := ValidFile(ctx, task.dest, task.file); err != nil || !ok {
			return fmt.Errorf("reused content integrity failure: %s", task.file.Path)
		}
		reusedBytes += task.file.Size
	}
	if err := downloadFilesConcurrent(ctx, work, pendingTasks, totalBytes, reusedBytes, progress, download); err != nil {
		return err
	}

	if err := ctx.Err(); err != nil {
		return err
	}

	stagedExec := filepath.Join(stage, filepath.FromSlash(executable))
	if err := os.Chmod(stagedExec, 0o755); err != nil {
		return fmt.Errorf("failed to mark executable %s: %w", executable, err)
	}

	pendingBytes, err := json.Marshal(managedList)
	if err != nil {
		return err
	}
	if err := writeFileExclusive(pendingPath, pendingBytes, 0o644); err != nil {
		return err
	}

	if originalTree != nil {
		if err := ensureTreeUnchanged(ctx, target, originalTree, managed); err != nil {
			return err
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := os.Rename(target, backup); err != nil {
			return err
		}
		if err := ensureTreeUnchanged(ctx, backup, originalTree, managed); err != nil {
			if _, statErr := os.Lstat(target); os.IsNotExist(statErr) {
				_ = os.Rename(backup, target)
			}
			return err
		}
	} else if err := ctx.Err(); err != nil {
		return err
	}

	// Record the intended inventory before the atomic activation. Recovery
	// can distinguish a completed swap from leftover legacy files.
	sum := sha256.Sum256(pendingBytes)
	if err := writeFileExclusive(filepath.Join(work, "activating"), sum[:], 0600); err != nil {
		if originalTree != nil {
			_ = os.Rename(backup, target)
		}
		return err
	}
	if err := os.Rename(stage, target); err != nil {
		if _, bErr := os.Lstat(backup); bErr == nil {
			if _, tErr := os.Lstat(target); os.IsNotExist(tErr) {
				_ = os.Rename(backup, target)
			}
		}
		return err
	}
	cleanupStage = false

	if err := os.Rename(pendingPath, managedPath); err != nil {
		return err
	}
	if err := os.RemoveAll(backup); err != nil {
		return err
	}
	return os.Remove(filepath.Join(work, "activating"))
}

type treeEntry struct {
	isDir    bool
	mode     os.FileMode
	size     int64
	hash     string
	saveTime time.Time
}

func isManaged(managed map[string]string, rel string) bool {
	path := filepath.ToSlash(rel)
	return managed[strings.ToLower(path)] == path
}

func copyTree(ctx context.Context, src, dst, prefix string, managed map[string]string) error {
	if err := os.MkdirAll(dst, 0o700); err != nil {
		return err
	}
	entries, err := os.ReadDir(src)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if err := ctx.Err(); err != nil {
			return err
		}
		srcPath := filepath.Join(src, entry.Name())
		dstPath := filepath.Join(dst, entry.Name())
		rel := filepath.Join(prefix, entry.Name())
		info, err := os.Lstat(srcPath)
		if err != nil {
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("symlinks in existing installation are not supported: %s", srcPath)
		}
		if info.IsDir() {
			if err := copyTree(ctx, srcPath, dstPath, rel, managed); err != nil {
				return err
			}
			continue
		}
		if !info.Mode().IsRegular() {
			return fmt.Errorf("unsupported file type in installation: %s", srcPath)
		}
		if err := copyRegularFile(ctx, srcPath, dstPath, info.Mode().Perm()); err != nil {
			return err
		}
		// Games may select the most recent save by its modification time.
		// Copy order must not change that choice or set an access timestamp.
		if !isManaged(managed, rel) {
			if err := os.Chtimes(dstPath, time.Time{}, info.ModTime()); err != nil {
				return err
			}
		}
	}
	if runtime.GOOS != "windows" {
		info, err := os.Lstat(src)
		if err != nil {
			return err
		}
		return os.Chmod(dst, info.Mode().Perm())
	}
	return nil
}

func copyRegularFile(ctx context.Context, src, dst string, perm os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, perm)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, contextReader{ctx, in}); err != nil {
		_ = out.Close()
		return err
	}
	if runtime.GOOS != "windows" {
		if err := out.Chmod(perm); err != nil {
			_ = out.Close()
			return err
		}
	}
	return out.Close()
}

func snapshotTree(ctx context.Context, root string, managed map[string]string) (map[string]treeEntry, error) {
	info, err := os.Lstat(root)
	if err != nil || !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
		return nil, errors.New("installation disappeared or became invalid during update")
	}
	result := make(map[string]treeEntry)
	err = filepath.WalkDir(root, func(p string, d os.DirEntry, walkErr error) error {
		if err := ctx.Err(); err != nil {
			return err
		}
		if walkErr != nil {
			return walkErr
		}
		if p == root {
			return nil
		}
		linfo, err := os.Lstat(p)
		if err != nil {
			return err
		}
		if linfo.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("symlinks in existing installation are not supported: %s", p)
		}
		rel, err := filepath.Rel(root, p)
		if err != nil {
			return err
		}
		if linfo.IsDir() {
			result[rel] = treeEntry{isDir: true, mode: linfo.Mode().Perm()}
			return nil
		}
		if !linfo.Mode().IsRegular() {
			return fmt.Errorf("unsupported file type: %s", p)
		}
		f, err := os.Open(p)
		if err != nil {
			return err
		}
		h := sha256.New()
		n, copyErr := io.Copy(h, contextReader{ctx, f})
		_ = f.Close()
		if copyErr != nil {
			return copyErr
		}
		entry := treeEntry{
			isDir: false,
			mode:  linfo.Mode().Perm(),
			size:  n,
			hash:  hex.EncodeToString(h.Sum(nil)),
		}
		// A player can change the active save without changing any bytes.
		if !isManaged(managed, rel) {
			entry.saveTime = linfo.ModTime().UTC()
		}
		result[rel] = entry
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}

func ensureTreeUnchanged(ctx context.Context, target string, expected map[string]treeEntry, managed map[string]string) error {
	actual, err := snapshotTree(ctx, target, managed)
	if err != nil {
		return err
	}
	if len(actual) != len(expected) {
		return errors.New("installation changed during update; close the game and retry")
	}
	for k, want := range expected {
		if got, ok := actual[k]; !ok || got != want {
			return errors.New("installation changed during update; close the game and retry")
		}
	}
	return nil
}

func rejectSymlink(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("unexpected symlink at %s", path)
	}
	return nil
}

func rejectSymlinkIfExists(path string) error {
	info, err := os.Lstat(path)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("unexpected symlink at %s", path)
	}
	return nil
}

func writeFileExclusive(path string, data []byte, perm os.FileMode) error {
	f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, perm)
	if err != nil {
		return err
	}
	if _, err := f.Write(data); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		return err
	}
	return f.Close()
}
