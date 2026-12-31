# Open-Source vs Commercial Platform Boundary

The **Ting Developer Kit** (`ting-developer-kit`) is intentionally separated from the proprietary Ting.gg platform.

## Open Source (MIT — This Repository)
- `@ting-gg/mcp` v2.0.0 MCP server and tests
- `@ting-gg/studio-sdk` v1.0.0 TypeScript SDK, Widget SDK, Schema validators, and Bridge helpers
- `ting-publisher` Go CLI (Publisher + `ting-publisher studio *`)
- Public OpenAPI 3.1.0 contract (`/api/v1`), `ting.studio-project.v1`, `ting.widget.v1`, and operations schemas
- AI provider plugins (Antigravity/Gemini, Claude, ChatGPT, Grok)
- Unity, Unreal Engine 5, and Godot 4 publisher plugins
- Sanitized example launcher projects, starter widgets, and CI/CD templates

## Proprietary / Hosted on Ting.gg (Not Open Source)
- Next.js web application, marketing site, and visual Ting Studio editor
- Backend API server implementation, databases, and schema migrations
- Authentication, MFA, OAuth, and workspace billing systems
- Signed release storage, global edge delivery, and desktop runtime signing infrastructure
- Private deployment, backup, recovery, and monitoring automation

Use the public REST API at `https://ting.gg/api/v1` and the hosted MCP endpoint at `https://ting.gg/mcp`. The API reference also identifies first-party `/api/studio/` operations. Browser-session calls require a signed-in session and cannot be performed using an agent token.
