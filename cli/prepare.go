package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// Kept in sync with config/platform.json (enforced by TestPrepareLimitsMatchPlatformConfig).
const maxPrepareBytes int64 = 150_000_000_000
const maxPrepareEntries = 10000
const incompleteZipMarker = ".ting-unpack-incomplete"

// Mirror the public draft inventory rules. Paths are printable ASCII with neither
// quotes nor backslashes. JSON.stringify therefore writes their bytes literally
// (unlike Go's default HTML escaping for ampersands). The row already includes
// URL quotes. The service still enforces the final signed envelope size.
const maxEnvelopeBytes = 4 * 1024 * 1024
const maxDeliveryURLBytes = 2048
const manifestHeaderBytes = 512
const envelopeMetadataBytes = 1024
const deliveryURLBytes = len("https://ting.gg/api/v1/releases/") + 36 + len("/objects/") + 36

func addManifestFile(budget int, path string, size int64) int {
	return budget + len(`{"path":"","size":,"sha256":"","url":""}`) + len(path) +
		len(strconv.FormatInt(size, 10)) + 64 + deliveryURLBytes + 1
}

func manifestFits(budget int) bool {
	return 4*((budget+2)/3)+envelopeMetadataBytes < maxEnvelopeBytes
}

var reservedWindows = regexp.MustCompile(`(?i)^(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9]|LPT[1-9])$`)

type preparedFile struct {
	Path   string `json:"path"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}
type preparedFolder struct {
	Version    int            `json:"version"`
	TotalBytes int64          `json:"totalBytes"`
	Files      []preparedFile `json:"files"`
}

func safeRelative(p string) bool {
	if checkBuildPath(p) != nil {
		return false
	}
	if strings.EqualFold(strings.SplitN(p, "/", 2)[0], incompleteZipMarker) || p == "" || len(p) > 240 || strings.HasPrefix(p, "/") || strings.HasSuffix(p, "/") || strings.Contains(p, "\\") {
		return false
	}
	for _, part := range strings.Split(p, "/") {
		if part == "" || part == "." || part == ".." || strings.HasSuffix(part, " ") || strings.HasSuffix(part, ".") {
			return false
		}
		for _, r := range part {
			if r < 32 || r > 126 || strings.ContainsRune(`<>:"|?*`, r) {
				return false
			}
		}
		stem := strings.TrimRight(strings.SplitN(part, ".", 2)[0], " ")
		if reservedWindows.MatchString(stem) {
			return false
		}
	}
	return true
}

func inspectFolder(root string, maxBytes int64, maxFiles, maxEntries int) (preparedFolder, error) {
	return inspectFolderWithProgress(root, maxBytes, maxFiles, maxEntries, nil)
}

type prepareProgress struct {
	reader            io.Reader
	out               io.Writer
	path              string
	total, read, next int64
}

func (p *prepareProgress) Read(buffer []byte) (int, error) {
	n, err := p.reader.Read(buffer)
	p.read += int64(n)
	if n > 0 && (p.read >= p.next || p.read == p.total) {
		fmt.Fprintf(p.out, "Hashed %q: %d / %d bytes\n", p.path, p.read, p.total)
		p.next = p.read + 64*1024*1024
	}
	return n, err
}

func inspectFolderWithProgress(root string, maxBytes int64, maxFiles, maxEntries int, progress io.Writer) (preparedFolder, error) {
	return inspectFolderWithProgressContext(context.Background(), root, maxBytes, maxFiles, maxEntries, progress, "", "")
}

