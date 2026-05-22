export const DEFAULT_PRINTER = Object.freeze({
  host: '192.168.2.100',
  port: 9100,
  timeoutMs: 8000
});

export const DEFAULT_PAPER = Object.freeze({
  widthMm: 80,
  printableDots: 576,
  printableColumns: 42
});

export const LINEAR_BARCODE_TYPES = Object.freeze([
  { value: 'UPC_A', label: 'UPC-A', example: '04210000526' },
  { value: 'UPC_E', label: 'UPC-E', example: '04252614' },
  { value: 'EAN13', label: 'EAN-13', example: '5901234123457' },
  { value: 'EAN8', label: 'EAN-8', example: '96385074' },
  { value: 'CODE39', label: 'Code 39', example: 'ORDER1007' },
  { value: 'ITF', label: 'ITF', example: '1234567890' },
  { value: 'NW7', label: 'Codabar / NW7', example: 'A123456A' },
  { value: 'CODE93', label: 'Code 93', example: 'ORDER1007' },
  { value: 'CODE128', label: 'Code 128', example: 'ORDER-1007' }
]);

export const BARCODE_TYPES = Object.freeze([
  ...LINEAR_BARCODE_TYPES,
  { value: 'QR_CODE', label: 'QR Code', example: 'https://example.com/order/1007' }
]);

export const DUTCH_BTW_CATEGORIES = Object.freeze([
  { value: 'btw_hoog', label: 'BTW hoog', shortLabel: 'Hoog', rate: 0.21 },
  { value: 'btw_laag', label: 'BTW laag', shortLabel: 'Laag', rate: 0.09 },
  { value: 'btw_0', label: 'BTW 0%', shortLabel: '0%', rate: 0 }
]);

export const ALIGNMENTS = Object.freeze(['left', 'center', 'right']);

let idCounter = 0;

function nextId(prefix) {
  idCounter += 1;
  return `${prefix}-${idCounter.toString(36).padStart(3, '0')}`;
}

export function createReceiptItem(label = 'New item', quantity = 1, unitPrice = 0) {
  return {
    id: nextId('item'),
    label,
    quantity,
    unitPrice,
    taxCategory: 'btw_hoog'
  };
}

export function createBlock(type) {
  switch (type) {
    case 'text':
      return {
        id: nextId('text'),
        type: 'text',
        text: 'New text',
        align: 'left',
        bold: false,
        underline: false,
        width: 1,
        height: 1
      };
    case 'itemization':
      return {
        id: nextId('items'),
        type: 'itemization',
        taxRate: 0.21,
        showTax: true,
        items: [
          createReceiptItem('Coffee beans', 1, 12.5),
          createReceiptItem('Filter papers', 2, 3.25)
        ]
      };
    case 'divider':
      return {
        id: nextId('divider'),
        type: 'divider',
        character: '-'
      };
    case 'barcode':
      return {
        id: nextId('barcode'),
        type: 'barcode',
        barcodeType: 'CODE128',
        value: 'ORDER-1007',
        width: 3,
        height: 80,
        hri: 'below',
        align: 'center'
      };
    case 'qr':
      return {
        id: nextId('qr'),
        type: 'qr',
        value: 'https://example.com/order/1007',
        size: 6,
        level: 'M',
        align: 'center'
      };
    case 'spacer':
      return {
        id: nextId('spacer'),
        type: 'spacer',
        lines: 1
      };
    default:
      throw new Error(`Unknown block type: ${type}`);
  }
}

export function createDefaultReceiptDocument() {
  return {
    version: 1,
    name: 'POS-80 receipt',
    printer: { ...DEFAULT_PRINTER },
    paper: { ...DEFAULT_PAPER },
    blocks: [
      {
        id: 'store-name',
        type: 'text',
        text: 'BLACK SPHERE COFFEE',
        align: 'center',
        bold: true,
        underline: false,
        width: 2,
        height: 2
      },
      {
        id: 'store-address',
        type: 'text',
        text: 'Industrial Estate 42\nAmsterdam',
        align: 'center',
        bold: false,
        underline: false,
        width: 1,
        height: 1
      },
      { id: 'top-rule', type: 'divider', character: '-' },
      {
        id: 'items',
        type: 'itemization',
        taxRate: 0.21,
        showTax: true,
        items: [
          { id: 'item-1', label: 'Espresso', quantity: 2, unitPrice: 2.8, taxCategory: 'btw_hoog' },
          { id: 'item-2', label: 'Thermal paper roll', quantity: 1, unitPrice: 5.5, taxCategory: 'btw_hoog' }
        ]
      },
      { id: 'bottom-rule', type: 'divider', character: '-' },
      {
        id: 'order-barcode',
        type: 'barcode',
        barcodeType: 'CODE128',
        value: 'ORDER-1007',
        width: 3,
        height: 80,
        hri: 'below',
        align: 'center'
      },
      {
        id: 'order-qr',
        type: 'qr',
        value: 'https://example.com/order/1007',
        size: 6,
        level: 'M',
        align: 'center'
      },
      {
        id: 'footer',
        type: 'text',
        text: 'Thank you for your order',
        align: 'center',
        bold: false,
        underline: false,
        width: 1,
        height: 1
      },
      { id: 'feed', type: 'spacer', lines: 2 }
    ]
  };
}

