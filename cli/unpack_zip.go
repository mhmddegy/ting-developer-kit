package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"time"
)

const maxZipDirectory = 16 * 1024 * 1024

// preflightZip limits archive/zip's central-directory allocations before it parses untrusted input.
// Only single-disk ZIP/ZIP64 archives with an ordinary, non-prefixed directory are accepted.
func preflightZip(r io.ReaderAt, size int64) (int, int64, error) {
	bad := func() (int, int64, error) { return 0, 0, errors.New("invalid or unsupported ZIP directory") }
	if size < 22 {
		return bad()
	}
	tailSize := min(size, int64(65*1024))
	tail := make([]byte, tailSize)
	if _, err := r.ReadAt(tail, size-tailSize); err != nil {
		return bad()
	}
	sig := []byte{'P', 'K', 5, 6}
	pos := -1
	for i := len(tail) - 22; i >= 0; i-- {
		if bytes.Equal(tail[i:i+4], sig) {
			if i+22+int(binary.LittleEndian.Uint16(tail[i+20:i+22])) > len(tail) {
				return bad()
			}
			pos = i
			break
		}
	}
	if pos < 0 {
		return bad()
	}
	e := tail[pos:]
	endOffset := uint64(size - tailSize + int64(pos))
	u16 := binary.LittleEndian.Uint16
	u32 := binary.LittleEndian.Uint32
	u64 := binary.LittleEndian.Uint64
	if u16(e[4:]) != 0 || u16(e[6:]) != 0 || u16(e[8:]) != u16(e[10:]) {
		return bad()
	}
	count := uint64(u16(e[10:]))
	dirSize := uint64(u32(e[12:]))
	dirOffset := uint64(u32(e[16:]))
	// An individual entry may require ZIP64 while every classic directory field fits.
	const max16, max32 = 0xffff, 0xffffffff
	if count == max16 || dirSize == max32 || dirOffset == max32 || pos >= 20 && u32(tail[pos-20:]) == 0x07064b50 {
		if endOffset < 20 {
			return bad()
		}
		loc := make([]byte, 20)
		if _, err := r.ReadAt(loc, int64(endOffset-20)); err != nil || u32(loc) != 0x07064b50 || u32(loc[4:]) != 0 || u32(loc[16:]) != 1 {
			return bad()
		}
		offset := u64(loc[8:])
		if offset > endOffset-20 || offset > uint64(size)-56 {
			return bad()
		}
		z := make([]byte, 56)
		if _, err := r.ReadAt(z, int64(offset)); err != nil || u32(z) != 0x06064b50 || u64(z[4:]) != 44 || u32(z[16:]) != 0 || u32(z[20:]) != 0 || u64(z[24:]) != u64(z[32:]) || offset+56 != endOffset-20 {
			return bad()
		}
		if count != max16 && count != u64(z[32:]) || dirSize != max32 && dirSize != u64(z[40:]) || dirOffset != max32 && dirOffset != u64(z[48:]) {
			return bad()
		}
		count = u64(z[32:])
		dirSize = u64(z[40:])
		dirOffset = u64(z[48:])
		endOffset = offset
	}
	if count < 1 || count > maxPrepareEntries || dirSize > maxZipDirectory || dirOffset > endOffset || dirSize != endOffset-dirOffset {
		return bad()
	}
	directory := io.NewSectionReader(r, int64(dirOffset), int64(dirSize))
	header := make([]byte, 46)
	var used uint64
	for i := uint64(0); i < count; i++ {
		if _, err := io.ReadFull(directory, header); err != nil || u32(header) != 0x02014b50 {
			return bad()
		}
		extra := uint64(u16(header[28:])) + uint64(u16(header[30:])) + uint64(u16(header[32:]))
		used += 46 + extra
		if used > dirSize {
			return bad()
		}
		if _, err := io.CopyN(io.Discard, directory, int64(extra)); err != nil {
			return bad()
		}
	}
	if used != dirSize {
		return bad()
	}
	return int(count), int64(dirOffset), nil
}

