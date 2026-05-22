import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline/promises';
import { describe, it } from 'node:test';

const serverUrl = new URL('../src/mcp-server.js', import.meta.url);

function startServer() {
  const child = spawn(process.execPath, [serverUrl.pathname], {
    stdio: ['pipe', 'pipe', 'pipe']
  });
  const lines = createInterface({ input: child.stdout });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });

  return {
    child,
    async request(method, params = {}) {
      const id = Math.floor(Math.random() * 1_000_000);
      const response = once(lines, 'line');
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);

      const [line] = await Promise.race([
        response,
        once(child, 'exit').then(([code]) => {
          throw new Error(`MCP server exited with code ${code}: ${stderr}`);
        }),
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), 1000);
        })
      ]);
      const message = JSON.parse(line);
      assert.equal(message.id, id);
      return message;
    },
    stop() {
      lines.close();
      child.kill();
    }
  };
}

function parseToolJson(response) {
  assert.equal(response.error, undefined);
  assert.equal(response.result.content[0].type, 'text');
  return JSON.parse(response.result.content[0].text);
}

describe('receipt studio MCP server', () => {
  it('initializes over stdio and lists receipt tools', async () => {
    const server = startServer();
    try {
      const initialized = await server.request('initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'receipt-studio-test', version: '0.0.0' }
      });
      assert.equal(initialized.result.serverInfo.name, 'receipt-studio');
      assert.equal(initialized.result.capabilities.tools.listChanged, false);

      const listed = await server.request('tools/list');
      assert.deepEqual(
        listed.result.tools.map((tool) => tool.name),
        [
          'receipt_studio_create_default_receipt',
          'receipt_studio_validate_receipt',
          'receipt_studio_build_escpos_job',
          'receipt_studio_send_receipt'
        ]
      );
    } finally {
      server.stop();
    }
  });

  it('creates, validates, and encodes receipts through tools/call', async () => {
    const server = startServer();
    try {
      await server.request('initialize');

      const created = parseToolJson(await server.request('tools/call', {
        name: 'receipt_studio_create_default_receipt',
        arguments: {}
      }));
      assert.equal(created.paper.widthMm, 80);
      assert.ok(created.blocks.some((block) => block.type === 'barcode'));

      const validated = parseToolJson(await server.request('tools/call', {
        name: 'receipt_studio_validate_receipt',
        arguments: { receipt: created }
      }));
      assert.deepEqual(validated, { valid: true, errors: [] });

      const encoded = parseToolJson(await server.request('tools/call', {
        name: 'receipt_studio_build_escpos_job',
        arguments: { receipt: created }
      }));
      assert.equal(encoded.encoding, 'base64');
      assert.ok(encoded.byteLength > 100);
      assert.match(encoded.base64, /^[A-Za-z0-9+/]+=*$/);
    } finally {
      server.stop();
    }
  });

  it('requires explicit confirmation before writing to a physical printer', async () => {
    const server = startServer();
    try {
      await server.request('initialize');

      const created = parseToolJson(await server.request('tools/call', {
        name: 'receipt_studio_create_default_receipt',
        arguments: {}
      }));
      const result = await server.request('tools/call', {
        name: 'receipt_studio_send_receipt',
        arguments: { receipt: created }
      });

      assert.equal(result.result.isError, true);
      assert.match(result.result.content[0].text, /confirmSend/i);
    } finally {
      server.stop();
    }
  });
});
