#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { buildEscposJob } from './escpos-encoder.js';
import { sendReceiptToPrinter } from './printer-client.js';
import {
  createDefaultReceiptDocument,
  validateReceiptDocument
} from './receipt-schema.js';

const SERVER_INFO = Object.freeze({
  name: 'receipt-studio',
  version: '0.1.0'
});

const TOOL_DEFINITIONS = Object.freeze([
  {
    name: 'receipt_studio_create_default_receipt',
    description: 'Create a valid POS-80 receipt document with text, itemization, barcode, QR, and printer defaults.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'receipt_studio_validate_receipt',
    description: 'Validate a Receipt Studio document before previewing, encoding, or sending it to the printer.',
    inputSchema: {
      type: 'object',
      properties: {
        receipt: {
          type: 'object',
          description: 'Receipt Studio document JSON.'
        }
      },
      required: ['receipt'],
      additionalProperties: false
    }
  },
  {
    name: 'receipt_studio_build_escpos_job',
    description: 'Encode a valid Receipt Studio document as a base64 ESC/POS byte job for inspection or transport.',
    inputSchema: {
      type: 'object',
      properties: {
        receipt: {
          type: 'object',
          description: 'Receipt Studio document JSON.'
        }
      },
      required: ['receipt'],
      additionalProperties: false
    }
  },
  {
    name: 'receipt_studio_send_receipt',
    description: 'Send a valid Receipt Studio document to its configured network ESC/POS printer.',
    inputSchema: {
      type: 'object',
      properties: {
        receipt: {
          type: 'object',
          description: 'Receipt Studio document JSON.'
        },
        confirmSend: {
          type: 'boolean',
          description: 'Must be true to write bytes to the physical printer.'
        }
      },
      required: ['receipt', 'confirmSend'],
      additionalProperties: false
    }
  }
]);

const TOOL_HANDLERS = Object.freeze({
  receipt_studio_create_default_receipt() {
    return createDefaultReceiptDocument();
  },

  receipt_studio_validate_receipt(args) {
    return validateReceiptDocument(args.receipt);
  },

  receipt_studio_build_escpos_job(args) {
    const bytes = buildEscposJob(args.receipt);
    return {
      byteLength: bytes.length,
      encoding: 'base64',
      base64: Buffer.from(bytes).toString('base64'),
      hexPreview: Buffer.from(bytes.slice(0, 48)).toString('hex'),
      printer: {
        host: args.receipt.printer.host,
        port: Number(args.receipt.printer.port)
      }
    };
  },

  async receipt_studio_send_receipt(args) {
    if (args.confirmSend !== true) {
      return toolError('Set confirmSend to true to write this receipt to the physical printer.');
    }

    const result = await sendReceiptToPrinter(args.receipt);
    return {
      sent: true,
      ...result
    };
  }
});

export function getReceiptStudioTools() {
  return TOOL_DEFINITIONS.map((tool) => ({
    ...tool,
    inputSchema: { ...tool.inputSchema }
  }));
}

export async function handleMcpMessage(message) {
  if (!message || typeof message !== 'object') {
    return jsonRpcError(null, -32600, 'Invalid JSON-RPC message.');
  }

  if (!('id' in message)) {
    return null;
  }

  switch (message.method) {
    case 'initialize':
      return jsonRpcResult(message.id, {
        protocolVersion: message.params?.protocolVersion || '2025-03-26',
        capabilities: {
          tools: {
            listChanged: false
          }
        },
        serverInfo: SERVER_INFO
      });
    case 'ping':
      return jsonRpcResult(message.id, {});
    case 'tools/list':
      return jsonRpcResult(message.id, {
        tools: getReceiptStudioTools()
      });
    case 'tools/call':
      return jsonRpcResult(message.id, await callTool(message.params || {}));
    default:
      return jsonRpcError(message.id, -32601, `Unsupported MCP method: ${message.method}`);
  }
}

export async function callTool(params) {
  const toolName = params.name;
  const handler = TOOL_HANDLERS[toolName];

  if (!handler) {
    return toolError(`Unknown tool: ${toolName || 'empty'}`);
  }

  try {
    const result = await handler(params.arguments || {});
    if (isToolResult(result)) return result;
    return toolJson(result);
  } catch (error) {
    return toolError(error instanceof Error ? error.message : String(error));
  }
}

export async function runStdioServer({ input = process.stdin, output = process.stdout, errorOutput = process.stderr } = {}) {
  const lines = createInterface({ input });

  errorOutput.write('[receipt-studio-mcp] Server running on stdio\n');

  for await (const line of lines) {
    if (!line.trim()) continue;

    try {
      const response = await handleMcpMessage(JSON.parse(line));
      if (response) output.write(`${JSON.stringify(response)}\n`);
    } catch (error) {
      const response = jsonRpcError(null, -32700, error instanceof Error ? error.message : String(error));
      output.write(`${JSON.stringify(response)}\n`);
    }
  }
}

function jsonRpcResult(id, result) {
  return {
    jsonrpc: '2.0',
    id,
    result
  };
}

function jsonRpcError(id, code, message) {
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message
    }
  };
}

function toolJson(payload) {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2)
      }
    ]
  };
}

function toolError(message) {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: message
      }
    ]
  };
}

function isToolResult(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    Array.isArray(value.content)
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runStdioServer().catch((error) => {
    process.stderr.write(`[receipt-studio-mcp] Fatal error: ${error instanceof Error ? error.stack : String(error)}\n`);
    process.exit(1);
  });
}
