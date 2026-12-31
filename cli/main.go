// Command ting-publisher provides cross-platform game release publishing tools for Ting.gg.
package main

import (
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"regexp"
	"strings"
	"unicode/utf16"
)

var uploadID = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func localURL(raw string) (*url.URL, error) {
	u, err := url.Parse(raw)
	if err != nil || u == nil || u.Scheme != "http" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return nil, errors.New("base URL must be a loopback HTTP origin")
	}
	host := u.Hostname()
	ip := net.ParseIP(host)
	if host != "localhost" && (ip == nil || !ip.IsLoopback()) {
		return nil, errors.New("base URL must use localhost or a loopback address")
	}
	return u, nil
}

type progressReader struct {
	reader            io.Reader
	out               io.Writer
	done, total, next int64
}

func (p *progressReader) Read(b []byte) (int, error) {
	n, err := p.reader.Read(b)
	p.done += int64(n)
	if n > 0 && (p.done >= p.next || p.done == p.total) {
		fmt.Fprintf(p.out, "Read for transfer %d / %d bytes (awaiting part confirmation)\n", p.done, p.total)
		p.next = p.done + 1024*1024
	}
	return n, err
}

func run(args []string, in io.Reader, out io.Writer) error {
	return runWithDiagnostics(args, in, out, io.Discard)
}

// Match ECMAScript trim after removing control characters. A BOM counts as
// whitespace in the API, while U+0085 does not.
func trimReleaseText(s string) string {
	return strings.Trim(s, " \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\n")
}

func metadataUnits(text string) int {
	units := 0
	for _, r := range text {
		units += utf16.RuneLen(r)
	}
	return units
}

func normalizeCLIReleaseName(raw string) (string, error) {
	if raw == "" {
		return "", nil
	}
	var b strings.Builder
	for _, r := range raw {
		if r < 0x20 || r == 0x7f {
			continue
		}
		b.WriteRune(r)
	}
	cleaned := trimReleaseText(b.String())
	if cleaned == "" {
		return "", errors.New("release-name must contain 1-120 non-control characters")
	}
	if metadataUnits(cleaned) > 120 {
		return "", errors.New("release-name must be 120 UTF-16 units or fewer")
	}
	return cleaned, nil
}

func normalizeCLIReleaseNotes(raw string) (string, error) {
	if raw == "" {
		return "", nil
	}
	normalized := strings.ReplaceAll(raw, "\r\n", "\n")
	var b strings.Builder
	for _, r := range normalized {
		if (r < 0x20 && r != '\n') || r == 0x7f {
			continue
		}
		b.WriteRune(r)
	}
	cleaned := trimReleaseText(b.String())
	if metadataUnits(cleaned) > 2000 {
		return "", errors.New("release-notes must be 2000 UTF-16 units or fewer")
	}
	return cleaned, nil
}

func runWithDiagnostics(args []string, in io.Reader, out, diagnostic io.Writer) error {
	if len(args) == 0 {
		return errors.New("usage: ting-publisher <publish|draft|upload|promotion|prepare|unpack-zip|multipart-plan|studio> [flags]")
	}
	switch args[0] {
	case "publish":
		return runR2Publish(args[1:], in, out, diagnostic)
	case "promotion":
		return runR2Promotion(args[1:], in, out, diagnostic)
	case "upload":
		return runR2Upload(args[1:], in, out, diagnostic)
	case "draft":
		return runR2Draft(args[1:], in, out, diagnostic)
	case "multipart-plan":
		return runMultipartPlan(args[1:], out)
	case "unpack-zip":
		return runUnpackZip(args[1:], out, diagnostic)
	case "prepare":
		return runPrepare(args[1:], out, diagnostic)
	case "studio":
		return runStudio(args[1:], in, out, diagnostic)
	default:
		return fmt.Errorf("unknown command %q; usage: ting-publisher <publish|draft|upload|promotion|prepare|unpack-zip|multipart-plan|studio> [flags]", args[0])
	}
}

func main() { os.Exit(runCLI(os.Args[1:], os.Stdin, os.Stdout, os.Stderr)) }
