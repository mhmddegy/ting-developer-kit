# @ting-gg/studio-sdk

Official zero-dependency TypeScript SDK for **Ting Studio** (`/api/v1/studio/*`), transactional design operations, sandboxed custom widgets (`ting.widget.v1` / `ting.widget-rpc.v1`), and the desktop launcher bridge (`Ting Launcher Bridge v1`).

Use Node.js 22.18 or newer. Install the compiled package from the [Ting Developer Kit release](https://github.com/mhmddegy/ting-developer-kit/releases/tag/v2.0.0). It includes JavaScript ES modules and type declarations for all four entry points, with no runtime dependencies.

```sh
npm install https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/ting-gg-studio-sdk-1.0.0.tgz
```

## Quick start

```ts
import {
  createTingStudioClient,
  OperationBatchBuilder,
  TingStudioError,
  isApprovalRequiredError,
} from '@ting-gg/studio-sdk';

const studio = createTingStudioClient({
  origin: 'https://ting.gg',
  token: process.env.TING_AGENT_TOKEN!, // scoped ting_stu_... credential
});

const { etag, currentRevision } = await studio.projects.get(projectId, { view: 'summary' });

const operations = new OperationBatchBuilder()
  .setToken('colors', 'accent', '#2DD4BF')
  .setGlobalCss('.cta { border-radius: 12px; }')
  .build();

const updated = await studio.operations.apply(projectId, {
  baseRevision: currentRevision,
  ifMatch: etag,
  idempotencyKey: crypto.randomUUID(),
  summary: 'Tune accent token and CTA border radius',
  operations,
});
```

## Start with a blank draft

Use a blank project and the `project:read` and `design:write` scopes to preview a layout. Omit groups to leave the corresponding layers out. Review diagnostics before applying a new batch against the current revision.

```ts
const draft = await studio.projects.get(projectId, { view: 'summary' });
const preview = await studio.operations.apply(projectId, {
  baseRevision: draft.currentRevision,
  ifMatch: draft.etag,
  idempotencyKey: crypto.randomUUID(),
  dryRun: true,
  operations: new OperationBatchBuilder().buildFromParts({
    layout: 'mmorpg', background: 'mmorpg', identity: 'mmorpg',
    navigation: 'mmorpg', play: 'mmorpg', progress: 'mmorpg', patches: 'mmorpg',
  }),
});
```

## Human approval handling

Live design activation, release promotion/rollback, and public widget/template publishing return HTTP `202 approval_required` when initiated by a scoped agent token. The SDK surfaces this as a typed `TingStudioError`:

```ts
try {
  await studio.revisions.activate(projectId, revisionId);
} catch (err) {
  if (isApprovalRequiredError(err)) {
    console.log('Review this request in Ting Studio', err.reviewUrl, err.approvalId);
  } else if (err instanceof TingStudioError) {
    console.error(err.status, err.code, err.diagnostics);
  }
}
```

## Subpath exports

- `@ting-gg/studio-sdk` — `createTingStudioClient()`, `OperationBatchBuilder`, `TingStudioError`, `isApprovalRequiredError`, 12 typed namespaces (`projects`, `revisions`, `operations`, `components`, `widgets`, `assets`, `css`, `templates`, `packages`, `previews`, `sessions`, `releases`).
- `@ting-gg/studio-sdk/widget-sdk` — `defineTingWidget()` and `createWidgetRpcClient()` for sandboxed `ting.widget.v1` widgets communicating over `ting.widget-rpc.v1`.
- `@ting-gg/studio-sdk/schemas` — canonical `ting.studio-project.v1` and `ting.widget.v1` types, 15 `STUDIO_SCOPES`, 10 `SUPPORTED_LOCALES`, and zero-dependency offline validators.
- `@ting-gg/studio-sdk/bridge` — `createLauncherBridgeClient()`, `validateBridgeAction()`, and `parseHostStateMessage()` for `Ting Launcher Bridge v1` across all 10 locales.

## Verification

From `sdk/`, run `npm ci` to install the pinned development compiler. The package test runs `npm pack`, installs the resulting archive offline in a temporary directory and imports all four entry points without a loader. The generated `dist/` directory stays out of source control. These commands do not publish a package.

```bash
npm test
npm run typecheck
npm run test:package
```
