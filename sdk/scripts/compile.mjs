import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

// Use the compiler pinned in sdk/package-lock.json.
const root = resolve(import.meta.dirname, '..');
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc', {
  paths: [root],
});
const options = process.argv.includes('--noEmit')
  ? ['--noEmit']
  : ['--noEmit', 'false', '--noEmitOnError', '--rewriteRelativeImportExtensions',
     '--declaration', '--outDir', 'dist'];
execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json', ...options], {
  cwd: root,
  stdio: 'inherit',
});
