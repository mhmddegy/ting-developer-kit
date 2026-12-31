#!/usr/bin/env node
import assert from 'node:assert/strict';
import { bundles, verifyFiles } from './bundles.mjs';
import { hasCanonical, actions, grokFunctions, claudePermissions, claudePlugin, fingerprint } from './contracts.mjs';
import { guides } from './guides.mjs';
import { TING_TOOLS, SUPPORTED_LOCALES, SUPPORTED_PLATFORMS } from '../mcp/src/tools.mjs';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGINS_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(PLUGINS_DIR, '..');

const EXPECTED_TOOLS = TING_TOOLS.map((t) => t.name);

const HARDCODED_SECRET_PATTERNS = [
  /ting_pub_[a-zA-Z0-9_-]{8,}/,
  /ting_stu_[a-zA-Z0-9_-]{8,}/,
  /whsec_[a-zA-Z0-9_-]{8,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /AKIA[0-9A-Z]{16}/,
];

const FORBIDDEN_VENDOR_PATTERNS = [
  /\bCloudflare\b/i,
  /\bR2\b/i,
  /\bWebView2\b/i,
  /\bWPF\b/i,
  /\b8\s*MiB\b/i,
  /\bWebViewBridge\b/i,
  /\bStudio\s*[23]\.0\b/i,
];

function readJson(relPath) {
  const fullPath = join(PLUGINS_DIR, relPath);
  return JSON.parse(readFileSync(fullPath, 'utf8'));
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) {
    return null;
  }
  const fields = {};
  let currentKey = null;
  for (const line of match[1].split(/\r?\n/)) {
    const keyMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (keyMatch) {
      currentKey = keyMatch[1];
      const rawVal = keyMatch[2].trim();
      fields[currentKey] = rawVal === '>-' || rawVal === '|' ? '' : rawVal.replace(/^['"]|['"]$/g, '');
    } else if (currentKey && /^\s+/.test(line)) {
      const part = line.trim();
      if (part) {
        fields[currentKey] = fields[currentKey] ? `${fields[currentKey]} ${part}` : part;
      }
    }
  }
  return {
    name: fields.name ?? '',
    description: fields.description ?? '',
  };
}

let passed = 0;
let failed = 0;

function check(label, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${label}`);
  } catch (err) {
    failed += 1;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`FAIL: ${label} -> ${message}`);
  }
}

const jsonFiles = [];
const allBundleFiles = [];
for (const provider of Object.keys(bundles)) {
  const dir = join(PLUGINS_DIR, provider);
  for (const name of verifyFiles(dir, provider)) {
    const path = join(dir, name);
    allBundleFiles.push(path);
    if (name.endsWith('.json')) jsonFiles.push(path);
    else {
      const text = readFileSync(path, 'utf8');
      for (const pattern of HARDCODED_SECRET_PATTERNS) assert.doesNotMatch(text, pattern, `${provider}/${name}`);
      for (const pattern of FORBIDDEN_VENDOR_PATTERNS) assert.doesNotMatch(text, pattern, `${provider}/${name} vendor leak`);
    }
  }
}

const expectedActions = hasCanonical ? await actions() : null;
check('Canonical Actions subset (24 curated ops <= 30), scopes, consequential flags & approval exclusions', () => {
  const spec = readJson('chatgpt/openapi-actions.json');
  if (expectedActions) assert.deepEqual(spec, expectedActions);
  assert.equal(fingerprint(spec), readFileSync(join(PLUGINS_DIR, 'actions.sha256'), 'utf8').trim());
  const ids = new Set();
  for (const [path, item] of Object.entries(spec.paths)) {
    assert.doesNotMatch(
      path,
      /\/(activate|promote|rollback|publish|credentials|introspect)\b|^\/api\/studio\//i,
      `Disallowed approval/session-only path in ChatGPT Actions: ${path}`,
    );
    for (const [method, op] of Object.entries(item)) {
      assert.ok(op.operationId && !ids.has(op.operationId), `Duplicate/missing operationId on ${path}`);
      ids.add(op.operationId);
      const sec = op.security ?? [];
      assert.ok(
        sec.every((entry) => !Object.prototype.hasOwnProperty.call(entry, 'StudioSession')),
        `${path} must not expose StudioSession auth`,
      );
      if (path.startsWith('/api/v1/publisher/')) {
        assert.deepEqual(sec, [{ PublisherBearer: [] }]);
      } else if (path === '/api/v1/studio/templates' && method === 'get') {
        assert.deepEqual(sec, [{}, { StudioBearer: [] }]);
      } else if (path.startsWith('/api/v1/studio/')) {
        assert.deepEqual(sec, [{ StudioBearer: [] }]);
      } else {
        assert.deepEqual(sec, []);
      }
      if (method !== 'get') assert.equal(op['x-openai-isConsequential'], true, `${method} ${path} consequential`);
    }
  }
  assert.equal(ids.size, 24);
  assert.ok(ids.size <= 30);

  const manifest = spec.paths['/api/v1/games/{game}/channels/{channel}'].get;
  assert.deepEqual(manifest.parameters.find((p) => p.name === 'channel').schema.enum, ['stable']);
  const latest = spec.paths['/api/v1/launcher/latest'].get;
  assert.deepEqual(
    latest.parameters.map((p) => p.name),
    ['platform'],
  );
  assert.deepEqual(Object.keys(latest.responses[200].content), ['application/json']);
  assert.deepEqual(latest.parameters[0].schema.enum, SUPPORTED_PLATFORMS);
});

check('Provider setup guides in all ten languages (en..pl) with zero vendor leaks', () => {
  assert.equal(SUPPORTED_LOCALES.length, 10);
  for (const [name, text] of Object.entries(guides())) {
    assert.equal(readFileSync(join(PLUGINS_DIR, name), 'utf8').replaceAll('\r\n', '\n'), text);
    for (const locale of SUPPORTED_LOCALES) assert.ok(text.includes('?view=mcp&locale=' + locale), `${name}:${locale}`);
    for (const pat of FORBIDDEN_VENDOR_PATTERNS) assert.doesNotMatch(text, pat, `${name} vendor leak`);
  }
});

check('Grok functions (37 tools) and auto-generated Claude permissions match MCP 1:1', () => {
  assert.equal(TING_TOOLS.length, 37);
  const grok = readJson('grok/tools.json');
  assert.deepEqual(grok, grokFunctions());
  const save = grok.find((t) => t.function.name === 'ting_save_design').function;
  assert.equal(save.parameters.properties.confirm.type, 'boolean');

  const plugin = readJson('claude/plugin.json');
  assert.deepEqual(plugin, claudePlugin());
  const permissions = plugin.permissions;
  assert.deepEqual(permissions, claudePermissions());
  assert.deepEqual(permissions.conditionalConfirmation.ting_save_design, { activate: true });
  assert.deepEqual(permissions.conditionalConfirmation.ting_studio_save_template, { visibility: 'public' });
  assert.deepEqual(
    permissions.readOnlyTools,
    TING_TOOLS.filter((t) => t.annotations.readOnlyHint).map((t) => t.name),
  );
  assert.deepEqual(
    [
      ...permissions.readOnlyTools,
      ...permissions.mutatingTools,
      ...permissions.approvalGatedTools,
    ].sort(),
    [...EXPECTED_TOOLS].sort(),
  );
});

check(`Discover JSON manifests under plugins/ (found ${jsonFiles.length})`, () => {
  assert.ok(jsonFiles.length >= 6, `Expected at least 6 JSON files, found ${jsonFiles.length}`);
});

for (const file of jsonFiles) {
  const rel = relative(REPO_ROOT, file).replace(/\\/g, '/');
  check(`Parse JSON, zero secrets & zero vendor leaks: ${rel}`, () => {
    const raw = readFileSync(file, 'utf8');
    JSON.parse(raw);
    for (const pattern of HARDCODED_SECRET_PATTERNS) {
      assert.doesNotMatch(raw, pattern, `Unexpected secret-like literal matching ${pattern}`);
    }
    for (const pattern of FORBIDDEN_VENDOR_PATTERNS) {
      assert.doesNotMatch(raw, pattern, `Forbidden internal vendor term matched ${pattern}`);
    }
  });
}

check('Antigravity plugin.json & mcp_config.json v2.0.0 structure', () => {
  const manifest = readJson('antigravity-gemini/plugin.json');
  assert.equal(manifest.name, 'ting-gg');
  assert.equal(manifest.version, '2.0.0');
  assert.ok(typeof manifest.description === 'string' && manifest.description.length > 10);
  assert.ok(manifest.mcpConfig);
  assert.ok(Array.isArray(manifest.skills) && manifest.skills.length >= 1);

  const mcpCfg = readJson('antigravity-gemini/mcp_config.json');
  const server = mcpCfg.mcpServers?.['ting-gg'];
  assert.ok(server, 'Missing mcpServers["ting-gg"]');
  assert.ok(typeof server.command === 'string' && server.command.length > 0);
  assert.deepEqual(server.args, ['-y', 'https://ting.gg/ting-gg-mcp-2.0.0.tgz', '--stdio']);
  assert.equal(server.env?.TING_API_ORIGIN, 'https://ting.gg');
  assert.equal(server.env?.TING_AGENT_TOKEN, '${TING_AGENT_TOKEN}');
  assert.equal(server.env?.TING_API_TOKEN, undefined);
});

check('Antigravity SKILL.md YAML frontmatter (name + description) & v2.0.0 content', () => {
  const skillPath = join(PLUGINS_DIR, 'antigravity-gemini/skills/ting-studio/SKILL.md');
  const content = readFileSync(skillPath, 'utf8');
  const fm = parseFrontmatter(content);
  assert.ok(fm, 'Missing YAML frontmatter delimited by ---');
  assert.equal(fm.name, 'ting-studio');
  assert.ok(fm.description.length >= 20, 'Frontmatter description is missing or too short');
  assert.match(content, /ting\.studio-project\.v1/);
  assert.match(content, /TING_AGENT_TOKEN/);
  assert.match(content, /ting_studio_apply_operations/);
});

check('Claude .mcp.json & plugin.json v2.0.0 structure', () => {
  const mcpCfg = readJson('claude/.mcp.json');
  const server = mcpCfg.mcpServers?.ting;
  assert.ok(server, 'Missing mcpServers.ting');
  assert.ok(typeof server.command === 'string' && server.command.length > 0);
  assert.deepEqual(server.args, ['-y', 'https://ting.gg/ting-gg-mcp-2.0.0.tgz', '--stdio']);
  assert.equal(server.env?.TING_API_ORIGIN, 'https://ting.gg');
  assert.equal(server.env?.TING_AGENT_TOKEN, '${TING_AGENT_TOKEN}');
  assert.equal(server.env?.TING_API_TOKEN, undefined);

  const plugin = readJson('claude/plugin.json');
  assert.equal(plugin.name, 'ting-gg');
  assert.equal(plugin.version, '2.0.0');
  assert.equal(plugin.mcpServers, './.mcp.json');
  assert.equal(plugin.remoteHttpUrl, 'https://ting.gg/mcp');
  assert.deepEqual(plugin.permissions?.destructiveToolsRequiringConfirmation, [
    'ting_promote_to_stable',
    'ting_rollback_channel',
  ]);
});

check('ChatGPT openapi-actions.json OpenAPI 3.1.0, endpoints, bounds & zero leakage', () => {
  const raw = readFileSync(join(PLUGINS_DIR, 'chatgpt/openapi-actions.json'), 'utf8');
  const spec = JSON.parse(raw);

  assert.equal(spec.openapi, '3.1.0');
  assert.ok(
    Array.isArray(spec.servers) && spec.servers.some((s) => s.url === 'https://ting.gg'),
    'Missing https://ting.gg server entry',
  );

  const forbiddenPatterns = [
    ...FORBIDDEN_VENDOR_PATTERNS,
    /signing[_ -]?key/i,
    /private[_ -]?key/i,
    /\bsecret\b/i,
    /access[_ -]?key/i,
    /ting_pub_[a-zA-Z0-9_-]{8,}/i,
    /ting_stu_[a-zA-Z0-9_-]{8,}/i,
    /whsec_/i,
  ];
  for (const pat of forbiddenPatterns) {
    assert.doesNotMatch(raw, pat, `Forbidden secret/vendor string matched ${pat}`);
  }

  const requiredPaths = [
    '/api/v1/games/{game}/launcher',
    '/api/v1/games/{game}/status',
    '/api/v1/games/{game}/channels/{channel}',
    '/api/v1/launcher/latest',
    '/api/v1/publisher/drafts',
    '/api/v1/publisher/drafts/{draft}',
    '/api/v1/publisher/promotions',
    '/api/v1/studio/projects',
    '/api/v1/studio/projects/{project}',
    '/api/v1/studio/projects/{project}/validate',
    '/api/v1/studio/projects/{project}/operations',
    '/api/v1/studio/css/compile',
    '/api/v1/studio/templates',
    '/api/v1/studio/templates/{template}/apply',
    '/api/v1/studio/widgets',
    '/api/v1/studio/widgets/{widget}/validate',
    '/api/v1/studio/components',
    '/api/v1/studio/projects/{project}/assets',
    '/api/v1/studio/projects/{project}/preview',
    '/api/v1/studio/projects/{project}/ai-sessions',
    '/api/v1/studio/projects/{project}/ai-sessions/{session}/approvals',
    '/api/v1/studio/projects/{project}/releases/preflight',
  ];
  const paths = spec.paths ?? {};
  for (const reqPath of requiredPaths) {
    assert.ok(paths[reqPath], `Missing required path ${reqPath}`);
  }

  const launcherParams = paths['/api/v1/games/{game}/launcher']?.get?.parameters ?? [];
  const localeParam = launcherParams.find((p) => p.name === 'locale' && p.in === 'query');
  assert.deepEqual(localeParam?.schema?.enum, ['en', 'de', 'es', 'it', 'ar', 'zh', 'ja', 'ko', 'fr', 'pl']);

  const channelParams = paths['/api/v1/games/{game}/channels/{channel}']?.get?.parameters ?? [];
  const platformParam = channelParams.find((p) => p.name === 'platform' && p.in === 'query');
  assert.ok(platformParam, 'Missing optional platform query parameter on channel manifest path');
  assert.deepEqual(platformParam.schema?.enum, ['windows-x64', 'linux-x64']);

  const draftPostSchema =
    paths['/api/v1/publisher/drafts']?.post?.requestBody?.content?.['application/json']?.schema;
  assert.deepEqual(draftPostSchema?.required, ['game', 'channel', 'requestId', 'inventory']);
  assert.equal(draftPostSchema?.additionalProperties, false);
  assert.deepEqual(draftPostSchema?.properties?.platform?.enum, ['windows-x64', 'linux-x64']);

  const promoPostSchema =
    paths['/api/v1/publisher/promotions']?.post?.requestBody?.content?.['application/json']?.schema;
  assert.deepEqual(promoPostSchema?.required, ['game', 'channel', 'sourceId', 'requestId']);
  assert.equal(promoPostSchema?.additionalProperties, false);

  let operationCount = 0;
  const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);
  for (const [pathKey, pathItem] of Object.entries(paths)) {
    assert.doesNotMatch(
      pathKey,
      /\/(admin|internal|debug)\b|^\/api\/studio\//i,
      `Disallowed admin/internal path exposed: ${pathKey}`,
    );
    for (const method of Object.keys(pathItem)) {
      if (httpMethods.has(method.toLowerCase())) {
        operationCount += 1;
      }
    }
  }
  assert.ok(
    operationCount >= 20 && operationCount <= 30,
    `Operation count ${operationCount} out of bounds (20..30)`,
  );
});

check('ChatGPT mcp-connector.json remote Streamable HTTP template', () => {
  const connector = readJson('chatgpt/mcp-connector.json');
  assert.equal(connector.transport, 'streamable-http');
  assert.equal(connector.url, 'https://ting.gg/mcp');
  assert.deepEqual(connector.confirmationRequiredTools, [
    'ting_create_publisher_draft',
    'ting_studio_save_template',
  ]);
  assert.equal(connector.auth?.type, 'bearer');
  assert.equal(connector.auth?.bearerHeader, 'Authorization');
  assert.equal(connector.auth?.bearerPrefix, 'Bearer');
  assert.equal(connector.auth?.tokenPlaceholder, '${TING_AGENT_TOKEN}');
  assert.equal(connector.auth?.oauth, undefined, 'Non-existent OAuth endpoints must not be present');
});

check('Grok tools.json defines all 37 exact ting_* tools with valid JSON Schema & confirm guards', () => {
  const tools = readJson('grok/tools.json');
  assert.ok(Array.isArray(tools), 'tools.json must be an array');
  assert.equal(
    tools.length,
    EXPECTED_TOOLS.length,
    `Expected ${EXPECTED_TOOLS.length} tools, got ${tools.length}`,
  );

  const seenNames = [];
  for (const entry of tools) {
    assert.equal(entry.type, 'function');
    assert.ok(entry.function && typeof entry.function === 'object');
    const { name, description, parameters } = entry.function;
    assert.ok(typeof name === 'string' && name.startsWith('ting_'));
    assert.ok(typeof description === 'string' && description.length >= 10);
    assert.ok(parameters && typeof parameters === 'object' && !Array.isArray(parameters));
    assert.equal(parameters.type, 'object');
    assert.equal(parameters.additionalProperties, false);
    assert.ok(parameters.properties && typeof parameters.properties === 'object');
    assert.ok(Array.isArray(parameters.required), `${name}: parameters.required must be an array`);
    for (const reqField of parameters.required) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(parameters.properties, reqField),
        `${name}: required field "${reqField}" missing from properties`,
      );
    }
    seenNames.push(name);
  }

  assert.deepEqual(seenNames, EXPECTED_TOOLS);

  for (const destructiveName of ['ting_promote_to_stable', 'ting_rollback_channel']) {
    const tool = tools.find((t) => t.function.name === destructiveName);
    assert.ok(tool.function.parameters.required.includes('confirm'), `${destructiveName} must require confirm`);
    assert.equal(
      tool.function.parameters.properties.confirm?.type,
      'boolean',
      `${destructiveName} confirm must be boolean`,
    );
  }

  const getDraftTool = tools.find((t) => t.function.name === 'ting_get_publisher_draft');
  assert.deepEqual(getDraftTool.function.parameters.required, ['draftId', 'gameId', 'channel']);

  const createDraftTool = tools.find((t) => t.function.name === 'ting_create_publisher_draft');
  assert.deepEqual(createDraftTool.function.parameters.required, ['gameId', 'channel', 'requestId', 'inventory']);
  assert.deepEqual(createDraftTool.function.parameters.properties.inventory?.required, [
    'executable',
    'workingDirectory',
    'files',
  ]);

  const blankSceneTool = tools.find((t) => t.function.name === 'ting_create_blank_scene');
  assert.equal(blankSceneTool.function.parameters.properties.brandName?.maxLength, 80);
  assert.equal(blankSceneTool.function.parameters.properties.brandName?.minLength, undefined);

  const opsTool = tools.find((t) => t.function.name === 'ting_studio_apply_operations');
  assert.deepEqual(opsTool.function.parameters.required, ['projectId', 'operations']);
});

console.log(`\nPlugin validation summary: ${passed} passed, ${failed} failed (checked ${allBundleFiles.length} bundle files).`);
if (failed > 0) {
  process.exitCode = 1;
}
