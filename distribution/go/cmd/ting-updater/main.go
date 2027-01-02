// Command ting-updater speaks UTF-8 NDJSON on stdout and accepts one control per line.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"github.com/mhmddegy/ting-developer-kit/distribution/go"
	"io"
	"os"
	"strings"
)

func main() {
	if len(os.Args) == 2 && os.Args[1] == "--version" {
		fmt.Println(updater.Version)
		return
	}
	r := updater.Request{Control: &updater.Control{}}
	options := flag.NewFlagSet("ting-updater", flag.ContinueOnError)
	options.SetOutput(io.Discard)
	options.StringVar(&r.ConfigPath, "config", "", "Trusted Ting.Config.json")
	options.StringVar(&r.InstallDir, "dir", "", "Dedicated installation directory")
	options.StringVar(&r.Locale, "locale", "en", "Language")
	if len(os.Args) > 1 && options.Parse(os.Args[2:]) == nil && options.NArg() == 0 {
		r.Action = os.Args[1]
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() {
		s := bufio.NewScanner(os.Stdin)
		for s.Scan() {
			switch strings.TrimSpace(s.Text()) {
			case "pause":
				r.Control.Pause()
			case "resume":
				r.Control.Resume()
			case "cancel":
				cancel()
				return
			}
		}
	}()
	enc := json.NewEncoder(os.Stdout)
	result, err := updater.Run(ctx, r, func(e updater.Event) {
		if enc.Encode(e) != nil {
			cancel()
		}
	})
	if enc.Encode(result) != nil || err != nil {
		os.Exit(1)
	}
}
