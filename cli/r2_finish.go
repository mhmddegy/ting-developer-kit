package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

// Completion is admitted only by the server after the active grant fence.
// A request failure or unknown provider state always requires inspection.
func finishR2Upload(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id string, interval time.Duration, out, diagnostic io.Writer) error {
	if interval <= 0 {
		return errors.New("invalid polling interval")
	}
	var previous string
	for {
		if ctx.Err() != nil {
			return errors.New("finish interrupted or timed out; inspect upload status")
		}
		state, err := getUploadStatusContext(ctx, client, origin, token, game, channel, id)
		if err != nil {
			return err
		}
		if state.State != previous {
			fmt.Fprintf(diagnostic, "Upload state: %s\n", state.State)
			previous = state.State
		}
		if state.MeasurementJob != nil && state.MeasurementJob.State == "failed" {
			return errors.New("measurement job failed; inspect upload status before retrying")
		}
		switch state.State {
		case "measured":
			return json.NewEncoder(out).Encode(map[string]string{"status": "measured", "id": id})
		case "open":
			if len(state.ActiveGrantFences) == 0 {
				var result struct {
					Status string `json:"status"`
				}
				if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/uploads/"+id, nil, map[string]any{"game": game, "channel": channel, "action": "complete"}, &result); err != nil {
					return err
				}
				if !map[string]bool{"busy": true, "inspecting": true, "completing": true, "staged": true, "measuring": true, "measured": true}[result.Status] {
					return errors.New("completion requires inspection or recovery")
				}
			}
		case "staged":
			if state.MeasurementJob != nil && (state.MeasurementJob.State == "pending" || state.MeasurementJob.State == "running") {
				break
			}
			var result struct {
				Status string `json:"status"`
				JobID  string `json:"jobId"`
			}
			if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/uploads/"+id, nil, map[string]any{"game": game, "channel": channel, "action": "measure"}, &result); err != nil {
				return err
			}
			if result.Status != "measured" && (result.Status != "queued" || !uploadID.MatchString(result.JobID)) {
				return errors.New("invalid measurement response; inspect upload status")
			}
		case "inspecting", "completing", "measuring":
		default:
			return fmt.Errorf("upload state %s requires inspection or recovery", state.State)
		}
		timer := time.NewTimer(interval)
		select {
		case <-ctx.Done():
			timer.Stop()
			return errors.New("finish interrupted or timed out; inspect upload status")
		case <-timer.C:
		}
	}
}
