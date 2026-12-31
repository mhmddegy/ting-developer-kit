#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist', 'v2.0.0');
mkdirSync(DIST, { recursive: true });
const allowed = new Set(['SHA256SUMS.txt', 'ting-gg-mcp-2.0.0.tgz', 'ting-gg-studio-sdk-1.0.0.tgz',
  ...['antigravity-gemini','claude','chatgpt','grok'].map(id => 'ting-gg-plugin-' + id + '.zip')]);
for (const entry of readdirSync(DIST, {withFileTypes:true})) {
  if (!entry.isFile() || !allowed.has(entry.name)) throw new Error('Unexpected file in release directory: ' + entry.name);
}

// 1. Pack @ting-gg/mcp and @ting-gg/studio-sdk
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
execFileSync(npmCmd, ['pack', '--pack-destination', '../dist/v2.0.0'], {
  cwd: join(ROOT, 'mcp'),
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
execFileSync(npmCmd, ['pack', '--pack-destination', '../dist/v2.0.0'], {
  cwd: join(ROOT, 'sdk'),
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

// 2. Package AI provider ZIP bundles alongside the npm archives
const pluginDist = DIST;
mkdirSync(pluginDist, { recursive: true });
execFileSync('node', ['plugins/package-plugins.mjs', `--out=${pluginDist}`], {
  cwd: ROOT,
  stdio: 'inherit',
});

// 3. Generate SHA256SUMS.txt across top-level release artifacts
const entries = [];
function collect(dir, prefix = '') {
  for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = join(dir, ent.name);
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    if (ent.isDirectory()) collect(abs, rel);
    else if (ent.isFile() && ent.name !== 'SHA256SUMS.txt') {
      const hash = createHash('sha256').update(readFileSync(abs)).digest('hex');
      entries.push(`${hash}  ${rel}`);
    }
  }
}
collect(DIST);
if (entries.length !== allowed.size - 1) throw new Error('Incomplete release');
writeFileSync(join(DIST, 'SHA256SUMS.txt'), entries.join('\n') + '\n', 'utf8');
console.log(`Wrote ${entries.length} release artifacts and dist/v2.0.0/SHA256SUMS.txt`);
