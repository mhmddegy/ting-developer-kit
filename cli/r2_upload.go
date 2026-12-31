package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

var uploadStates = map[string]bool{"pending": true, "creating": true, "open": true, "inspecting": true, "completing": true, "completion_unknown": true, "reconciling": true, "staged": true, "measuring": true, "measured": true, "uncertain": true, "cancelled": true, "aborting": true, "abort_unknown": true, "aborted": true, "cleaning": true, "cleanup_unknown": true, "cleaned": true}

func runR2Upload(args []string, in io.Reader, out, diagnostic io.Writer) (runErr error) {
	if len(args) > 0 && args[0] == "stage" {
		return runR2Stage(args[1:], in, out, diagnostic)
	}
	if len(args) == 0 || !map[string]bool{"create": true, "status": true, "start": true, "complete": true, "reconcile": true, "measure": true, "part": true, "transfer": true, "cancel": true, "finish": true}[args[0]] {
		return errors.New("choose create, status, start, part, transfer, complete, reconcile, measure, finish, or cancel")
	}
	action := args[0]
	f := flag.NewFlagSet("upload "+action, flag.ContinueOnError)
	f.SetOutput(diagnostic)
	base := f.String("base", "https://ting.gg", "publisher API origin")
	loop := f.Bool("allow-loopback", false, "allow HTTP loopback for local tests")
	game := f.String("game", "", "game UUID")
	channel := f.String("channel", "test", "test or stable")
	id := f.String("upload", "", "upload UUID")
	request := f.String("request-id", "", "idempotency UUID")
	size := f.Int64("bytes", 0, "file length in bytes")
	hash := f.String("sha256", "", "file SHA-256")
	file := f.String("file", "", "source file for create or transfer")
	part := f.Int64("part", 0, "one-based part number")
	partSizeMiB := f.Int64("part-size-mib", 0, "optional explicit part size in MiB for create (5 to 64)")
	estimatedMbps := f.Float64("estimated-mbps", 0, "optional estimated uplink Mbps for adaptive create sizing")
	concurrency := f.Int("concurrency", 2, "bounded part upload concurrency for transfer (1 to 4)")
	longTransfer := action == "part" || action == "transfer"
	defaultSeconds := 900
	if longTransfer {
		defaultSeconds = 21600
	}
	maxSeconds := f.Int("max-seconds", defaultSeconds, "overall deadline in seconds (1 to 86400)")
	if err := f.Parse(args[1:]); err != nil {
		return err
	}
	if f.NArg() != 0 || !uploadID.MatchString(*game) || (*channel != "test" && *channel != "stable") {
		return errors.New("provide a game UUID and test or stable channel")
	}
	if *maxSeconds < 1 || *maxSeconds > 86400 {
		return errors.New("max-seconds must be between 1 and 86400")
	}
	if *partSizeMiB != 0 && (action != "create" || *partSizeMiB < 5 || *partSizeMiB > 64) {
		return errors.New("part-size-mib is only accepted for create (5 to 64)")
	}
	if *estimatedMbps != 0 && (action != "create" || *estimatedMbps <= 0 || *estimatedMbps > 100000) {
		return errors.New("estimated-mbps is only accepted for create (> 0 and <= 100000)")
	}
	if *concurrency < 1 || *concurrency > 4 {
		return errors.New("concurrency must be between 1 and 4")
	}
	if action != "finish" && !longTransfer {
		f.Visit(func(flag *flag.Flag) {
			if flag.Name == "max-seconds" {
				*maxSeconds = 0
			}
		})
		if *maxSeconds == 0 {
			return errors.New("max-seconds is only accepted for finish, part or transfer")
		}
	}
	if action == "part" {
		if *file == "" || *part < 1 || *part > 10000 {
			return errors.New("part requires a file and one-based part number")
		}
	} else if action == "transfer" {
		if *file == "" || *part != 0 {
			return errors.New("transfer requires a file and no part number")
		}
	} else if action == "create" {
		if *part != 0 || (*file != "" && (*size != 0 || *hash != "")) {
			return errors.New("create accepts either a file or bytes and SHA-256")
		}
	} else if *file != "" || *part != 0 {
		return errors.New("file and part are only accepted for part upload")
	}
	if action == "create" {
		if !uploadID.MatchString(*request) || *id != "" || (*file == "" && (*size < 1 || *size > maxPrepareBytes || !publisherHashPattern.MatchString(*hash))) {
			return errors.New("create requires request UUID and either a file or bytes and SHA-256")
		}
	} else if !uploadID.MatchString(*id) || *request != "" || *size != 0 || *hash != "" {
		return errors.New("provide an upload UUID")
	}
	origin, err := publisherOrigin(*base, *loop)
	if err != nil {
		return err
	}
	ctx := context.Background()
	if action == "finish" || longTransfer {
		var cancel context.CancelFunc
		ctx, cancel = transferContext(*maxSeconds)
		defer cancel()
		defer func() {
			if runErr != nil && ctx.Err() != nil {
				runErr = errors.New("transfer interrupted or timed out; inspect upload status")
			}
		}()
	}
	client, token, err := publisherClientContext(ctx, in, origin)
	if err != nil {
		return err
	}
	defer client.CloseIdleConnections()
	if action == "create" {
		if *file != "" {
			*size, *hash, err = inspectR2UploadFile(*file, diagnostic)
			if err != nil {
				return err
			}
		}
		var result struct {
			Status string `json:"status"`
			ID     string `json:"id"`
		}
		payload := map[string]any{"game": *game, "channel": *channel, "requestId": *request, "bytes": *size, "sha256": *hash}
		if *partSizeMiB > 0 {
			payload["partBytes"] = *partSizeMiB * 1024 * 1024
		}
		if *estimatedMbps > 0 {
			payload["estimatedMbps"] = *estimatedMbps
		}
		if err := publisherRequest(client, origin, token, http.MethodPost, "/api/v1/publisher/uploads", nil, payload, &result); err != nil {
			return err
		}
		if !uploadID.MatchString(result.ID) || !uploadStates[result.Status] {
			return errors.New("invalid publisher response")
		}
		return json.NewEncoder(out).Encode(result)
	}
	path := "/api/v1/publisher/uploads/" + *id
	if action == "finish" {
		return finishR2Upload(ctx, client, origin, token, *game, *channel, *id, 5*time.Second, out, diagnostic)
	}
	if action == "part" || action == "transfer" {
		storage := newUploadStorageClient()
		defer storage.CloseIdleConnections()
		if action == "transfer" {
			return uploadR2TransferResumableContext(ctx, client, storage, origin, token, *game, *channel, *id, *file, *concurrency, out, diagnostic)
		}
		return uploadR2PartWithStorageContext(ctx, client, storage, origin, token, *game, *channel, *id, *file, *part, out, diagnostic)
	}
	if action == "status" {
		result, err := getUploadStatus(client, origin, token, *game, *channel, *id)
		if err != nil {
			return err
		}
		return json.NewEncoder(out).Encode(result)
	}

	var result struct {
		Status   string `json:"status"`
		JobID    string `json:"jobId,omitempty"`
		JobState string `json:"jobState,omitempty"`
	}
	if err := publisherRequest(client, origin, token, http.MethodPost, path, nil, map[string]any{"game": *game, "channel": *channel, "action": action}, &result); err != nil {
		return err
	}
	if action == "measure" {
		if !map[string]bool{"queued": true, "measured": true}[result.Status] || (result.Status == "queued" && !uploadID.MatchString(result.JobID)) {
			return errors.New("invalid publisher response")
		}
	} else if !uploadStates[result.Status] && result.Status != "busy" && result.Status != "unavailable" {
		return errors.New("invalid publisher response")
	}
	return json.NewEncoder(out).Encode(result)
}

