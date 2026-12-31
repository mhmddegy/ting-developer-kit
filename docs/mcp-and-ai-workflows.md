# MCP Server & AI Launcher Creation Workflow

Ting ships `@ting-gg/mcp` v2.0.0 with **37 tools**, **9 canonical `ting://` resources** (plus deprecated `ting://scene-schema`), and **10-locale** diagnostics.

## Paginated OpenAPI Discovery

To avoid truncating the full OpenAPI specification past the 64 KiB MCP output limit, `ting://openapi` and `ting_get_openapi_spec` return a compact summary index and support filtered/paginated queries (`view`, `tag`, `pathPrefix`, `operationId`, `schemaName`, `page`, `limit`).

## Example AI-Powered Launcher Workflow

1. **Discover:** Inspect `ting://studio/capabilities`, `ting://studio-project/schema/v1`, and `ting://components/catalog`.
2. **Create project:** Call `ting_studio_create_project` with `templateId: "blank"`. Keep the returned `id` and revision.
3. **Build layout & styles:** Use a `buildFromParts` recipe from `ting://components/catalog`. Call `ting_studio_apply_operations` with `baseRevision`, `idempotencyKey` and `dryRun: true`. Review the result, then apply with a fresh key and `dryRun: false` to add pages, nested containers, reusable components, design tokens, and scoped CSS.
4. **Extend with widgets:** Validate via `ting_studio_validate_widget` and upsert via `ting_studio_upsert_widget` (supports slug upsert fallback).
5. **Validate & preview:** Run `ting_studio_validate_remote_project` and `ting_studio_prepare_preview`.
6. **Export:** Call `ting_studio_export_package` with `delivery: "url"` for archives larger than 64 KiB.
7. **Handoff:** Run `ting_studio_release_preflight` and submit an approval request via `ting_studio_manage_session` (never self-approved by an agent).

Use `ting_studio_manage_session` with `action: "list_approvals"` to read outstanding requests. Only a human can approve them in Studio.

See [five editable drafts](../examples/launchers/) and the sanitized output of this workflow in [`examples/launchers/aetheria-mmorpg/`](../examples/launchers/aetheria-mmorpg).
