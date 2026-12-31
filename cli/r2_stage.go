package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"time"
)

func runR2Stage(args []string, in io.Reader, out, diagnostic io.Writer) (runErr error) {
	f := flag.NewFlagSet("upload stage", flag.ContinueOnError)
	f.SetOutput(diagnostic)
	base := f.String("base", "https://ting.gg", "publisher API origin")
	loop := f.Bool("allow-loopback", false, "allow loopback API for tests")
	game := f.String("game", "", "game UUID")
	channel := f.String("channel", "test", "channel")
	request := f.String("request-id", "", "idempotency UUID")
	file := f.String("file", "", "source file")
	maxSeconds := f.Int("max-seconds", 21600, "deadline in seconds")
	partSizeMiB := f.Int64("part-size-mib", 0, "optional explicit part size in MiB (5 to 64)")
	estimatedMbps := f.Float64("estimated-mbps", 0, "optional estimated uplink Mbps for adaptive sizing")
	concurrency := f.Int("concurrency", 2, "bounded part upload concurrency (1 to 4)")
	if err := f.Parse(args); err != nil {
		return err
	}
	if f.NArg() != 0 || !uploadID.MatchString(*game) || !uploadID.MatchString(*request) || (*channel != "test" && *channel != "stable") || *file == "" || *maxSeconds < 1 || *maxSeconds > 86400 {
		return errors.New("stage requires game, request UUID, file, channel, and a deadline from 1 to 86400 seconds")
	}
	if *partSizeMiB != 0 && (*partSizeMiB < 5 || *partSizeMiB > 64) {
		return errors.New("part-size-mib must be between 5 and 64")
	}
	if *estimatedMbps != 0 && (*estimatedMbps <= 0 || *estimatedMbps > 100000) {
		return errors.New("estimated-mbps must be > 0 and <= 100000")
	}
	if *concurrency < 1 || *concurrency > 4 {
		return errors.New("concurrency must be between 1 and 4")
	}
	origin, err := publisherOrigin(*base, *loop)
	if err != nil {
		return err
	}
	ctx, cancel := transferContext(*maxSeconds)
	defer cancel()
	defer func() {
		if runErr != nil && ctx.Err() != nil {
			runErr = errors.New("stage interrupted or timed out; inspect upload status")
		}
	}()

	client, token, err := publisherClientContext(ctx, in, origin)
	if err != nil {
		return err
	}
	defer client.CloseIdleConnections()
	storage := newUploadStorageClient()
	defer storage.CloseIdleConnections()
	return stageFileWithOpts(ctx, client, storage, origin, token, *game, *channel, *request, *file, nil, 5*time.Second, *partSizeMiB, *estimatedMbps, *concurrency, out, diagnostic)
}

func stageR2Upload(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, request, file string, interval time.Duration, out, diagnostic io.Writer) error {
	return stageFileWithOpts(ctx, client, storage, origin, token, game, channel, request, file, nil, interval, 0, 0, 1, out, diagnostic)
}

func stagePreparedUpload(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, request, file string, expected preparedFile, interval time.Duration, out, diagnostic io.Writer) error {
	return stageFileWithOpts(ctx, client, storage, origin, token, game, channel, request, file, &expected, interval, 0, 0, 2, out, diagnostic)
}

func stageFileWithOpts(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, request, file string, expected *preparedFile, interval time.Duration, partSizeMiB int64, estimatedMbps float64, concurrency int, out, diagnostic io.Writer) error {
	if interval <= 0 {
		return errors.New("invalid polling interval")
	}
	var expectedSize int64
	if expected != nil {
		expectedSize = expected.Size
	}
	src, err := openUploadSource(ctx, file, expectedSize, diagnostic)
	if err != nil {
		return err
	}
	defer src.file.Close()
	size, hash := src.info.Size(), src.hash
	if expected != nil && (size != expected.Size || hash != expected.SHA256) {
		return errors.New("source file changed since draft inventory")
	}
	var created struct {
		Status string `json:"status"`
		ID     string `json:"id"`
	}
	payload := map[string]any{"game": game, "channel": channel, "requestId": request, "bytes": size, "sha256": hash}
	if partSizeMiB > 0 {
		payload["partBytes"] = partSizeMiB * 1024 * 1024
	}
	if estimatedMbps > 0 {
		payload["estimatedMbps"] = estimatedMbps
	}
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/uploads", nil, payload, &created); err != nil {
		return err
	}
	if !uploadID.MatchString(created.ID) || !uploadStates[created.Status] {
		return errors.New("invalid reservation response")
	}
	id := created.ID
	fmt.Fprintf(diagnostic, "Upload: %s; reuse the same request ID and unchanged file.\n", id)
	state, err := getUploadStatusContext(ctx, client, origin, token, game, channel, id)
	if err != nil {
		return err
	}
	if state.TotalBytes != size || state.SHA256 != hash || !src.unchanged() {
		return errors.New("upload does not match source file")
	}
	if state.State == "pending" {
		var result struct {
			Status string `json:"status"`
		}
		if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/uploads/"+id, nil, map[string]any{"game": game, "channel": channel, "action": "start"}, &result); err != nil {
			return err
		}
		if result.Status != "open" {
			return errors.New("upload start requires inspection")
		}
		state.State = "open"
	}
	if state.State == "open" {
		plan, pErr := validateServerPlan(state.TotalBytes, state.PartBytes, state.PartCount)
		if pErr != nil {
			return pErr
		}
		if err := transferR2PartsResumable(ctx, client, storage, origin, token, game, channel, id, src.file, plan, src.unchanged, concurrency, interval, diagnostic); err != nil {
			return err
		}
		hashAfter, dErr := src.digest(ctx, nil)
		if dErr != nil || hashAfter != src.hash {
			return errors.New("source changed during transfer; staged content remains unverified")
		}
	} else if !map[string]bool{"staged": true, "measuring": true, "measured": true, "inspecting": true, "completing": true}[state.State] {
		return errors.New("upload requires inspection or recovery")
	}
	return finishR2Upload(ctx, client, origin, token, game, channel, id, interval, out, diagnostic)
}

func transferContext(seconds int) (context.Context, context.CancelFunc) {
	signalContext, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	ctx, cancel := context.WithTimeout(signalContext, time.Duration(seconds)*time.Second)
	return ctx, func() { cancel(); stop() }
}
