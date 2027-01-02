//go:build linux || darwin

package shared

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"syscall"
)

// Keep the descriptor open until the entire operation finishes. Unlike a PID
// file, this lock is automatically released even on forced termination.
func Lock(path string) (*os.File, error) {
	fd, err := syscall.Open(path, syscall.O_CREAT|syscall.O_RDWR|syscall.O_NOFOLLOW|syscall.O_CLOEXEC|syscall.O_NONBLOCK, 0600)
	if err != nil {
		return nil, err
	}
	f := os.NewFile(uintptr(fd), path)
	if err = syscall.Flock(fd, syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		f.Close()
		return nil, err
	}
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() > 32 || info.Sys().(*syscall.Stat_t).Nlink != 1 {
		f.Close()
		return nil, fmt.Errorf("invalid workspace lock")
	}
	// An older launcher writes its PID then closes the descriptor. Only
	// migrate its lock when that process definitely no longer exists.
	if info.Size() > 0 {
		buf := make([]byte, info.Size())
		_, err = f.ReadAt(buf, 0)
		pid, parseErr := strconv.ParseInt(strings.TrimSpace(string(buf)), 10, 32)
		if err != nil || parseErr != nil || pid <= 0 || syscall.Kill(int(pid), 0) != syscall.ESRCH {
			f.Close()
			return nil, fmt.Errorf("legacy workspace lock is still active or invalid")
		}
		if err = f.Truncate(0); err != nil {
			f.Close()
			return nil, err
		}
	}
	return f, nil
}