// zipMetadataSnapshot pins the validated directory and footer while file contents stream from source.
type zipMetadataSnapshot struct {
	source io.ReaderAt
	offset int64
	suffix []byte
}

func (s *zipMetadataSnapshot) ReadAt(p []byte, offset int64) (int, error) {
	if offset < 0 {
		return 0, errors.New("negative ZIP offset")
	}
	if offset >= s.offset {
		return bytes.NewReader(s.suffix).ReadAt(p, offset-s.offset)
	}
	prefix := min(int64(len(p)), s.offset-offset)
	n, err := s.source.ReadAt(p[:prefix], offset)
	if err != nil {
		return n, err
	}
	if n == len(p) {
		return n, nil
	}
	more, err := bytes.NewReader(s.suffix).ReadAt(p[n:], 0)
	return n + more, err
}
func guardedZipReader(source io.ReaderAt, size int64, maxEntries int) (*zip.Reader, error) {
	count, offset, err := preflightZip(source, size)
	if err != nil {
		return nil, err
	}
	if count > maxEntries {
		return nil, errors.New("ZIP entry limit exceeded")
	}
	if offset < 0 || size-offset > maxZipDirectory+65*1024+76 {
		return nil, errors.New("ZIP metadata exceeds limit")
	}
	suffix := make([]byte, size-offset)
	if _, err := source.ReadAt(suffix, offset); err != nil {
		return nil, errors.New("cannot read ZIP metadata")
	}
	snapshot := &zipMetadataSnapshot{source: source, offset: offset, suffix: suffix}
	verified, verifiedOffset, err := preflightZip(snapshot, size)
	if err != nil || verified != count || verifiedOffset != offset {
		return nil, errors.New("ZIP metadata changed")
	}
	reader, err := zip.NewReader(snapshot, size)
	if err != nil || len(reader.File) != count {
		return nil, errors.New("invalid ZIP directory")
	}
	return reader, nil
}

type zipNode struct {
	name                string
	directory, explicit bool
}

type contextZipReaderAt struct {
	ctx    context.Context
	source io.ReaderAt
}

func (r contextZipReaderAt) ReadAt(p []byte, offset int64) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.source.ReadAt(p, offset)
}

type contextZipReader struct {
	ctx    context.Context
	source io.Reader
}

func (r contextZipReader) Read(p []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.source.Read(p)
}

type unpackProgress struct {
	reader            io.Reader
	out               io.Writer
	path              string
	total, read, next int64
}