export function cloneReceiptDocument(receipt) {
  return JSON.parse(JSON.stringify(receipt));
}

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculateReceiptTotals(items, taxRate = 0) {
  if (hasDutchBtwItems(items)) {
    return calculateDutchBtwTotals(items, taxRate);
  }

  const subtotal = roundMoney(
    (items || []).reduce((sum, item) => {
      const quantity = Number(item.quantity) || 0;
      const unitPrice = Number(item.unitPrice) || 0;
      return sum + quantity * unitPrice;
    }, 0)
  );
  const tax = roundMoney(subtotal * (Number(taxRate) || 0));
  return {
    subtotal,
    tax,
    total: roundMoney(subtotal + tax)
  };
}

export function hasDutchBtwItems(items) {
  return (items || []).some((item) => item.taxCategory);
}

export function getDutchBtwCategory(value, fallbackRate = 0.21) {
  const category = DUTCH_BTW_CATEGORIES.find((entry) => entry.value === value);
  if (category) return category;

  const numericRate = Number(fallbackRate) || 0;
  const fallback = DUTCH_BTW_CATEGORIES.find((entry) => Math.abs(entry.rate - numericRate) < 0.000001);
  return fallback || DUTCH_BTW_CATEGORIES[0];
}

export function isDutchBtwCategory(value) {
  return DUTCH_BTW_CATEGORIES.some((entry) => entry.value === value);
}

function calculateDutchBtwTotals(items, fallbackTaxRate = 0.21) {
  const breakdown = DUTCH_BTW_CATEGORIES.map((category) => ({
    category: category.value,
    label: category.label,
    rate: category.rate,
    subtotal: 0,
    tax: 0,
    total: 0
  }));

  for (const item of items || []) {
    const category = getDutchBtwCategory(item.taxCategory, fallbackTaxRate);
    const lineSubtotal = roundMoney((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0));
    const entry = breakdown.find((candidate) => candidate.category === category.value);
    entry.subtotal = roundMoney(entry.subtotal + lineSubtotal);
  }

  const taxBreakdown = breakdown
    .filter((entry) => entry.subtotal !== 0)
    .map((entry) => ({
      ...entry,
      tax: roundMoney(entry.subtotal * entry.rate),
      total: roundMoney(entry.subtotal + roundMoney(entry.subtotal * entry.rate))
    }));

  const subtotal = roundMoney(taxBreakdown.reduce((sum, entry) => sum + entry.subtotal, 0));
  const tax = roundMoney(taxBreakdown.reduce((sum, entry) => sum + entry.tax, 0));

  return {
    subtotal,
    tax,
    total: roundMoney(subtotal + tax),
    taxBreakdown
  };
}

export function normalizeBarcodeType(type) {
  if (!type) return '';
  const normalized = String(type).trim().toUpperCase().replace(/-/g, '_');
  if (normalized === 'CODABAR') return 'NW7';
  if (normalized === 'QR') return 'QR_CODE';
  return normalized;
}

export function isLinearBarcodeType(type) {
  const normalized = normalizeBarcodeType(type);
  return LINEAR_BARCODE_TYPES.some((barcodeType) => barcodeType.value === normalized);
}

export function validateReceiptDocument(receipt) {
  const errors = [];

  if (!receipt || typeof receipt !== 'object') {
    return { valid: false, errors: ['Receipt document is required.'] };
  }

  if (!receipt.printer?.host || typeof receipt.printer.host !== 'string') {
    errors.push('Printer host is required.');
  }

  const port = Number(receipt.printer?.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push('Printer port must be between 1 and 65535.');
  }

  if (Number(receipt.paper?.widthMm) !== 80) {
    errors.push('Paper width must be 80mm for the POS-80 preview and print profile.');
  }

  if (!Array.isArray(receipt.blocks) || receipt.blocks.length === 0) {
    errors.push('At least one receipt block is required.');
  }

  for (const block of receipt.blocks || []) {
    if (!block || typeof block !== 'object') {
      errors.push('Every receipt block must be an object.');
      continue;
    }

    switch (block.type) {
      case 'text':
        if (!String(block.text || '').trim()) errors.push('Text blocks require text.');
        if (!ALIGNMENTS.includes(block.align || 'left')) errors.push('Text alignment must be left, center, or right.');
        break;
      case 'itemization':
        validateItemizationBlock(block, errors);
        break;
      case 'divider':
        if (!String(block.character || '').length) errors.push('Divider blocks require a character.');
        break;
      case 'barcode':
        if (!isLinearBarcodeType(block.barcodeType)) {
          errors.push(`Unsupported barcode type: ${block.barcodeType || 'empty'}.`);
        }
        if (!String(block.value || '').trim()) errors.push('Barcode value is required.');
        break;
      case 'qr':
        if (!String(block.value || '').trim()) errors.push('QR code value is required.');
        break;
      case 'spacer':
        if (!Number.isInteger(Number(block.lines)) || Number(block.lines) < 1) {
          errors.push('Spacer blocks require at least one line.');
        }
        break;
      default:
        errors.push(`Unknown block type: ${block.type || 'empty'}.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

function validateItemizationBlock(block, errors) {
  if (!Array.isArray(block.items) || block.items.length === 0) {
    errors.push('Itemization blocks require at least one item.');
    return;
  }

  if (Number(block.taxRate) < 0) {
    errors.push('Itemization tax rate cannot be negative.');
  }

  for (const item of block.items) {
    if (!String(item.label || '').trim()) errors.push('Item labels are required.');
    if (Number(item.quantity) <= 0) errors.push(`Item "${item.label || 'unknown'}" quantity must be greater than zero.`);
    if (Number(item.unitPrice) < 0) errors.push(`Item "${item.label || 'unknown'}" unit price cannot be negative.`);
    if (item.taxCategory && !isDutchBtwCategory(item.taxCategory)) {
      errors.push(`Item "${item.label || 'unknown'}" has an unsupported BTW category.`);
    }
  }
}
