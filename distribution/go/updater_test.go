package updater

import (
	"bytes"
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

const game = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
const workspace = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
const origin = "https://ting.example"
const channelPath = "/api/v1/games/" + game + "/channels/stable"

type fixture struct {
	t                               *testing.T
	key                             *rsa.PrivateKey
	req                             Request
	data                            map[string][]byte
	manifest                        Manifest
	mu                              sync.Mutex
	badSig, corrupt, unsafeRedirect bool
	status, requests                int
	rangeSeen                       bool
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	root := t.TempDir()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	cfg := map[string]string{"projectId": game, "workspaceId": workspace, "deliveryOrigin": origin, "channelUrl": origin + channelPath, "keyId": "test", "publicKeyPem": string(pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der})), "launcherMetaUrl": origin + "/api/v1/games/" + game + "/launcher", "accountId": strings.Repeat("a", 32), "bucket": "fixture"}
	if runtime.GOOS == "linux" {
		cfg["platform"] = "linux-x64"
		cfg["channelUrl"] += "?platform=linux-x64"
	}
	b, _ := json.Marshal(cfg)
	p := filepath.Join(root, "Ting.Config.json")
	if err := os.WriteFile(p, b, 0600); err != nil {
		t.Fatal(err)
	}
	f := &fixture{t: t, key: key, req: Request{ConfigPath: p, InstallDir: filepath.Join(root, "Game Space"), Locale: "ja", Control: &Control{}}}
	f.set(1, map[string]string{"Game.exe": "original", "data/text": "stable", "empty": ""})
	return f
}
func (f *fixture) set(v int, contents map[string]string) {
	f.data = map[string][]byte{}
	f.manifest = Manifest{Version: 1, ProjectID: game, ReleaseID: fmt.Sprintf("cccccccc-cccc-cccc-cccc-%012d", v), Channel: "stable", Executable: "Game.exe", WorkingDirectory: "."}
	if runtime.GOOS == "linux" {
		f.manifest.Platform = "linux-x64"
	}
	for p, s := range contents {
		id := fmt.Sprintf("dddddddd-dddd-dddd-dddd-%012d", len(f.data)+1)
		if s == "" {
			id = "empty"
		}
		f.data[id] = []byte(s)
		f.manifest.Files = append(f.manifest.Files, GameFile{Path: p, URL: origin + "/api/v1/releases/" + f.manifest.ReleaseID + "/objects/" + id, Sha256: fmt.Sprintf("%x", sha256.Sum256([]byte(s))), Size: int64(len(s))})
	}
}
func (f *fixture) RoundTrip(req *http.Request) (*http.Response, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if req.Method != "GET" || req.Header.Get("Authorization")+req.Header.Get("Cookie")+req.Header.Get("Referer") != "" {
		f.t.Error("unexpected credential or method")
	}
	h := http.Header{}
	status := 200
	var b []byte
	switch req.URL.Path {
	case channelPath:
		if req.URL.Query().Get("platform") != runtime.GOOS+"-x64" {
			f.t.Error("platform")
		}
		if f.status != 0 {
			status = f.status
		}
		raw, _ := json.Marshal(f.manifest)
		sum := sha256.Sum256(raw)
		sig, err := rsa.SignPKCS1v15(rand.Reader, f.key, crypto.SHA256, sum[:])
		if err != nil {
			return nil, err
		}
		if f.badSig {
			sig[0] ^= 1
		}
		b, _ = json.Marshal(Envelope{1, "RSA-SHA256", "test", base64.RawURLEncoding.EncodeToString(raw), base64.RawURLEncoding.EncodeToString(sig)})
	case "/api/v1/games/" + game + "/launcher":
		if req.URL.Query().Get("locale") != "ja" {
			f.t.Error("wrong language")
		}
		b = []byte(`{"content":{"news":"お知らせ","notice":"Test"},"ignored":"omit"}`)
	default:
		id := filepath.Base(req.URL.Path)
		data, ok := f.data[id]
		if !ok {
			f.t.Errorf("unexpected id %q", id)
		}
		if req.URL.Host == "ting.example" && id != "empty" {
			status = 302
			loc := "https://" + strings.Repeat("a", 32) + ".r2.cloudflarestorage.com/fixture/content/" + workspace + "/" + game + "/" + id + "?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=fixture&X-Amz-Date=20270101T000000Z&X-Amz-Expires=60&X-Amz-SignedHeaders=host&X-Amz-Signature=" + strings.Repeat("0", 64)
			if f.unsafeRedirect {
				loc = "https://invalid.example/secret?do-not-log"
			}
			h.Set("Location", loc)
		} else {
			f.requests++
			b = bytes.Clone(data)
			if value := req.Header.Get("Range"); value != "" {
				offset, _ := strconv.Atoi(strings.TrimSuffix(strings.TrimPrefix(value, "bytes="), "-"))
				f.rangeSeen = true
				h.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", offset, len(data)-1, len(data)))
				b = b[offset:]
				status = 206
			}
			if f.corrupt && len(b) > 0 {
				b[0] ^= 1
			}
		}
	}
	return &http.Response{StatusCode: status, Header: h, ContentLength: int64(len(b)), Body: io.NopCloser(bytes.NewReader(b)), Request: req}, nil
}
func (f *fixture) run(action, code string) Event {
	f.t.Helper()
	r := f.req
	r.Action = action
	e, err := execute(context.Background(), r, func(p Event) {
		if p.Type != "progress" || p.BytesDone > p.BytesTotal {
			f.t.Errorf("invalid progress %+v", p)
		}
	}, &http.Client{Transport: f, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }})
	if (err != nil) != (code != "") || e.Code != code || strings.Contains(e.Message, "do-not-log") {
		f.t.Fatalf("%s expected %s got %+v", action, code, e)
	}
	return e
}
func TestLifecycle(t *testing.T) {
	f := newFixture(t)
	if !f.run("check", "").UpdateAvailable || f.requests != 0 {
		t.Fatal("check downloaded files")
	}
	if _, e := os.Stat(f.req.InstallDir); !os.IsNotExist(e) {
		t.Fatal("check wrote files")
	}
	f.run("launch", "update_required")
	if e := f.run("update", ""); e.DownloadedFiles != 3 {
		t.Fatal(e)
	}
	if f.run("check", "").UpdateAvailable || f.run("update", "").DownloadedFiles != 0 {
		t.Fatal("unnecessary update")
	}
	save := filepath.Join(f.req.InstallDir, "save.dat")
	exe := filepath.Join(f.req.InstallDir, "Game.exe")
	if err := os.WriteFile(save, []byte("save"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(exe, []byte("corrupt!"), 0600); err != nil {
		t.Fatal(err)
	}
	f.run("launch", "update_required")
	if e := f.run("repair", ""); e.DownloadedFiles != 1 {
		t.Fatal(e)
	}
	f.set(2, map[string]string{"Game.exe": "second", "data/text": "stable", "data/b": "stable"})
	e := f.run("update", "")
	if e.DownloadedFiles != 1 || e.ReusedFiles != 2 {
		t.Fatal(e)
	}
	f.set(1, map[string]string{"Game.exe": "original", "data/text": "stable", "empty": ""})
	f.run("update", "")
	if b, _ := os.ReadFile(exe); string(b) != "original" {
		t.Fatal("rollback")
	}
	if _, e := os.Stat(filepath.Join(f.req.InstallDir, "data/b")); !os.IsNotExist(e) {
		t.Fatal("obsolete file")
	}
	f.set(3, map[string]string{"Game.exe": "third", "save.dat": "different"})
	f.run("update", "unmanaged_files")
	if b, _ := os.ReadFile(save); string(b) != "save" {
		t.Fatal("save overwritten")
	}
	if e := f.run("news", ""); e.News == nil || e.News.News != "お知らせ" {
		t.Fatal(e)
	}
}
func TestRefusals(t *testing.T) {
	f := newFixture(t)
	f.status = 402
	f.run("check", "delivery_paused")
	f.status = 404
	f.run("update", "unavailable")
	f.status = 0
	f.badSig = true
	f.run("update", "verification_failed")
	f.badSig = false
	valid := f.manifest
	for _, edit := range []func(*Manifest){
		func(m *Manifest) { m.ProjectID = workspace }, func(m *Manifest) { m.Platform = "macos-arm64" }, func(m *Manifest) { m.Channel = "test" }, func(m *Manifest) { m.Executable = "../Game.exe" },
		func(m *Manifest) { m.Files[0].URL = "https://invalid.example/file" }, func(m *Manifest) { m.Files[0].Path = "test:stream" }, func(m *Manifest) { m.Files[0].Path = "../outside" },
	} {
		f.manifest = valid
		f.manifest.Files = append([]GameFile(nil), valid.Files...)
		edit(&f.manifest)
		f.run("update", "verification_failed")
	}
	f.manifest = valid
	f.unsafeRedirect = true
	f.run("update", "update_failed")
	f.unsafeRedirect = false
	f.corrupt = true
	f.run("update", "update_failed")
	f.corrupt = false
	if _, e := os.Stat(f.req.InstallDir); !os.IsNotExist(e) {
		t.Fatal("invalid staging activated")
	}
	f.run("update", "")
	f.req.InstallDir = filepath.Join(filepath.Dir(f.req.ConfigPath), "existing")
	if err := os.Mkdir(f.req.InstallDir, 0700); err != nil {
		t.Fatal(err)
	}
	f.run("update", "unmanaged_files")
}
func TestRangeAndControl(t *testing.T) {
	f := newFixture(t)
	f.set(1, map[string]string{"Game.exe": "original"})
	f.unsafeRedirect = true
	f.run("update", "update_failed")
	f.unsafeRedirect = false
	dirs, _ := filepath.Glob(filepath.Join(filepath.Dir(f.req.ConfigPath), ".ting-sdk-*", "partials"))
	if len(dirs) != 1 {
		t.Fatal("partials")
	}
	if e := os.WriteFile(filepath.Join(dirs[0], f.manifest.Files[0].Sha256+".part"), []byte("orig"), 0600); e != nil {
		t.Fatal(e)
	}
	if need := remaining(filepath.Dir(dirs[0]), f.manifest.Files); need != 4 {
		t.Fatalf("resume needs %d bytes", need)
	}
	if need := remaining(filepath.Dir(dirs[0]), append(f.manifest.Files, f.manifest.Files[0])); need != 12 {
		t.Fatalf("partial double counted: %d", need)
	}
	f.req.Control.Pause()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	r := f.req
	r.Action = "update"
	if ev, err := execute(ctx, r, nil, &http.Client{Transport: f}); err == nil || ev.Type != "error" {
		t.Fatal(ev)
	}
	f.req.Control.Resume()
	f.run("update", "")
	if !f.rangeSeen {
		t.Fatal("no range resume")
	}
	for l, strings := range messages {
		for _, s := range strings {
			if s == "" {
				t.Fatal(l)
			}
		}
	}
}
func TestLaunch(t *testing.T) {
	if testing.Short() {
		t.Skip("builds tiny test executable")
	}
	t.Setenv("TING_PRIVATE_EXAMPLE", "must-not-be-forwarded")
	f := newFixture(t)
	dir := filepath.Dir(f.req.ConfigPath)
	code := `package main
 import("os";"time")
 func main(){os.WriteFile("ran.txt",[]byte("ok"+os.Getenv("TING_PRIVATE_EXAMPLE")),0600);time.Sleep(2*time.Second)}`
	if err := os.WriteFile(filepath.Join(dir, "main.go"), []byte(code), 0600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("go", "build", "-o", filepath.Join(dir, "game.exe"), filepath.Join(dir, "main.go"))
	if out, e := cmd.CombinedOutput(); e != nil {
		t.Fatalf("%s %v", out, e)
	}
	binary, err := os.ReadFile(filepath.Join(dir, "game.exe"))
	if err != nil {
		t.Fatal(err)
	}
	f.set(1, map[string]string{"Game.exe": string(binary)})
	f.run("update", "")
	e := f.run("launch", "")
	if e.PID <= 0 {
		t.Fatal(e)
	}
	f.run("update", "busy")
	// Windows process startup and handle teardown can take longer under load.
	r := f.req
	r.Action = "check"
	deadline := time.Now().Add(15 * time.Second)
	for {
		ev, _ := execute(context.Background(), r, nil, &http.Client{Transport: f})
		if ev.Code != "busy" {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("game lock was not released")
		}
		time.Sleep(100 * time.Millisecond)
	}
	if b, _ := os.ReadFile(filepath.Join(f.req.InstallDir, "ran.txt")); string(b) != "ok" {
		t.Fatalf("game exit or leaked environment")
	}
	f.run("check", "")
}
