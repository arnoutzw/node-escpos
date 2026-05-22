import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BARCODE_TYPES,
  calculateReceiptTotals,
  createDefaultReceiptDocument,
  validateReceiptDocument
} from '../src/receipt-schema.js';

describe('receipt schema', () => {
  it('creates a POS-80 document with printer defaults and standard itemization', () => {
    const receipt = createDefaultReceiptDocument();

    assert.equal(receipt.paper.widthMm, 80);
    assert.equal(receipt.paper.printableColumns, 42);
    assert.equal(receipt.printer.host, '192.168.2.100');
    assert.equal(receipt.printer.port, 9100);
    assert.ok(receipt.blocks.some((block) => block.type === 'itemization'));
    assert.ok(receipt.blocks.some((block) => block.type === 'barcode'));
    assert.ok(receipt.blocks.some((block) => block.type === 'qr'));
  });

  it('lists the popular ESC/POS linear barcode types plus QR support', () => {
    assert.deepEqual(
      BARCODE_TYPES.map((type) => type.value),
      [
        'UPC_A',
        'UPC_E',
        'EAN13',
        'EAN8',
        'CODE39',
        'ITF',
        'NW7',
        'CODE93',
        'CODE128',
        'QR_CODE'
      ]
    );
  });

  it('calculates subtotal, tax, and total from itemization rows', () => {
    const totals = calculateReceiptTotals(
      [
        { label: 'Notebook', quantity: 2, unitPrice: 4.5 },
        { label: 'Pen', quantity: 3, unitPrice: 1.25 }
      ],
      0.21
    );

    assert.deepEqual(totals, {
      subtotal: 12.75,
      tax: 2.68,
      total: 15.43
    });
  });

  it('validates required printer and content fields', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.printer.host = '';
    receipt.blocks.push({ id: 'bad', type: 'barcode', barcodeType: 'UNKNOWN', value: '' });

    const result = validateReceiptDocument(receipt);

    assert.equal(result.valid, false);
    assert.match(result.errors.join('\n'), /printer host/i);
    assert.match(result.errors.join('\n'), /unsupported barcode/i);
    assert.match(result.errors.join('\n'), /barcode value/i);
  });
});
