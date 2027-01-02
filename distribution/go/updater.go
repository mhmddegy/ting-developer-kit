// Package updater installs verified stable releases into a dedicated directory.
package updater

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/mhmddegy/ting-developer-kit/distribution/go/internal/config"
	"github.com/mhmddegy/ting-developer-kit/distribution/go/internal/shared"
)

const Version = "1.0.0"

var (
	errConfig         = errors.New("invalid configuration")
	errNoRelease      = errors.New("no active release")
	errSpace          = errors.New("insufficient disk space")
	errUpdateRequired = errors.New("update required")
	errLaunch         = errors.New("launch failed")
	errNetwork        = errors.New("connection failed")
)

// Control is optional. Its zero value is ready to use. Cancel via context.
type Control struct {
	mu     sync.Mutex
	paused chan struct{}
}

func (g *Control) Pause() {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.paused == nil {
		g.paused = make(chan struct{})
	}
}
func (g *Control) Resume() {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.paused != nil {
		close(g.paused)
		g.paused = nil
	}
}
func (g *Control) wait(ctx context.Context) error {
	if g == nil {
		return ctx.Err()
	}
	g.mu.Lock()
	ch := g.paused
	g.mu.Unlock()
	if ch != nil {
		select {
		case <-ctx.Done():
		case <-ch:
		}
	}
	return ctx.Err()
}

type Request struct {
	Action, ConfigPath, InstallDir, Locale string
	Control                                *Control
}
type News struct {
	News   string `json:"news"`
	Notice string `json:"notice"`
}
type Event struct {
	Type            string `json:"type"`
	Action          string `json:"action"`
	Code            string `json:"code,omitempty"`
	Message         string `json:"message,omitempty"`
	ProjectID       string `json:"projectId,omitempty"`
	ReleaseID       string `json:"releaseId,omitempty"`
	UpdateAvailable bool   `json:"updateAvailable"`
	BytesDone       int64  `json:"bytesDone"`
	BytesTotal      int64  `json:"bytesTotal"`
	BytesPerSecond  int64  `json:"bytesPerSecond"`
	ETASeconds      int64  `json:"etaSeconds"`
	Path            string `json:"path,omitempty"`
	DownloadedFiles int    `json:"downloadedFiles"`
	ReusedFiles     int    `json:"reusedFiles"`
	PID             int    `json:"pid,omitempty"`
	News            *News  `json:"news,omitempty"`
}

// Run emits progress synchronously, then returns exactly one terminal event.
// Errors intentionally omit URLs, local paths and provider details.
func Run(ctx context.Context, r Request, emit func(Event)) (Event, error) {
	return execute(ctx, r, emit, shared.Client(0))
}

func execute(ctx context.Context, r Request, emit func(Event), client *http.Client) (Event, error) {
	if _, ok := messages[r.Locale]; !ok {
		r.Locale = "en"
	}
	result, err := run(ctx, r, emit, client)
	if err != nil {
		if errors.Is(err, syscall.ENOSPC) || runtime.GOOS == "windows" && (errors.Is(err, syscall.Errno(112)) || errors.Is(err, syscall.Errno(39))) {
			err = errSpace
		}
		if ctx.Err() != nil {
			err = ctx.Err()
		}
		code, msg := failure(err, r.Locale)
		action := r.Action
		if !validAction(action) {
			action = "unknown"
		}
		return Event{Type: "error", Action: action, Code: code, Message: msg}, errors.New(msg)
	}
	return result, nil
}
func validAction(a string) bool {
	switch a {
	case "check", "update", "repair", "launch", "news":
		return true
	}
	return false
}
func contains(dir, p string) bool {
	rel, e := filepath.Rel(dir, p)
	return e == nil && (rel == "." || filepath.IsLocal(rel))
}

