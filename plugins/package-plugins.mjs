#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundles, verifyFiles } from './bundles.mjs';
import { crc32 } from 'node:zlib';

const PLUGINS_DIR = dirname(fileURLToPath(import.meta.url));

function parseOutDir(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--out=')) {
      const value = arg.slice('--out='.length).trim();
      if (!value) {
        throw new Error('--out=<dir> requires a non-empty directory path');
      }
      return resolve(process.cwd(), value);
    }
    if (arg === '--out') {
      const value = argv[i + 1]?.trim();
      if (!value) {
        throw new Error('--out requires a directory path');
      }
      return resolve(process.cwd(), value);
    }
  }
  return join(tmpdir(), 'ting-plugins-dist');
}

/** Builds a deterministic uncompressed PKZIP archive (STORE method 0) with UTF-8 filenames. */
function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/^\/+/, ''), 'utf8');
    const size = entry.data.byteLength;
    const sum = crc32(entry.data) >>> 0;

    const localHeader = Buffer.allocUnsafe(30 + nameBuf.byteLength);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x5421, 12);
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.byteLength, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    const centralHeader = Buffer.allocUnsafe(46 + nameBuf.byteLength);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(sum, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.byteLength, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    localParts.push(localHeader, entry.data);
    centralParts.push(centralHeader);
    offset += localHeader.byteLength + size;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.allocUnsafe(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.byteLength, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function main() {
  const outDir = parseOutDir(process.argv.slice(2));

  // Validate all plugin manifests, schemas, and secret checks before packaging.
  execFileSync(process.execPath, [join(PLUGINS_DIR, 'validate-plugins.mjs')], {
    stdio: 'inherit',
  });

  mkdirSync(outDir, { recursive: true });

  const packages = [];
  for (const provider of Object.keys(bundles)) {
    const providerDir = join(PLUGINS_DIR, provider);
    const entries = verifyFiles(providerDir, provider).map((name) => ({
      name,
      data: readFileSync(join(providerDir, name)),
    }));
    if (entries.length === 0) {
      throw new Error(`No files found for plugin provider: ${provider}`);
    }

    entries.push({ name: 'LICENSE', data: readFileSync(join(PLUGINS_DIR, '..', 'LICENSE')) });
    const zipBuffer = buildZipBuffer(entries);
    const filename = `ting-gg-plugin-${provider}.zip`;
    const outputPath = join(outDir, filename);
    writeFileSync(outputPath, zipBuffer);

    const sha256 = createHash('sha256').update(zipBuffer).digest('hex');
    packages.push({
      provider,
      filename,
      fileCount: entries.length,
      bytes: zipBuffer.byteLength,
      sha256,
    });
  }

  console.log(JSON.stringify({ outDir, packages }, null, 2));
}

main();
