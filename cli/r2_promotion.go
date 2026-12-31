package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

var promotionStates = map[string]bool{"pending": true, "creating": true, "copying": true, "inspecting": true, "completing": true, "completion_unknown": true, "reconciling": true, "copied": true, "measuring": true, "measured": true, "uncertain": true, "cancelled": true, "aborting": true, "abort_unknown": true, "aborted": true}

type promotionStatus struct {
	ID             string  `json:"id"`
	State          string  `json:"state"`
	SourceID       string  `json:"sourceId"`
	SourceState    string  `json:"sourceState"`
	TotalBytes     int64   `json:"totalBytes"`
	SHA256         string  `json:"sha256"`
	PartBytes      int64   `json:"partBytes"`
	PartCount      int64   `json:"partCount"`
	ReadyParts     []int64 `json:"readyParts"`
	MeasurementJob *struct {
		ID    string `json:"id"`
		State string `json:"state"`
	} `json:"measurementJob"`
}

func getPromotion(client *http.Client, origin *url.URL, token, game, channel, id string) (promotionStatus, error) {
	return getPromotionContext(context.Background(), client, origin, token, game, channel, id)
}
func getPromotionContext(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id string) (promotionStatus, error) {
	var result promotionStatus
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodGet, "/api/v1/publisher/promotions/"+id, url.Values{"game": {game}, "channel": {channel}}, nil, &result); err != nil {
		return result, err
	}
	plan, err := validateServerPlan(result.TotalBytes, result.PartBytes, result.PartCount)
	if err != nil || !strings.EqualFold(result.ID, id) || !uploadID.MatchString(result.SourceID) || !promotionStates[result.State] || !uploadStates[result.SourceState] || !publisherHashPattern.MatchString(result.SHA256) || int64(len(result.ReadyParts)) > plan.PartCount {
		return result, errors.New("invalid promotion status")
	}
	for i, part := range result.ReadyParts {
		if part != int64(i+1) {
			return result, errors.New("invalid ready part list")
		}
	}
	if result.MeasurementJob != nil && (!uploadID.MatchString(result.MeasurementJob.ID) || result.MeasurementJob.State == "") {
		return result, errors.New("invalid promotion status")
	}
	return result, nil
}

type promotionResult struct {
	Status   string `json:"status"`
	JobID    string `json:"jobId,omitempty"`
	JobState string `json:"jobState,omitempty"`
}

func promotionAction(client *http.Client, origin *url.URL, token, game, channel, id, action string, part int64) (promotionResult, error) {
	return promotionActionContext(context.Background(), client, origin, token, game, channel, id, action, part)
}
func promotionActionContext(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id, action string, part int64) (promotionResult, error) {
	payload := map[string]any{"game": game, "channel": channel, "action": action}
	if action == "copy" {
		payload["part"] = part
	}
	var r promotionResult
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/promotions/"+id, nil, payload, &r); err != nil {
		return r, err
	}
	if action == "measure" {
		if !map[string]bool{"queued": true, "measured": true}[r.Status] || r.Status == "queued" && !uploadID.MatchString(r.JobID) {
			return r, errors.New("invalid promotion response")
		}
	} else if !promotionStates[r.Status] && !map[string]bool{"ready": true, "busy": true, "unavailable": true, "cleaned": true, "cleaning": true, "cleanup_unknown": true}[r.Status] {
		return r, errors.New("invalid promotion response")
	}
	return r, nil
}

