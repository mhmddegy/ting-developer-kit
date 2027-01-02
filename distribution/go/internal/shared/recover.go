package shared

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"os"
	"path/filepath"
)

// Recover requires the installation lock. A staged tree is never live. An
// absent target means the previous tree must be restored. When the new tree
// is already live, finish only an activation with a matching inventory receipt.
func Recover(target, work string) error {
	stage := filepath.Join(work, "stage")
	backup := filepath.Join(work, "backup")
	pending := filepath.Join(work, "managed.pending")
	managed := filepath.Join(work, "managed.json")
	marker := filepath.Join(work, "activating")
	exists := map[string]bool{}
	for _, path := range []string{target, stage, backup, pending, managed, marker} {
		info, err := os.Lstat(path)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return err
		}
		dir := path == target || path == stage || path == backup
		if dir && !info.IsDir() || !dir && !info.Mode().IsRegular() {
			return errors.New("invalid workspace entry")
		}
		exists[path] = true
	}
	if exists[backup] && !exists[target] {
		if err := os.Rename(backup, target); err != nil {
			return err
		}
	} else if exists[target] && !exists[stage] && exists[marker] {
		inventory := managed
		if exists[pending] {
			inventory = pending
		}
		data, err := os.ReadFile(inventory)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(data)
		receipt, err := os.ReadFile(marker)
		if err != nil || !bytes.Equal(receipt, sum[:]) {
			return errors.New("cannot verify interrupted activation")
		}
		if exists[pending] {
			if err = os.Rename(pending, managed); err != nil {
				return err
			}
		}
		if exists[backup] {
			if err = os.RemoveAll(backup); err != nil {
				return err
			}
		}
		return os.Remove(marker)
	} else if exists[backup] || exists[pending] && !exists[stage] {
		return errors.New("ambiguous update recovery state; preserve installation and inspect manually")
	}
	// Keep the staged tree until all activation records have been cleared.
	for _, file := range []string{marker, pending} {
		if exists[file] {
			if err := os.Remove(file); err != nil {
				return err
			}
		}
	}
	if exists[stage] {
		return os.RemoveAll(stage)
	}
	return nil
}
