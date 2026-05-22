import {
  calculateReceiptTotals,
  getDutchBtwCategory,
  hasDutchBtwItems,
  normalizeBarcodeType,
  validateReceiptDocument
} from './receipt-schema.js';

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;
const NUL = 0x00;

const textEncoder = new TextEncoder();

const ALIGNMENT_CODES = {
  left: 0,
  center: 1,
  right: 2
};

const HRI_CODES = {
  none: 0,
  above: 1,
  below: 2,
  both: 3
};

const QR_LEVEL_CODES = {
  L: 48,
  M: 49,
  Q: 50,
  H: 51
};

export const LINEAR_BARCODE_COMMANDS = Object.freeze({
  UPC_A: 0x00,
  UPC_E: 0x01,
  EAN13: 0x02,
  EAN8: 0x03,
  CODE39: 0x04,
  ITF: 0x05,
  NW7: 0x06,
  CODE93: 0x48,
  CODE128: 0x49
});

export function buildEscposJob(receipt) {
  const validation = validateReceiptDocument(receipt);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const bytes = [];
  push(bytes, ESC, 0x40);
  setAlignment(bytes, 'left');
  push(bytes, ESC, 0x4d, 0x00);

  for (const block of receipt.blocks) {
    switch (block.type) {
      case 'text':
        appendTextBlock(bytes, block, receipt);
        break;
      case 'itemization':
        appendItemizationBlock(bytes, block, receipt);
        break;
      case 'divider':
        appendDivider(bytes, block, receipt);
        break;
      case 'barcode':
        appendBarcode(bytes, block);
        break;
      case 'qr':
        appendQr(bytes, block);
        break;
      case 'spacer':
        pushLineFeeds(bytes, Number(block.lines) || 1);
        break;
    }
  }

  pushLineFeeds(bytes, 3);
  push(bytes, GS, 0x56, 0x00);
  return Uint8Array.from(bytes);
}

function appendTextBlock(bytes, block, receipt) {
  const width = clampInt(block.width, 1, 8);
  const height = clampInt(block.height, 1, 8);
  const printableColumns = Math.max(12, Math.floor((receipt.paper?.printableColumns || 42) / width));

  setAlignment(bytes, block.align || 'left');
  setBold(bytes, Boolean(block.bold));
  setUnderline(bytes, Boolean(block.underline));
  setTextSize(bytes, width, height);

  for (const line of String(block.text || '').split('\n')) {
    for (const wrapped of wrapText(line, printableColumns)) {
      pushTextLine(bytes, wrapped);
    }
  }

  resetText(bytes);
}

function appendItemizationBlock(bytes, block, receipt) {
  const columns = receipt.paper?.printableColumns || 42;
  const useDutchBtw = hasDutchBtwItems(block.items);
  const itemNameWidth = useDutchBtw ? Math.max(12, columns - 22) : Math.max(16, columns - 17);
  const totals = calculateReceiptTotals(block.items, block.taxRate);

  setAlignment(bytes, 'left');
  resetText(bytes);
  pushTextLine(bytes, itemHeaderLine(itemNameWidth, useDutchBtw));
  pushTextLine(bytes, '-'.repeat(columns));

  for (const item of block.items) {
    const label = truncate(String(item.label || ''), itemNameWidth);
    const quantity = formatQuantity(item.quantity);
    const amount = formatMoney((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0));
    const taxCategory = getDutchBtwCategory(item.taxCategory, block.taxRate);
    pushTextLine(bytes, itemLineText(label, taxCategory.shortLabel, quantity, amount, itemNameWidth, useDutchBtw));
  }

  pushTextLine(bytes, '-'.repeat(columns));
  pushTextLine(bytes, `${padRight('Subtotal', columns - 11)} ${padLeft(formatMoney(totals.subtotal), 10)}`);
  if (block.showTax !== false) {
    if (totals.taxBreakdown) {
      for (const entry of totals.taxBreakdown) {
        pushTextLine(bytes, `${padRight(btwTotalLabel(entry), columns - 11)} ${padLeft(formatMoney(entry.tax), 10)}`);
      }
    } else {
      const taxLabel = `Tax ${Math.round((Number(block.taxRate) || 0) * 100)}%`;
      pushTextLine(bytes, `${padRight(taxLabel, columns - 11)} ${padLeft(formatMoney(totals.tax), 10)}`);
    }
  }
  setBold(bytes, true);
  pushTextLine(bytes, `${padRight('Total', columns - 11)} ${padLeft(formatMoney(totals.total), 10)}`);
  setBold(bytes, false);
}

function itemHeaderLine(itemNameWidth, useDutchBtw) {
  if (useDutchBtw) return `${padRight('Item', itemNameWidth)} ${padRight('BTW', 5)} ${padLeft('Qty', 4)} ${padLeft('Total', 10)}`;
  return `${padRight('Item', itemNameWidth)} ${padLeft('Qty', 4)} ${padLeft('Total', 10)}`;
}

