---
name: ting-studio
description: >-
  Guides Gemini and Antigravity agents through designing, editing, validating,
  previewing, and preparing releases for Ting Studio launcher projects
  (ting.studio-project.v1), scoped CSS, sandboxed custom widgets, and signed
  release channels using @ting-gg/mcp v2.0.0.
---

# Ting Studio & Distribution Workflow (`@ting-gg/mcp` v2.0.0)

Use the `ting-gg` MCP server (**37 tools**, **9 canonical `ting://` resources**, **10 locales**: `en, de, es, it, ar, zh, ja, ko, fr, pl`) to build launcher projects on **Free Ting Studio** and prepare human-approved **Paid Production** deployments.

## Discovery First (`ting://` Resources)

Always inspect canonical schemas before authoring large batches or widgets:

- `ting://studio/capabilities` — server version (`2.0.0`), 10 locales, 15 scopes, caller active scopes, entitlements, and hard limits.
- `ting://studio-project/schema/v1` — authoritative Draft 2020-12 JSON Schema for `ting.studio-project.v1` (up to `500` nodes, `32` pages, nesting depth `12`).
- `ting://components/catalog` — 19 node kinds (`container`, `frame`, `slot`, `play-button`, `component-instance`, `widget-host`, etc.) and built-in starter components.
- `ting://widget-sdk/v1` & `ting://widget-security/v1` — `ting.widget.v1` manifest, `ting.widget-rpc.v1` MessageChannel RPC, strict `sandbox="allow-scripts"`, capability allowlist, and 3-crash circuit breaker.
- `ting://css/reference` — PostCSS AST scoping rules (`.ting-scope-<scopeId>`, `--ting-*` variables, `@keyframes` namespacing, `url()` allowlist).
- `ting://import-export/v1` — `.tingstudio` / `.tingdesign` (`ting.studio-package.v1`) ZIP structure, SHA-256 manifest, and SVG allowlist.
- `ting://bridge-v1` — cross-OS desktop launcher `Ting Launcher Bridge v1` contract across 10 locales.
- `ting://openapi` — live OpenAPI `3.1.0` specification (or offline index fallback).

## Credentials & 15 Least-Privilege Scopes

- Prefer a scoped Ting Studio agent credential (`TING_AGENT_TOKEN`) issued in **Ting Studio -> Developers -> AI Agent Tokens**. Never embed tokens in prompts, project JSON, CSS, widgets, or logs.
- **Free Ting Studio scopes** (unlimited drafting, previews, exports, private components & widgets): `project:read`, `project:write`, `design:write`, `css:write`, `components:write`, `widgets:read`, `widgets:write`, `assets:write`, `templates:write`, `import:run`, `export:run`, `preview:read`, `releases:prepare`.
- **Approval-gated / paid production scopes** (max TTL 168h, require human approval in Ting Studio): `widgets:publish`, `releases:activate`.
- Publisher CI drafts continue to use `TING_API_TOKEN` with `ting_get_publisher_draft` and `ting_create_publisher_draft`.

## 37 Tools Overview

### Public & Offline (11 — available anonymously)
- `ting_studio_validate_project`, `ting_studio_compile_css`, `ting_get_launcher_meta`, `ting_get_game_status`, `ting_get_channel_manifest`, `ting_get_latest_launcher_binary`, `ting_list_community_templates`, `ting_get_openapi_spec`, `ting_validate_launcher_scene`, `ting_create_blank_scene`, `ting_list_engine_integrations`.

### Scoped Ting Studio (`TING_AGENT_TOKEN`, 20 tools)
- **Projects & Transactional Operations:** `ting_studio_list_projects`, `ting_studio_get_project` (`view: "summary" | "full" | "page"`), `ting_studio_list_revisions`, `ting_studio_validate_remote_project`, `ting_studio_create_project`, `ting_studio_apply_operations` (`baseRevision` / `If-Match`, `idempotencyKey`, `dryRun`, atomic rollback on HTTP `422`), `ting_studio_restore_revision`.
- **Templates & Components:** `ting_studio_apply_template`, `ting_studio_list_components`, `ting_studio_upsert_component`, `ting_studio_save_template` (public sharing requires human approval).
- **Sandboxed Widgets:** `ting_studio_list_widgets`, `ting_studio_upsert_widget`, `ting_studio_validate_widget`.
- **Assets & Packages:** `ting_studio_list_assets`, `ting_studio_import_package` (`inspectOnly: true` for dry-run), `ting_studio_export_package`.
- **Previews, Sessions & Preflight:** `ting_studio_prepare_preview`, `ting_studio_manage_session` (`start`, `get`, `update`, `request_approval`, `check_approval`), `ting_studio_release_preflight`.

### Publisher Drafts & Local Studio Session (6 baseline tools)
- `ting_get_publisher_draft`, `ting_create_publisher_draft`, `ting_list_design_revisions`, `ting_save_design`, `ting_promote_to_stable`, `ting_rollback_channel`.

## Safe Authoring & Transactional Edit Procedure

1. Start an AI session with `ting_studio_manage_session` (`action: "start"`).
2. Read bounded context with `ting_studio_get_project` (`view: "summary"` or `view: "page"`), noting the current `etag` / revision.
3. Validate CSS offline via `ting_studio_compile_css` (no `html`/`body` selectors, no `@import`, no `position: fixed`, no `data:image/svg+xml`).
4. Dry-run design changes with `ting_studio_apply_operations` (`dryRun: true`), then commit with `baseRevision` and a unique `idempotencyKey`. On HTTP `409 revision_conflict`, fetch the latest revision and re-apply cleanly.
5. For widgets, verify `sandboxPolicy: "allow-scripts"`, least-privilege `capabilities`, zero `eval`/`fetch`/`window.top`/inline `<script>`, and run `ting_studio_validate_widget` before `ting_studio_upsert_widget`.
6. Mint a revocable preview URL with `ting_studio_prepare_preview` and share it with the user for visual sign-off.

## Human-Approved Release Handoff

1. Run `ting_studio_release_preflight` and inspect every diagnostic until zero blockers remain.
2. Never attempt to bypass server-enforced approvals. When an action requires human approval (`design.activate`, `release.promote`, `release.rollback`, `widget.publish_public`, `template.publish_public`, `project.delete`, `public_page.enable`), request approval via `ting_studio_manage_session` (`action: "request_approval"`) or handle HTTP `202 approval_required`.
3. Present the returned `reviewUrl`, `approvalId`, target project/revision, and summary to the workspace owner/admin, then poll with `ting_studio_manage_session` (`action: "check_approval"`).
4. For legacy local session tools (`ting_save_design` with `activate: true`, `ting_promote_to_stable`, `ting_rollback_channel`), obtain explicit user confirmation before setting `confirm: true`.