func runR2Promotion(args []string, in io.Reader, out, diagnostic io.Writer) (runErr error) {
	if len(args) == 0 || !map[string]bool{"create": true, "status": true, "start": true, "copy": true, "copy-all": true, "complete": true, "reconcile": true, "measure": true, "finalize": true, "cancel": true, "finish": true}[args[0]] {
		return errors.New("choose create, status, start, copy, copy-all, complete, reconcile, measure, finalize, cancel, or finish")
	}
	action := args[0]
	f := flag.NewFlagSet("promotion "+action, flag.ContinueOnError)
	f.SetOutput(diagnostic)
	base := f.String("base", "https://ting.gg", "publisher API origin")
	loop := f.Bool("allow-loopback", false, "allow HTTP loopback for tests")
	game := f.String("game", "", "game UUID")
	channel := f.String("channel", "test", "channel")
	id := f.String("promotion", "", "promotion UUID")
	source := f.String("source", "", "upload UUID")
	request := f.String("request-id", "", "idempotency UUID")
	part := f.Int64("part", 0, "one-based copy part")
	longTransfer := action == "copy-all"
	defaultSeconds := 900
	if longTransfer {
		defaultSeconds = 21600
	}
	maxSeconds := f.Int("max-seconds", defaultSeconds, "overall deadline in seconds (1 to 86400)")
	if err := f.Parse(args[1:]); err != nil {
		return err
	}
	if f.NArg() != 0 || !uploadID.MatchString(*game) || (*channel != "test" && *channel != "stable") {
		return errors.New("provide a game UUID and channel")
	}
	if *maxSeconds < 1 || *maxSeconds > 86400 {
		return errors.New("max-seconds must be between 1 and 86400")
	}
	if action != "finish" && !longTransfer {
		f.Visit(func(flag *flag.Flag) {
			if flag.Name == "max-seconds" {
				*maxSeconds = 0
			}
		})
		if *maxSeconds == 0 {
			return errors.New("max-seconds is only accepted for finish or copy-all")
		}
	}
	if action == "create" {
		if !uploadID.MatchString(*source) || !uploadID.MatchString(*request) || *id != "" {
			return errors.New("create requires source and request UUIDs")
		}
	} else if !uploadID.MatchString(*id) || *source != "" || *request != "" {
		return errors.New("provide a promotion UUID")
	}
	if action == "copy" {
		if *part < 1 || *part > 10000 {
			return errors.New("copy requires a valid part")
		}
	} else if *part != 0 {
		return errors.New("part is only accepted for copy")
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
				runErr = errors.New("promotion interrupted or timed out; inspect promotion status")
			}
		}()
	}
	client, token, err := publisherClientContext(ctx, in, origin)
	if err != nil {
		return err
	}
	defer client.CloseIdleConnections()
	if action == "finish" {
		return finishR2Promotion(ctx, client, origin, token, *game, *channel, *id, 5*time.Second, out, diagnostic)
	}
	if action == "create" {
		var result struct {
			Status string `json:"status"`
			ID     string `json:"id"`
		}
		if err := publisherRequest(client, origin, token, http.MethodPost, "/api/v1/publisher/promotions", nil, map[string]any{"game": *game, "channel": *channel, "sourceId": *source, "requestId": *request}, &result); err != nil {
			return err
		}
		if !uploadID.MatchString(result.ID) || !promotionStates[result.Status] {
			return errors.New("invalid promotion response")
		}
		return json.NewEncoder(out).Encode(result)
	}
	if action == "status" || action == "copy-all" {
		status, err := getPromotionContext(ctx, client, origin, token, *game, *channel, *id)
		if err != nil {
			return err
		}
		if action == "status" {
			return json.NewEncoder(out).Encode(status)
		}
		if status.State != "copying" {
			return errors.New("promotion is not copying; inspect status")
		}
		for number := int64(len(status.ReadyParts)) + 1; number <= status.PartCount; number++ {
			result, err := promotionActionContext(ctx, client, origin, token, *game, *channel, *id, "copy", number)
			if err != nil {
				return fmt.Errorf("copy part %d: %w", number, err)
			}
			if result.Status != "ready" {
				return fmt.Errorf("copy part %d returned %s; inspect status", number, result.Status)
			}
			fmt.Fprintf(diagnostic, "Copy part %d/%d recorded ready; completion will recheck provider parts\n", number, status.PartCount)
		}
		return json.NewEncoder(out).Encode(map[string]any{"status": "parts-ready", "parts": status.PartCount})
	}
	result, err := promotionAction(client, origin, token, *game, *channel, *id, action, *part)
	if err != nil {
		return err
	}
	return json.NewEncoder(out).Encode(result)
}
