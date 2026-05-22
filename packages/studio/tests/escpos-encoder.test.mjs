import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildEscposJob } from '../src/escpos-encoder.js';
import { createDefaultReceiptDocument } from '../src/receipt-schema.js';

function includesSequence(bytes, sequence) {
  return bytes.some((_, index) =>
    sequence.every((value, offset) => bytes[index + offset] === value)
  );
}

describe('escpos encoder', () => {
  it('builds a complete job with init, text, itemization, barcode, QR, and cut commands', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      { id: 'title', type: 'text', text: 'ACME POPUP', align: 'center', bold: true, width: 2, height: 2 },
      { id: 'items', type: 'itemization', taxRate: 0.21, showTax: true, items: [
        { label: 'Notebook', quantity: 2, unitPrice: 4.5 },
        { label: 'Pen', quantity: 1, unitPrice: 1.25 }
      ] },
      { id: 'barcode', type: 'barcode', barcodeType: 'CODE128', value: 'ORDER-1007', height: 80, width: 3, hri: 'below' },
      { id: 'qr', type: 'qr', value: 'https://example.test/order/1007', size: 6, level: 'M' }
    ];

    const job = buildEscposJob(receipt);
    const text = new TextDecoder().decode(job);

    assert.ok(job instanceof Uint8Array);
    assert.deepEqual(Array.from(job.slice(0, 2)), [0x1b, 0x40]);
    assert.match(text, /ACME POPUP/);
    assert.match(text, /Notebook/);
    assert.match(text, /Subtotal/);
    assert.match(text, /Total/);
    assert.ok(includesSequence(job, [0x1d, 0x6b, 0x49]), 'CODE128 command is present');
    assert.ok(includesSequence(job, [0x1d, 0x28, 0x6b]), '2D QR command is present');
    assert.ok(includesSequence(job, [0x1d, 0x56, 0x00]), 'full cut command is present');
  });

  it('rejects unsupported barcode types before bytes are sent to the printer', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [{ id: 'barcode', type: 'barcode', barcodeType: 'BAD', value: '123' }];

    assert.throws(() => buildEscposJob(receipt), /unsupported barcode/i);
  });
});
