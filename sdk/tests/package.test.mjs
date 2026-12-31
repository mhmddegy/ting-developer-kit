import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('installed SDK exports load in Node without a TypeScript loader', (t) => {
  const root = resolve(import.meta.dirname, '..');
  const cwd = mkdtempSync(join(tmpdir(), 'ting-sdk-consumer-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const npm = process.env.npm_execpath;
  assert.ok(npm, 'Run npm run test:package to use the current npm executable');
  const tarball = execFileSync(process.execPath,
    [npm, 'pack', '--silent', '--pack-destination', cwd],
    { cwd: root, encoding: 'utf8' }).trim();
  execFileSync(process.execPath, [npm, 'install', '--offline', '--ignore-scripts',
    '--no-fund', '--no-audit', join(cwd, tarball)], { cwd });
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createTingStudioClient, OperationBatchBuilder } from '@ting-gg/studio-sdk';
    import { defineTingWidget } from '@ting-gg/studio-sdk/widget-sdk';
    import { STUDIO_SCOPES } from '@ting-gg/studio-sdk/schemas';
    import { createLauncherBridgeClient } from '@ting-gg/studio-sdk/bridge';
    assert.equal(typeof createTingStudioClient().projects.get, 'function');
    assert.equal(new OperationBatchBuilder().build().length, 0);
    assert.equal(typeof defineTingWidget, 'function');
    assert.equal(STUDIO_SCOPES.length, 15);
    assert.equal(typeof createLauncherBridgeClient, 'function');
  `], { cwd });
});
