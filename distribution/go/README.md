# Go SDK and updater executable

Use Go 1.24 or later on Windows or Linux x64. Only the standard library is required. Build from the reviewed distribution release source.

```sh
go test ./...
go build -trimpath -buildvcs=false -o ting-updater ./cmd/ting-updater
```

On Windows use `-o ting-updater.exe`. These commands build a local executable without a distributor signature. For production, verify an official release asset or sign your own build and include it with the trusted configuration.

Add the library to your own Go module with `go get github.com/mhmddegy/ting-developer-kit/distribution/go@v1.0.0`.

```go
import (
    "context"
    "fmt"
    "github.com/mhmddegy/ting-developer-kit/distribution/go"
)

func update(ctx context.Context, config, directory string, control *updater.Control) error {
    req := updater.Request{
        Action: "update", Locale: "en", ConfigPath: config,
        InstallDir: directory, Control: control,
    }
    result, err := updater.Run(ctx, req, func(e updater.Event) {
        fmt.Println(e.BytesDone, e.BytesTotal)
    })
    if err != nil {
        return fmt.Errorf("%s: %w", result.Code, err)
    }
    return nil
}
```

Run updates off the UI thread. Call `Pause()` or `Resume()` on the shared control from another goroutine and cancel through the context. Use a new `Request` with `Action: "launch"` for a Play button. Paths must be absolute. Use a new game directory under an existing writable parent. See [protocol and safety](../PROTOCOL.md).

The integration suite creates a temporary signing key and a small original game program. An offline end-to-end test for a real Linux release binary is in [release_linux.py](../tests/release_linux.py). Run it in an isolated container with Python 3, OpenSSL, no external network and a demo.example host entry for 127.0.0.1. The test binds only to loopback inside the container.
