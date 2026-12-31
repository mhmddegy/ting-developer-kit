package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"testing"
)

const (
	sampleStudioToken   = "ting_stu_0123456789abcdef0123456789abcdef0123456789a"
	sampleStudioProject = "11111111-1111-4111-8111-111111111111"
	sampleStudioRev     = "22222222-2222-4222-8222-222222222222"
	sampleStudioSession = "33333333-3333-4333-8333-333333333333"
)

func buildTestZipBytes(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, body := range files {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write([]byte(body)); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func runStudioCLI(t *testing.T, token string, args ...string) (int, string, string) {
	t.Helper()
	var in io.Reader = strings.NewReader("")
	if token != "" {
		in = strings.NewReader(token + "\n")
	}
	var out, diag bytes.Buffer
	code := runCLI(args, in, &out, &diag)
	return code, out.String(), diag.String()
}

func TestStudioAllTenLocalesAndBrandHygiene(t *testing.T) {
	if len(cliLocales) != 10 {
		t.Fatalf("expected 10 CLI locales, got %d: %v", len(cliLocales), cliLocales)
	}
	for _, required := range []string{"en", "de", "es", "it", "ar", "zh", "ja", "ko", "fr", "pl"} {
		if _, ok := parseCLILanguage(required); !ok {
			t.Fatalf("locale %q not supported", required)
		}
	}

	vendorLeakRe := regexp.MustCompile(`(?i)\b(?:cloudflare|webview2|wpf|r2)\b|8 MiB|Studio 2\.0|Studio 3\.0|/api/v2`)
	for key, row := range publisherMessages {
		for i, text := range row {
			if strings.TrimSpace(text) == "" {
				t.Errorf("publisherMessages[%q][%s] is empty", key, cliLocales[i])
			}
			if vendorLeakRe.MatchString(text) {
				t.Errorf("publisherMessages[%q][%s] contains forbidden vendor/stack copy: %q", key, cliLocales[i], text)
			}
		}
	}

	// Verify native French & Polish help precedence and nested 3-level help
	t.Setenv("TING_LOCALE", "fr-FR")
	code, out, diag := runStudioCLI(t, "", "studio", "projects", "list", "--help")
	if code != 0 || diag != "" || !strings.HasPrefix(out, "Utilisation") || !strings.Contains(out, "TING_AGENT_TOKEN") {
		t.Fatalf("fr nested help failed: code=%d out=%q diag=%q", code, out, diag)
	}

	t.Setenv("TING_LOCALE", "pl_PL.UTF-8")
	code, out, diag = runStudioCLI(t, "", "studio", "push", "--help")
	if code != 0 || diag != "" || !strings.HasPrefix(out, "Użycie") || !strings.Contains(out, "wersję roboczą") {
		t.Fatalf("pl help failed: code=%d out=%q diag=%q", code, out, diag)
	}
}

func TestStudioSecurityInvariants(t *testing.T) {
	t.Setenv("TING_AGENT_TOKEN", "")

	// 1. Passing tokens as CLI flags MUST be rejected and NEVER echoed
	for _, flagArgs := range [][]string{
		{"studio", "auth", "status", "-token", sampleStudioToken},
		{"studio", "auth", "status", "--token=" + sampleStudioToken},
		{"studio", "projects", "list", "-agent-token", sampleStudioToken},
		{"studio", "projects", "list", "--api-token=" + sampleStudioToken},
	} {
		code, out, diag := runStudioCLI(t, "", flagArgs...)
		if code == 0 || out != "" || !strings.Contains(diag, "TOKEN_FLAG") {
			t.Fatalf("expected TOKEN_FLAG rejection for %v, got code=%d out=%q diag=%q", flagArgs, code, out, diag)
		}
		if strings.Contains(out, sampleStudioToken) || strings.Contains(diag, sampleStudioToken) {
			t.Fatalf("secret token leaked in output for %v", flagArgs)
		}
	}

	// 2. HTTPS enforcement for non-loopback origins and -allow-loopback guard
	for _, tc := range []struct {
		raw           string
		allowLoopback bool
		wantErr       bool
	}{
		{"https://ting.gg", false, false},
		{"http://ting.gg", false, true},
		{"http://ting.gg", true, true},
		{"http://127.0.0.1:8080", false, true},
		{"http://127.0.0.1:8080", true, false},
		{"http://localhost:3000", true, false},
		{"https://user:pass@ting.gg", false, true},
		{"https://ting.gg/api", false, true},
	} {
		_, err := studioOrigin(tc.raw, tc.allowLoopback)
		if (err != nil) != tc.wantErr {
			t.Errorf("studioOrigin(%q, %v) err=%v wantErr=%v", tc.raw, tc.allowLoopback, err, tc.wantErr)
		}
	}

	// 3. Redaction of ting_stu_, ting_pub_, and Bearer secrets
	leaked := "failed with ting_stu_SecretToken1234567890 and ting_pub_OtherSecret1234567890 and Bearer abcdef123456"
	redacted := redactStudioSecrets(leaked)
	if strings.Contains(redacted, "SecretToken") || strings.Contains(redacted, "OtherSecret") || strings.Contains(redacted, "abcdef123456") {
		t.Fatalf("redaction failed: %q", redacted)
	}
	if !strings.Contains(redacted, "[REDACTED_TOKEN]") {
		t.Fatalf("missing redaction marker: %q", redacted)
	}

	// 4. Server echoing secret token in error response MUST NOT leak into stderr
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"code":"unauthorized","error":"bad token ` + sampleStudioToken + `"}`))
	}))
	defer srv.Close()

	code, out, diag := runStudioCLI(t, sampleStudioToken, "studio", "auth", "status", "-base", srv.URL, "-allow-loopback", "-token-stdin")
	if code == 0 || out != "" || !strings.Contains(diag, "HTTP 401") {
		t.Fatalf("expected HTTP 401 failure, got code=%d out=%q diag=%q", code, out, diag)
	}
	if strings.Contains(diag, sampleStudioToken) || strings.Contains(out, sampleStudioToken) {
		t.Fatalf("token leaked from server error into CLI output: %q", diag)
	}
}

func TestStudioAllSubcommandsEndToEnd(t *testing.T) {
	t.Setenv("TING_LOCALE", "en")
	t.Setenv("TING_AGENT_TOKEN", sampleStudioToken)

	samplePackageZip := buildTestZipBytes(t, map[string]string{
		"manifest.json":     `{"packageSchema":"ting.studio-package.v1","kind":"project"}`,
		"project.json":      `{"schemaVersion":"ting.studio-project.v1","metadata":{"id":"` + sampleStudioProject + `","name":"Aether Chronicles"},"pages":[{"id":"home","rootNodeId":"root"}],"nodes":{"root":{"id":"root","kind":"container"}}}`,
		"styles/global.css": ".hero { border-radius: 12px; }\n",
	})

	var mu sync.Mutex
	var calls []string
	var activateCalled bool
	var lastOpsIfMatch, lastOpsIdemKey string

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+sampleStudioToken {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"code":"unauthorized","error":"missing bearer token"}`))
			return
		}
		mu.Lock()
		calls = append(calls, r.Method+" "+r.URL.RequestURI())
		if strings.Contains(r.URL.Path, "/activate") {
			activateCalled = true
		}
		mu.Unlock()

		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/studio/projects":
			_, _ = w.Write([]byte(`{"ok":true,"projects":[{"id":"` + sampleStudioProject + `","name":"Aether Chronicles","currentRevision":2}]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body["template"] != "blank" || body["defaultLocale"] != "fr" {
				t.Errorf("expected blank French project, got %v", body)
			}
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok":             true,
				"id":             sampleStudioProject,
				"name":           body["name"],
				"revisionId":     sampleStudioRev,
				"revisionNumber": 1,
				"etag":           `"rev-1"`,
			})

		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject:
			if q := r.URL.Query(); q.Get("view") == "page" && (q.Get("pageId") != "patch-notes" || q.Has("page")) {
				t.Errorf("project page query does not match the API: %v", q)
			}
			w.Header().Set("ETag", `"rev-2"`)
			_, _ = w.Write([]byte(`{"ok":true,"id":"` + sampleStudioProject + `","view":"` + r.URL.Query().Get("view") + `","currentRevision":2,"project":{"schemaVersion":"ting.studio-project.v1"}}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/validate":
			_, _ = w.Write([]byte(`{"ok":true,"valid":true,"errors":[],"warnings":[]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/export":
			if r.URL.Query().Get("format") == "json" {
				_, _ = w.Write([]byte(`{"ok":true,"format":"json","project":{"schemaVersion":"ting.studio-project.v1"}}`))
				return
			}
			w.Header().Set("Content-Type", "application/zip")
			w.Header().Set("Content-Digest", "sha-256=:testdigest:")
			_, _ = w.Write(samplePackageZip)

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/import/inspect":
			_, _ = w.Write([]byte(`{"ok":true,"inspectOnly":true,"valid":true,"active":false}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/import":
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"ok":true,"projectId":"` + sampleStudioProject + `","revisionId":"` + sampleStudioRev + `","revisionNumber":3,"active":false}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/operations":
			mu.Lock()
			lastOpsIfMatch = r.Header.Get("If-Match")
			lastOpsIdemKey = r.Header.Get("Idempotency-Key")
			mu.Unlock()
			w.Header().Set("ETag", `"rev-3"`)
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"ok":true,"revisionId":"` + sampleStudioRev + `","revisionNumber":3,"opCount":1}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/css/compile":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			css, _ := body["css"].(string)
			hasErr := strings.Contains(css, "body")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok":          true,
				"scopeId":     "abcd1234",
				"compiledCss": ".ting-scope-abcd1234 .hero{border-radius:12px}",
				"hasErrors":   hasErr,
				"diagnostics": []any{},
			})

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/css/validate":
			_, _ = w.Write([]byte(`{"ok":true,"valid":true,"scopeId":"abcd1234","diagnostics":[]}`))

		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/studio/components":
			_, _ = w.Write([]byte(`{"ok":true,"components":[{"id":"hero-lockup","scope":"builtin"}]}`))

		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/assets":
			_, _ = w.Write([]byte(`{"ok":true,"assets":[{"id":"asset-1","mimeType":"image/png"}]}`))

		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/studio/widgets":
			_, _ = w.Write([]byte(`{"ok":true,"widgets":[{"slug":"realm-quick-join","visibility":"official"}]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/widgets":
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"ok":true,"widget":{"id":"w-1","slug":"server-ping","visibility":"private"}}`))

		case r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path, "/api/v1/studio/widgets/") && strings.HasSuffix(r.URL.Path, "/validate"):
			_, _ = w.Write([]byte(`{"ok":true,"valid":true,"diagnostics":[]}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/preview":
			var body map[string]any
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil || len(body) != 1 || body["ttlMinutes"] != float64(45) {
				t.Errorf("expected preview lifetime only, got %v", body)
			}
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"ok":true,"id":"prev-1","projectId":"` + sampleStudioProject + `","revisionId":"` + sampleStudioRev + `","previewUrl":"/launcher-runtime/` + sampleStudioProject + `?preview=signedtok"}`))

		case r.Method == http.MethodPost && r.URL.Path == "/api/v1/studio/projects/"+sampleStudioProject+"/releases/preflight":
			_, _ = w.Write([]byte(`{"ok":true,"readyForTest":true,"readyForStable":false,"blockers":[]}`))

		default:
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"code":"not_found","error":"unhandled mock route"}`))
		}
	}))
	defer srv.Close()

	baseArgs := []string{"-base", srv.URL, "-allow-loopback"}
	mustJSON := func(desc string, args ...string) map[string]any {
		t.Helper()
		code, out, diag := runStudioCLI(t, "", args...)
		if code != 0 {
			t.Fatalf("%s failed: code=%d stdout=%q stderr=%q", desc, code, out, diag)
		}
		var m map[string]any
		if err := json.Unmarshal([]byte(out), &m); err != nil {
			t.Fatalf("%s invalid JSON: %v (%q)", desc, err, out)
		}
		if strings.Contains(out, sampleStudioToken) || strings.Contains(diag, sampleStudioToken) {
			t.Fatalf("%s leaked token!", desc)
		}
		return m
	}

	// 1. studio auth status (env + -token-stdin)
	authRes := mustJSON("auth status", append([]string{"studio", "auth", "status"}, baseArgs...)...)
	if authRes["authenticated"] != true || authRes["tokenPrefix"] == sampleStudioToken {
		t.Fatalf("unexpected auth status: %v", authRes)
	}
	t.Setenv("TING_AGENT_TOKEN", "")
	code, out, diag := runStudioCLI(t, sampleStudioToken, append([]string{"studio", "auth", "status", "-token-stdin"}, baseArgs...)...)
	if code != 0 || !strings.Contains(out, `"authenticated": true`) || diag != "" {
		t.Fatalf("token-stdin auth status failed: code=%d out=%q diag=%q", code, out, diag)
	}
	t.Setenv("TING_AGENT_TOKEN", sampleStudioToken)

	// 2. studio projects list|create|get|validate
	mustJSON("projects list", append([]string{"studio", "projects", "list", "-limit", "10"}, baseArgs...)...)
	created := mustJSON("projects create", append([]string{"studio", "projects", "create", "-name", "Aether Chronicles", "-template", "blank", "-default-locale", "fr"}, baseArgs...)...)
	if created["id"] != sampleStudioProject {
		t.Fatalf("unexpected create: %v", created)
	}
	got := mustJSON("projects get", append([]string{"studio", "projects", "get", "-project", sampleStudioProject, "-view", "summary"}, baseArgs...)...)
	if got["etag"] != `"rev-2"` {
		t.Fatalf("missing etag: %v", got)
	}
	page := mustJSON("projects get page", append([]string{"studio", "projects", "get", "-project", sampleStudioProject, "-view", "page", "-page", "patch-notes"}, baseArgs...)...)
	if page["view"] != "page" {
		t.Fatalf("expected a page response, got %v", page)
	}
	mustJSON("projects validate remote", append([]string{"studio", "projects", "validate", "-project", sampleStudioProject}, baseArgs...)...)

	// Offline project validate (valid + invalid)
	tmp := t.TempDir()
	goodProjFile := filepath.Join(tmp, "good-project.json")
	badProjFile := filepath.Join(tmp, "bad-project.json")
	_ = os.WriteFile(goodProjFile, []byte(`{"schemaVersion":"ting.studio-project.v1","metadata":{"id":"p1","name":"Test"},"pages":[{"id":"home","rootNodeId":"r"}],"nodes":{"r":{"id":"r"}}}`), 0644)
	_ = os.WriteFile(badProjFile, []byte(`{"schemaVersion":"wrong","metadata":{},"pages":[],"nodes":{}}`), 0644)
	offVal := mustJSON("projects validate offline", "studio", "projects", "validate", "-file", goodProjFile)
	if offVal["valid"] != true {
		t.Fatalf("expected valid offline project: %v", offVal)
	}
	code, _, diag = runStudioCLI(t, "", "studio", "projects", "validate", "-file", badProjFile)
	if code == 0 || !strings.Contains(diag, "VALIDATION") {
		t.Fatalf("expected offline validation error, got code=%d diag=%q", code, diag)
	}

	// 3. studio pull & studio push (draft-only + base-revision conflict + dry-run)
	pulledDir := filepath.Join(tmp, "pulled")
	pullRes := mustJSON("pull", append([]string{"studio", "pull", "-project", sampleStudioProject, "-out", pulledDir}, baseArgs...)...)
	if pullRes["fileCount"].(float64) != 3 {
		t.Fatalf("unexpected pull file count: %v", pullRes)
	}
	if _, err := os.Stat(filepath.Join(pulledDir, "project.json")); err != nil {
		t.Fatalf("pulled project.json missing: %v", err)
	}

	// Push dry-run
	dryPush := mustJSON("push dry-run", append([]string{"studio", "push", "-project", sampleStudioProject, "-dir", pulledDir, "-base-revision", "2", "-dry-run", "-summary", "Dry check"}, baseArgs...)...)
	if dryPush["dryRun"] != true || dryPush["active"] != false || dryPush["draftOnly"] != true {
		t.Fatalf("unexpected dry-run push: %v", dryPush)
	}

	// Push stale base-revision -> 409 conflict
	code, _, diag = runStudioCLI(t, "", append([]string{"studio", "push", "-project", sampleStudioProject, "-dir", pulledDir, "-base-revision", "1"}, baseArgs...)...)
	if code == 0 || !strings.Contains(diag, "HTTP 409") {
		t.Fatalf("expected HTTP 409 on stale base-revision push, got code=%d diag=%q", code, diag)
	}

	// Push valid draft -> active=false, NEVER calls /activate
	pushRes := mustJSON("push draft", append([]string{"studio", "push", "-project", sampleStudioProject, "-dir", pulledDir, "-base-revision", "2", "-summary", "Update banner"}, baseArgs...)...)
	if pushRes["active"] != false || pushRes["draftOnly"] != true {
		t.Fatalf("push must be draft-only: %v", pushRes)
	}

	// 4. studio ops apply
	opsFile := filepath.Join(tmp, "ops.json")
	_ = os.WriteFile(opsFile, []byte(`[{"type":"token.set","path":"colors.accent","value":"#2DD4BF"}]`), 0644)
	opsRes := mustJSON("ops apply", append([]string{
		"studio", "ops", "apply",
		"-project", sampleStudioProject,
		"-file", opsFile,
		"-base-revision", "2",
		"-idempotency-key", "idem-cli-001",
		"-session-id", sampleStudioSession,
		"-summary", "Set accent",
	}, baseArgs...)...)
	if opsRes["etag"] != `"rev-3"` || lastOpsIfMatch != `"rev-2"` || lastOpsIdemKey != "idem-cli-001" {
		t.Fatalf("ops apply mismatch: res=%v ifMatch=%q idem=%q", opsRes, lastOpsIfMatch, lastOpsIdemKey)
	}
	if err := os.WriteFile(opsFile, []byte("null"), 0644); err != nil {
		t.Fatal(err)
	}
	if code, _, _ := runStudioCLI(t, "", append([]string{"studio", "ops", "apply", "-project", sampleStudioProject, "-file", opsFile, "-dry-run"}, baseArgs...)...); code == 0 {
		t.Fatal("null operation batch accepted")
	}

	// 5. studio css compile & validate
	cssFile := filepath.Join(tmp, "styles.css")
	badCSSFile := filepath.Join(tmp, "bad.css")
	_ = os.WriteFile(cssFile, []byte(`.hero { border-radius: 12px; }`), 0644)
	_ = os.WriteFile(badCSSFile, []byte(`body { display: none; }`), 0644)
	mustJSON("css compile", append([]string{"studio", "css", "compile", "-file", cssFile, "-scope", "abcd1234"}, baseArgs...)...)
	mustJSON("css validate project", append([]string{"studio", "css", "validate", "-project", sampleStudioProject}, baseArgs...)...)
	mustJSON("css validate offline ok", "studio", "css", "validate", "-file", cssFile, "-offline")
	code, _, diag = runStudioCLI(t, "", "studio", "css", "validate", "-file", badCSSFile, "-offline")
	if code == 0 || !strings.Contains(diag, "VALIDATION") {
		t.Fatalf("expected offline CSS validation error, got code=%d diag=%q", code, diag)
	}

	// 6. studio components list|validate & studio assets list
	mustJSON("components list", append([]string{"studio", "components", "list", "-scope", "builtin"}, baseArgs...)...)
	compFile := filepath.Join(tmp, "comp.json")
	_ = os.WriteFile(compFile, []byte(`{"id":"hero-card","name":"Hero Card","rootNodeId":"r","nodes":{"r":{"id":"r","kind":"container"}}}`), 0644)
	mustJSON("components validate", "studio", "components", "validate", "-file", compFile)
	mustJSON("assets list", append([]string{"studio", "assets", "list", "-project", sampleStudioProject}, baseArgs...)...)

	// 7. studio widget(s) init|create|list|validate|package|push
	widgetDir := filepath.Join(tmp, "my-widget")
	initRes := mustJSON("widget init", "studio", "widget", "init", "-dir", widgetDir, "-slug", "server-ping", "-name", "Server Ping")
	if initRes["schemaVersion"] != "ting.widget.v1" {
		t.Fatalf("unexpected widget init: %v", initRes)
	}
	valWidget := mustJSON("widget validate offline", "studio", "widget", "validate", "-dir", widgetDir)
	if valWidget["valid"] != true {
		t.Fatalf("starter widget failed offline validation: %v", valWidget)
	}
	mustJSON("widget validate remote", append([]string{"studio", "widget", "validate", "-dir", widgetDir, "-remote"}, baseArgs...)...)
	pkgZipPath := filepath.Join(tmp, "server-ping.zip")
	pkgRes := mustJSON("widget package", "studio", "widgets", "package", "-dir", widgetDir, "-out", pkgZipPath)
	if pkgRes["bytes"].(float64) <= 0 {
		t.Fatalf("empty widget package: %v", pkgRes)
	}
	mustJSON("widget push", append([]string{"studio", "widget", "push", "-dir", widgetDir, "-project", sampleStudioProject}, baseArgs...)...)
	mustJSON("widgets list alias", append([]string{"studio", "widgets", "list", "-scope", "all"}, baseArgs...)...)

	// Tampered widget with eval() MUST fail validation
	evilDir := filepath.Join(tmp, "evil-widget")
	mustJSON("widgets create alias", "studio", "widgets", "create", "-dir", evilDir, "-slug", "evil-widget", "-name", "Evil")
	_ = os.WriteFile(filepath.Join(evilDir, "widget.js"), []byte(`eval("alert(1)"); window.chrome.webview.postMessage("x");`), 0644)
	code, _, diag = runStudioCLI(t, "", "studio", "widget", "validate", "-dir", evilDir)
	if code == 0 || !strings.Contains(diag, "VALIDATION") {
		t.Fatalf("expected evil widget validation failure, got code=%d diag=%q", code, diag)
	}

	// 8. studio export & studio import
	expFile := filepath.Join(tmp, "out.tingstudio")
	expRes := mustJSON("export", append([]string{"studio", "export", "-project", sampleStudioProject, "-format", "tingstudio", "-out", expFile}, baseArgs...)...)
	if expRes["bytes"].(float64) <= 0 {
		t.Fatalf("empty export: %v", expRes)
	}
	mustJSON("import inspect-only", append([]string{"studio", "import", "-file", expFile, "-inspect-only"}, baseArgs...)...)
	mustJSON("import new-project", append([]string{"studio", "import", "-file", expFile, "-new-project", "Cloned RPG"}, baseArgs...)...)

	// 9. studio preview (with French locale) & studio release preflight
	prevRes := mustJSON("preview fr", append([]string{"studio", "preview", "-project", sampleStudioProject, "-locale", "fr", "-ttl-minutes", "45"}, baseArgs...)...)
	fullURL, _ := prevRes["fullPreviewUrl"].(string)
	if !strings.Contains(fullURL, "locale=fr") || !strings.Contains(fullURL, "preview=signedtok") {
		t.Fatalf("preview missing locale=fr: %v", prevRes)
	}
	pfRes := mustJSON("release preflight", append([]string{"studio", "release", "preflight", "-project", sampleStudioProject}, baseArgs...)...)
	if pfRes["readyForTest"] != true {
		t.Fatalf("unexpected preflight: %v", pfRes)
	}

	// 10. studio mcp (all 4 providers + combined)
	for _, prov := range []string{"antigravity", "claude", "chatgpt", "grok"} {
		mcpRes := mustJSON("mcp "+prov, "studio", "mcp", "-print-config", prov)
		if mcpRes["provider"] != prov || mcpRes["package"] != "@ting-gg/mcp@2.0.0" {
			t.Fatalf("unexpected mcp %s: %v", prov, mcpRes)
		}
	}
	allMCP := mustJSON("mcp all", "studio", "mcp")
	if _, ok := allMCP["providers"].(map[string]any); !ok {
		t.Fatalf("expected providers map: %v", allMCP)
	}
	preset := mustJSON("mcp local", "studio", "mcp", "-print-config", "antigravity", "-origin", "https://example.test")
	servers := preset["config"].(map[string]any)["mcpServers"].(map[string]any)
	server := servers["ting-studio"].(map[string]any)
	env := server["env"].(map[string]any)
	args := server["args"].([]any)
	if server["command"] != "npx" || len(args) != 3 || args[0] != "-y" || args[1] != "https://ting.gg/ting-gg-mcp-2.0.0.tgz" || args[2] != "--stdio" ||
		env["TING_API_ORIGIN"] != "https://example.test" || env["TING_AGENT_TOKEN"] != "${TING_AGENT_TOKEN}" {
		t.Fatal("expected official stdio archive, custom API origin and a token placeholder")
	}

	// Confirm NEVER called /activate during entire CLI workflow!
	if activateCalled {
		t.Fatalf("CLI unexpectedly called /activate! calls=%v", calls)
	}
}

func TestStudioPullRejectsTraversalZip(t *testing.T) {
	badZip := buildTestZipBytes(t, map[string]string{
		"../escape.txt": "pwned",
	})
	outDir := filepath.Join(t.TempDir(), "out")
	if _, _, err := extractStudioZipSafe(badZip, outDir); err == nil {
		t.Fatal("expected traversal ZIP to be rejected")
	}
}

func TestStudioErrorDiagnosticsAcrossLocales(t *testing.T) {
	statuses := []struct {
		status int
		want   string
	}{
		{http.StatusAccepted, "APPROVAL_REQUIRED"},
		{http.StatusPaymentRequired, "HTTP 402"},
		{http.StatusForbidden, "HTTP 403"},
		{http.StatusConflict, "HTTP 409"},
		{http.StatusUnprocessableEntity, "HTTP 422"},
		{http.StatusTooManyRequests, "HTTP 429"},
	}
	for _, loc := range []string{"en", "fr", "pl"} {
		lang, _ := parseCLILanguage(loc)
		for _, tc := range statuses {
			var buf bytes.Buffer
			lang.diagnose(&studioAPIError{
				Status:  tc.status,
				Code:    "test_err",
				Message: "should not echo " + sampleStudioToken,
			}, "studio", "push", &buf)
			got := buf.String()
			if !strings.Contains(got, tc.want) {
				t.Errorf("[%s] status %d missing %q in %q", loc, tc.status, tc.want, got)
			}
			if strings.Contains(got, sampleStudioToken) {
				t.Errorf("[%s] secret leaked in diagnostic %q", loc, got)
			}
		}
	}
}

func TestStudioWidgetCapabilityNames(t *testing.T) {
	names := []string{"launcher.state.read", "launcher.play", "launcher.install", "launcher.stop", "launcher.openUrl", "navigation.page", "serverStatus.read", "storage.widgetState", "events.emit", "console.log"}
	if len(allowedCaps) != len(names) {
		t.Fatal("unexpected capability count")
	}
	for _, name := range names {
		if !allowedCaps[name] {
			t.Error("missing capability", name)
		}
	}
	for _, caps := range []any{[]any{"storage.widget"}, []any{"not-a-capability"}, nil, "launcher.play"} {
		w := &loadedWidgetDir{Manifest: map[string]any{"schemaVersion": "ting.widget.v1", "slug": "valid-slug", "version": "1.0.0", "sandboxPolicy": "allow-scripts", "capabilities": caps}, InlineBundle: map[string]string{"js": "void 0"}}
		if len(validateWidgetOffline(w)) == 0 {
			t.Errorf("accepted invalid capabilities %v", caps)
		}
	}
}
