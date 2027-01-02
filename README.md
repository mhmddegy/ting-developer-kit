# Ting Developer Kit

Build a Windows or Linux game launcher with [Ting Studio](https://ting.gg). Start with an editable design, write patch notes and preview what players see during an update. Design and preview are free. Publishing live game builds requires a paid plan.

[![Aether’s Edge, a sci-fi game launcher with a chapter selector, patch notes and a circular Launch button](docs/images/starter-scifi.webp)](https://ting.gg/templates?demo=scifi)

**Aether’s Edge** · [Try the interactive demo](https://ting.gg/templates?demo=scifi) · [Download the Studio project](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/aethers-edge.tingstudio) · [Explore all five designs](examples/launchers/)

## Keep your own launcher

[The Distribution SDK](distribution/) connects an existing Windows or Linux launcher to signed game releases. Start with [the setup guide](https://ting.gg/en/distribution-sdk) or the [C# example](distribution/dotnet/Launcher/Program.cs). Check, install, repair and launch games from your own interface. Keep publishing keys and rollback approvals on a trusted system.

[Distribution SDK 1.0.0](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) has a separate version from the Studio SDK and MCP server. See its release notes for verified download availability.

## Open-Source Boundary

This repository is **MIT-licensed** and contains Ting's **developer tooling, contracts, SDKs, CLI, plugins, integrations, and examples**.

The **commercial hosted Ting.gg platform** (web application, Studio UI, backend API servers, billing, authentication, global edge delivery, and signed launcher distribution infrastructure) is **proprietary and not open-source or self-hostable**. See [docs/architecture-boundary.md](docs/architecture-boundary.md).

## What's Included

| Directory | Package / Purpose | Version / Notes |
|---|---|---|
| [`mcp/`](./mcp) | `@ting-gg/mcp` — Zero-dependency Node 22+ MCP server (stdio + Streamable HTTP) | `2.0.0` · **37 tools**, **9+1 resources**, **10 locales** |
| [`sdk/`](./sdk) | `@ting-gg/studio-sdk` — Zero-dependency TypeScript SDK + Widget/Schema/Bridge subpaths | `1.0.0` · 12 typed `/api/v1/studio/*` namespaces |
| [`cli/`](./cli) | `ting-publisher` — Pure Go 1.24 Publisher & `ting-publisher studio *` CLI | 10 locales · draft-only `studio push` |
| [`contracts/`](./contracts) | OpenAPI 3.1.0, `ting.studio-project.v1`, `ting.widget.v1`, operations & scopes | OpenAPI `v1.3.0` (63 paths / 89 operations / 8 schemas) |
| [`plugins/`](./plugins) | AI provider bundles (Antigravity/Gemini, Claude, ChatGPT, Grok) | `2.0.0` · 10 locales · 24 curated ChatGPT ops |
| [`distribution/`](./distribution) | Player updater, C#, Node, Go, C/C++, Java, Rust, Python, Swift preview and engine examples | `1.0.0` · MIT · 10 locales |
| [`integrations/`](./integrations) | Unity (`2020.3+`), Unreal Engine 5, and Godot 4 publisher plugins | `1.0.0` · MIT · 10 locales |
| [`examples/`](./examples) | [Five editable launchers](./examples/launchers/), three starter widgets and CI/CD workflows | Ready to import & inspect |
| [`docs/`](./docs) | Architecture boundary, auth, MCP/AI workflows, CI/CD, and release notes | Public developer guides |

## Try an example

Open [Aether’s Edge](https://ting.gg/templates?demo=scifi) and pick a chapter. Open **Patch notes**, read a release and return to **Home**. To customize the launcher, download [the project](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/aethers-edge.tingstudio) and choose **Import / Export → Import** in a fresh [Studio draft](https://ting.gg/studio?tab=designer). The [example gallery](examples/launchers/) includes all five ten-page projects and their JSON source.

[Download v2.0.0](https://github.com/mhmddegy/ting-developer-kit/releases/tag/v2.0.0) for five importable `.tingstudio` files, the compiled SDK, the MCP server, provider bundles and checksums. The SDK includes JavaScript and TypeScript declarations.

## Install from npm

Use Node.js 22.18 or later. Add the [Studio SDK](https://www.npmjs.com/package/@ting-gg/studio-sdk) to your app, or install the [MCP server](https://www.npmjs.com/package/@ting-gg/mcp) for local automation.

```sh
npm install --save-exact @ting-gg/studio-sdk@1.0.0
npm install --global @ting-gg/mcp@2.0.0
```

For a local MCP client, set the command to `ting-mcp` and the arguments to `["--stdio"]`. Keep your project credentials outside the client configuration you share.

### Install from the release archives

```sh
npm install https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/ting-gg-studio-sdk-1.0.0.tgz
npx -y https://ting.gg/ting-gg-mcp-2.0.0.tgz --stdio
```

## Quick Start

### 1. Run Standalone Verification

Use **Node.js 22.18+**, npm and **Go 1.24+**. TypeScript is a build dependency.

```bash
git clone --depth 1 --branch v2.0.0 https://github.com/mhmddegy/ting-developer-kit.git
cd ting-developer-kit
npm ci --prefix sdk --ignore-scripts
node scripts/verify-all.mjs
```

### 2. Hosted Streamable HTTP MCP (`https://ting.gg/mcp`)

Connect any MCP client to `https://ting.gg/mcp` (up to **4 MiB** JSON POST payloads):

- **Anonymous callers:** 11 public & offline validation tools
- **`Authorization: Bearer ting_pub_...`:** +2 scoped publisher draft tools (13 total)
- **`Authorization: Bearer ting_stu_...`:** exact scope-filtered `ting_studio_*` tool subset via server-side introspection

### 3. Local Stdio MCP Server

```bash
node ./mcp/src/cli.mjs --stdio
```

Environment variables (never commit real secrets):

```bash
export TING_API_ORIGIN="https://ting.gg"
export TING_AGENT_TOKEN="ting_stu_..."   # Ting Studio scoped agent token
export TING_API_TOKEN="ting_pub_..."     # Optional publisher build token
export TING_MCP_LOCALE="en"              # en, de, es, it, ar, zh, ja, ko, fr, pl
```

### 4. TypeScript SDK (`@ting-gg/studio-sdk`)

```ts
import { createTingStudioClient, OperationBatchBuilder } from '@ting-gg/studio-sdk';

const studio = createTingStudioClient({
  origin: 'https://ting.gg',
  token: process.env.TING_AGENT_TOKEN!,
});

const projectId = process.env.TING_PROJECT_ID!;
const { etag, currentRevision } = await studio.projects.get(projectId, { view: 'summary' });
const ops = new OperationBatchBuilder()
  .setToken('colors', 'accent', '#2DD4BF')
  .setGlobalCss('.cta { border-radius: 12px; }')
  .build();

await studio.operations.apply(projectId, {
  baseRevision: currentRevision,
  dryRun: true,
  ifMatch: etag,
  idempotencyKey: crypto.randomUUID(),
  summary: 'Tune accent token and CTA radius',
  operations: ops,
});
```

### 5. Publisher & Studio CLI (`ting-publisher`)

```bash
cd cli
go install .
ting-publisher --version

# Inspect or push draft Studio designs (always draft-only; never auto-activates live)
export TING_AGENT_TOKEN="ting_stu_..."
ting-publisher studio auth status
ting-publisher studio projects create -name "Aether Chronicles" -template rpg
ting-publisher studio widget validate -dir ../examples/widgets/realm-quick-join

# Publish a dedicated Windows/Linux x64 build folder to the test channel
printf '%s\n' "$TING_PUBLISHER_TOKEN" | ting-publisher publish \
  -game "$TING_GAME_ID" -channel test -platform windows-x64 \
  -request-id "$TING_REQUEST_ID" -release-name "v1.0.0" \
  -dir ./build -executable Game.exe
```

### 6. Sandboxed Widgets (`ting.widget.v1`)

See [`examples/widgets/`](./examples/widgets) for 3 starter widgets (`realm-quick-join`, `season-countdown`, `modpack-picker`) using isolated `<iframe sandbox="allow-scripts">` + `MessageChannel` RPC (`ting.widget-rpc.v1`).


## Current Platform & Runtime Limitations

- **Production custom JavaScript widgets:** Enabled inside the isolated **Ting Studio preview sandbox**, but **disabled in production desktop runtimes** until cross-OS native WebView isolation verification completes.
- **macOS support:** Desktop launcher packaging, signing, notarization, and macOS game publishing are **coming soon** (the Go CLI itself can run on macOS to publish Windows and Linux x64 builds).
- The verification script checks the clients locally. Run your own game and native editor tests before publishing a build.

## Documentation & Links

- **Website:** [https://ting.gg](https://ting.gg)
- **Live API & Developer Portal:** [https://ting.gg/docs/api](https://ting.gg/docs/api)
- **API & Auth Guide:** [docs/api-and-auth.md](docs/api-and-auth.md)
- **MCP & AI Launcher Workflow:** [docs/mcp-and-ai-workflows.md](docs/mcp-and-ai-workflows.md)
- **CI/CD Publishing Examples:** [docs/ci-cd-examples.md](docs/ci-cd-examples.md)
- **Open-Source Boundary:** [docs/architecture-boundary.md](docs/architecture-boundary.md)
- **Security Policy:** [SECURITY.md](SECURITY.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Support the Project:** [https://ko-fi.com/mhmddegy](https://ko-fi.com/mhmddegy)

## License

MIT — see [LICENSE](./LICENSE).