func (p *unpackProgress) Read(buffer []byte) (int, error) {
	n, err := p.reader.Read(buffer)
	p.read += int64(n)
	if n > 0 && (p.read >= p.next || p.read == p.total) {
		fmt.Fprintf(p.out, "Extracting %q: %d / %d bytes (not yet verified)\n", p.path, p.read, p.total)
		p.next = p.read + 64*1024*1024
	}
	return n, err
}
func unpackZip(archivePath, destination string, maxArchive, maxExtracted int64, maxEntries int) (int, error) {
	return unpackZipWithProgress(archivePath, destination, maxArchive, maxExtracted, maxEntries, nil)
}
func unpackZipWithProgress(archivePath, destination string, maxArchive, maxExtracted int64, maxEntries int, progress io.Writer) (int, error) {
	return unpackZipContext(context.Background(), archivePath, destination, maxArchive, maxExtracted, maxEntries, progress)
}
func unpackZipContext(ctx context.Context, archivePath, destination string, maxArchive, maxExtracted int64, maxEntries int, progress io.Writer) (int, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	if maxArchive < 1 || maxArchive > maxPrepareBytes || maxExtracted < 1 || maxExtracted > maxPrepareBytes || maxEntries < 1 || maxEntries > maxPrepareEntries {
		return 0, errors.New("limits exceed ZIP preparation bounds")
	}
	info, err := os.Lstat(archivePath)
	if err != nil {
		return 0, err
	}
	if !info.Mode().IsRegular() || isLinkOrReparse(info) || info.Size() < 1 || info.Size() > maxArchive {
		return 0, errors.New("archive must be a regular non-link file within the compressed limit")
	}
	f, err := os.Open(archivePath)
	if err != nil {
		return 0, err
	}
	defer f.Close()
	opened, err := f.Stat()
	if err != nil || !os.SameFile(info, opened) || opened.Size() != info.Size() {
		return 0, errors.New("archive changed before reading")
	}
	reader, err := guardedZipReader(contextZipReaderAt{ctx: ctx, source: f}, info.Size(), maxEntries)
	if err != nil {
		if ctx.Err() != nil {
			return 0, ctx.Err()
		}
		return 0, err
	}
	nodes := map[string]zipNode{}
	var total int64
	files := 0
	add := func(name string, dir, explicit bool) error {
		key := strings.ToLower(name)
		if previous, ok := nodes[key]; ok {
			if previous.name != name || previous.directory != dir || (!dir || previous.explicit && explicit) {
				return errors.New("ZIP path collision")
			}
			if explicit {
				previous.explicit = true
				nodes[key] = previous
			}
			return nil
		}
		nodes[key] = zipNode{name, dir, explicit}
		if len(nodes) > maxEntries {
			return errors.New("ZIP filesystem entry limit exceeded")
		}
		return nil
	}
	for _, entry := range reader.File {
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		dir := strings.HasSuffix(entry.Name, "/")
		name := strings.TrimSuffix(entry.Name, "/")
		if err := checkBuildPath(name); err != nil {
			return 0, err
		}
		if !safeRelative(name) || entry.Flags&1 != 0 || (entry.Method != zip.Store && entry.Method != zip.Deflate) || dir != entry.FileInfo().IsDir() || (!dir && !entry.Mode().IsRegular()) || entry.Mode()&os.ModeSymlink != 0 {
			return 0, errors.New("unsafe or unsupported ZIP entry")
		}
		if dir && (entry.UncompressedSize64 != 0 || entry.CompressedSize64 != 0) {
			return 0, errors.New("invalid ZIP directory entry")
		}
		parts := strings.Split(name, "/")
		for i := 1; i < len(parts); i++ {
			if err := add(strings.Join(parts[:i], "/"), true, false); err != nil {
				return 0, err
			}
		}
		if err := add(name, dir, true); err != nil {
			return 0, err
		}
		if !dir {
			offset, offsetErr := entry.DataOffset()
			if offsetErr != nil || offset < 0 || offset > info.Size() || entry.CompressedSize64 > uint64(info.Size()-offset) {
				return 0, errors.New("invalid ZIP data bounds")
			}
			if entry.UncompressedSize64 > uint64(maxExtracted-total) {
				return 0, errors.New("ZIP extracted byte limit exceeded")
			}
			total += int64(entry.UncompressedSize64)
			files++
		}
	}
	if files == 0 {
		return 0, errors.New("ZIP contains no files")
	}
	target, err := filepath.Abs(destination)
	if err != nil {
		return 0, err
	}
	parent := filepath.Dir(target)
	for current := parent; ; current = filepath.Dir(current) {
		part, err := os.Lstat(current)
		if err != nil || !part.IsDir() || isLinkOrReparse(part) {
			return 0, errors.New("destination parent must exist and contain no links")
		}
		next := filepath.Dir(current)
		if next == current {
			break
		}
	}
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	if err := os.Mkdir(target, 0700); err != nil {
		return 0, errors.New("destination must be a new directory")
	}
	markerPath := filepath.Join(target, incompleteZipMarker)
	marker, err := os.OpenFile(markerPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return 0, fmt.Errorf("partial extraction in %s: cannot create incomplete marker", target)
	}
	_, markerErr := marker.WriteString("Extraction is incomplete. Do not publish this folder.\n")
	if markerErr == nil {
		markerErr = marker.Sync()
	}
	if closeErr := marker.Close(); markerErr == nil {
		markerErr = closeErr
	}
	if markerErr != nil {
		return 0, fmt.Errorf("partial extraction in %s: cannot write incomplete marker", target)
	}
	for _, entry := range reader.File {
		if err := ctx.Err(); err != nil {
			return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
		}
		name := strings.TrimSuffix(entry.Name, "/")
		out := filepath.Join(target, filepath.FromSlash(name))
		if strings.HasSuffix(entry.Name, "/") {
			if err := os.MkdirAll(out, 0700); err != nil {
				return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(out), 0700); err != nil {
			return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
		}
		source, err := entry.Open()
		if err != nil {
			return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
		}
		dest, err := os.OpenFile(out, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			source.Close()
			return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
		}
		var input io.Reader = contextZipReader{ctx: ctx, source: io.LimitReader(source, int64(entry.UncompressedSize64)+1)}
		if progress != nil {
			input = &unpackProgress{reader: input, out: progress, path: name, total: int64(entry.UncompressedSize64), next: 64 * 1024 * 1024}
		}
		n, copyErr := io.CopyBuffer(dest, input, make([]byte, 32*1024))
		sourceErr := source.Close()
		destErr := dest.Close()
		if err := ctx.Err(); err != nil {
			return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
		}
		if copyErr != nil || sourceErr != nil || destErr != nil || n != int64(entry.UncompressedSize64) {
			return 0, fmt.Errorf("partial extraction in %s: corrupt or truncated ZIP entry", target)
		}
	}
	after, err := f.Stat()
	current, currentErr := os.Lstat(archivePath)
	if err != nil || currentErr != nil || isLinkOrReparse(current) || !os.SameFile(info, after) || !os.SameFile(info, current) || after.Size() != info.Size() || current.Size() != info.Size() || !after.ModTime().Equal(info.ModTime()) || !current.ModTime().Equal(info.ModTime()) {
		return 0, fmt.Errorf("partial extraction in %s: archive changed", target)
	}
	if err := ctx.Err(); err != nil {
		return 0, fmt.Errorf("partial extraction in %s: %w", target, err)
	}
	if err := os.Remove(markerPath); err != nil {
		return 0, fmt.Errorf("partial extraction in %s: cannot remove incomplete marker", target)
	}
	return files, nil
}
func runUnpackZip(args []string, out, diagnostic io.Writer) error {
	flags := flag.NewFlagSet("unpack-zip", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	archive := flags.String("archive", "", "ZIP file")
	dest := flags.String("dest", "", "new directory")
	compressed := flags.Int64("max-archive-bytes", 1024*1024*1024, "maximum archive bytes")
	extracted := flags.Int64("max-extracted-bytes", 1024*1024*1024, "maximum extracted bytes")
	entries := flags.Int("max-entries", 10000, "maximum ZIP entries")
	showProgress := flags.Bool("progress", false, "report extraction progress to standard error")
	maxSeconds := flags.Int("max-seconds", 21600, "extraction time limit in seconds (1 to 86400)")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if *archive == "" || *dest == "" || flags.NArg() != 0 {
		return errors.New("provide -archive and -dest")
	}
	if *maxSeconds < 1 || *maxSeconds > 86400 {
		return errors.New("max-seconds must be between 1 and 86400")
	}
	var progress io.Writer
	if *showProgress {
		progress = diagnostic
	}
	signalContext, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	ctx, cancel := context.WithTimeout(signalContext, time.Duration(*maxSeconds)*time.Second)
	defer cancel()
	count, err := unpackZipContext(ctx, *archive, *dest, *compressed, *extracted, *entries, progress)
	if err != nil {
		return err
	}
	return json.NewEncoder(out).Encode(map[string]int{"files": count})
}
