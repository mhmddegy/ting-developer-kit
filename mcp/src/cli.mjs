#!/usr/bin/env node

import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { startStdioServer } from './stdio.mjs';
import { DEFAULT_HTTP_HOST, DEFAULT_HTTP_PORT, startHttpServer } from './http.mjs';
import { redactSecrets } from './client.mjs';
import { SERVER_INFO } from './server.mjs';

function printHelp() {
  process.stderr.write(
    `${SERVER_INFO.name} v${SERVER_INFO.version} — Official Ting.gg MCP Server

Usage:
  ting-mcp [--stdio]
  ting-mcp --http [--port <port>] [--host <host>]

Options:
  --stdio          Run MCP JSON-RPC 2.0 over stdin/stdout (default)
  --http           Run Streamable HTTP MCP server (GET /healthz, POST /mcp)
  --port <port>    HTTP listen port (default: ${DEFAULT_HTTP_PORT})
  --host <host>    HTTP bind address (default: ${DEFAULT_HTTP_HOST})
  --version, -v    Print server version
  --help, -h       Show this help message

Environment:
  TING_API_ORIGIN       API base URL (default: https://ting.gg; HTTPS required unless loopback)
  TING_MCP_LOCALE       Help and diagnostics (en, de, es, it, ar, zh, ja, ko, fr, pl)
  TING_AGENT_TOKEN      Local stdio only. Scoped Ting Studio agent token (ting_stu_...) for Studio tools
  TING_API_TOKEN        Local stdio only. Scoped publisher token (ting_pub_...) for publisher draft tools
  TING_SESSION_COOKIE   Local stdio only. Optional Studio session cookie for legacy design/promote/rollback tools
`
  );
}

export function parseCliArgs(argv) {
  let mode = 'stdio';
  let port = DEFAULT_HTTP_PORT;
  let host = DEFAULT_HTTP_HOST;
  let help = false;
  let version = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--stdio') {
      mode = 'stdio';
    } else if (arg === '--http') {
      mode = 'http';
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--version' || arg === '-v') {
      version = true;
    } else if (arg === '--port') {
      const next = argv[++i];
      const parsed = Number(next);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`Invalid --port value: ${next ?? ''}`);
      }
      port = parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`Invalid --port value: ${arg}`);
      }
      port = parsed;
    } else if (arg === '--host') {
      const next = argv[++i];
      if (!next || !next.trim()) throw new Error('Missing --host value.');
      host = next.trim();
    } else if (arg.startsWith('--host=')) {
      const val = arg.slice('--host='.length).trim();
      if (!val) throw new Error('Missing --host value.');
      host = val;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { mode, port, host, help, version };
}

async function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`[ting-mcp] ${redactSecrets(err instanceof Error ? err.message : String(err))}\n`);
    process.exit(2);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (opts.version) {
    process.stdout.write(`${SERVER_INFO.version}\n`);
    process.exit(0);
  }

  if (opts.mode === 'http') {
    const instance = await startHttpServer({ host: opts.host, port: opts.port });
    process.stderr.write(
      `[ting-mcp] HTTP MCP listening on ${instance.origin} (GET /healthz, POST /mcp)\n`
    );

    const shutdown = async () => {
      await instance.close();
      process.exit(0);
    };
    process.on('SIGINT', () => void shutdown());
    process.on('SIGTERM', () => void shutdown());
    return;
  }

  const stdio = startStdioServer();
  process.on('SIGINT', () => stdio.close());
  process.on('SIGTERM', () => stdio.close());
  await stdio.closed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[ting-mcp] Fatal: ${redactSecrets(msg)}\n`);
    process.exit(1);
  });
}
