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

func finishR2Promotion(ctx context.Context, client *http.Client, origin *url.URL, token, game, channel, id string, interval time.Duration, out, diagnostic io.Writer) error {
	if interval <= 0 {
		return errors.New("invalid polling interval")
	}
	previous := ""
	var immediatelyCheckedPart int64
	for {
		if ctx.Err() != nil {
			return errors.New("finish interrupted or timed out; inspect promotion status")
		}
		state, err := getPromotionContext(ctx, client, origin, token, game, channel, id)
		if err != nil {
			return err
		}
		if state.State != previous {
			fmt.Fprintf(diagnostic, "Promotion state: %s\n", state.State)
			previous = state.State
		}
		if state.MeasurementJob != nil && state.MeasurementJob.State == "failed" {
			return errors.New("promotion measurement failed; inspect status")
		}
		immediate := false
		switch state.State {
		case "pending":
			result, err := promotionActionContext(ctx, client, origin, token, game, channel, id, "start", 0)
			if err != nil {
				return err
			}
			if !map[string]bool{"creating": true, "copying": true}[result.Status] {
				return errors.New("promotion start requires inspection")
			}
			immediate = result.Status == "copying"
		case "copying":
			if int64(len(state.ReadyParts)) < state.PartCount {
				part := int64(len(state.ReadyParts)) + 1
				result, err := promotionActionContext(ctx, client, origin, token, game, channel, id, "copy", part)
				if err != nil {
					return err
				}
				if result.Status == "ready" {
					fmt.Fprintf(diagnostic, "Copy part %d/%d recorded ready\n", part, state.PartCount)
					// The last ready part needs a fresh status check before completion,
					// but there is no next copy request to pace.
					immediate = part == state.PartCount && part != immediatelyCheckedPart
					if immediate {
						immediatelyCheckedPart = part
					}
				} else if result.Status != "busy" {
					return errors.New("promotion copy requires inspection")
				}
			} else {
				result, err := promotionActionContext(ctx, client, origin, token, game, channel, id, "complete", 0)
				if err != nil {
					return err
				}
				if !map[string]bool{"busy": true, "inspecting": true, "completing": true, "copied": true, "measuring": true, "measured": true}[result.Status] {
					return errors.New("promotion completion requires inspection")
				}
				immediate = result.Status == "copied"
			}
		case "copied":
			if state.MeasurementJob != nil && (state.MeasurementJob.State == "pending" || state.MeasurementJob.State == "running") {
				break
			}
			result, err := promotionActionContext(ctx, client, origin, token, game, channel, id, "measure", 0)
			if err != nil {
				return err
			}
			if result.Status != "queued" && result.Status != "measured" {
				return errors.New("promotion measurement requires inspection")
			}
			immediate = result.Status == "measured"
		case "measured":
			switch state.SourceState {
			case "cleaned":
				return json.NewEncoder(out).Encode(map[string]string{"status": "ready", "id": id})
			case "measured":
				result, err := promotionActionContext(ctx, client, origin, token, game, channel, id, "finalize", 0)
				if err != nil {
					return err
				}
				if result.Status == "cleaned" {
					immediate = true
				} else if result.Status != "cleaning" {
					return errors.New("promotion cleanup requires inspection")
				}
			case "cleaning":
			default:
				return errors.New("promotion source cleanup requires inspection")
			}
		case "creating", "inspecting", "completing", "measuring":
		default:
			return fmt.Errorf("promotion state %s requires inspection or recovery", state.State)
		}
		if immediate {
			continue
		}
		timer := time.NewTimer(interval)
		select {
		case <-ctx.Done():
			timer.Stop()
			return errors.New("finish interrupted or timed out; inspect promotion status")
		case <-timer.C:
		}
	}
}
