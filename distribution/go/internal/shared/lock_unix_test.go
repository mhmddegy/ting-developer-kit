//go:build linux || darwin

package shared

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"
)

// Simulate the legacy PID-only lock format with a real process and a PID
// outside the supported range of both target kernels.
func TestLegacyLock(t *testing.T) {
	path := filepath.Join(t.TempDir(), "lock")
	check(t, os.WriteFile(path, []byte(strconv.Itoa(os.Getpid())+"\n"), 0600))
	if f, err := Lock(path); err == nil {
		f.Close()
		t.Fatal("live legacy process ignored")
	}
	check(t, os.WriteFile(path, []byte("2147483647\n"), 0600))
	f, err := Lock(path)
	check(t, err)
	check(t, f.Close())
}
