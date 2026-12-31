package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"os"
)

// The source must remain trusted and quiescent; metadata checks are not a snapshot.
func inspectR2UploadFile(name string, diagnostic io.Writer) (int64, string, error) {
	return inspectR2UploadFileContext(context.Background(), name, diagnostic)
}

type contextReader struct {
	ctx    context.Context
	reader io.Reader
}

func (r contextReader) Read(p []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.reader.Read(p)
}

func inspectR2UploadFileContext(ctx context.Context, name string, diagnostic io.Writer) (int64, string, error) {
	src, err := openUploadSource(ctx, name, 0, diagnostic)
	if err != nil {
		return 0, "", err
	}
	defer src.file.Close()
	return src.info.Size(), src.hash, nil
}

// Keep the verified handle through reservation and transfer. A fresh path
// lookup cannot silently substitute a different file between those phases.
type uploadSource struct {
	file *os.File
	info os.FileInfo
	hash string
}

func (s *uploadSource) unchanged() bool {
	opened, e := s.file.Stat()
	current, e2 := os.Lstat(s.file.Name())
	if e != nil || e2 != nil {
		return false
	}
	for _, info := range []os.FileInfo{opened, current} {
		if !info.Mode().IsRegular() || isLinkOrReparse(info) || !os.SameFile(s.info, info) || info.Size() != s.info.Size() || !info.ModTime().Equal(s.info.ModTime()) {
			return false
		}
	}
	return true
}

func (s *uploadSource) digest(ctx context.Context, diagnostic io.Writer) (string, error) {
	size := s.info.Size()
	var reader io.Reader = contextReader{ctx, io.NewSectionReader(s.file, 0, size+1)}
	if diagnostic != nil {
		reader = &prepareProgress{reader: reader, out: diagnostic, path: s.file.Name(), total: size, next: 64 * 1024 * 1024}
	}
	h := sha256.New()
	n, err := io.CopyBuffer(h, reader, make([]byte, 32*1024))
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if err != nil || n != size || !s.unchanged() {
		return "", errors.New("source changed or could not be read")
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func openUploadSource(ctx context.Context, name string, expectedSize int64, diagnostic io.Writer) (*uploadSource, error) {
	if err := checkSelectedPath(name); err != nil {
		return nil, err
	}
	before, err := os.Lstat(name)
	if err != nil || !before.Mode().IsRegular() || isLinkOrReparse(before) || before.Size() < 1 || before.Size() > maxPrepareBytes {
		return nil, errors.New("source must be a nonempty regular file within the upload limit")
	}
	if expectedSize > 0 && before.Size() != expectedSize {
		return nil, errors.New("source must be a regular file matching the upload size")
	}
	f, err := os.Open(name)
	if err != nil {
		return nil, errors.New("could not open source file")
	}
	src := &uploadSource{file: f, info: before}
	if !src.unchanged() {
		f.Close()
		return nil, errors.New("source changed before reading")
	}
	src.hash, err = src.digest(ctx, diagnostic)
	if err != nil {
		f.Close()
		return nil, err
	}
	return src, nil
}
