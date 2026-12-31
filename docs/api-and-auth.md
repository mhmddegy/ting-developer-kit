# REST API (`/api/v1`), Authentication & Entitlements

Full interactive reference: [https://ting.gg/docs/api](https://ting.gg/docs/api)  
Machine-readable OpenAPI 3.1.0 contract: [`contracts/openapi.v1.json`](../contracts/openapi.v1.json)

## Credential Types

| Token Prefix | Environment Variable | Purpose |
|---|---|---|
| `ting_stu_...` | `TING_AGENT_TOKEN` | Scoped Ting Studio credential (exact 15 scopes, project-scoped, revocable, TTL-capped) |
| `ting_pub_...` | `TING_API_TOKEN` / `TING_PUBLISHER_TOKEN` | Scoped game/channel publisher token for CI/CD build uploads & drafts |

Issue credentials in **Ting Studio → API & Developers** ([https://ting.gg/studio?tab=developers](https://ting.gg/studio?tab=developers)).

## Free Studio vs Paid Production Model

- **Free authenticated workspaces (`$0`):** Create/edit draft projects, use Template/Freeform/Code lenses, save/restore revisions, import/export `.tingstudio`/`.tingdesign`, develop sandboxed widgets, and run REST/MCP draft operations.
- **Paid production plans:** Upload production game builds, publish releases, activate live production launcher designs, enable public `/play/[slug]` pages, and use global delivery. Unsubscribed workspaces receive HTTP `402` on production endpoints across Browser, REST, MCP, and CLI.

## Human Approval Gate

Destructive or player-facing actions initiated by scoped agent tokens (`releases:activate`, `widgets:publish`, public templates, promotions, rollbacks) return HTTP `202 approval_required` and require explicit human approval in a browser Studio session.

## Signed Export Download Grants

`POST /api/v1/studio/projects/{project}/export` supports `delivery: "url"` for large archives:

- Returns compact JSON with `revisionId`, `sha256`, `bytes`, `expiresAt` (10-minute TTL), and a signed relative `downloadUrl`.
- Every signed grant binds to the **exact immutable revision UUID** (even when `revisionId` is omitted on `POST`) so subsequent project edits never alter the downloaded bytes or SHA-256 checksum.
- Requests containing client-provided `assetBlobs` / `clientAssetBlobs` must use inline delivery (`delivery: "url"` returns `400 client_assets_require_inline_export`).
- Projects with no saved revisions return `409 revision_required` for `delivery: "url"`.

## Supported Locales (10)

`en`, `de`, `es`, `it`, `ar`, `zh`, `ja`, `ko`, `fr`, `pl`
