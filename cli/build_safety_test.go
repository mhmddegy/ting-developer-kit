package main

import (
	"bytes"
	"context"
	"encoding/binary"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func fixturePE() []byte {
	b := make([]byte, 128)
	copy(b, "MZ")
	b[60] = 64
	copy(b[64:], "PE\x00\x00\x64\x86")
	return b
}

func TestTargetHeaders(t *testing.T) {
	pe := fixturePE()
	elf := make([]byte, 64)
	copy(elf, "\x7fELF\x02\x01")
	elf[18] = 62
	check := func(data []byte, platform string) {
		t.Helper()
		for _, want := range []string{"windows-x64", "linux-x64"} {
			if matchesBuildTarget(bytes.NewReader(data), want) != (want == platform) {
				t.Fatalf("wrong classification for %s as %s", platform, want)
			}
		}
	}
	check(pe, "windows-x64")
	check(elf, "linux-x64")
	check([]byte("#!/usr/bin/env bash\n"), "linux-x64")
	check([]byte("#!\n"), "")
	check([]byte("\xcf\xfa\xed\xfe\x07\x00\x00\x01"), "")
	check(pe[:68], "")
	binary.LittleEndian.PutUint32(pe[60:], 0xffffffff)
	check(pe, "")
	pe = fixturePE()
	binary.LittleEndian.PutUint16(pe[68:], 0xaa64)
	check(pe, "")
	elf[18] = 183
	check(elf, "")
}

func TestPrivateBuildEntries(t *testing.T) {
	for _, name := range []string{".env", ".ENV.local", ".git/config", ".hg/index", ".svn/source", ".npmrc", ".pypirc", ".netrc", ".ssh/file", ".aws/credentials", "id_rsa", "id_ed25519", "ID_ECDSA", "a.pfx", "a.p12", "secret.KEY", "Main.uproject", "project.godot", "ProjectSettings/ProjectVersion.txt"} {
		path := "nested/" + name
		if safeRelative(path) {
			t.Fatalf("accepted %s", path)
		}
		dest, err := testUnpack(t, makeZip(t, []zipFixture{{path, "dummy", 0}}), 1<<20, 1<<20, 100)
		if err == nil {
			t.Fatal("extracted", name)
		}
		if _, err := os.Stat(dest); !os.IsNotExist(err) {
			t.Fatal("created destination")
		}
	}
	for _, name := range []string{".assets/font", ".envmap", "data/keyboard.keymap", "content/keys.png", "cert.pem", ".gitkeep", "id_rsa.pub"} {
		if !safeRelative(name) {
			t.Fatal("blocked game asset", name)
		}
	}
	root := filepath.Join(t.TempDir(), ".GiT")
	if err := os.Mkdir(root, 0700); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(root, "config")
	if err := os.WriteFile(file, []byte("dummy"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := inspectFolder(root, 10000, 30, 30); err == nil {
		t.Fatal("accepted selected root")
	}
	if src, err := openUploadSource(context.Background(), file, 0, io.Discard); err == nil {
		src.file.Close()
		t.Fatal("accepted direct upload")
	}
}

func TestRejectUnsafeDraftBeforeRequest(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { t.Error("unexpected request") }))
	defer srv.Close()
	root := t.TempDir()
	pe := fixturePE()
	binary.LittleEndian.PutUint16(pe[68:], 0xaa64)
	for _, stage := range []string{"[PLATFORM]", "[PRIVATE_FILE]"} {
		if stage == "[PRIVATE_FILE]" {
			pe = fixturePE()
			if err := os.WriteFile(filepath.Join(root, ".env.SECRET_STUB"), []byte("fixture"), 0600); err != nil {
				t.Fatal(err)
			}
		}
		if err := os.WriteFile(filepath.Join(root, "game.exe"), pe, 0600); err != nil {
			t.Fatal(err)
		}
		for i, lang := range cliLocales {
			_, help, _ := invokeLocalizedCLI("-locale", lang, "upload", "transfer", "--help")
			if !strings.Contains(help, cliLanguage(i).text("transferRetry")) || strings.Contains(help, cliLanguage(i).text("resume")) {
				t.Fatalf("bad help %s", lang)
			}
			for _, platform := range []string{"windows-x64", "linux-x64"} {
				for _, cmd := range [][]string{{"draft", "create"}, {"publish"}} {
					flags := append([]string{"-locale", lang}, cmd...)
					flags = append(flags, "-base", srv.URL, "-allow-loopback", "-game", sampleGame, "-request-id", sampleRequest, "-platform", platform, "-dir", root, "-executable", "game.exe")
					var out, diag bytes.Buffer
					if runCLI(flags, fixtureInput(), &out, &diag) == 0 || out.Len() != 0 || !strings.Contains(diag.String(), stage) || strings.Contains(diag.String(), "SECRET_STUB") {
						t.Fatalf("%s %s %s %v", lang, platform, stage, diag.String())
					}
				}
			}
		}
	}
}
