import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sendReceiptToPrinter } from '../src/printer-client.js';
import { createDefaultReceiptDocument } from '../src/receipt-schema.js';

describe('printer client', () => {
  it('sends encoded receipt bytes to the configured POS-80 network printer', async () => {
    const receipt = createDefaultReceiptDocument();
    const calls = [];

    const result = await sendReceiptToPrinter(receipt, async (target, payload) => {
      calls.push({ target, payload });
      return { bytesWritten: payload.length };
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].target.host, '192.168.2.100');
    assert.equal(calls[0].target.port, 9100);
    assert.ok(calls[0].payload instanceof Uint8Array);
    assert.equal(result.bytesWritten, calls[0].payload.length);
  });

  it('retries once when the LAN printer is temporarily unreachable', async () => {
    const receipt = createDefaultReceiptDocument();
    let attempts = 0;

    const result = await sendReceiptToPrinter(receipt, async (_target, payload) => {
      attempts += 1;
      if (attempts === 1) {
        const error = new Error('connect EHOSTUNREACH 192.168.2.100:9100');
        error.code = 'EHOSTUNREACH';
        throw error;
      }
      return { bytesWritten: payload.length };
    });

    assert.equal(attempts, 2);
    assert.equal(result.bytesWritten > 0, true);
  });
});
