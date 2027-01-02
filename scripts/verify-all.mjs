#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function run(cmd, args, cwd = ROOT) {
  console.log(`\n==> ${cmd} ${args.join(' ')} (${relative(ROOT, cwd) || '.'})`);
  execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. Validate contracts/ JSON + checksums + OpenAPI 3.1 structure
console.log('==> Validating contracts/ JSON & SHA-256 checksums');
const sumsLines = readFileSync(join(ROOT, 'contracts/contracts.sha256'), 'utf8').trim().split(/\r?\n/);
for (const line of sumsLines) {
  const [expected, rel] = line.split(/\s{2,}/);
  const actual = sha256(readFileSync(join(ROOT, 'contracts', rel)));
  assert.equal(actual, expected, `Contract checksum mismatch: ${rel}`);
}
const openapi = JSON.parse(readFileSync(join(ROOT, 'contracts/openapi.v1.json'), 'utf8'));
assert.equal(openapi.openapi, '3.1.0');
assert.ok(Object.keys(openapi.paths).length === 63);
const opCount = Object.values(openapi.paths).reduce((s, p) => s + Object.keys(p).length, 0);
assert.ok(opCount === 89, `Expected 89 OpenAPI ops, got ${opCount}`);
console.log(`PASS: contracts/ checksums valid · OpenAPI ${openapi.openapi} v${openapi.info.version} (${Object.keys(openapi.paths).length} paths, ${opCount} ops)`);

// 2. Validate JSON Schemas & examples parse cleanly
for (const rel of [
  'contracts/schemas/studio-project.v1.json',
  'contracts/schemas/widget-manifest.v1.json',
  'contracts/schemas/operations.v1.json',
  'contracts/engine-packages.json',
  'contracts/cli-limits.json',
  'examples/launchers/aetheria-mmorpg/project.json',
  'examples/widgets/realm-quick-join/manifest.json',
  'examples/widgets/season-countdown/manifest.json',
  'examples/widgets/modpack-picker/manifest.json',
]) {
  JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
}
console.log('PASS: schemas and example JSON documents parse cleanly');
run('node', ['examples/verify.mjs']);

// 3. MCP tests + npm pack dry-run
run('npm', ['test'], join(ROOT, 'mcp'));
run('npm', ['pack', '--dry-run'], join(ROOT, 'mcp'));

// 4. Require compilation and a real offline consumer test for the packed SDK.
run('npm', ['run', 'typecheck'], join(ROOT, 'sdk'));
run('npm', ['test'], join(ROOT, 'sdk'));
run('npm', ['run', 'test:package'], join(ROOT, 'sdk'));

// 5. Go CLI tests
run('go', ['test', '-count=1', './...'], join(ROOT, 'cli'));
run('go', ['vet', './...'], join(ROOT, 'cli'));

// Use the same updater core and Node consumer that ship to desktop developers.
run('go', ['test', './...'], join(ROOT, 'distribution', 'go'));
run('node', ['--test', 'test.mjs'], join(ROOT, 'distribution', 'typescript'));

// 6. AI Provider Plugins validation & package check
run('node', ['plugins/validate-plugins.mjs'], ROOT);

// 7. Engine Integrations validation
run('node', ['integrations/validate-integrations.mjs'], ROOT);

// 8. Secret & private-repo leakage scan (generic public rules — zero private infrastructure literals)
console.log('\n==> Scanning all public files for secrets and private references');
const FORBIDDEN = [
  { label: 'public IPv4 literal', re: /\b(?!127\.0\.0\.1|0\.0\.0\.0|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-5])\.(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\b/ },
  { label: 'private SSH key path', re: /(?:~\/\.ssh\/|\.ssh[\/\\]id_)/ },
  { label: 'DATABASE_URL', re: /DATABASE_URL/ },
  { label: 'PAYPAL_CLIENT_SECRET', re: /PAYPAL_CLIENT_SECRET/ },
  { label: 'R2_SECRET_VALUE', re: /R2_SECRET_ACCESS_KEY\s*[:=]/ },
  { label: 'PRIVATE KEY block', re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { label: 'obsolete devscania ref', re: /devscania\//i },
  { label: 'real-looking ting_stu_', re: /ting_stu_[A-Za-z0-9_-]{12,}/ },
  { label: 'real-looking ting_pub_', re: /ting_pub_[A-Za-z0-9_-]{12,}/ },
  { label: 'GitHub OAuth token', re: /gh[pousr]_[A-Za-z0-9]{20,}/ },
  { label: 'AWS Access Key', re: /AKIA[0-9A-Z]{16}/ },
  { label: 'private monorepo web path', re: /\bweb\/(?:app|lib|scripts)\// },
  { label: 'private web/ import', re: /from ['"]\.\.\/\.?\.?\/?web\// },
  { label: 'Studio 2.0/3.0 branding', re: /\bStudio\s*[23]\.0\b/i },
];
const BOUNDED_TEST_ALLOWLIST = new Map([
  [
    'cli/studio_test.go',
    [
      'ting_stu_0123456789abcdef0123456789abcdef0123456789a',
      'ting_stu_SecretToken1234567890',
      'ting_pub_OtherSecret1234567890',
    ],
  ],
  [
    'mcp/tests/i18n.test.mjs',
    ['ting_stu_synthetic_test_only'],
  ],
  [
    'mcp/tests/mcp.test.mjs',
    [
      '-----BEGIN RSA PRIVATE KEY-----\\nMIIEowIBAAKCAQEA\\n-----END RSA PRIVATE KEY-----',
      'ting_pub_supersecret123',
      'ting_stu_agentsecret456',
      'ting_pub_topsecret_token_987654',
      'ting_pub_default_token_000',
      'ting_pub_per_request_alpha_111',
      'ting_pub_parity_token',
      'ting_stu_secret_agent_token_999',
      'ting_pub_free_workspace_token_111',
      'ting_stu_super_secret_agent_token_001',
      'ting_stu_test_export_token_000000000000',
      'ting_stu_test_widget_token_000000000000',
      'ting_stu_secret_export_bearer_9999999999',
    ],
  ],
  [
    'mcp/tests/transport.test.mjs',
    ['ting_stu_readonly_scope_token_777', 'ting_stu_revoked_token_888'],
  ],
  [
    'sdk/tests/sdk.test.mjs',
    [
      'ting_stu_live_secret_token_999',
      'ting_pub_live_secret_888',
      'ting_stu_integration_secret_abc12345',
    ],
  ],
]);

const violations = [];
for (const abs of walkFiles(ROOT)) {
  const rel = relative(ROOT, abs).replace(/\\/g, '/');
  if (abs.endsWith('.png') || abs.endsWith('.tingstudio')) continue;
  if (rel === 'scripts/verify-all.mjs') continue;
  let text = readFileSync(abs, 'utf8');
  const allows = BOUNDED_TEST_ALLOWLIST.get(rel);
  if (allows) {
    for (const token of allows) text = text.split(token).join('');
  }
  for (const rule of FORBIDDEN) {
    if (rule.re.test(text)) violations.push(`${rel}: matched ${rule.label}`);
  }
}
assert.equal(violations.length, 0, `Security/leak scan failed:\n${violations.join('\n')}`);
console.log('PASS: zero secrets, zero obsolete refs, zero private imports across all public files');
console.log('\nALL STANDALONE VERIFICATION CHECKS PASSED.');