func run(ctx context.Context, r Request, emit func(Event), client *http.Client) (Event, error) {
	action := r.Action
	result := Event{Type: "result", Action: action}
	if !validAction(action) || !filepath.IsAbs(r.ConfigPath) || !filepath.IsAbs(r.InstallDir) {
		return result, errConfig
	}
	target := filepath.Clean(r.InstallDir)
	self, err := os.Executable()
	if err != nil || filepath.Dir(target) == target || contains(target, r.ConfigPath) || contains(target, self) || strings.HasPrefix(strings.ToLower(filepath.Base(target)), ".ting-") || !filepath.IsLocal(filepath.Base(target)) || (runtime.GOOS == "windows" && (strings.HasPrefix(target, `\\`) || strings.Contains(target[2:], ":") || strings.HasSuffix(target, ".") || strings.HasSuffix(target, " "))) {
		return result, errConfig
	}
	if err := rejectSymlinksInAncestors(filepath.Dir(r.ConfigPath)); err != nil {
		return result, errConfig
	}
	cfg, err := config.LoadFile(r.ConfigPath)
	if err != nil {
		return result, errConfig
	}
	result.ProjectID = cfg.ProjectID
	if err := r.Control.wait(ctx); err != nil {
		return result, err
	}
	if action == "news" {
		if cfg.LauncherMetaURL == "" {
			return result, errConfig
		}
		sub, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		req, e := http.NewRequestWithContext(sub, http.MethodGet, cfg.LauncherMetaURL+"?platform="+cfg.Platform+"&locale="+r.Locale, nil)
		if e != nil {
			return result, errConfig
		}
		resp, e := client.Do(req)
		if e != nil {
			return result, errNetwork
		}
		defer resp.Body.Close()
		if resp.StatusCode == 404 {
			return result, errNoRelease
		}
		if resp.StatusCode != 200 {
			return result, errNetwork
		}
		b, e := io.ReadAll(io.LimitReader(resp.Body, MaxEnvelopeBytes+1))
		var m struct {
			Content *News `json:"content"`
		}
		if e != nil || len(b) > MaxEnvelopeBytes || json.Unmarshal(b, &m) != nil || m.Content == nil {
			return result, errNetwork
		}
		result.News = m.Content
		return result, nil
	}
	url := cfg.ChannelURL
	if action == "check" || action == "launch" {
		url += "&check=1"
	}
	manifest, _, err := FetchAndVerifyManifest(ctx, client, url, cfg.PublicKeyPEM, cfg.KeyID, cfg.ProjectID)
	if err != nil {
		if IsManifestError(err) || errors.Is(err, ErrPaused) || errors.Is(err, errNoRelease) {
			return result, err
		}
		return result, errNetwork
	}
	if manifest.Platform != cfg.Platform {
		return result, &manifestError{errConfig}
	}
	result.ReleaseID = manifest.ReleaseID
	result.UpdateAvailable = true
	for _, f := range manifest.Files {
		object, ok := IsR2ReleaseSource(f.URL, cfg.Policy, manifest.ReleaseID)
		if result.BytesTotal > 150_000_000_000-f.Size || !ok || (object == "empty") != (f.Size == 0) {
			return result, &manifestError{errConfig}
		}
		result.BytesTotal += f.Size
	}
	parent := filepath.Dir(target)
	parentInfo, err := os.Lstat(parent)
	if err != nil {
		return result, fmt.Errorf("installation parent directory must exist: %w", err)
	}
	if !parentInfo.IsDir() || parentInfo.Mode()&os.ModeSymlink != 0 {
		return result, errors.New("installation parent must be a real directory, not a symlink")
	}
	if err := rejectSymlinksInAncestors(parent); err != nil {
		return result, err
	}

	canonical := target
	if runtime.GOOS == "windows" {
		canonical = strings.ToLower(target)
	}
	targetHash := sha256.Sum256([]byte(canonical))
	workName := ".ting-sdk-" + hex.EncodeToString(targetHash[:])[:24]
	work := filepath.Join(parent, workName)
	ownerFile := filepath.Join(work, "owner.txt")

	if _, err := os.Lstat(work); os.IsNotExist(err) {
		if _, e := os.Lstat(target); !os.IsNotExist(e) {
			return result, shared.ErrUnmanaged
		}
		if action == "check" {
			return result, nil
		}
		if action == "launch" {
			return result, errUpdateRequired
		}
		if err := os.Mkdir(work, 0o700); err != nil {
			return result, err
		}
		if err := writeFileExclusive(ownerFile, []byte(canonical), 0o600); err != nil {
			return result, err
		}
	}
	if err := rejectSymlink(work); err != nil {
		return result, err
	}
	if err := rejectSymlink(ownerFile); err != nil {
		return result, err
	}
	ownerBytes, err := os.ReadFile(ownerFile)
	if err != nil || string(ownerBytes) != canonical {
		return result, fmt.Errorf("unrecognized launcher workspace; manual inspection required: %s", work)
	}

	lock, err := shared.Lock(filepath.Join(work, "lock"))
	if err != nil {
		return result, fmt.Errorf("%w: %w", ErrBusy, err)
	}
	defer lock.Close()
	managedPath := filepath.Join(work, "managed.json")
	identityPath := filepath.Join(work, "identity.json")
	if _, err := os.Lstat(identityPath); err == nil {
		if err := rejectSymlink(identityPath); err != nil {
			return result, err
		}
		rawID, err := os.ReadFile(identityPath)
		if err != nil {
			return result, errors.New("unable to read installation identity")
		}
		var id InstallationIdentity
		if err := json.Unmarshal(rawID, &id); err != nil {
			return result, errors.New("invalid installation identity")
		}
		if id.ProjectID != manifest.ProjectID || id.KeyID != cfg.KeyID || id.KeyFingerprint != cfg.KeyFingerprint {
			return result, &manifestError{errors.New("manifest belongs to a different project or signing key")}
		}
	} else if os.IsNotExist(err) {
		if _, err := os.Lstat(target); !os.IsNotExist(err) {
			return result, errors.New("existing installation has no trusted identity; choose a new directory")
		}
		idBytes, err := json.Marshal(InstallationIdentity{
			ProjectID:      manifest.ProjectID,
			KeyID:          cfg.KeyID,
			KeyFingerprint: cfg.KeyFingerprint,
		})
		if err != nil {
			return result, err
		}
		if err := writeFileExclusive(identityPath, idBytes, 0o644); err != nil {
			return result, err
		}
	} else {
		return result, err
	}

	if err := shared.Recover(target, work); err != nil {
		return result, err
	}
	managed := make(map[string]string)
	var targetExists bool
	if info, err := os.Lstat(target); err == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return result, errors.New("installation target must not be a symlink")
		}
		if !info.IsDir() {
			return result, errors.New("installation path is a file")
		}
		targetExists = true
		if err := rejectSymlink(managedPath); err != nil {
			return result, err
		}
		rawManaged, err := os.ReadFile(managedPath)
		if err != nil {
			return result, errors.New("managed file inventory missing; manual recovery required")
		}
		var prev []string
		if err := json.Unmarshal(rawManaged, &prev); err != nil {
			return result, errors.New("invalid managed file inventory")
		}
		for _, p := range prev {
			if err := ValidateRelativePath(p); err != nil {
				return result, err
			}
			key := strings.ToLower(p)
			if _, duplicate := managed[key]; duplicate {
				return result, errors.New("ambiguous managed file inventory")
			}
			managed[key] = p
		}
	} else if !os.IsNotExist(err) {
		return result, err
	}

	if action == "check" || action == "launch" {
		current := targetExists && len(managed) == len(manifest.Files)
		for _, f := range manifest.Files {
			if !current || managed[strings.ToLower(f.Path)] != f.Path {
				current = false
				break
			}
			p := filepath.Join(target, filepath.FromSlash(f.Path))
			if e := rejectSymlinksInAncestors(filepath.Dir(p)); e != nil {
				current = false
				break
			}
			ok, e := shared.ValidFile(ctx, p, f)
			if e != nil && !os.IsNotExist(e) {
				return result, e
			}
			if !ok {
				current = false
				break
			}
			result.BytesDone += f.Size
			result.ReusedFiles++
		}
		exe := filepath.Join(target, filepath.FromSlash(manifest.Executable))
		if current && runtime.GOOS != "windows" {
			info, e := os.Lstat(exe)
			current = e == nil && info.Mode().Perm()&0100 != 0
		}
		if err := ctx.Err(); err != nil {
			return result, err
		}
		result.UpdateAvailable = !current
		if action == "check" {
			return result, nil
		}
		if !current {
			return result, errUpdateRequired
		}
		cmd := exec.Command(exe)
		cmd.Dir = filepath.Join(target, filepath.FromSlash(manifest.WorkingDirectory))
		cmd.Env = gameEnv()
		if err := inheritLock(cmd, lock); err != nil {
			return result, errLaunch
		}
		if err := cmd.Start(); err != nil {
			return result, errLaunch
		}
		result.PID = cmd.Process.Pid
		shared.Reap(cmd)
		return result, nil
	}

	var downloaded atomic.Int64
	var received atomic.Int64
	start := time.Now()
	var last time.Time
	progress := func(p shared.TransferProgress) {
		if emit == nil || (p.CanStop && time.Since(last) < 100*time.Millisecond) {
			return
		}
		last = time.Now()
		ev := result
		ev.Type = "progress"
		ev.BytesDone = p.Bytes
		ev.Path = p.Path
		ev.BytesPerSecond = int64(float64(received.Load()) / time.Since(start).Seconds())
		if ev.BytesPerSecond > 0 {
			ev.ETASeconds = (p.Total - p.Bytes + ev.BytesPerSecond - 1) / ev.BytesPerSecond
		}
		emit(ev)
	}
	opts := transferOptions{Policy: &cfg.Policy, gate: r.Control, onRead: func(n int64) { received.Add(n) }}
	download := func(ctx context.Context, f GameFile, dest, partial string, advance func(string, int64)) error {
		if err := r.Control.wait(ctx); err != nil {
			return err
		}
		if err := downloadFile(ctx, f, dest, partial, manifest.ReleaseID, opts, client, client, advance); err != nil {
			return err
		}
		downloaded.Add(1)
		return nil
	}
	if err := r.Control.wait(ctx); err != nil {
		return result, err
	}
	// Reject only a known space deficit. Atomic staging replaces each old file
	// as its new contents arrive. The two whole inventories never need to be
	// duplicated in stage concurrently. Actual write errors remain authoritative.
	free, err := available(parent)
	if err != nil {
		return result, err
	}
	need := remaining(work, manifest.Files)
	var existing int64
	if targetExists {
		err = filepath.WalkDir(target, func(p string, d os.DirEntry, e error) error {
			if e != nil {
				return e
			}
			if d.Type()&os.ModeSymlink != 0 {
				return shared.ErrUnmanaged
			}
			if !d.IsDir() {
				info, e := d.Info()
				if e != nil {
					return e
				}
				if !info.Mode().IsRegular() {
					return shared.ErrUnmanaged
				}
				existing += info.Size()
			}
			return ctx.Err()
		})
		if err != nil {
			return result, err
		}
	}
	if uint64(max(need, existing)) > free {
		if !targetExists {
			return result, errSpace
		}
		// A verified unchanged install remains playable even when disk space is low.
		same, e := shared.Current(ctx, target, manifest.Executable, manifest.Files, managed)
		if e != nil || !same {
			return result, errSpace
		}
	}
	err = shared.Apply(ctx, target, work, manifest.Executable, manifest.Files, result.BytesTotal, targetExists, managed, progress, download, pruneObsoleteManagedFiles)
	if err != nil {
		return result, err
	}
	result.DownloadedFiles = int(downloaded.Load())
	result.ReusedFiles = len(manifest.Files) - result.DownloadedFiles
	result.UpdateAvailable = false
	result.BytesDone = result.BytesTotal
	return result, nil
}

