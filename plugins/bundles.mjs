import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export const bundles = {
  'antigravity-gemini': ['README.md', 'mcp_config.json', 'plugin.json', 'skills/ting-studio/SKILL.md'],
  claude: ['.mcp.json', 'README.md', 'plugin.json'],
  chatgpt: ['README.md', 'mcp-connector.json', 'openapi-actions.json'],
  grok: ['README.md', 'tools.json'],
};
export function verifyFiles(dir, provider) {
  const expected = bundles[provider];
  assert.ok(lstatSync(dir).isDirectory(), provider);
  function visit(prefix = '') {
    for (const entry of readdirSync(join(dir, prefix))) {
      const name = prefix + entry;
      const st = lstatSync(join(dir, name));
      if (st.isDirectory() && expected.some((p) => p.startsWith(name + '/'))) visit(name + '/');
      else
        assert.ok(
          st.isFile() && expected.includes(name),
          'Unexpected bundle entry in ' + provider + ': ' + name,
        );
    }
  }
  visit();
  for (const name of expected) assert.ok(lstatSync(join(dir, name)).isFile(), name);
  return expected;
}