func inspectFolderWithProgressContext(ctx context.Context, root string, maxBytes int64, maxFiles, maxEntries int, progress io.Writer, executable, platform string) (preparedFolder, error) {
	result := preparedFolder{Version: 1, Files: []preparedFile{}}
	if err := checkSelectedPath(root); err != nil {
		return result, err
	}
	if absolute, err := filepath.Abs(root); err != nil || filepath.Dir(absolute) == absolute {
		return result, errors.New("root must be a dedicated output directory")
	}
	if maxBytes <= 0 || maxBytes > maxPrepareBytes || maxFiles <= 0 || maxFiles > maxPrepareEntries || maxEntries <= 0 || maxEntries > maxPrepareEntries {
		return result, errors.New("limits exceed preparation bounds")
	}
	rootInfo, err := os.Lstat(root)
	if err != nil {
		return result, err
	}
	if !rootInfo.IsDir() || isLinkOrReparse(rootInfo) {
		return result, errors.New("root must be a real directory, not a link or reparse point")
	}
	seen := map[string]bool{}
	entries := 0
	budget := manifestHeaderBytes
	buffer := make([]byte, 32*1024)
	err = filepath.WalkDir(root, func(name string, entry fs.DirEntry, walkErr error) error {
		if err := ctx.Err(); err != nil {
			return err
		}
		if walkErr != nil {
			return walkErr
		}
		if name == root {
			return nil
		}
		entries++
		if entries > maxEntries {
			return errors.New("entry limit exceeded")
		}
		rel, err := filepath.Rel(root, name)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		if err := checkBuildPath(rel); err != nil {
			return err
		}
		if len(rel) > 240 || strings.IndexFunc(rel, func(r rune) bool { return r < 32 || r > 126 }) >= 0 {
			return errors.New("unsupported filename; use printable ASCII paths up to 240 bytes")
		}
		if !safeRelative(rel) {
			return fmt.Errorf("unsafe Windows path: %q", rel)
		}
		folded := strings.ToLower(rel)
		if seen[folded] {
			return fmt.Errorf("case-insensitive path collision: %q", rel)
		}
		seen[folded] = true
		info, err := os.Lstat(name)
		if err != nil {
			return err
		}
		if isLinkOrReparse(info) {
			return fmt.Errorf("link or reparse point rejected: %q", rel)
		}
		if info.IsDir() {
			return nil
		}
		if !info.Mode().IsRegular() {
			return fmt.Errorf("non-regular file rejected: %q", rel)
		}
		if len(result.Files) >= maxFiles {
			return errors.New("file count limit exceeded")
		}
		if info.Size() < 0 || info.Size() > maxBytes-result.TotalBytes {
			return errors.New("aggregate byte limit exceeded")
		}
		budget = addManifestFile(budget, rel, info.Size())
		if !manifestFits(budget) {
			return fmt.Errorf("inventory exceeds signed manifest size limit at file %d; reduce file count or shorten paths", len(result.Files)+1)
		}
		f, err := os.Open(name)
		if err != nil {
			return err
		}
		opened, err := f.Stat()
		if err != nil {
			f.Close()
			return err
		}
		if !opened.Mode().IsRegular() || isLinkOrReparse(opened) || !os.SameFile(info, opened) {
			f.Close()
			return fmt.Errorf("file changed before reading: %q", rel)
		}
		if executable != "" && strings.EqualFold(executable, rel) && !matchesBuildTarget(f, platform) {
			f.Close()
			return errTarget
		}
		hash := sha256.New()
		var source io.Reader = contextReader{ctx, io.LimitReader(f, info.Size()+1)}
		if progress != nil {
			source = &prepareProgress{reader: source, out: progress, path: rel, total: info.Size(), next: 64 * 1024 * 1024}
		}
		n, copyErr := io.CopyBuffer(hash, source, buffer)
		after, statErr := f.Stat()
		closeErr := f.Close()
		if copyErr != nil {
			return copyErr
		}
		if statErr != nil {
			return statErr
		}
		if closeErr != nil {
			return closeErr
		}
		current, err := os.Lstat(name)
		if err != nil {
			return err
		}
		if n != info.Size() || !os.SameFile(info, after) || !os.SameFile(info, current) || isLinkOrReparse(current) || after.Size() != info.Size() || !after.ModTime().Equal(info.ModTime()) || current.Size() != info.Size() || !current.ModTime().Equal(info.ModTime()) {
			return fmt.Errorf("file changed while reading: %q", rel)
		}
		result.TotalBytes += n
		result.Files = append(result.Files, preparedFile{Path: rel, Size: n, SHA256: hex.EncodeToString(hash.Sum(nil))})
		return nil
	})
	if err != nil {
		return preparedFolder{}, err
	}
	if len(result.Files) == 0 {
		return preparedFolder{}, errors.New("folder contains no files")
	}
	sort.Slice(result.Files, func(i, j int) bool { return result.Files[i].Path < result.Files[j].Path })
	return result, nil
}

func runPrepare(args []string, out, diagnostic io.Writer) error {
	flags := flag.NewFlagSet("prepare", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	root := flags.String("dir", "", "trusted build folder")
	maxBytes := flags.Int64("max-bytes", 100*1024*1024, "maximum aggregate file bytes (preparation cap 150 GB)")
	maxFiles := flags.Int("max-files", 1000, "maximum number of files (cap 10000)")
	maxEntries := flags.Int("max-entries", 2000, "maximum files and directories (cap 10000)")
	showProgress := flags.Bool("progress", false, "report hashing progress to standard error")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if *root == "" || flags.NArg() != 0 {
		return errors.New("provide -dir and optional limits")
	}
	var progress io.Writer
	if *showProgress {
		progress = diagnostic
	}
	result, err := inspectFolderWithProgress(filepath.Clean(*root), *maxBytes, *maxFiles, *maxEntries, progress)
	if err != nil {
		return err
	}
	encoder := json.NewEncoder(out)
	encoder.SetIndent("", "  ")
	return encoder.Encode(result)
}
