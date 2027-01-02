package shared

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
)

// GameFile describes one verified file inside a Manifest.
type GameFile struct {
	Path   string `json:"path"`
	URL    string `json:"url"`
	Sha256 string `json:"sha256"`
	Size   int64  `json:"size"`
}

// TransferProgress reports aggregate download progress across an installation.
type TransferProgress struct {
	Path    string
	Bytes   int64
	Total   int64
	CanStop bool
}

type Download func(ctx context.Context, file GameFile, dest, partials string, report func(string, int64)) error

const downloadConcurrency = 4

type downloadTask struct {
	file GameFile
	dest string
}

type downloadProgressTracker struct {
	totalBytes  int64
	downloaded  atomic.Int64
	mu          sync.Mutex
	lastEmitted int64
	lastPath    string
	onProgress  func(TransferProgress)
}

func newDownloadProgressTracker(totalBytes, reusedBytes int64, onProgress func(TransferProgress)) *downloadProgressTracker {
	t := &downloadProgressTracker{
		totalBytes:  totalBytes,
		lastEmitted: reusedBytes,
		onProgress:  onProgress,
	}
	t.downloaded.Store(reusedBytes)
	return t
}

func (t *downloadProgressTracker) addAndEmit(path string, delta int64) {
	agg := t.downloaded.Add(delta)
	if t.onProgress == nil {
		return
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	if agg > t.totalBytes {
		agg = t.totalBytes
	}
	if agg < t.lastEmitted {
		agg = t.lastEmitted
	} else {
		t.lastEmitted = agg
	}
	t.lastPath = path
	t.onProgress(TransferProgress{
		Path:    path,
		Bytes:   agg,
		Total:   t.totalBytes,
		CanStop: true,
	})
}

func (t *downloadProgressTracker) finish() {
	if t.onProgress == nil {
		return
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	agg := t.downloaded.Load()
	if agg > t.totalBytes {
		agg = t.totalBytes
	}
	if agg < t.lastEmitted {
		agg = t.lastEmitted
	} else {
		t.lastEmitted = agg
	}
	t.onProgress(TransferProgress{
		Path:    t.lastPath,
		Bytes:   agg,
		Total:   t.totalBytes,
		CanStop: false,
	})
}

func downloadFilesConcurrent(
	parentCtx context.Context,
	work string,
	tasks []downloadTask,
	totalBytes int64,
	reusedBytes int64,
	progress func(TransferProgress), download Download,
) error {
	if len(tasks) == 0 {
		return nil
	}

	partials := filepath.Join(work, "partials")
	if err := os.MkdirAll(partials, 0o755); err != nil {
		return err
	}
	if err := rejectSymlink(partials); err != nil {
		return err
	}

	tracker := newDownloadProgressTracker(totalBytes, reusedBytes, progress)
	defer tracker.finish()

	sem := make(chan struct{}, downloadConcurrency)
	var wg sync.WaitGroup
	ctx, cancel := context.WithCancel(parentCtx)
	defer cancel()

	var errOnce sync.Once
	var firstErr error
	recordErr := func(err error) {
		if err == nil {
			return
		}
		errOnce.Do(func() {
			firstErr = err
			cancel()
		})
	}

	// Schedule one worker per hash. Copies are independent files, never hard links.
	groups := make(map[string][]downloadTask)
	var unique []downloadTask
	for _, t := range tasks {
		k := strings.ToLower(t.file.Sha256)
		if group := groups[k]; len(group) == 0 {
			unique = append(unique, t)
		} else if group[0].file.Size != t.file.Size {
			return errors.New("conflicting sizes for identical digest")
		}
		groups[k] = append(groups[k], t)
	}
launchLoop:
	for _, task := range unique {
		select {
		case <-ctx.Done():
			recordErr(ctx.Err())
			break launchLoop
		case sem <- struct{}{}:
		}

		if err := ctx.Err(); err != nil {
			<-sem
			recordErr(err)
			break launchLoop
		}

		wg.Add(1)
		go func(t downloadTask) {
			defer wg.Done()
			defer func() { <-sem }()

			if err := ctx.Err(); err != nil {
				recordErr(err)
				return
			}
			if err := download(ctx, t.file, t.dest, partials, tracker.addAndEmit); err != nil {
				recordErr(err)
				return
			}
			for _, other := range groups[strings.ToLower(t.file.Sha256)][1:] {
				if err := ctx.Err(); err != nil {
					recordErr(err)
					return
				}
				if err := copyRegularFile(ctx, t.dest, other.dest, 0644); err != nil {
					recordErr(err)
					return
				}
				if ok, err := ValidFile(ctx, other.dest, other.file); err != nil || !ok {
					recordErr(fmt.Errorf("duplicate content integrity failure: %s", other.file.Path))
					return
				}
				tracker.addAndEmit(other.file.Path, other.file.Size)
			}
		}(task)
	}

	wg.Wait()
	return firstErr
}
