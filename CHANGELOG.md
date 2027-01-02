# Changelog

All notable changes to the **Ting Developer Kit** are documented here.

## Distribution SDK 1.0.0

- Added the shared Go player updater and desktop bindings for Windows and Linux launchers. Added Swift and game engine previews, an offline Linux exercise, ten language guides and a process protocol reference.
- Corrected the OpenAPI release envelope and payload, configuration export description and approval semantics. Studio SDK and MCP versions are unchanged.

## 2.0.0 · Initial public release

### Added
- **Official `@ting-gg/mcp` v2.0.0** — Zero-dependency Node 22+ MCP server (`2025-03-26`), **37 tools** (11 public/offline, 2 scoped publisher, 20 scoped Ting Studio, 4 legacy local session), **9 canonical `ting://` resources** (+ deprecated `ting://scene-schema` alias), **10 locales** (`en, de, es, it, ar, zh, ja, ko, fr, pl`), hosted Streamable HTTP (`4 MiB` request limit, loopback token introspection) & local stdio transports, paginated/filtered OpenAPI discovery, and signed export grant support.
- **`@ting-gg/studio-sdk` v1.0.0** — Zero-dependency TypeScript SDK covering all 12 `/api/v1/studio/*` namespaces, fluent `OperationBatchBuilder`, `./widget-sdk`, `./schemas`, and `./bridge`.
- **`ting-publisher` Go CLI** — Pure Go 1.24 stdlib Publisher + `ting-publisher studio *` subcommands across all 10 locales (draft-only `studio push`, env/stdin token isolation).
- **Public Contracts (`contracts/`)** — OpenAPI 3.1.0 `v1.3.0` (63 paths, 89 operations, 8 canonical schemas), Draft 2020-12 `ting.studio-project.v1` JSON Schema (27 `$defs`), `ting.widget.v1` manifest schema, 34 core operations / 15 scopes contract, engine package manifest, and `contracts.sha256`.
- **AI Provider Plugins (`plugins/`)** — v2.0.0 bundles for Antigravity/Gemini, Claude/Claude Code, ChatGPT (24 curated Actions `<= 30` + MCP connector), and Grok (37 function definitions) in 10 locales.
- **Game Engine Integrations (`integrations/`)** — MIT-licensed Unity (`2020.3+`), Unreal Engine 5, and Godot 4 publisher plugins in 10 locales.
- **Examples & Guides** — Five ten-page launcher projects, the sanitized `aetheria-mmorpg.tingstudio` fantasy MMORPG launcher project, 3 starter widgets (`realm-quick-join`, `season-countdown`, `modpack-picker`), GitHub Actions & GitLab CI examples, documentation, and verified screenshots.
- **Standalone Tooling** — `scripts/verify-all.mjs`, `scripts/build-release-artifacts.mjs`, and standalone CI workflow.
