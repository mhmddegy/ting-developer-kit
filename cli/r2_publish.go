package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"time"
)

// Distinct stable request IDs allow retries without reusing a reservation for a different operation.
func publishRequestID(root, game, channel, kind, content string) string {
	sum := sha256.Sum256([]byte("ting-r2-publish-v1\x00" + strings.ToLower(root) + "\x00" + strings.ToLower(game) + "\x00" + channel + "\x00" + kind + "\x00" + content))
	sum[6] = (sum[6] & 15) | 0x40
	sum[8] = (sum[8] & 63) | 0x80
	h := hex.EncodeToString(sum[:16])
	return h[:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:32]
}

func runR2Publish(args []string, in io.Reader, out, diagnostic io.Writer) error {
	return runR2PublishWithStorage(args, in, out, diagnostic, nil, 5*time.Second)
}

// Storage injection is internal and used by tests; the CLI always passes nil.
func runR2PublishWithStorage(args []string, in io.Reader, out, diagnostic io.Writer, storage *http.Client, interval time.Duration) error {
	f := flag.NewFlagSet("publish", flag.ContinueOnError)
	f.SetOutput(diagnostic)
	base := f.String("base", "https://ting.gg", "publisher API origin")
	loop := f.Bool("allow-loopback", false, "allow loopback API for tests")
	var opts draftOptions
	opts.flags(f)
	maxSeconds := f.Int("max-seconds", 86400, "deadline in seconds")
	if err := f.Parse(args); err != nil {
		return err
	}
	if f.NArg() != 0 || *maxSeconds < 1 || *maxSeconds > 86400 {
		return errors.New("provide game, request UUID, folder, executable, channel and deadline")
	}
	if err := opts.validate(); err != nil {
		return err
	}
	origin, err := publisherOrigin(*base, *loop)
	if err != nil {
		return err
	}
	signalContext, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	ctx, cancel := context.WithTimeout(signalContext, time.Duration(*maxSeconds)*time.Second)
	defer cancel()
	client, token, err := publisherClientContext(ctx, in, origin)
	if err != nil {
		return err
	}
	defer client.CloseIdleConnections()
	if storage == nil {
		storage = newUploadStorageClient()
		defer storage.CloseIdleConnections()
	}
	return publishDraft(ctx, client, storage, origin, token, opts, interval, out, diagnostic)
}

func publishR2Folder(ctx context.Context, client, storage *http.Client, origin *url.URL, token, game, channel, request, root, executable, working string, interval time.Duration, out, diagnostic io.Writer) error {
	opts := draftOptions{root: root, draftCreate: draftCreate{Game: game, Channel: channel, Platform: "windows-x64", RequestID: request, Inventory: draftInventory{Executable: executable, WorkingDirectory: working}}}
	return publishDraft(ctx, client, storage, origin, token, opts, interval, out, diagnostic)
}