type r2UploadStatus struct {
	ID                string `json:"id"`
	Game              string `json:"game"`
	Channel           string `json:"channel"`
	State             string `json:"state"`
	TotalBytes        int64  `json:"totalBytes"`
	PartBytes         int64  `json:"partBytes"`
	PartCount         int64  `json:"partCount"`
	SHA256            string `json:"sha256"`
	MaxActiveGrants   *int   `json:"maxActiveGrants"`
	ActiveGrantFences []struct {
		PartNumber int64  `json:"partNumber"`
		ExpiresAt  string `json:"expiresAt"`
	} `json:"activeGrantFences"`
	MeasurementJob *struct {
		ID    string `json:"id"`
		State string `json:"state"`
	} `json:"measurementJob"`
}

func getUploadStatus(client *http.Client, origin *url.URL, token, game, channel, id string) (r2UploadStatus, error) {
	return getUploadStatusContext(context.Background(), client, origin, token, game, channel, id)
}

func getUploadStatusContext(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id string) (r2UploadStatus, error) {
	var result r2UploadStatus
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodGet, "/api/v1/publisher/uploads/"+id, url.Values{"game": {game}, "channel": {channel}}, nil, &result); err != nil {
		return result, err
	}
	if result.MaxActiveGrants == nil {
		fallback := 4
		result.MaxActiveGrants = &fallback
	}
	if *result.MaxActiveGrants < 4 || *result.MaxActiveGrants > 256 {
		return result, errors.New("invalid publisher grant limit")
	}
	plan, e := validateServerPlan(result.TotalBytes, result.PartBytes, result.PartCount)
	if e != nil || !strings.EqualFold(result.ID, id) || !strings.EqualFold(result.Game, game) || result.Channel != channel || !uploadStates[result.State] || !publisherHashPattern.MatchString(result.SHA256) || len(result.ActiveGrantFences) > int(plan.PartCount) {
		return result, errors.New("invalid publisher response")
	}
	for _, fence := range result.ActiveGrantFences {
		if fence.PartNumber < 1 || fence.PartNumber > plan.PartCount || fence.ExpiresAt == "" {
			return result, errors.New("invalid publisher response")
		}
	}
	if result.MeasurementJob != nil && (!uploadID.MatchString(result.MeasurementJob.ID) || result.MeasurementJob.State == "") {
		return result, errors.New("invalid publisher response")
	}
	return result, nil
}
