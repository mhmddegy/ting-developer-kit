import { once } from 'node:events';
import { createMcpServer, jsonRpcError } from './server.mjs';

export const MAX_LINE_BYTES = 2 * 1024 * 1024 + 4096;

// Consume at most one line plus the stream's own buffer. Drop an oversize
// frame through its newline and resume processing the next complete frame.
async function* lines(input) {
  let parts = [],
    size = 0;
  for await (const chunk of input) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    let offset = 0;
    while (offset < bytes.length) {
      const end = bytes.indexOf(10, offset);
      const part = bytes.subarray(offset, end < 0 ? bytes.length : end);
      size += part.length;
      if (size <= MAX_LINE_BYTES) parts.push(part);
      else parts = [];
      if (end < 0) break;
      yield size > MAX_LINE_BYTES ? null : Buffer.concat(parts, size).toString('utf8');
      parts = [];
      size = 0;
      offset = end + 1;
    }
  }
  if (size) yield size > MAX_LINE_BYTES ? null : Buffer.concat(parts, size).toString('utf8');
}

export function startStdioServer(options = {}) {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const errOut = options.errOut ?? process.stderr;
  const server = options.server ?? createMcpServer(options);
  let stopping = false;
  const closed = (async () => {
    for await (const line of lines(input)) {
      if (stopping) break;
      if (line !== null && !line.trim()) continue;
      const response =
        line === null
          ? jsonRpcError(null, -32600, 'Request exceeds the stdio line limit.')
          : await server.handleRawPayload(line);
      if (response !== null && !output.write(JSON.stringify(response) + '\n')) {
        await once(output, 'drain');
      }
    }
  })().catch((err) => {
    if (!stopping) errOut.write('[ting-mcp] ' + server.client.redact(err.message) + '\n');
  });
  return {
    server,
    closed,
    close() {
      stopping = true;
      input.destroy();
    },
  };
}
