# Security Policy

## Reporting a Vulnerability

Please do **not** open public GitHub issues for security vulnerabilities involving Ting.gg, scoped tokens, the MCP server, Studio widgets, CLI publishing, or launcher integrations.

Send a private report to **`hello@ting.gg`** with:

- Affected package/component and version
- Clear reproduction steps or proof of concept (without real customer credentials or production data)
- Impact assessment and any suggested mitigation

## Security Boundaries

- **Never commit secrets:** `ting_stu_...`, `ting_pub_...`, session cookies, and private keys must be injected via environment variables or stdin from a secret manager.
- **Server-side authorization:** All workspace isolation, token scopes, free-vs-paid entitlements, and human approval checks are enforced by `https://ting.gg`.
- **Sandboxed widgets:** Custom JavaScript widgets use opaque-origin iframe isolation (`sandbox="allow-scripts"`) and typed `MessageChannel` RPC (`ting.widget-rpc.v1`). Production desktop runtime execution of custom JS widgets remains **disabled by default** until cross-OS native WebView security verification completes.
- **Fail-closed destructive actions:** Production activation, public widget/template sharing, channel promotion, and rollback require explicit human approval.
- **Output redaction:** `@ting-gg/mcp`, `@ting-gg/studio-sdk`, and `ting-publisher` redact credentials in logs and errors and enforce HTTPS for non-loopback origins.

## Supported Versions

Only the latest released version of each package in this repository receives security updates.
