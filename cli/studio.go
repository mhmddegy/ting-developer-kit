package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type studioCommonFlags struct {
	base          string
	allowLoopback bool
	tokenStdin    bool
	maxSeconds    int
}

func bindStudioCommonFlags(fs *flag.FlagSet) *studioCommonFlags {
	c := &studioCommonFlags{}
	fs.StringVar(&c.base, "base", defaultStudioOrigin, "Ting Studio API origin")
	fs.BoolVar(&c.allowLoopback, "allow-loopback", false, "Allow loopback HTTP origin for local testing")
	fs.BoolVar(&c.tokenStdin, "token-stdin", false, "Read TING_AGENT_TOKEN (1 line) from stdin")
	fs.IntVar(&c.maxSeconds, "max-seconds", 120, "Command timeout in seconds (1-3600)")
	return c
}

func newStudioFlagSet(name string) *flag.FlagSet {
	fs := flag.NewFlagSet(name, flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	return fs
}

func parseStudioFlags(fs *flag.FlagSet, args []string) error {
	if err := rejectTokenFlags(args); err != nil {
		return err
	}
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() > 0 {
		return fmt.Errorf("unexpected positional arguments for %s", fs.Name())
	}
	return nil
}

func studioContext(maxSeconds int) (context.Context, context.CancelFunc, error) {
	if maxSeconds < 1 || maxSeconds > 3600 {
		return nil, nil, errors.New("max-seconds must be between 1 and 3600")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(maxSeconds)*time.Second)
	return ctx, cancel, nil
}

func runStudio(args []string, in io.Reader, out, diagnostic io.Writer) error {
	if len(args) == 0 {
		return errors.New("provide a studio action")
	}
	if err := rejectTokenFlags(args); err != nil {
		return err
	}
	switch args[0] {
	case "auth":
		return runStudioAuth(args[1:], in, out, diagnostic)
	case "projects":
		return runStudioProjects(args[1:], in, out, diagnostic)
	case "pull":
		return runStudioPull(args[1:], in, out, diagnostic)
	case "push":
		return runStudioPush(args[1:], in, out, diagnostic)
	case "ops":
		return runStudioOps(args[1:], in, out, diagnostic)
	case "css":
		return runStudioCSS(args[1:], in, out, diagnostic)
	case "components":
		return runStudioComponents(args[1:], in, out, diagnostic)
	case "assets":
		return runStudioAssets(args[1:], in, out, diagnostic)
	case "widget", "widgets":
		return runStudioWidgets(args[1:], in, out, diagnostic)
	case "export":
		return runStudioExport(args[1:], in, out, diagnostic)
	case "import":
		return runStudioImport(args[1:], in, out, diagnostic)
	case "preview":
		return runStudioPreview(args[1:], in, out, diagnostic)
	case "release":
		return runStudioRelease(args[1:], in, out, diagnostic)
	case "mcp":
		return runStudioMCP(args[1:], out)
	default:
		return fmt.Errorf("unknown studio action %q", args[0])
	}
}

// --- 1. studio auth status ---

func runStudioAuth(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 || args[0] != "status" {
		return errors.New("provide studio auth subcommand: status")
	}
	fs := newStudioFlagSet("studio auth status")
	common := bindStudioCommonFlags(fs)
	if err := parseStudioFlags(fs, args[1:]); err != nil {
		return err
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()

	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}

	q := url.Values{}
	q.Set("limit", "1")
	projResp, _, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/projects", q, nil, nil)
	if err != nil {
		return err
	}
	projectCount := 0
	if list, ok := projResp["projects"].([]any); ok {
		projectCount = len(list)
	}
	result := map[string]any{
		"ok":                 true,
		"authenticated":      true,
		"authType":           "bearer",
		"tokenPrefix":        client.tokenPrefix(),
		"origin":             client.origin.String(),
		"projectsAccessible": projectCount,
	}
	if ws, ok := projResp["workspaceId"]; ok {
		result["workspaceId"] = ws
	}
	if tier, ok := projResp["tier"]; ok {
		result["tier"] = tier
	}
	if scopes, ok := projResp["scopes"]; ok {
		result["scopes"] = scopes
	}
	if expiresAt, ok := projResp["expiresAt"]; ok {
		result["expiresAt"] = expiresAt
	}
	return writeStudioJSON(out, result)
}

// --- 2. studio projects list|create|get|validate ---

func runStudioProjects(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 {
		return errors.New("provide studio projects subcommand: list|create|get|validate")
	}
	sub := args[0]
	rest := args[1:]

	switch sub {
	case "list":
		fs := newStudioFlagSet("studio projects list")
		common := bindStudioCommonFlags(fs)
		limit := fs.Int("limit", 50, "Maximum projects to return (1-100)")
		before := fs.String("before", "", "Cursor UUID")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if *limit < 1 || *limit > 100 {
			return errors.New("limit must be between 1 and 100")
		}
		if *before != "" && !uploadID.MatchString(*before) {
			return errors.New("before must be a valid UUID")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		q := url.Values{}
		q.Set("limit", strconv.Itoa(*limit))
		if *before != "" {
			q.Set("before", *before)
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/projects", q, nil, nil)
		if err != nil {
			return err
		}
		return writeStudioJSON(out, resp)

	case "create":
		fs := newStudioFlagSet("studio projects create")
		common := bindStudioCommonFlags(fs)
		name := fs.String("name", "", "Project name")
		template := fs.String("template", "rpg", "Starter template (rpg|mmorpg|fps|minecraft|scifi|blank)")
		defaultLocale := fs.String("default-locale", "en", "Initial design language")
		slug := fs.String("slug", "", "Optional project slug")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if strings.TrimSpace(*name) == "" {
			return errors.New("provide -name for the new project")
		}
		language, ok := parseCLILanguage(*defaultLocale)
		if !ok {
			return errors.New("unsupported default locale")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		payload := map[string]any{
			"name":          strings.TrimSpace(*name),
			"template":      strings.TrimSpace(*template),
			"defaultLocale": cliLocales[language],
		}
		if strings.TrimSpace(*slug) != "" {
			payload["slug"] = strings.TrimSpace(*slug)
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/projects", nil, nil, payload)
		if err != nil {
			return err
		}
		return writeStudioJSON(out, resp)

	case "get":
		fs := newStudioFlagSet("studio projects get")
		common := bindStudioCommonFlags(fs)
		project := fs.String("project", "", "Project UUID")
		view := fs.String("view", "summary", "View mode (summary|full|page)")
		page := fs.String("page", "", "Page ID when -view page")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if !uploadID.MatchString(*project) {
			return errors.New("provide a valid -project UUID")
		}
		if *view != "summary" && *view != "full" && *view != "page" {
			return errors.New("view must be summary, full, or page")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		q := url.Values{}
		q.Set("view", *view)
		if *page != "" {
			q.Set("pageId", *page)
		}
		resp, hdrs, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/projects/"+*project, q, nil, nil)
		if err != nil {
			return err
		}
		if etag := hdrs.Get("ETag"); etag != "" && resp["etag"] == nil {
			resp["etag"] = etag
		}
		return writeStudioJSON(out, resp)

	case "validate":
		fs := newStudioFlagSet("studio projects validate")
		common := bindStudioCommonFlags(fs)
		project := fs.String("project", "", "Project UUID")
		filePath := fs.String("file", "", "Local project JSON file for offline validation")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if *filePath != "" {
			return runOfflineProjectValidate(*filePath, out)
		}
		if !uploadID.MatchString(*project) {
			return errors.New("provide -project UUID or -file PATH")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/validate", nil, nil, nil)
		if err != nil {
			return err
		}
		if err := writeStudioJSON(out, resp); err != nil {
			return err
		}
		if valid, ok := resp["valid"].(bool); ok && !valid {
			return errors.New("project validation failed")
		}
		return nil

	default:
		return fmt.Errorf("unknown studio projects subcommand %q", sub)
	}
}

func runOfflineProjectValidate(filePath string, out io.Writer) error {
	raw, err := os.ReadFile(filePath)
	if err != nil {
		return err
	}
	if len(raw) > maxStudioJSONResponse {
		return errors.New("project file exceeds metadata limit")
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return errors.New("project file is not valid JSON")
	}
	var diags []map[string]any
	addDiag := func(code, field, msg string) {
		diags = append(diags, map[string]any{
			"code":     code,
			"severity": "error",
			"field":    field,
			"message":  msg,
		})
	}
	if doc["schemaVersion"] != "ting.studio-project.v1" {
		addDiag("SCHEMA_VERSION_INVALID", "schemaVersion", "schemaVersion must be ting.studio-project.v1")
	}
	meta, _ := doc["metadata"].(map[string]any)
	if meta == nil || strings.TrimSpace(fmt.Sprint(meta["name"])) == "" {
		addDiag("METADATA_INVALID", "metadata.name", "metadata.name is required")
	}
	pages, _ := doc["pages"].([]any)
	nodes, _ := doc["nodes"].(map[string]any)
	if len(pages) == 0 {
		addDiag("PAGES_EMPTY", "pages", "at least one page is required")
	}
	if len(nodes) == 0 {
		addDiag("NODES_EMPTY", "nodes", "project nodes map is required")
	} else {
		for idx, pRaw := range pages {
			p, _ := pRaw.(map[string]any)
			rootID, _ := p["rootNodeId"].(string)
			if rootID == "" || nodes[rootID] == nil {
				addDiag("MISSING_PAGE_ROOT", fmt.Sprintf("pages[%d].rootNodeId", idx), "page rootNodeId does not exist in nodes")
			}
		}
	}
	if styles, _ := doc["styles"].(map[string]any); styles != nil {
		if globalCSS, _ := styles["globalCss"].(string); globalCSS != "" {
			for _, d := range validateCSSOffline(globalCSS) {
				diags = append(diags, d)
			}
		}
	}
	valid := len(diags) == 0
	if err := writeStudioJSON(out, map[string]any{
		"ok":          true,
		"offline":     true,
		"valid":       valid,
		"diagnostics": diags,
	}); err != nil {
		return err
	}
	if !valid {
		return errors.New("offline project validation failed")
	}
	return nil
}

// --- 3. studio pull ---

func runStudioPull(args []string, in io.Reader, out, _ io.Writer) error {
	fs := newStudioFlagSet("studio pull")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	revision := fs.String("revision", "", "Optional revision UUID")
	outDir := fs.String("out", "", "Destination directory for unpacked .tingstudio files")
	if err := parseStudioFlags(fs, args); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	if *revision != "" && !uploadID.MatchString(*revision) {
		return errors.New("revision must be a valid UUID")
	}
	if strings.TrimSpace(*outDir) == "" {
		return errors.New("provide -out directory")
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()

	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}
	q := url.Values{}
	q.Set("format", "tingstudio")
	if *revision != "" {
		q.Set("revision", *revision)
	}
	zipBytes, hdrs, _, err := client.doRaw(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/export", q, nil, "", nil, maxStudioPackageBytes)
	if err != nil {
		return err
	}
	files, totalBytes, err := extractStudioZipSafe(zipBytes, *outDir)
	if err != nil {
		return err
	}
	return writeStudioJSON(out, map[string]any{
		"ok":             true,
		"projectId":      *project,
		"outDir":         *outDir,
		"files":          files,
		"fileCount":      len(files),
		"extractedBytes": totalBytes,
		"archiveSha256":  sha256HexBytes(zipBytes),
		"contentDigest":  hdrs.Get("Content-Digest"),
	})
}

// --- 4. studio push (DRAFT ONLY — NEVER AUTO-ACTIVATES!) ---

func runStudioPush(args []string, in io.Reader, out, _ io.Writer) error {
	fs := newStudioFlagSet("studio push")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	dir := fs.String("dir", "", "Directory containing pulled .tingstudio package or project.json")
	baseRevision := fs.Int("base-revision", 0, "Expected current revision number for optimistic concurrency")
	dryRun := fs.Bool("dry-run", false, "Inspect package without creating a draft revision")
	summary := fs.String("summary", "", "Optional revision summary")
	if err := parseStudioFlags(fs, args); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	if strings.TrimSpace(*dir) == "" {
		return errors.New("provide -dir directory")
	}
	if *baseRevision < 0 {
		return errors.New("base-revision must be non-negative")
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()

	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}

	// Optimistic concurrency guard when -base-revision is specified.
	if *baseRevision > 0 {
		q := url.Values{}
		q.Set("view", "summary")
		cur, _, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/projects/"+*project, q, nil, nil)
		if err != nil {
			return err
		}
		// Project summaries expose currentRevision. Older servers used revisionNumber.
		revision, exists := cur["currentRevision"]
		if !exists {
			revision = cur["revisionNumber"]
		}
		curRevFloat, ok := revision.(float64)
		if !ok || curRevFloat < 0 || float64(int(curRevFloat)) != curRevFloat {
			return errors.New("studio response is missing a valid current revision")
		}
		if int(curRevFloat) != *baseRevision {
			return &studioAPIError{
				Status:  http.StatusConflict,
				Code:    "revision_conflict",
				Message: fmt.Sprintf("base-revision %d does not match current revision %d", *baseRevision, int(curRevFloat)),
			}
		}
	}

	// Pack directory as .tingstudio ZIP (or send project.json directly when standalone).
	var payloadBytes []byte
	var contentType string
	var packedFiles []string
	manifestPath := filepath.Join(*dir, "manifest.json")
	projectJSONPath := filepath.Join(*dir, "project.json")
	if _, err := os.Stat(manifestPath); err == nil {
		payloadBytes, packedFiles, err = packStudioDirZip(*dir)
		if err != nil {
			return err
		}
		contentType = "application/zip"
	} else if _, err := os.Stat(projectJSONPath); err == nil {
		payloadBytes, err = os.ReadFile(projectJSONPath)
		if err != nil {
			return err
		}
		packedFiles = []string{"project.json"}
		contentType = "application/json"
	} else {
		payloadBytes, packedFiles, err = packStudioDirZip(*dir)
		if err != nil {
			return err
		}
		contentType = "application/zip"
	}

	// Draft-only endpoints ONLY — NEVER calls /activate!
	endpoint := "/api/v1/studio/import"
	q := url.Values{}
	if *dryRun {
		endpoint = "/api/v1/studio/import/inspect"
	} else {
		q.Set("projectId", *project)
	}
	hdrs := map[string]string{}
	if strings.TrimSpace(*summary) != "" {
		hdrs["X-Ting-Summary"] = strings.TrimSpace(*summary)
	}
	rawResp, _, _, err := client.doRaw(ctx, http.MethodPost, endpoint, q, hdrs, contentType, payloadBytes, maxStudioJSONResponse)
	if err != nil {
		return err
	}
	var decoded map[string]any
	if err := json.Unmarshal(rawResp, &decoded); err != nil {
		return errors.New("studio response is not valid JSON")
	}
	decoded["dryRun"] = *dryRun
	decoded["draftOnly"] = true
	decoded["active"] = false
	decoded["files"] = packedFiles
	if strings.TrimSpace(*summary) != "" {
		decoded["summary"] = strings.TrimSpace(*summary)
	}
	return writeStudioJSON(out, decoded)
}

// --- 5. studio ops apply ---

func runStudioOps(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 || args[0] != "apply" {
		return errors.New("provide studio ops subcommand: apply")
	}
	fs := newStudioFlagSet("studio ops apply")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	filePath := fs.String("file", "", "JSON file containing operations array or batch payload")
	baseRevision := fs.Int("base-revision", -1, "Expected current revision number")
	ifMatch := fs.String("if-match", "", "Optional ETag (e.g. \"rev-3\")")
	idempotencyKey := fs.String("idempotency-key", "", "Optional Idempotency-Key")
	sessionID := fs.String("session-id", "", "Optional AI session UUID")
	summary := fs.String("summary", "", "Optional batch summary")
	dryRun := fs.Bool("dry-run", false, "Validate operations without saving a revision")
	if err := parseStudioFlags(fs, args[1:]); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	if strings.TrimSpace(*filePath) == "" {
		return errors.New("provide -file path to operations JSON")
	}

	raw, err := os.ReadFile(*filePath)
	if err != nil {
		return err
	}
	if len(raw) > 2*1024*1024 {
		return errors.New("operations file exceeds metadata limit")
	}
	var payload map[string]any
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) > 0 && trimmed[0] == '[' {
		var ops []any
		if err := json.Unmarshal(trimmed, &ops); err != nil {
			return errors.New("operations file is not valid JSON")
		}
		payload = map[string]any{"operations": ops}
	} else {
		if err := json.Unmarshal(trimmed, &payload); err != nil || payload == nil {
			return errors.New("operations file is not valid JSON")
		}
	}
	if *dryRun {
		payload["dryRun"] = true
	}
	if *baseRevision >= 0 {
		payload["baseRevision"] = *baseRevision
	}
	if strings.TrimSpace(*summary) != "" {
		payload["summary"] = strings.TrimSpace(*summary)
	}
	if strings.TrimSpace(*sessionID) != "" {
		if !uploadID.MatchString(*sessionID) {
			return errors.New("session-id must be a valid UUID")
		}
		payload["sessionId"] = *sessionID
	}

	hdrs := map[string]string{}
	if strings.TrimSpace(*ifMatch) != "" {
		hdrs["If-Match"] = strings.TrimSpace(*ifMatch)
	} else if *baseRevision >= 0 {
		hdrs["If-Match"] = fmt.Sprintf(`"rev-%d"`, *baseRevision)
	}
	if strings.TrimSpace(*idempotencyKey) != "" {
		hdrs["Idempotency-Key"] = strings.TrimSpace(*idempotencyKey)
	}

	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()
	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}

	resp, respHdrs, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/operations", nil, hdrs, payload)
	if err != nil {
		return err
	}
	if etag := respHdrs.Get("ETag"); etag != "" && resp["etag"] == nil {
		resp["etag"] = etag
	}
	return writeStudioJSON(out, resp)
}

// --- 6. studio css compile|validate ---

var forbiddenCSSPatterns = []struct {
	code string
	re   *regexp.Regexp
	msg  string
}{
	{"CSS_FORBIDDEN_IMPORT", regexp.MustCompile(`(?i)@import\b`), "@import rules are forbidden in Ting Studio CSS"},
	{"CSS_FORBIDDEN_EXPRESSION", regexp.MustCompile(`(?i)expression\s*\(`), "expression() is forbidden"},
	{"CSS_FORBIDDEN_URL_SCHEME", regexp.MustCompile(`(?i)url\(\s*['"]?\s*(?:javascript|data|vbscript|file):`), "unsafe url() scheme is forbidden"},
	{"CSS_FORBIDDEN_GLOBAL_SELECTOR", regexp.MustCompile(`(?i)(?:^|[}\s,])(?:html|body|:root)\s*\{`), "global html/body/:root selectors are forbidden"},
}

func validateCSSOffline(cssText string) []map[string]any {
	var diags []map[string]any
	for _, rule := range forbiddenCSSPatterns {
		if rule.re.MatchString(cssText) {
			diags = append(diags, map[string]any{
				"code":     rule.code,
				"severity": "error",
				"message":  rule.msg,
			})
		}
	}
	return diags
}

func runStudioCSS(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 {
		return errors.New("provide studio css subcommand: compile|validate")
	}
	sub := args[0]
	rest := args[1:]

	switch sub {
	case "compile":
		fs := newStudioFlagSet("studio css compile")
		common := bindStudioCommonFlags(fs)
		filePath := fs.String("file", "", "CSS file to compile")
		scope := fs.String("scope", "", "Optional scope ID (8-16 lowercase alnum)")
		project := fs.String("project", "", "Optional project UUID")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if strings.TrimSpace(*filePath) == "" {
			return errors.New("provide -file path to CSS source")
		}
		raw, err := os.ReadFile(*filePath)
		if err != nil {
			return err
		}
		if len(raw) > 256*1024 {
			return errors.New("CSS file exceeds byte limit")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		payload := map[string]any{"css": string(raw)}
		if strings.TrimSpace(*scope) != "" {
			payload["scopeId"] = strings.TrimSpace(*scope)
		}
		if strings.TrimSpace(*project) != "" {
			payload["projectId"] = strings.TrimSpace(*project)
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/css/compile", nil, nil, payload)
		if err != nil {
			return err
		}
		return writeStudioJSON(out, resp)

	case "validate":
		fs := newStudioFlagSet("studio css validate")
		common := bindStudioCommonFlags(fs)
		filePath := fs.String("file", "", "Local CSS file to validate")
		scope := fs.String("scope", "", "Optional scope ID")
		project := fs.String("project", "", "Optional project UUID")
		offline := fs.Bool("offline", false, "Validate local CSS file offline without network")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if *filePath == "" && !uploadID.MatchString(*project) {
			return errors.New("provide -file PATH or -project UUID")
		}
		if *filePath != "" && *offline {
			raw, err := os.ReadFile(*filePath)
			if err != nil {
				return err
			}
			diags := validateCSSOffline(string(raw))
			valid := len(diags) == 0
			if err := writeStudioJSON(out, map[string]any{
				"ok":          true,
				"offline":     true,
				"valid":       valid,
				"diagnostics": diags,
			}); err != nil {
				return err
			}
			if !valid {
				return errors.New("CSS validation failed")
			}
			return nil
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		if *filePath != "" {
			raw, err := os.ReadFile(*filePath)
			if err != nil {
				return err
			}
			payload := map[string]any{"css": string(raw)}
			if strings.TrimSpace(*scope) != "" {
				payload["scopeId"] = strings.TrimSpace(*scope)
			}
			resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/css/compile", nil, nil, payload)
			if err != nil {
				return err
			}
			hasErrors, _ := resp["hasErrors"].(bool)
			resp["valid"] = !hasErrors
			if err := writeStudioJSON(out, resp); err != nil {
				return err
			}
			if hasErrors {
				return errors.New("CSS validation failed")
			}
			return nil
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/css/validate", nil, nil, nil)
		if err != nil {
			return err
		}
		if err := writeStudioJSON(out, resp); err != nil {
			return err
		}
		if valid, ok := resp["valid"].(bool); ok && !valid {
			return errors.New("CSS validation failed")
		}
		return nil

	default:
		return fmt.Errorf("unknown studio css subcommand %q", sub)
	}
}

// --- 7. studio components list|validate ---

func runStudioComponents(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 {
		return errors.New("provide studio components subcommand: list|validate")
	}
	sub := args[0]
	rest := args[1:]

	switch sub {
	case "list":
		fs := newStudioFlagSet("studio components list")
		common := bindStudioCommonFlags(fs)
		scope := fs.String("scope", "all", "Component scope (all|workspace|builtin)")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if *scope != "all" && *scope != "workspace" && *scope != "builtin" {
			return errors.New("scope must be all, workspace, or builtin")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		q := url.Values{}
		q.Set("scope", *scope)
		resp, _, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/components", q, nil, nil)
		if err != nil {
			return err
		}
		return writeStudioJSON(out, resp)

	case "validate":
		fs := newStudioFlagSet("studio components validate")
		filePath := fs.String("file", "", "Component JSON file")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if strings.TrimSpace(*filePath) == "" {
			return errors.New("provide -file path to component JSON")
		}
		raw, err := os.ReadFile(*filePath)
		if err != nil {
			return err
		}
		var comp map[string]any
		if err := json.Unmarshal(raw, &comp); err != nil {
			return errors.New("component file is not valid JSON")
		}
		var diags []map[string]any
		addErr := func(code, msg string) {
			diags = append(diags, map[string]any{"code": code, "severity": "error", "message": msg})
		}
		if strings.TrimSpace(fmt.Sprint(comp["id"])) == "" || comp["id"] == nil {
			addErr("COMPONENT_ID_REQUIRED", "component id is required")
		}
		if strings.TrimSpace(fmt.Sprint(comp["name"])) == "" || comp["name"] == nil {
			addErr("COMPONENT_NAME_REQUIRED", "component name is required")
		}
		rootID, _ := comp["rootNodeId"].(string)
		nodes, _ := comp["nodes"].(map[string]any)
		if rootID == "" || nodes == nil || nodes[rootID] == nil {
			addErr("COMPONENT_ROOT_MISSING", "rootNodeId must reference an entry in nodes")
		}
		if len(nodes) > 100 {
			addErr("COMPONENT_NODE_LIMIT", "component exceeds maximum of 100 nodes")
		}
		valid := len(diags) == 0
		if err := writeStudioJSON(out, map[string]any{
			"ok":          true,
			"valid":       valid,
			"nodeCount":   len(nodes),
			"diagnostics": diags,
		}); err != nil {
			return err
		}
		if !valid {
			return errors.New("component validation failed")
		}
		return nil

	default:
		return fmt.Errorf("unknown studio components subcommand %q", sub)
	}
}

// --- 8. studio assets list ---

func runStudioAssets(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 || args[0] != "list" {
		return errors.New("provide studio assets subcommand: list")
	}
	fs := newStudioFlagSet("studio assets list")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	if err := parseStudioFlags(fs, args[1:]); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()
	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}
	resp, _, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/projects/"+*project+"/assets", nil, nil, nil)
	if err != nil {
		return err
	}
	return writeStudioJSON(out, resp)
}

// --- 9. studio widget(s) init|create|list|validate|package|push ---

var (
	widgetSlugRe   = regexp.MustCompile(`^[a-z0-9-]{2,48}$`)
	widgetSemverRe = regexp.MustCompile(`^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$`)
	allowedCaps    = map[string]bool{
		"launcher.state.read": true,
		"launcher.play":       true,
		"launcher.install":    true,
		"launcher.stop":       true,
		"launcher.openUrl":    true,
		"navigation.page":     true,
		"serverStatus.read":   true,
		"storage.widgetState": true,
		"events.emit":         true,
		"console.log":         true,
	}
	forbiddenWidgetJSPatterns = []struct {
		code string
		re   *regexp.Regexp
		msg  string
	}{
		{"WIDGET_FORBIDDEN_EVAL", regexp.MustCompile(`\beval\s*\(`), "Forbidden dynamic evaluation: eval()"},
		{"WIDGET_FORBIDDEN_FUNCTION", regexp.MustCompile(`\bnew\s+Function\s*\(`), "Forbidden dynamic code generation: new Function()"},
		{"WIDGET_FORBIDDEN_DOCUMENT_WRITE", regexp.MustCompile(`\bdocument\s*\.\s*write(?:ln)?\s*\(`), "Forbidden DOM sink: document.write()"},
		{"WIDGET_FORBIDDEN_WINDOW_TOP", regexp.MustCompile(`\bwindow\s*\.\s*top\b`), "Forbidden frame escape: window.top"},
		{"WIDGET_FORBIDDEN_WINDOW_PARENT", regexp.MustCompile(`\bwindow\s*\.\s*parent\b`), "Forbidden frame escape: window.parent"},
		{"WIDGET_FORBIDDEN_NATIVE_BRIDGE", regexp.MustCompile(`\bchrome\s*\.\s*webview\b|\bwebkit\s*\.\s*messageHandlers\b`), "Forbidden direct host bridge access"},
		{"WIDGET_FORBIDDEN_COOKIE", regexp.MustCompile(`\bdocument\s*\.\s*cookie\b`), "Forbidden storage access: document.cookie"},
		{"WIDGET_FORBIDDEN_IMPORTSCRIPTS", regexp.MustCompile(`\bimportScripts\s*\(`), "Forbidden dynamic script import"},
		{"WIDGET_FORBIDDEN_NETWORK", regexp.MustCompile(`\bnew\s+WebSocket\s*\(|\bXMLHttpRequest\b|(?:^|[^.\w$])fetch\s*\(`), "Forbidden direct network API"},
	}
	forbiddenWidgetHTMLPattern = regexp.MustCompile(`(?i)<script\b[^>]*\bsrc\s*=`)
)

type loadedWidgetDir struct {
	Manifest     map[string]any
	InlineBundle map[string]string
	BundleBytes  int
}

func loadWidgetDir(dir string) (*loadedWidgetDir, error) {
	rawManifest, err := os.ReadFile(filepath.Join(dir, "manifest.json"))
	if err != nil {
		return nil, errors.New("widget directory must contain manifest.json")
	}
	var manifest map[string]any
	if err := json.Unmarshal(rawManifest, &manifest); err != nil {
		return nil, errors.New("manifest.json is not valid JSON")
	}
	filesMap, _ := manifest["files"].(map[string]any)
	jsFile := "widget.js"
	cssFile := "widget.css"
	htmlFile := "index.html"
	if filesMap != nil {
		if v, ok := filesMap["js"].(string); ok && strings.TrimSpace(v) != "" {
			jsFile = v
		}
		if v, ok := filesMap["css"].(string); ok && strings.TrimSpace(v) != "" {
			cssFile = v
		}
		if v, ok := filesMap["html"].(string); ok && strings.TrimSpace(v) != "" {
			htmlFile = v
		}
	}
	readSafe := func(rel string, required bool) (string, error) {
		clean, err := validateSafeRelZipPath(rel)
		if err != nil {
			return "", err
		}
		data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(clean)))
		if err != nil {
			if os.IsNotExist(err) && !required {
				return "", nil
			}
			return "", err
		}
		return string(data), nil
	}

	jsText, err := readSafe(jsFile, true)
	if err != nil {
		return nil, errors.New("widget JS entry file missing or unreadable")
	}
	cssText, err := readSafe(cssFile, false)
	if err != nil {
		return nil, err
	}
	htmlText, err := readSafe(htmlFile, false)
	if err != nil {
		return nil, err
	}

	bundle := map[string]string{"js": jsText}
	if cssText != "" {
		bundle["css"] = cssText
	}
	if htmlText != "" {
		bundle["html"] = htmlText
	}
	bundleBytes := len(jsText) + len(cssText) + len(htmlText)
	return &loadedWidgetDir{
		Manifest:     manifest,
		InlineBundle: bundle,
		BundleBytes:  bundleBytes,
	}, nil
}

func validateWidgetOffline(w *loadedWidgetDir) []map[string]any {
	var diags []map[string]any
	add := func(code, field, msg string) {
		diags = append(diags, map[string]any{
			"code":     code,
			"severity": "error",
			"field":    field,
			"message":  msg,
		})
	}
	if w.Manifest["schemaVersion"] != "ting.widget.v1" {
		add("WIDGET_SCHEMA_INVALID", "schemaVersion", "schemaVersion must be ting.widget.v1")
	}
	slug, _ := w.Manifest["slug"].(string)
	if !widgetSlugRe.MatchString(slug) {
		add("WIDGET_SLUG_INVALID", "slug", "slug must match ^[a-z0-9-]{2,48}$")
	}
	version, _ := w.Manifest["version"].(string)
	if !widgetSemverRe.MatchString(version) {
		add("WIDGET_VERSION_INVALID", "version", "version must be valid semver")
	}
	if w.Manifest["sandboxPolicy"] != "allow-scripts" {
		add("WIDGET_SANDBOX_INVALID", "sandboxPolicy", "sandboxPolicy must be strictly allow-scripts")
	}
	if caps, ok := w.Manifest["capabilities"].([]any); ok {
		for _, c := range caps {
			cs, _ := c.(string)
			if !allowedCaps[cs] {
				add("WIDGET_CAPABILITY_UNKNOWN", "capabilities", "unsupported capability: "+cs)
			}
		}
	} else {
		add("WIDGET_CAPABILITY_INVALID", "capabilities", "capabilities must be an array")
	}
	if w.BundleBytes > maxStudioWidgetBundleLen {
		add("WIDGET_BUNDLE_TOO_LARGE", "bundle", "widget inline bundle exceeds 128 KiB limit")
	}
	if strings.TrimSpace(w.InlineBundle["js"]) == "" {
		add("WIDGET_JS_EMPTY", "files.js", "widget JS bundle must not be empty")
	}
	for _, pat := range forbiddenWidgetJSPatterns {
		if pat.re.MatchString(w.InlineBundle["js"]) {
			add(pat.code, "files.js", pat.msg)
		}
	}
	if forbiddenWidgetHTMLPattern.MatchString(w.InlineBundle["html"]) {
		add("WIDGET_FORBIDDEN_SCRIPT_TAG", "files.html", "External <script src=...> tags are forbidden in widgets")
	}
	return diags
}

func runStudioWidgets(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 {
		return errors.New("provide studio widget subcommand: init|list|validate|package|push")
	}
	sub := args[0]
	rest := args[1:]

	switch sub {
	case "init", "create":
		fs := newStudioFlagSet("studio widget init")
		dir := fs.String("dir", "", "Target directory for new widget starter")
		slug := fs.String("slug", "custom-status-card", "Widget slug (lowercase a-z, 0-9, hyphens)")
		name := fs.String("name", "Custom Status Card", "Widget display name")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if strings.TrimSpace(*dir) == "" {
			return errors.New("provide -dir for widget scaffold")
		}
		cleanSlug := strings.ToLower(strings.TrimSpace(*slug))
		if !widgetSlugRe.MatchString(cleanSlug) {
			return errors.New("slug must match ^[a-z0-9-]{2,48}$")
		}
		if err := os.MkdirAll(*dir, 0755); err != nil {
			return err
		}
		manifest := map[string]any{
			"schemaVersion": "ting.widget.v1",
			"id":            cleanSlug,
			"slug":          cleanSlug,
			"name":          strings.TrimSpace(*name),
			"version":       "1.0.0",
			"description":   "Sandboxed Ting Studio custom widget starter.",
			"sandboxPolicy": "allow-scripts",
			"capabilities":  []string{"launcher.state.read", "serverStatus.read"},
			"defaultSize":   map[string]int{"w": 280, "h": 120, "minW": 180, "minH": 90},
			"configSchema": map[string]any{
				"heading": map[string]any{"type": "string", "label": "Heading", "default": strings.TrimSpace(*name)},
			},
			"files": map[string]string{
				"html": "index.html",
				"css":  "widget.css",
				"js":   "widget.js",
			},
		}
		manifestRaw, _ := json.MarshalIndent(manifest, "", "  ")
		htmlSrc := "<div id=\"ting-widget-root\" class=\"ting-card\"></div>\n"
		cssSrc := ".ting-card{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:10px;background:rgba(11,17,23,0.84);color:#e2e8f0;font-family:system-ui,sans-serif;height:100%;box-sizing:border-box;}\n"
		jsSrc := "window.TingWidget.define({\n  init: function (ctx) { this.el = document.getElementById('ting-widget-root'); this.render(ctx); },\n  update: function (ctx) { this.render(ctx); },\n  unmount: function () { if (this.el) this.el.textContent = ''; },\n  render: function (ctx) {\n    if (!this.el) return;\n    var title = document.createElement('strong');\n    title.textContent = (ctx.config && ctx.config.heading) || 'Status';\n    var status = document.createElement('span');\n    status.textContent = (ctx.serverStatus && ctx.serverStatus.online) ? 'Online' : 'Offline';\n    this.el.replaceChildren(title, status);\n  }\n});\n"
		filesToWrite := map[string][]byte{
			"manifest.json": append(manifestRaw, '\n'),
			"index.html":    []byte(htmlSrc),
			"widget.css":    []byte(cssSrc),
			"widget.js":     []byte(jsSrc),
		}
		for fname, content := range filesToWrite {
			if err := os.WriteFile(filepath.Join(*dir, fname), content, 0644); err != nil {
				return err
			}
		}
		return writeStudioJSON(out, map[string]any{
			"ok":            true,
			"dir":           *dir,
			"slug":          cleanSlug,
			"schemaVersion": "ting.widget.v1",
			"files":         []string{"index.html", "manifest.json", "widget.css", "widget.js"},
		})

	case "list":
		fs := newStudioFlagSet("studio widgets list")
		common := bindStudioCommonFlags(fs)
		scope := fs.String("scope", "workspace", "Widget scope (workspace|official|community|all)")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		q := url.Values{}
		q.Set("scope", *scope)
		resp, _, _, err := client.doJSON(ctx, http.MethodGet, "/api/v1/studio/widgets", q, nil, nil)
		if err != nil {
			return err
		}
		return writeStudioJSON(out, resp)

	case "validate":
		fs := newStudioFlagSet("studio widget validate")
		common := bindStudioCommonFlags(fs)
		dir := fs.String("dir", "", "Local widget directory to validate")
		widgetID := fs.String("widget", "", "Remote widget ID or slug")
		remote := fs.Bool("remote", false, "Also validate local widget directory against the server API")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if *dir == "" && strings.TrimSpace(*widgetID) == "" {
			return errors.New("provide -dir PATH or -widget ID")
		}
		if *dir != "" {
			loaded, err := loadWidgetDir(*dir)
			if err != nil {
				return err
			}
			diags := validateWidgetOffline(loaded)
			if len(diags) > 0 || !*remote {
				valid := len(diags) == 0
				if err := writeStudioJSON(out, map[string]any{
					"ok":          true,
					"offline":     true,
					"valid":       valid,
					"bundleBytes": loaded.BundleBytes,
					"diagnostics": diags,
				}); err != nil {
					return err
				}
				if !valid {
					return errors.New("widget validation failed")
				}
				return nil
			}
			ctx, cancel, err := studioContext(common.maxSeconds)
			if err != nil {
				return err
			}
			defer cancel()
			client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
			if err != nil {
				return err
			}
			slug := fmt.Sprint(loaded.Manifest["slug"])
			resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/widgets/"+url.PathEscape(slug)+"/validate", nil, nil, map[string]any{
				"manifest":     loaded.Manifest,
				"inlineBundle": loaded.InlineBundle,
			})
			if err != nil {
				return err
			}
			if err := writeStudioJSON(out, resp); err != nil {
				return err
			}
			if valid, ok := resp["valid"].(bool); ok && !valid {
				return errors.New("widget validation failed")
			}
			return nil
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/widgets/"+url.PathEscape(strings.TrimSpace(*widgetID))+"/validate", nil, nil, nil)
		if err != nil {
			return err
		}
		if err := writeStudioJSON(out, resp); err != nil {
			return err
		}
		if valid, ok := resp["valid"].(bool); ok && !valid {
			return errors.New("widget validation failed")
		}
		return nil

	case "package":
		fs := newStudioFlagSet("studio widget package")
		dir := fs.String("dir", "", "Widget directory to package")
		outFile := fs.String("out", "", "Output .zip file path")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if strings.TrimSpace(*dir) == "" {
			return errors.New("provide -dir widget directory")
		}
		loaded, err := loadWidgetDir(*dir)
		if err != nil {
			return err
		}
		if diags := validateWidgetOffline(loaded); len(diags) > 0 {
			_ = writeStudioJSON(out, map[string]any{"ok": false, "valid": false, "diagnostics": diags})
			return errors.New("widget validation failed")
		}
		zipBytes, files, err := packStudioDirZip(*dir)
		if err != nil {
			return err
		}
		target := strings.TrimSpace(*outFile)
		if target == "" {
			slug := fmt.Sprint(loaded.Manifest["slug"])
			ver := fmt.Sprint(loaded.Manifest["version"])
			target = filepath.Join(*dir, fmt.Sprintf("%s-%s.zip", slug, ver))
		}
		if err := os.WriteFile(target, zipBytes, 0644); err != nil {
			return err
		}
		return writeStudioJSON(out, map[string]any{
			"ok":      true,
			"outFile": target,
			"files":   files,
			"bytes":   len(zipBytes),
			"sha256":  sha256HexBytes(zipBytes),
		})

	case "push":
		fs := newStudioFlagSet("studio widget push")
		common := bindStudioCommonFlags(fs)
		dir := fs.String("dir", "", "Widget directory to push as private workspace draft")
		project := fs.String("project", "", "Optional project UUID reference")
		if err := parseStudioFlags(fs, rest); err != nil {
			return err
		}
		if strings.TrimSpace(*dir) == "" {
			return errors.New("provide -dir widget directory")
		}
		if *project != "" && !uploadID.MatchString(*project) {
			return errors.New("project must be a valid UUID")
		}
		loaded, err := loadWidgetDir(*dir)
		if err != nil {
			return err
		}
		if diags := validateWidgetOffline(loaded); len(diags) > 0 {
			_ = writeStudioJSON(out, map[string]any{"ok": false, "valid": false, "diagnostics": diags})
			return errors.New("widget validation failed")
		}
		ctx, cancel, err := studioContext(common.maxSeconds)
		if err != nil {
			return err
		}
		defer cancel()
		client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
		if err != nil {
			return err
		}
		payload := map[string]any{
			"manifest":     loaded.Manifest,
			"inlineBundle": loaded.InlineBundle,
		}
		if *project != "" {
			payload["projectId"] = *project
		}
		resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/widgets", nil, nil, payload)
		if err != nil {
			return err
		}
		return writeStudioJSON(out, resp)

	default:
		return fmt.Errorf("unknown studio widget subcommand %q", sub)
	}
}

// --- 10. studio export ---

func runStudioExport(args []string, in io.Reader, out, _ io.Writer) error {
	fs := newStudioFlagSet("studio export")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	format := fs.String("format", "tingstudio", "Export format (tingstudio|tingdesign|json)")
	revision := fs.String("revision", "", "Optional revision UUID")
	outFile := fs.String("out", "", "Output archive/file path")
	if err := parseStudioFlags(fs, args); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	if *format != "tingstudio" && *format != "tingdesign" && *format != "json" {
		return errors.New("format must be tingstudio, tingdesign, or json")
	}
	if *revision != "" && !uploadID.MatchString(*revision) {
		return errors.New("revision must be a valid UUID")
	}
	if strings.TrimSpace(*outFile) == "" {
		return errors.New("provide -out file path")
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()
	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}
	q := url.Values{}
	q.Set("format", *format)
	if *revision != "" {
		q.Set("revision", *revision)
	}
	data, hdrs, _, err := client.doRaw(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/export", q, nil, "", nil, maxStudioPackageBytes)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(*outFile), 0755); err != nil {
		return err
	}
	if err := os.WriteFile(*outFile, data, 0644); err != nil {
		return err
	}
	return writeStudioJSON(out, map[string]any{
		"ok":            true,
		"projectId":     *project,
		"format":        *format,
		"outFile":       *outFile,
		"bytes":         len(data),
		"sha256":        sha256HexBytes(data),
		"contentDigest": hdrs.Get("Content-Digest"),
	})
}

// --- 11. studio import ---

func runStudioImport(args []string, in io.Reader, out, _ io.Writer) error {
	fs := newStudioFlagSet("studio import")
	common := bindStudioCommonFlags(fs)
	filePath := fs.String("file", "", "Path to .tingstudio, .tingdesign, or .json file")
	project := fs.String("project", "", "Existing project UUID to import into as new draft revision")
	newProject := fs.String("new-project", "", "Optional name when importing as a new draft project")
	inspectOnly := fs.Bool("inspect-only", false, "Inspect package without modifying workspace")
	if err := parseStudioFlags(fs, args); err != nil {
		return err
	}
	if strings.TrimSpace(*filePath) == "" {
		return errors.New("provide -file path to package")
	}
	if *project != "" && *newProject != "" {
		return errors.New("specify either -project or -new-project, not both")
	}
	if *project != "" && !uploadID.MatchString(*project) {
		return errors.New("project must be a valid UUID")
	}
	data, err := os.ReadFile(*filePath)
	if err != nil {
		return err
	}
	if len(data) == 0 || len(data) > maxStudioPackageBytes {
		return errors.New("import package exceeds byte limit")
	}
	contentType := "application/zip"
	if strings.HasSuffix(strings.ToLower(*filePath), ".json") || (len(data) > 0 && data[0] == '{') {
		contentType = "application/json"
	}

	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()
	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}
	endpoint := "/api/v1/studio/import"
	q := url.Values{}
	if *inspectOnly {
		endpoint = "/api/v1/studio/import/inspect"
	} else {
		if *project != "" {
			q.Set("projectId", *project)
		}
		if strings.TrimSpace(*newProject) != "" {
			q.Set("name", strings.TrimSpace(*newProject))
		}
	}
	rawResp, _, _, err := client.doRaw(ctx, http.MethodPost, endpoint, q, nil, contentType, data, maxStudioJSONResponse)
	if err != nil {
		return err
	}
	var decoded map[string]any
	if err := json.Unmarshal(rawResp, &decoded); err != nil {
		return errors.New("studio response is not valid JSON")
	}
	return writeStudioJSON(out, decoded)
}

// --- 12. studio preview ---

func runStudioPreview(args []string, in io.Reader, out, _ io.Writer) error {
	fs := newStudioFlagSet("studio preview")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	revision := fs.String("revision", "", "Optional revision UUID")
	locale := fs.String("locale", "en", "Preview locale (en|de|es|it|ar|zh|ja|ko|fr|pl)")
	ttl := fs.Int("ttl-minutes", 30, "Signed preview TTL in minutes (15-60)")
	if err := parseStudioFlags(fs, args); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	if *revision != "" && !uploadID.MatchString(*revision) {
		return errors.New("revision must be a valid UUID")
	}
	language, ok := parseCLILanguage(*locale)
	if !ok {
		return errors.New("unsupported preview locale")
	}
	if *ttl < 15 || *ttl > 60 {
		return errors.New("ttl-minutes must be between 15 and 60")
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()
	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}
	payload := map[string]any{"ttlMinutes": *ttl}
	if *revision != "" {
		payload["revisionId"] = *revision
	}
	resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/preview", nil, nil, payload)
	if err != nil {
		return err
	}
	if relURL, ok := resp["previewUrl"].(string); ok && strings.HasPrefix(relURL, "/") {
		preview, err := url.Parse(strings.TrimRight(client.origin.String(), "/") + relURL)
		if err != nil {
			return errors.New("invalid preview URL")
		}
		query := preview.Query()
		query.Set("locale", cliLocales[language])
		preview.RawQuery = query.Encode()
		resp["fullPreviewUrl"] = preview.String()
	}
	return writeStudioJSON(out, resp)
}

// --- 13. studio release preflight ---

func runStudioRelease(args []string, in io.Reader, out, _ io.Writer) error {
	if len(args) == 0 || args[0] != "preflight" {
		return errors.New("provide studio release subcommand: preflight")
	}
	fs := newStudioFlagSet("studio release preflight")
	common := bindStudioCommonFlags(fs)
	project := fs.String("project", "", "Project UUID")
	if err := parseStudioFlags(fs, args[1:]); err != nil {
		return err
	}
	if !uploadID.MatchString(*project) {
		return errors.New("provide a valid -project UUID")
	}
	ctx, cancel, err := studioContext(common.maxSeconds)
	if err != nil {
		return err
	}
	defer cancel()
	client, err := newStudioClient(ctx, common.base, common.allowLoopback, in, common.tokenStdin)
	if err != nil {
		return err
	}
	resp, _, _, err := client.doJSON(ctx, http.MethodPost, "/api/v1/studio/projects/"+*project+"/releases/preflight", nil, nil, nil)
	if err != nil {
		return err
	}
	return writeStudioJSON(out, resp)
}

// --- 14. studio mcp ---

func runStudioMCP(args []string, out io.Writer) error {
	fs := newStudioFlagSet("studio mcp")
	provider := fs.String("print-config", "", "Provider preset (antigravity|claude|chatgpt|grok)")
	originRaw := fs.String("origin", defaultStudioOrigin, "Ting Studio origin URL")
	if err := parseStudioFlags(fs, args); err != nil {
		return err
	}
	originURL, err := studioOrigin(*originRaw, false)
	if err != nil {
		return err
	}
	origin := strings.TrimRight(originURL.String(), "/")
	mcpURL := origin + "/mcp"

	configs := map[string]any{
		"antigravity": map[string]any{
			"mcpServers": map[string]any{
				"ting-studio": map[string]any{
					"command": "npx",
					"args":    []string{"-y", "https://ting.gg/ting-gg-mcp-2.0.0.tgz", "--stdio"},
					"env": map[string]string{
						"TING_API_ORIGIN":  origin,
						"TING_AGENT_TOKEN": "${TING_AGENT_TOKEN}",
					},
				},
			},
		},
		"claude": map[string]any{
			"mcpServers": map[string]any{
				"ting-studio": map[string]any{
					"type": "http",
					"url":  mcpURL,
					"headers": map[string]string{
						"Authorization": "Bearer ${TING_AGENT_TOKEN}",
					},
				},
			},
		},
		"chatgpt": map[string]any{
			"connector": map[string]any{
				"name":      "Ting Studio",
				"transport": "streamable-http",
				"url":       mcpURL,
				"auth": map[string]string{
					"type":   "bearer",
					"header": "Authorization: Bearer ${TING_AGENT_TOKEN}",
				},
			},
		},
		"grok": map[string]any{
			"mcp": map[string]any{
				"serverUrl": mcpURL,
				"headers": map[string]string{
					"Authorization": "Bearer ${TING_AGENT_TOKEN}",
				},
				"package": "@ting-gg/mcp@2.0.0",
			},
		},
	}

	selected := strings.ToLower(strings.TrimSpace(*provider))
	if selected == "" {
		return writeStudioJSON(out, map[string]any{
			"ok":        true,
			"package":   "@ting-gg/mcp@2.0.0",
			"endpoint":  mcpURL,
			"providers": configs,
		})
	}
	cfg, ok := configs[selected]
	if !ok {
		return errors.New("print-config must be antigravity, claude, chatgpt, or grok")
	}
	return writeStudioJSON(out, map[string]any{
		"ok":       true,
		"provider": selected,
		"package":  "@ting-gg/mcp@2.0.0",
		"endpoint": mcpURL,
		"config":   cfg,
	})
}
