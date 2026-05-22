import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BARCODE_TYPES,
  DUTCH_BTW_CATEGORIES,
  calculateReceiptTotals,
  createDefaultReceiptDocument,
  createReceiptItem,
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

  it('calculates Dutch BTW split totals per item category', () => {
    const totals = calculateReceiptTotals([
      { label: 'Machine', quantity: 2, unitPrice: 4.5, taxCategory: 'btw_hoog' },
      { label: 'Food', quantity: 1, unitPrice: 10, taxCategory: 'btw_laag' },
      { label: 'Export', quantity: 3, unitPrice: 2, taxCategory: 'btw_0' }
    ]);

    assert.deepEqual(
      DUTCH_BTW_CATEGORIES.map((category) => [category.value, category.label, category.rate]),
      [
        ['btw_hoog', 'BTW hoog', 0.21],
        ['btw_laag', 'BTW laag', 0.09],
        ['btw_0', 'BTW 0%', 0]
      ]
    );
    assert.deepEqual(totals, {
      subtotal: 25,
      tax: 2.79,
      total: 27.79,
      taxBreakdown: [
        { category: 'btw_hoog', label: 'BTW hoog', rate: 0.21, subtotal: 9, tax: 1.89, total: 10.89 },
        { category: 'btw_laag', label: 'BTW laag', rate: 0.09, subtotal: 10, tax: 0.9, total: 10.9 },
        { category: 'btw_0', label: 'BTW 0%', rate: 0, subtotal: 6, tax: 0, total: 6 }
      ]
    });
  });

  it('creates new receipt items with Dutch BTW hoog as the default category', () => {
    const item = createReceiptItem('Notebook', 2, 4.5);

    assert.equal(item.taxCategory, 'btw_hoog');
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

  it('rejects unsupported per-item Dutch BTW categories', () => {
    const receipt = createDefaultReceiptDocument();
    const itemization = receipt.blocks.find((block) => block.type === 'itemization');
    itemization.items[0].taxCategory = 'btw_vrij';

    const result = validateReceiptDocument(receipt);

    assert.equal(result.valid, false);
    assert.match(result.errors.join('\n'), /BTW category/i);
  });
});
