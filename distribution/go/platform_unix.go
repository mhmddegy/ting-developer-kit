//go:build linux || darwin

package updater

import (
	"os"
	"os/exec"
	"syscall"
)

func available(dir string) (uint64, error) {
	var s syscall.Statfs_t
	err := syscall.Statfs(dir, &s)
	return uint64(s.Bavail) * uint64(s.Bsize), err
}
func multipleLinks(info os.FileInfo, path string) bool {
	return info.Sys().(*syscall.Stat_t).Nlink != 1
}
func inheritLock(cmd *exec.Cmd, lock *os.File) error { cmd.ExtraFiles = []*os.File{lock}; return nil }
