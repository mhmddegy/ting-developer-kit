package main

import (
	"bytes"
	"errors"
	"strings"
	"testing"
)

func invokeLocalizedCLI(args ...string) (int, string, string) {
	var out, diag bytes.Buffer
	code := runCLI(args, strings.NewReader(""), &out, &diag)
	return code, out.String(), diag.String()
}
func TestPublisherHelpAndLocales(t *testing.T) {
	for key, row := range publisherMessages {
		for i, phrase := range row {
			if strings.TrimSpace(phrase) == "" {
				t.Errorf("%s missing %s", key, cliLocales[i])
			}
		}
	}
	for i, tag := range cliLocales {
		l := cliLanguage(i)
		for _, command := range cliCommands {
			for _, action := range append([]string{""}, cliActions[command]...) {
				args := []string{"--locale=" + tag, command}
				if action != "" {
					args = append(args, action)
				}
				code, out, diag := invokeLocalizedCLI(append(args, "-h")...)
				if code != 0 || diag != "" || !strings.Contains(out, l.text("usage")) || !strings.Contains(out, l.text(command)) || action != "" && !strings.Contains(out, l.text(action)) {
					t.Fatalf("bad help %v: %d %q %q", args, code, out, diag)
				}
			}
		}
		for _, cmd := range [][]string{{"prepare", "-bad"}, {"draft", "status", "-platform", "linux-x64"}, {"unpack-zip", "--max-seconds", "abc"}, {"publish"}, {"multipart-plan", "-size", "150000000001"}} {
			code, out, diag := invokeLocalizedCLI(append([]string{"-locale", tag}, cmd...)...)
			if code == 0 || out != "" || diag == "" {
				t.Fatalf("%v bad streams %d %q %q", cmd, code, out, diag)
			}
			if cmd[0] == "multipart-plan" && (!strings.Contains(diag, "150 GB") || !strings.Contains(diag, l.text("limit"))) {
				t.Fatal(diag)
			}
		}
	}
}
func TestPublisherLocalePrecedence(t *testing.T) {
	t.Setenv("LC_ALL", "de_DE.UTF-8")
	t.Setenv("TING_LOCALE", "")
	code, out, diag := invokeLocalizedCLI("--help")
	if code != 0 || diag != "" || !strings.HasPrefix(out, "Aufruf") {
		t.Fatal(code, out, diag)
	}
	t.Setenv("TING_LOCALE", "zh-Hans")
	code, out, diag = invokeLocalizedCLI("help", "draft", "status")
	if code != 0 || diag != "" || !strings.HasPrefix(out, "用法") || strings.Contains(out, "-platform") {
		t.Fatal(code, out, diag)
	}
	code, out, diag = invokeLocalizedCLI("-locale", "ar", "--help")
	if code != 0 || diag != "" || !strings.HasPrefix(out, "الاستخدام") {
		t.Fatal(code, out, diag)
	}
	code, out, diag = invokeLocalizedCLI("--version")
	if code != 0 || diag != "" || out != "ting-publisher 1.0.0\n" {
		t.Fatal(code, out, diag)
	}
	code, out, diag = invokeLocalizedCLI("--locale", "bad", "--help")
	if code == 0 || out != "" || !strings.Contains(diag, "LOCALE") {
		t.Fatal(code, out, diag)
	}
}
func TestPublisherSafeDiagnostics(t *testing.T) {
	const secret = "PRIVATE_FIXTURE"
	const uuid = "11111111-1111-4111-8111-111111111111"
	for i, tag := range cliLocales {
		l := cliLanguage(i)
		var out bytes.Buffer
		p := cliProgress{l, &out}
		for _, line := range []string{"Hashed \"" + secret + "\": 15 / 20 bytes\n", "Draft: " + uuid + "; " + secret + "\n", "unrecognized " + secret,
			"Reconciled 1/4 already-uploaded part(s) from storage; " + secret,
			"Verified part 2/4 (50.0% · 4.25 MiB/s · ETA 2s)\n",
			"Verified part 3/4 (75.0% · 3.13 MiB/s · ETA 1s)" + secret} {
			n, err := p.Write([]byte(line))
			if n != len(line) || err != nil {
				t.Fatal(n, err)
			}
		}
		l.diagnose(errors.New("publisher request returned HTTP 402: "+secret), "publish", "", &out)
		l.diagnose(errors.New("inventory exceeds signed manifest size limit at file 1370; "+secret), "publish", "", &out)
		for _, word := range []string{uuid, l.text("hashed"), "15 / 20 B", "HTTP 402", l.text("subscription"), l.text("manifest"), "#1370",
			l.text("accepted") + " 1/4", "2/4 · 50.0% · 4.25 MiB/s · ~2s"} {
			if !strings.Contains(out.String(), word) {
				t.Fatal(tag, word, out.String())
			}
		}
		if strings.Contains(out.String(), secret) {
			t.Fatal("leaked diagnostic")
		}
		code, stdout, diag := invokeLocalizedCLI("--locale", tag, "publish", "--max-seconds", secret)
		if code == 0 || stdout != "" || strings.Contains(diag, secret) {
			t.Fatal(code, stdout, diag)
		}
	}
}
