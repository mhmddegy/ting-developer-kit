package shared

import (
	"net/http"
	"os/exec"
	"time"
)

// Transfers have independent connection and header deadlines. The installer
// resets its body inactivity timer after every read instead of imposing a
// wall-clock limit on a large but healthy download.
var transferTransport = func() *http.Transport {
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.ResponseHeaderTimeout = 60 * time.Second
	return t
}()

func Client(timeout time.Duration) *http.Client {
	return &http.Client{Timeout: timeout, Transport: transferTransport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

// Reap the child once, even when no presence client is listening.
func Reap(cmd *exec.Cmd) <-chan struct{} {
	done := make(chan struct{})
	go func() { defer close(done); _ = cmd.Wait() }()
	return done
}
