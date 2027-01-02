package updater

import (
	"os"
	"os/exec"
	"syscall"
	"unsafe"
)

func available(dir string) (uint64, error) {
	p, err := syscall.UTF16PtrFromString(dir)
	if err != nil {
		return 0, err
	}
	var free uint64
	ok, _, e := syscall.NewLazyDLL("kernel32.dll").NewProc("GetDiskFreeSpaceExW").Call(uintptr(unsafe.Pointer(p)), uintptr(unsafe.Pointer(&free)), 0, 0)
	if ok == 0 {
		return 0, e
	}
	return free, nil
}
func multipleLinks(info os.FileInfo, path string) bool {
	f, e := os.Open(path)
	if e != nil {
		return true
	}
	defer f.Close()
	var d syscall.ByHandleFileInformation
	return syscall.GetFileInformationByHandle(syscall.Handle(f.Fd()), &d) != nil || d.NumberOfLinks != 1 || d.FileAttributes&syscall.FILE_ATTRIBUTE_REPARSE_POINT != 0
}
func inheritLock(cmd *exec.Cmd, lock *os.File) error {
	h := syscall.Handle(lock.Fd())
	if err := syscall.SetHandleInformation(h, syscall.HANDLE_FLAG_INHERIT, syscall.HANDLE_FLAG_INHERIT); err != nil {
		return err
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{AdditionalInheritedHandles: []syscall.Handle{h}}
	return nil
}
