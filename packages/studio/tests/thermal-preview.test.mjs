import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildCode128Modules,
  buildThermalPreviewModel,
  renderThermalPreviewHtml,
  traceEscposJob
} from '../src/thermal-preview.js';
import { buildEscposJob } from '../src/escpos-encoder.js';
import { createDefaultReceiptDocument } from '../src/receipt-schema.js';

function itemLine(label, quantity, total) {
  return `${label.padEnd(25, ' ').slice(0, 25)} ${String(quantity).padStart(4, ' ')} ${String(total).padStart(10, ' ')}`;
}

function btwItemLine(label, btw, quantity, total) {
  return `${label.padEnd(20, ' ').slice(0, 20)} ${String(btw).padEnd(5, ' ').slice(0, 5)} ${String(quantity).padStart(4, ' ')} ${String(total).padStart(10, ' ')}`;
}

describe('thermal print preview model', () => {
  it('lays out text with the same printable columns and ESC/POS size multipliers as the encoder', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'headline',
        type: 'text',
        text: 'BLACK SPHERE COFFEE ROASTERS',
        align: 'center',
        bold: true,
        underline: true,
        width: 2,
        height: 2
      }
    ];

    const [block] = buildThermalPreviewModel(receipt);

    assert.equal(block.type, 'text');
    assert.equal(block.lines.length, 2);
    assert.deepEqual(
      block.lines.map((line) => line.text),
      ['BLACK SPHERE COFFEE', 'ROASTERS']
    );
    assert.equal(block.lines[0].printableColumns, 21);
    assert.equal(block.lines[0].widthMultiplier, 2);
    assert.equal(block.lines[0].heightMultiplier, 2);
    assert.equal(block.lines[0].align, 'center');
    assert.equal(block.lines[0].bold, true);
    assert.equal(block.lines[0].underline, true);
  });

  it('renders itemization as the fixed-width text rows sent to the printer', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'items',
        type: 'itemization',
        taxRate: 0.21,
        showTax: true,
        items: [
          { id: 'item-1', label: 'Notebook', quantity: 2, unitPrice: 4.5 },
          { id: 'item-2', label: 'Pen', quantity: 1, unitPrice: 1.25 }
        ]
      }
    ];

    const [block] = buildThermalPreviewModel(receipt);

    assert.equal(block.type, 'text');
    assert.deepEqual(
      block.lines.map((line) => line.text),
      [
        itemLine('Item', 'Qty', 'Total'),
        '-'.repeat(42),
        itemLine('Notebook', '2', '9.00'),
        itemLine('Pen', '1', '1.25'),
        '-'.repeat(42),
        `${'Subtotal'.padEnd(31, ' ')}      10.25`,
        `${'Tax 21%'.padEnd(31, ' ')}       2.15`,
        `${'Total'.padEnd(31, ' ')}      12.40`
      ]
    );
    assert.equal(block.lines[0].printableColumns, 42);
    assert.equal(block.lines.at(-1).bold, true);
  });

  it('renders itemization with Dutch BTW categories and split BTW totals', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'items',
        type: 'itemization',
        showTax: true,
        items: [
          { id: 'item-1', label: 'Machine', quantity: 2, unitPrice: 4.5, taxCategory: 'btw_hoog' },
          { id: 'item-2', label: 'Food', quantity: 1, unitPrice: 10, taxCategory: 'btw_laag' },
          { id: 'item-3', label: 'Export', quantity: 3, unitPrice: 2, taxCategory: 'btw_0' }
        ]
      }
    ];

    const [block] = buildThermalPreviewModel(receipt);

    assert.deepEqual(
      block.lines.map((line) => line.text),
      [
        btwItemLine('Item', 'BTW', 'Qty', 'Total'),
        '-'.repeat(42),
        btwItemLine('Machine', 'Hoog', '2', '9.00'),
        btwItemLine('Food', 'Laag', '1', '10.00'),
        btwItemLine('Export', '0%', '3', '6.00'),
        '-'.repeat(42),
        `${'Subtotal'.padEnd(31, ' ')}      25.00`,
        `${'BTW hoog 21%'.padEnd(31, ' ')}       1.89`,
        `${'BTW laag 9%'.padEnd(31, ' ')}       0.90`,
        `${'BTW 0%'.padEnd(31, ' ')}       0.00`,
        `${'Total'.padEnd(31, ' ')}      27.79`
      ]
    );
    assert.equal(block.lines[2].editZones.some((zone) => zone.kind === 'item-taxCategory'), true);
  });

  it('renders preview HTML from thermal rows instead of table-based mockup layout', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'items',
        type: 'itemization',
        taxRate: 0,
        showTax: false,
        items: [{ id: 'item-1', label: 'Thermal paper', quantity: 3, unitPrice: 2 }]
      }
    ];

    const html = renderThermalPreviewHtml(receipt, 'items');

    assert.match(html, /class="preview-block is-selected"/);
    assert.match(html, /class="thermal-line/);
    assert.match(html, /Thermal paper/);
    assert.doesNotMatch(html, /<table/);
    assert.doesNotMatch(html, /receipt-items/);
  });

  it('marks each editable preview element with inline edit metadata', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'text',
        type: 'text',
        text: 'Editable text',
        align: 'left',
        bold: false,
        underline: false,
        width: 1,
        height: 1
      },
      {
        id: 'items',
        type: 'itemization',
        taxRate: 0.21,
        showTax: true,
        items: [{ id: 'item-1', label: 'Notebook', quantity: 2, unitPrice: 4.5, taxCategory: 'btw_hoog' }]
      },
      { id: 'rule', type: 'divider', character: '-' },
      { id: 'barcode', type: 'barcode', barcodeType: 'CODE128', value: 'ORDER-1007', width: 3, height: 80, hri: 'below', align: 'center' },
      { id: 'qr', type: 'qr', value: 'https://example.test/order/1007', size: 6, level: 'M', align: 'center' },
      { id: 'space', type: 'spacer', lines: 2 }
    ];

    const html = renderThermalPreviewHtml(receipt, 'text');

    assert.match(html, /data-preview-edit-field="text"/);
    assert.match(html, /data-preview-edit-kind="item-label"[^>]+data-preview-edit-item-id="item-1"/);
    assert.match(html, /data-preview-edit-kind="item-taxCategory"[^>]+data-preview-edit-item-id="item-1"/);
    assert.match(html, /data-preview-edit-kind="item-quantity"[^>]+data-preview-edit-item-id="item-1"/);
    assert.match(html, /data-preview-edit-kind="item-unitPrice"[^>]+data-preview-edit-item-id="item-1"/);
    assert.match(html, /data-preview-edit-field="character"/);
    assert.match(html, /data-preview-edit-field="value"[^>]+data-preview-edit-label="Barcode value"/);
    assert.match(html, /data-preview-edit-field="value"[^>]+data-preview-edit-label="QR value"/);
    assert.match(html, /data-preview-edit-field="lines"/);
  });

  it('keeps legacy itemization tax rate metadata for receipts without per-item BTW categories', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'items',
        type: 'itemization',
        taxRate: 0.21,
        showTax: true,
        items: [{ id: 'item-1', label: 'Notebook', quantity: 2, unitPrice: 4.5 }]
      }
    ];

    const html = renderThermalPreviewHtml(receipt, 'items');

    assert.match(html, /data-preview-edit-field="taxRate"/);
    assert.doesNotMatch(html, /data-preview-edit-kind="item-taxCategory"/);
  });

  it('renders text as ESC/POS-style bitmap cells instead of browser font text', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'text',
        type: 'text',
        text: 'A0',
        align: 'left',
        bold: false,
        underline: true,
        width: 1,
        height: 1
      }
    ];

    const html = renderThermalPreviewHtml(receipt, 'text');

    assert.match(html, /class="thermal-line-raster"/);
    assert.match(html, /viewBox="0 0 504 30"/);
    assert.match(html, /aria-label="A0"/);
    assert.match(html, /data-cell-dots="12x24"/);
    assert.match(html, /data-line-dots="30"/);
    assert.match(html, /<rect[^>]+class="thermal-underline"/);
    assert.doesNotMatch(html, /thermal-line-text/);
    assert.doesNotMatch(html, />A0</);
  });

  it('builds real Code 128-B modules with start, checksum, and stop codewords', () => {
    const barcode = buildCode128Modules('ORDER-1007');

    assert.deepEqual(
      barcode.codewords,
      [104, 47, 50, 36, 37, 50, 13, 17, 16, 16, 23, 14, 106]
    );
    assert.equal(barcode.bits.slice(0, 11).join(''), '11010010000');
    assert.equal(barcode.bits.at(-1), 1);
    assert.equal(barcode.bits.length > 100, true);
  });

  it('renders barcode HRI text as thermal raster glyphs', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'barcode',
        type: 'barcode',
        barcodeType: 'CODE128',
        value: 'ORDER-1007',
        width: 3,
        height: 80,
        hri: 'below',
        align: 'center'
      }
    ];

    const html = renderThermalPreviewHtml(receipt, 'barcode');

    assert.match(html, /class="thermal-hri-raster"/);
    assert.match(html, /aria-label="ORDER-1007"/);
    assert.doesNotMatch(html, />ORDER-1007</);
  });

  it('does not add a browser-only text label under QR codes', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'qr',
        type: 'qr',
        value: 'https://example.test/order/1007',
        size: 6,
        level: 'M',
        align: 'center'
      }
    ];

    const html = renderThermalPreviewHtml(receipt, 'qr');

    assert.match(html, /class="thermal-qr-svg"/);
    assert.doesNotMatch(html, /https:\/\/example\.test\/order\/1007/);
  });

  it('renders every supported linear barcode type with a real symbol model', () => {
    const examples = [
      ['UPC_A', '04210000526'],
      ['UPC_E', '04252614'],
      ['EAN13', '5901234123457'],
      ['EAN8', '96385074'],
      ['CODE39', 'ORDER1007'],
      ['ITF', '1234567890'],
      ['NW7', 'A123456A'],
      ['CODE93', 'ORDER1007'],
      ['CODE128', 'ORDER-1007']
    ];

    const receipt = createDefaultReceiptDocument();
    receipt.blocks = examples.map(([barcodeType, value]) => ({
      id: barcodeType,
      type: 'barcode',
      barcodeType,
      value,
      width: 2,
      height: 72,
      hri: 'below',
      align: 'center'
    }));

    const blocks = buildThermalPreviewModel(receipt);

    const minimumModules = {
      UPC_A: 95,
      UPC_E: 51,
      EAN13: 95,
      EAN8: 67,
      CODE39: 80,
      ITF: 70,
      NW7: 70,
      CODE93: 90,
      CODE128: 90
    };

    for (const block of blocks) {
      assert.equal(block.type, 'barcode');
      assert.equal(block.barcode.bits.length >= minimumModules[block.barcode.type], true, `${block.barcode.type} should render real modules`);
      assert.equal(block.barcode.codewords.length > 0, true, `${block.barcode.type} should expose encoded codewords`);
      assert.notDeepEqual(block.barcode.bits, [1, 0, 1, 0, 0, 0, 1]);
    }
  });

  it('renders QR as a real QR symbol with a quiet zone, not a filled hash grid', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'qr',
        type: 'qr',
        value: 'ORDER-1007',
        size: 6,
        level: 'M',
        align: 'center'
      }
    ];

    const [block] = buildThermalPreviewModel(receipt);

    assert.equal(block.type, 'qr');
    assert.equal(block.qr.version, 1);
    assert.equal(block.qr.matrix.length, 29);
    assert.equal(block.qr.matrix[0].every((cell) => cell === false), true);
    assert.equal(block.qr.matrix.at(-1).every((cell) => cell === false), true);
    assert.deepEqual(
      block.qr.matrix.slice(4, 11).map((row) => row.slice(4, 11)),
      [
        [true, true, true, true, true, true, true],
        [true, false, false, false, false, false, true],
        [true, false, true, true, true, false, true],
        [true, false, true, true, true, false, true],
        [true, false, true, true, true, false, true],
        [true, false, false, false, false, false, true],
        [true, true, true, true, true, true, true]
      ]
    );
  });

  it('selects a QR version large enough for the default URL payload', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'qr',
        type: 'qr',
        value: 'https://example.com/order/1007',
        size: 6,
        level: 'M',
        align: 'center'
      }
    ];

    const [block] = buildThermalPreviewModel(receipt);

    assert.equal(block.qr.version, 3);
    assert.equal(block.qr.matrix.length, 37);
    assert.equal(block.qr.matrix[4][30], true);
    assert.equal(block.qr.matrix[30][4], true);
  });

  it('matches preview text rows to the generated ESC/POS text commands', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'headline',
        type: 'text',
        text: 'BLACK SPHERE COFFEE ROASTERS',
        align: 'right',
        bold: true,
        underline: true,
        width: 2,
        height: 3
      }
    ];

    const [block] = buildThermalPreviewModel(receipt);
    const trace = traceEscposJob(buildEscposJob(receipt));

    assert.deepEqual(
      trace.textLines.map((line) => line.text),
      block.lines.map((line) => line.text)
    );
    assert.deepEqual(
      trace.textLines.map((line) => ({
        align: line.align,
        bold: line.bold,
        underline: line.underline,
        widthMultiplier: line.widthMultiplier,
        heightMultiplier: line.heightMultiplier
      })),
      block.lines.map((line) => ({
        align: line.align,
        bold: line.bold,
        underline: line.underline,
        widthMultiplier: line.widthMultiplier,
        heightMultiplier: line.heightMultiplier
      }))
    );
  });

  it('matches preview barcode and QR metadata to generated ESC/POS commands', () => {
    const receipt = createDefaultReceiptDocument();
    receipt.blocks = [
      {
        id: 'barcode',
        type: 'barcode',
        barcodeType: 'CODE128',
        value: 'ORDER-1007',
        width: 3,
        height: 80,
        hri: 'below',
        align: 'center'
      },
      {
        id: 'qr',
        type: 'qr',
        value: 'https://example.com/order/1007',
        size: 6,
        level: 'M',
        align: 'center'
      }
    ];

    const [barcodeBlock, qrBlock] = buildThermalPreviewModel(receipt);
    const trace = traceEscposJob(buildEscposJob(receipt));

    assert.deepEqual(trace.barcodes, [{
      type: 'CODE128',
      command: 0x49,
      payload: '{BORDER-1007',
      printableValue: 'ORDER-1007',
      widthDots: 3,
      heightDots: 80,
      hri: 'below',
      align: 'center'
    }]);
    assert.equal(barcodeBlock.barcode.type, trace.barcodes[0].type);
    assert.equal(barcodeBlock.barcode.value, trace.barcodes[0].printableValue);
    assert.equal(barcodeBlock.barcode.widthDots, trace.barcodes[0].widthDots);
    assert.equal(barcodeBlock.barcode.heightDots, trace.barcodes[0].heightDots);
    assert.equal(barcodeBlock.barcode.hri, trace.barcodes[0].hri);
    assert.equal(barcodeBlock.barcode.align, trace.barcodes[0].align);

    assert.deepEqual(trace.qrs, [{
      value: 'https://example.com/order/1007',
      size: 6,
      level: 'M',
      align: 'center'
    }]);
    assert.equal(qrBlock.qr.value, trace.qrs[0].value);
    assert.equal(qrBlock.qr.moduleDots, trace.qrs[0].size);
    assert.equal(qrBlock.qr.level, trace.qrs[0].level);
    assert.equal(qrBlock.qr.align, trace.qrs[0].align);
  });
});
