package main

import (
	"bytes"
	"encoding/binary"
	"errors"
	"io"
	"path/filepath"
	"strings"
)

// Only return a fixed pattern. Neither user paths nor credentials belong in CI logs.
type privatePath string

func (p privatePath) Error() string { return "private build entry " + string(p) }

func checkBuildPath(path string) error {
	for _, part := range strings.Split(strings.ToLower(path), "/") {
		switch part {
		case ".env", ".git", ".hg", ".svn", ".npmrc", ".pypirc", ".netrc", ".ssh", ".aws",
			"id_rsa", "id_ed25519", "id_ecdsa", "project.godot", "export_presets.cfg",
			"editorperprojectusersettings.ini", "projectsettings":
			return privatePath(part)
		}
		if strings.HasPrefix(part, ".env.") {
			return privatePath(".env.*")
		}
		switch ext := filepath.Ext(part); ext {
		case ".pfx", ".p12", ".key", ".uproject":
			return privatePath("*" + ext)
		}
	}
	return nil
}

func checkSelectedPath(path string) error {
	full, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	return checkBuildPath(filepath.ToSlash(full))
}

var errTarget = errors.New("executable header does not match the target")

// Check the same open file used for hashing. Never load or run publisher code.
func matchesBuildTarget(source io.ReaderAt, platform string) bool {
	var head [256]byte
	n, err := source.ReadAt(head[:], 0)
	if err != nil && err != io.EOF {
		return false
	}
	le := binary.LittleEndian
	switch platform {
	case "windows-x64":
		if n < 64 || string(head[:2]) != "MZ" {
			return false
		}
		pos := le.Uint32(head[60:])
		if pos < 64 || pos > 65536-6 {
			return false
		}
		var pe [6]byte
		_, err := source.ReadAt(pe[:], int64(pos))
		return err == nil && string(pe[:4]) == "PE\x00\x00" && le.Uint16(pe[4:]) == 0x8664
	case "linux-x64":
		if n >= 20 && string(head[:6]) == "\x7fELF\x02\x01" {
			return le.Uint16(head[18:]) == 62
		}
		if n < 4 || string(head[:2]) != "#!" {
			return false
		}
		line, _, end := bytes.Cut(head[2:n], []byte{'\n'})
		line = bytes.TrimLeft(line, " \t")
		return (end || n < len(head)) && len(line) > 1 && line[0] == '/' && !bytes.ContainsAny(line, "\r\x00")
	}
	return false
}