function itemLineText(label, taxLabel, quantity, amount, itemNameWidth, useDutchBtw) {
  if (useDutchBtw) return `${padRight(label, itemNameWidth)} ${padRight(taxLabel, 5)} ${padLeft(quantity, 4)} ${padLeft(amount, 10)}`;
  return `${padRight(label, itemNameWidth)} ${padLeft(quantity, 4)} ${padLeft(amount, 10)}`;
}

function btwTotalLabel(entry) {
  const percent = `${Math.round(entry.rate * 100)}%`;
  return entry.label.includes(percent) ? entry.label : `${entry.label} ${percent}`;
}

function appendDivider(bytes, block, receipt) {
  const character = String(block.character || '-').slice(0, 1);
  pushTextLine(bytes, character.repeat(receipt.paper?.printableColumns || 42));
}

function appendBarcode(bytes, block) {
  const barcodeType = normalizeBarcodeType(block.barcodeType);
  const command = LINEAR_BARCODE_COMMANDS[barcodeType];

  if (command === undefined) {
    throw new Error(`Unsupported barcode type: ${block.barcodeType}`);
  }

  setAlignment(bytes, block.align || 'center');
  push(bytes, GS, 0x48, HRI_CODES[block.hri || 'below'] ?? HRI_CODES.below);
  push(bytes, GS, 0x66, 0x00);
  push(bytes, GS, 0x68, clampInt(block.height, 1, 255));
  push(bytes, GS, 0x77, clampInt(block.width, 1, 6));
  push(bytes, GS, 0x6b, command);

  let payload = String(block.value || '');
  if (barcodeType === 'CODE128' && !payload.startsWith('{')) {
    payload = `{B${payload}`;
  }

  const payloadBytes = Array.from(textEncoder.encode(payload));
  if (command <= 0x06) {
    push(bytes, ...payloadBytes, NUL);
  } else {
    push(bytes, payloadBytes.length, ...payloadBytes);
  }
  push(bytes, LF);
  setAlignment(bytes, 'left');
}

function appendQr(bytes, block) {
  const payload = Array.from(textEncoder.encode(String(block.value || '')));
  const size = clampInt(block.size, 1, 16);
  const level = QR_LEVEL_CODES[String(block.level || 'M').toUpperCase()] ?? QR_LEVEL_CODES.M;
  const storeLength = payload.length + 3;

  setAlignment(bytes, block.align || 'center');
  push(bytes, GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
  push(bytes, GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, size);
  push(bytes, GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, level);
  push(bytes, GS, 0x28, 0x6b, storeLength & 0xff, (storeLength >> 8) & 0xff, 0x31, 0x50, 0x30, ...payload);
  push(bytes, GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
  push(bytes, LF);
  setAlignment(bytes, 'left');
}

function resetText(bytes) {
  setTextSize(bytes, 1, 1);
  setBold(bytes, false);
  setUnderline(bytes, false);
}

function setAlignment(bytes, align) {
  push(bytes, ESC, 0x61, ALIGNMENT_CODES[align] ?? ALIGNMENT_CODES.left);
}

function setBold(bytes, enabled) {
  push(bytes, ESC, 0x45, enabled ? 1 : 0);
}

function setUnderline(bytes, enabled) {
  push(bytes, ESC, 0x2d, enabled ? 1 : 0);
}

function setTextSize(bytes, width, height) {
  const widthValue = clampInt(width, 1, 8) - 1;
  const heightValue = clampInt(height, 1, 8) - 1;
  push(bytes, GS, 0x21, (widthValue << 4) + heightValue);
}

function pushTextLine(bytes, line) {
  push(bytes, ...textEncoder.encode(line), LF);
}

function pushLineFeeds(bytes, count) {
  for (let index = 0; index < count; index += 1) {
    push(bytes, LF);
  }
}

function push(bytes, ...values) {
  for (const value of values) {
    bytes.push(value);
  }
}

function clampInt(value, min, max) {
  const number = Number.isFinite(Number(value)) ? Math.round(Number(value)) : min;
  return Math.max(min, Math.min(max, number));
}

function wrapText(line, width) {
  const words = String(line).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const wrapped = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (`${current} ${word}`.length <= width) {
      current = `${current} ${word}`;
    } else {
      wrapped.push(current);
      current = word;
    }
  }
  if (current) wrapped.push(current);
  return wrapped.flatMap((entry) => splitLongText(entry, width));
}

function splitLongText(text, width) {
  if (text.length <= width) return [text];
  const chunks = [];
  for (let index = 0; index < text.length; index += width) {
    chunks.push(text.slice(index, index + width));
  }
  return chunks;
}

function truncate(text, width) {
  if (text.length <= width) return text;
  return `${text.slice(0, Math.max(0, width - 1))}.`;
}

function padRight(value, width) {
  return String(value).padEnd(width, ' ').slice(0, width);
}

function padLeft(value, width) {
  return String(value).padStart(width, ' ').slice(-width);
}

function formatQuantity(value) {
  const number = Number(value) || 0;
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
}

function formatMoney(value) {
  return (Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2);
}
