package main

import (
	"errors"
	"strings"
)

type draftInventory struct {
	Version          int            `json:"version"`
	Files            []preparedFile `json:"files"`
	Executable       string         `json:"executable"`
	WorkingDirectory string         `json:"workingDirectory"`
}

var validTargetPlatforms = map[string]bool{
	"windows-x64": true,
	"linux-x64":   true,
}

func normalizeTargetPlatform(raw string) (string, error) {
	p := strings.TrimSpace(raw)
	if p == "" {
		return "windows-x64", nil
	}
	if p == "macos-arm64" || p == "macos-x64" {
		return "", errors.New("macOS support is coming soon")
	}
	if !validTargetPlatforms[p] {
		return "", errors.New("platform must be windows-x64 or linux-x64")
	}
	return p, nil
}

func draftPaths(files []preparedFile, executable, workingDirectory string) (string, string, error) {
	return draftPathsForPlatform(files, executable, workingDirectory, "windows-x64")
}

func draftPathsForPlatform(files []preparedFile, executable, workingDirectory, platform string) (string, string, error) {
	cleanPlatform, err := normalizeTargetPlatform(platform)
	if err != nil {
		return "", "", err
	}
	isWindows := cleanPlatform == "windows-x64"
	if len(files) == 0 || !safeRelative(executable) {
		if isWindows {
			return "", "", errors.New("executable must be a safe relative EXE included in the folder")
		}
		return "", "", errors.New("executable must be a safe relative file included in the folder")
	}
	if isWindows && !strings.HasSuffix(strings.ToLower(executable), ".exe") {
		return "", "", errors.New("executable must be a safe relative EXE included in the folder")
	}
	if !isWindows && strings.HasSuffix(strings.ToLower(executable), ".exe") {
		return "", "", errTarget
	}
	canonicalExe := ""
	directories := map[string]string{}
	for _, file := range files {
		if file.Path == executable {
			canonicalExe = file.Path
		} else if canonicalExe == "" && strings.EqualFold(file.Path, executable) {
			canonicalExe = file.Path
		}
		parts := strings.Split(file.Path, "/")
		for i := 1; i < len(parts); i++ {
			dir := strings.Join(parts[:i], "/")
			directories[strings.ToLower(dir)] = dir
		}
	}
	if canonicalExe == "" {
		if isWindows {
			return "", "", errors.New("executable must be a safe relative EXE included in the folder")
		}
		return "", "", errors.New("executable must be a safe relative file included in the folder")
	}
	if workingDirectory == "." {
		return canonicalExe, ".", nil
	}
	if !safeRelative(workingDirectory) {
		return "", "", errors.New("working directory must be a safe relative directory containing a listed file")
	}
	canonicalDir, ok := directories[strings.ToLower(workingDirectory)]
	if !ok {
		return "", "", errors.New("working directory must be a safe relative directory containing a listed file")
	}
	return canonicalExe, canonicalDir, nil
}