func publishDraft(ctx context.Context, client, storage *http.Client, origin *url.URL, token string, opts draftOptions, interval time.Duration, out, diagnostic io.Writer) error {
	if ctx.Err() != nil {
		return errors.New("publication interrupted; inspect draft status")
	}
	draft, err := opts.create(ctx, client, origin, token, diagnostic)
	if err != nil {
		return err
	}
	game, channel, request, root := opts.Game, opts.Channel, opts.RequestID, opts.root
	if draft.Status == "cancelled" || draft.Status == "revoked" {
		return errors.New("draft is unavailable; inspect status")
	}
	fmt.Fprintf(diagnostic, "Draft: %s; reuse the same request ID and unchanged folder to resume.\n", draft.ID)
	path := "/api/v1/publisher/drafts/" + draft.ID
	if draft.Status == "open" {
		for _, file := range opts.Inventory.Files {
			if ctx.Err() != nil {
				return errors.New("publication interrupted; inspect draft status")
			}
			attach := func() (string, error) {
				var result struct {
					Status      string `json:"status"`
					PromotionID string `json:"promotionId"`
				}
				if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, path, nil, map[string]any{"game": game, "channel": channel, "action": "attach", "path": file.Path}, &result); err != nil {
					return "", err
				}
				if result.Status == "attached" && !uploadID.MatchString(result.PromotionID) {
					return "", errors.New("invalid attachment response")
				}
				if !map[string]bool{"attached": true, "empty": true, "missing": true}[result.Status] {
					return "", errors.New("invalid attachment response")
				}
				return result.Status, nil
			}
			status, err := attach()
			if err != nil {
				return err
			}
			if status == "empty" {
				if file.Size != 0 {
					return errors.New("invalid empty attachment")
				}
				continue
			}
			if status == "attached" {
				if file.Size == 0 {
					return errors.New("invalid attachment")
				}
				continue
			}
			if file.Size == 0 {
				return errors.New("empty file was not accepted")
			}
			fileName := filepath.Join(root, filepath.FromSlash(file.Path))
			var staged bytes.Buffer
			stageRequest := publishRequestID(request, game, channel, "upload", file.SHA256)
			if err := stagePreparedUpload(ctx, client, storage, origin, token, game, channel, stageRequest, fileName, file, interval, &staged, diagnostic); err != nil {
				return err
			}
			var upload struct {
				ID     string `json:"id"`
				Status string `json:"status"`
			}
			if json.Unmarshal(staged.Bytes(), &upload) != nil || !uploadID.MatchString(upload.ID) || upload.Status != "measured" {
				return errors.New("invalid staging result")
			}
			var promotion struct {
				ID     string `json:"id"`
				Status string `json:"status"`
			}
			promotionRequest := publishRequestID(request, game, channel, "promotion", file.SHA256)
			if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, "/api/v1/publisher/promotions", nil, map[string]any{"game": game, "channel": channel, "sourceId": upload.ID, "requestId": promotionRequest}, &promotion); err != nil {
				return err
			}
			if !uploadID.MatchString(promotion.ID) || !promotionStates[promotion.Status] {
				return errors.New("invalid promotion response")
			}
			fmt.Fprintf(diagnostic, "Promotion: %s\n", promotion.ID)
			if err := finishR2Promotion(ctx, client, origin, token, game, channel, promotion.ID, interval, io.Discard, diagnostic); err != nil {
				return err
			}
			status, err = attach()
			if err != nil {
				return err
			}
			if status != "attached" {
				return errors.New("verified content could not be attached")
			}
		}
		var sealed struct {
			Status     string `json:"status"`
			SnapshotID string `json:"snapshotId"`
			SHA256     string `json:"sha256"`
		}
		if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, path, nil, map[string]any{"game": game, "channel": channel, "action": "seal"}, &sealed); err != nil {
			return err
		}
		if sealed.Status != "sealed" || !uploadID.MatchString(sealed.SnapshotID) || !publisherHashPattern.MatchString(sealed.SHA256) {
			return errors.New("invalid seal response")
		}
	}
	var result struct {
		Status    string `json:"status"`
		ReleaseID string `json:"releaseId"`
	}
	if err := publisherRequestContext(ctx, client, origin, token, http.MethodPost, path, nil, map[string]any{"game": game, "channel": channel, "action": "publish"}, &result); err != nil {
		return err
	}
	if result.Status != "published" || !uploadID.MatchString(result.ReleaseID) {
		return errors.New("invalid publication response")
	}
	return json.NewEncoder(out).Encode(publicationReceipt{result.Status, result.ReleaseID, game, channel, opts.Platform, draft.ID})
}

type publicationReceipt struct {
	Status    string `json:"status"`
	ReleaseID string `json:"releaseId"`
	Game      string `json:"game"`
	Channel   string `json:"channel"`
	Platform  string `json:"platform,omitempty"`
	DraftID   string `json:"draftId"`
}