// A single partial can supply at most one copy of a repeated digest. Never
// credit a link or an oversized partial. The download path verifies its hash.
func remaining(work string, files []GameFile) int64 {
	dir := filepath.Join(work, "partials")
	parent, err := os.Lstat(dir)
	valid := err == nil && parent.IsDir() && parent.Mode()&os.ModeSymlink == 0
	seen := make(map[string]bool)
	var bytes int64
	for _, f := range files {
		bytes += f.Size
		key := strings.ToLower(f.Sha256)
		if !valid || seen[key] {
			continue
		}
		seen[key] = true
		path := filepath.Join(dir, key+".part")
		if info, e := os.Lstat(path); e == nil && info.Mode().IsRegular() && info.Size() <= f.Size && !multipleLinks(info, path) {
			bytes -= info.Size()
		}
	}
	return bytes
}

// Never forward the launcher's registry, cloud or CI credentials to a game.
func gameEnv() []string {
	var env []string
	for _, k := range strings.Fields("HOME USER USERNAME USERPROFILE PATH SystemRoot WINDIR TEMP TMP TMPDIR LOCALAPPDATA APPDATA PROGRAMDATA ProgramFiles CommonProgramFiles COMSPEC HOMEDRIVE HOMEPATH LANG LANGUAGE LC_ALL LC_CTYPE DISPLAY WAYLAND_DISPLAY XAUTHORITY XDG_RUNTIME_DIR XDG_DATA_HOME XDG_CONFIG_HOME XDG_CACHE_HOME XDG_CURRENT_DESKTOP DBUS_SESSION_BUS_ADDRESS PULSE_SERVER SDL_VIDEODRIVER") {
		if v, ok := os.LookupEnv(k); ok {
			env = append(env, k+"="+v)
		}
	}
	return env
}
