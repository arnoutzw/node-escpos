import {
  DEFAULT_PAPER,
  DUTCH_BTW_CATEGORIES,
  calculateReceiptTotals,
  getDutchBtwCategory,
  hasDutchBtwItems,
  normalizeBarcodeType
} from './receipt-schema.js';

const CODE128_PATTERNS = Object.freeze([
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112'
]);

const EAN_L = Object.freeze(['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']);
const EAN_G = Object.freeze(['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111']);
const EAN_R = Object.freeze(['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100']);
const EAN13_PARITY = Object.freeze(['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']);
const UPCE_PARITY = Object.freeze({
  0: ['GGGLLL', 'GGLGLL', 'GGLLGL', 'GGLLLG', 'GLGGLL', 'GLLGGL', 'GLLLGG', 'GLGLGL', 'GLGLLG', 'GLLGLG'],
  1: ['LLLGGG', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
});

const CODE39_PATTERNS = Object.freeze({
  '0': '101001101101', '1': '110100101011', '2': '101100101011', '3': '110110010101',
  '4': '101001101011', '5': '110100110101', '6': '101100110101', '7': '101001011011',
  '8': '110100101101', '9': '101100101101', A: '110101001011', B: '101101001011',
  C: '110110100101', D: '101011001011', E: '110101100101', F: '101101100101',
  G: '101010011011', H: '110101001101', I: '101101001101', J: '101011001101',
  K: '110101010011', L: '101101010011', M: '110110101001', N: '101011010011',
  O: '110101101001', P: '101101101001', Q: '101010110011', R: '110101011001',
  S: '101101011001', T: '101011011001', U: '110010101011', V: '100110101011',
  W: '110011010101', X: '100101101011', Y: '110010110101', Z: '100110110101',
  '-': '100101011011', '.': '110010101101', ' ': '100110101101', '$': '100100100101',
  '/': '100100101001', '+': '100101001001', '%': '101001001001', '*': '100101101101'
});

const ITF_PATTERNS = Object.freeze({
  '0': 'nnwwn', '1': 'wnnnw', '2': 'nwnnw', '3': 'wwnnn', '4': 'nnwnw',
  '5': 'wnwnn', '6': 'nwwnn', '7': 'nnnww', '8': 'wnnwn', '9': 'nwnwn'
});

const CODABAR_PATTERNS = Object.freeze({
  '0': '101010011', '1': '101011001', '2': '101001011', '3': '110010101',
  '4': '101101001', '5': '110101001', '6': '100101011', '7': '100101101',
  '8': '100110101', '9': '110100101', '-': '101001101', '$': '101100101',
  ':': '1101011011', '/': '1101101011', '.': '1101101101', '+': '1011011011',
  A: '1011001001', B: '1001001011', C: '1010010011', D: '1010011001'
});

const CODE93_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';
const CODE93_PATTERNS = Object.freeze({
  '0': '100010100', '1': '101001000', '2': '101000100', '3': '101000010',
  '4': '100101000', '5': '100100100', '6': '100100010', '7': '101010000',
  '8': '100010010', '9': '100001010', A: '110101000', B: '110100100',
  C: '110100010', D: '110010100', E: '110010010', F: '110001010',
  G: '101101000', H: '101100100', I: '101100010', J: '100110100',
  K: '100011010', L: '101011000', M: '101001100', N: '101000110',
  O: '100101100', P: '100010110', Q: '110110100', R: '110110010',
  S: '110101100', T: '110100110', U: '110010110', V: '110011010',
  W: '101101100', X: '101100110', Y: '100110110', Z: '100111010',
  '-': '100101110', '.': '111010100', ' ': '111010010', '$': '111001010',
  '/': '101101110', '+': '101110110', '%': '110101110', '*': '101011110'
});

const QR_CODEWORD_TABLE = Object.freeze({
  1: {
    L: { data: 19, ecc: 7 },
    M: { data: 16, ecc: 10 },
    Q: { data: 13, ecc: 13 },
    H: { data: 9, ecc: 17 }
  },
  2: {
    L: { data: 34, ecc: 10 },
    M: { data: 28, ecc: 16 },
    Q: { data: 22, ecc: 22 },
    H: { data: 16, ecc: 28 }
  },
  3: {
    L: { data: 55, ecc: 15 },
    M: { data: 44, ecc: 26 },
    Q: { data: 34, ecc: 18 },
    H: { data: 26, ecc: 22 }
  }
});
const QR_ALIGNMENT_PATTERNS = Object.freeze({
  1: [],
  2: [6, 18],
  3: [6, 22]
});
const QR_FORMAT_LEVEL_BITS = Object.freeze({ M: 0b00, L: 0b01, H: 0b10, Q: 0b11 });
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;
const NUL = 0x00;
const BARCODE_TYPES_BY_COMMAND = Object.freeze({
  0x00: 'UPC_A',
  0x01: 'UPC_E',
  0x02: 'EAN13',
  0x03: 'EAN8',
  0x04: 'CODE39',
  0x05: 'ITF',
  0x06: 'NW7',
  0x48: 'CODE93',
  0x49: 'CODE128'
});
const QR_LEVELS_BY_COMMAND = Object.freeze({
  48: 'L',
  49: 'M',
  50: 'Q',
  51: 'H'
});
const FONT_A_CELL_WIDTH = 12;
const FONT_A_CELL_HEIGHT = 24;
const FONT_A_LINE_HEIGHT = 30;
const THERMAL_GLYPHS = Object.freeze({
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '"': ['01010', '01010', '01010', '00000', '00000', '00000', '00000'],
  '#': ['01010', '11111', '01010', '01010', '11111', '01010', '01010'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '*': ['00000', '00100', '10101', '01110', '10101', '00100', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  ',': ['00000', '00000', '00000', '00000', '00100', '00100', '01000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '<': ['00010', '00100', '01000', '10000', '01000', '00100', '00010'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '>': ['01000', '00100', '00010', '00001', '00010', '00100', '01000'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  '@': ['01110', '10001', '10111', '10101', '10111', '10000', '01110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00001', '00001', '00001', '00001', '10001', '10001', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '[': ['01110', '01000', '01000', '01000', '01000', '01000', '01110'],
  '\\': ['10000', '01000', '01000', '00100', '00010', '00010', '00001'],
  ']': ['01110', '00010', '00010', '00010', '00010', '00010', '01110'],
  '^': ['00100', '01010', '10001', '00000', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '`': ['01000', '00100', '00010', '00000', '00000', '00000', '00000'],
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '10110', '11001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01110', '10001', '10000', '10001', '01110'],
  d: ['00001', '00001', '01101', '10011', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01001', '01000', '11100', '01000', '01000', '01000'],
  g: ['00000', '00000', '01111', '10001', '01111', '00001', '01110'],
  h: ['10000', '10000', '10110', '11001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '10010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  n: ['00000', '00000', '10110', '11001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '00000', '11110', '10001', '11110', '10000', '10000'],
  q: ['00000', '00000', '01111', '10001', '01111', '00001', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['01000', '01000', '11100', '01000', '01000', '01001', '00110'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10101', '10101', '10101', '01010'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  y: ['00000', '00000', '10001', '10001', '01111', '00001', '01110'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
  '{': ['00010', '00100', '00100', '01000', '00100', '00100', '00010'],
  '|': ['00100', '00100', '00100', '00000', '00100', '00100', '00100'],
  '}': ['01000', '00100', '00100', '00010', '00100', '00100', '01000'],
  '~': ['00000', '00000', '01000', '10101', '00010', '00000', '00000']
});

export function buildThermalPreviewModel(receipt) {
  const paper = receipt.paper || DEFAULT_PAPER;
  return (receipt.blocks || []).map((block) => buildBlockModel(block, paper));
}

export function renderThermalPreviewHtml(receipt, selectedBlockId) {
  return buildThermalPreviewModel(receipt).map((block) => {
    const selected = block.id === selectedBlockId ? ' is-selected' : '';
    return `<section class="preview-block${selected}" data-block-id="${escapeHtml(block.id)}">${renderBlockModel(block)}</section>`;
  }).join('');
}

export function buildCode128Modules(value) {
  const payload = normalizeCode128Payload(value);
  const dataCodewords = Array.from(payload, (char) => clampCode128B(char.charCodeAt(0) - 32));
  const checksum = dataCodewords.reduce((sum, codeword, index) => sum + codeword * (index + 1), 104) % 103;
  const codewords = [104, ...dataCodewords, checksum, 106];

  return {
    type: 'CODE128',
    codewords,
    bits: codewords.flatMap((codeword) => patternToBits(CODE128_PATTERNS[codeword]))
  };
}

export function traceEscposJob(job) {
  const bytes = Uint8Array.from(job || []);
  const decoder = new TextDecoder();
  const state = defaultEscposState();
  const qr = {
    size: 6,
    level: 'M',
    value: ''
  };
  const events = [];
  const textLines = [];
  const barcodes = [];
  const qrs = [];
  let textBytes = [];
  let textState = null;
  let index = 0;

  const snapshotTextState = () => ({
    align: state.align,
    bold: state.bold,
    underline: state.underline,
    widthMultiplier: state.widthMultiplier,
    heightMultiplier: state.heightMultiplier
  });

  const appendTextByte = (byte) => {
    if (!textBytes.length) textState = snapshotTextState();
    textBytes.push(byte);
  };

  const flushText = () => {
    if (!textBytes.length) return;
    const line = {
      text: decoder.decode(Uint8Array.from(textBytes)),
      ...(textState || snapshotTextState())
    };
    textLines.push(line);
    events.push({ type: 'text', ...line });
    textBytes = [];
    textState = null;
  };

  while (index < bytes.length) {
    const byte = bytes[index];

    if (byte === ESC) {
      flushText();
      index = traceEscCommand(bytes, index, state);
      continue;
    }

    if (byte === GS) {
      flushText();
      const result = traceGsCommand(bytes, index, state, qr, decoder);
      index = result.nextIndex;
      if (result.barcode) {
        barcodes.push(result.barcode);
        events.push({ type: 'barcode', ...result.barcode });
      }
      if (result.qr) {
        qrs.push(result.qr);
        events.push({ type: 'qr', ...result.qr });
      }
      if (result.cut) {
        events.push({ type: 'cut' });
      }
      continue;
    }

    if (byte === LF) {
      flushText();
      if (!textBytes.length) events.push({ type: 'feed' });
      index += 1;
      continue;
    }

    appendTextByte(byte);
    index += 1;
  }

  flushText();

  return {
    events,
    textLines,
    barcodes,
    qrs
  };
}

function traceEscCommand(bytes, index, state) {
  const command = bytes[index + 1];

  switch (command) {
    case 0x40:
      Object.assign(state, defaultEscposState());
      return index + 2;
    case 0x61:
      state.align = alignmentName(bytes[index + 2]);
      return index + 3;
    case 0x45:
      state.bold = bytes[index + 2] !== 0;
      return index + 3;
    case 0x2d:
      state.underline = bytes[index + 2] !== 0;
      return index + 3;
    case 0x4d:
      state.font = bytes[index + 2] || 0;
      return index + 3;
    default:
      return index + 2;
  }
}

function traceGsCommand(bytes, index, state, qr, decoder) {
  const command = bytes[index + 1];

  switch (command) {
    case 0x21: {
      const size = bytes[index + 2] || 0;
      state.widthMultiplier = ((size >> 4) & 0x0f) + 1;
      state.heightMultiplier = (size & 0x0f) + 1;
      return { nextIndex: index + 3 };
    }
    case 0x48:
      state.hri = hriName(bytes[index + 2]);
      return { nextIndex: index + 3 };
    case 0x66:
      state.barcodeFont = bytes[index + 2] || 0;
      return { nextIndex: index + 3 };
    case 0x68:
      state.barcodeHeightDots = bytes[index + 2] || state.barcodeHeightDots;
      return { nextIndex: index + 3 };
    case 0x77:
      state.barcodeWidthDots = bytes[index + 2] || state.barcodeWidthDots;
      return { nextIndex: index + 3 };
    case 0x6b:
      return traceBarcodeCommand(bytes, index, state, decoder);
    case 0x28:
      if (bytes[index + 2] === 0x6b) return traceQrCommand(bytes, index, state, qr, decoder);
      return { nextIndex: index + 2 };
    case 0x56:
      return { nextIndex: index + 3, cut: true };
    default:
      return { nextIndex: index + 2 };
  }
}

function traceBarcodeCommand(bytes, index, state, decoder) {
  const command = bytes[index + 2];
  const type = BARCODE_TYPES_BY_COMMAND[command] || 'UNKNOWN';
  let payloadBytes = [];
  let nextIndex = index + 3;

  if (command <= 0x06) {
    while (nextIndex < bytes.length && bytes[nextIndex] !== NUL) {
      payloadBytes.push(bytes[nextIndex]);
      nextIndex += 1;
    }
    if (bytes[nextIndex] === NUL) nextIndex += 1;
  } else {
    const length = bytes[index + 3] || 0;
    payloadBytes = Array.from(bytes.slice(index + 4, index + 4 + length));
    nextIndex = index + 4 + length;
  }

  const payload = decoder.decode(Uint8Array.from(payloadBytes));
  return {
    nextIndex,
    barcode: {
      type,
      command,
      payload,
      printableValue: printableBarcodeValue(type, payload),
      widthDots: state.barcodeWidthDots,
      heightDots: state.barcodeHeightDots,
      hri: state.hri,
      align: state.align
    }
  };
}

function traceQrCommand(bytes, index, state, qr, decoder) {
  const length = (bytes[index + 3] || 0) + ((bytes[index + 4] || 0) << 8);
  const dataStart = index + 5;
  const dataEnd = dataStart + length;
  const data = bytes.slice(dataStart, dataEnd);
  const fn = data[1];

  if (data[0] !== 0x31) {
    return { nextIndex: dataEnd };
  }

  if (fn === 0x43) {
    qr.size = data[2] || qr.size;
  } else if (fn === 0x45) {
    qr.level = QR_LEVELS_BY_COMMAND[data[2]] || qr.level;
  } else if (fn === 0x50) {
    qr.value = decoder.decode(data.slice(3));
  } else if (fn === 0x51) {
    return {
      nextIndex: dataEnd,
      qr: {
        value: qr.value,
        size: qr.size,
        level: qr.level,
        align: state.align
      }
    };
  }

  return { nextIndex: dataEnd };
}

function defaultEscposState() {
  return {
    align: 'left',
    bold: false,
    underline: false,
    widthMultiplier: 1,
    heightMultiplier: 1,
    font: 0,
    hri: 'none',
    barcodeFont: 0,
    barcodeWidthDots: 3,
    barcodeHeightDots: 162
  };
}

function alignmentName(value) {
  if (value === 1) return 'center';
  if (value === 2) return 'right';
  return 'left';
}

function hriName(value) {
  if (value === 1) return 'above';
  if (value === 2) return 'below';
  if (value === 3) return 'both';
  return 'none';
}

function printableBarcodeValue(type, payload) {
  if (type === 'CODE128' && payload.startsWith('{B')) return payload.slice(2);
  return payload;
}

function buildBlockModel(block, paper) {
  switch (block.type) {
    case 'text':
      return {
        id: block.id,
        sourceType: 'text',
        type: 'text',
        lines: layoutTextBlock(block, paper, {
          field: 'text',
          label: 'Text',
          multiline: true
        })
      };
    case 'itemization':
      return {
        id: block.id,
        sourceType: 'itemization',
        type: 'text',
        lines: layoutItemizationBlock(block, paper)
      };
    case 'divider':
      return {
        id: block.id,
        sourceType: 'divider',
        type: 'text',
        lines: [lineModel(String(block.character || '-').slice(0, 1).repeat(paper.printableColumns || DEFAULT_PAPER.printableColumns), {
          printableColumns: paper.printableColumns || DEFAULT_PAPER.printableColumns,
          editTarget: {
            field: 'character',
            label: 'Divider character',
            maxLength: 1
          }
        })]
      };
    case 'barcode':
      return {
        id: block.id,
        sourceType: 'barcode',
        type: 'barcode',
        barcode: buildLinearBarcodeModel(block)
      };
    case 'qr':
      return {
        id: block.id,
        sourceType: 'qr',
        type: 'qr',
        qr: buildQrModel(block)
      };
    case 'spacer':
      return {
        id: block.id,
        sourceType: 'spacer',
        type: 'spacer',
        lines: clampInt(block.lines, 1, 12)
      };
    default:
      return {
        id: block.id,
        sourceType: block.type,
        type: 'empty'
      };
  }
}

function layoutTextBlock(block, paper) {
  const widthMultiplier = clampInt(block.width, 1, 8);
  const heightMultiplier = clampInt(block.height, 1, 8);
  const printableColumns = Math.max(12, Math.floor((paper.printableColumns || DEFAULT_PAPER.printableColumns) / widthMultiplier));
  const lines = [];

  for (const line of String(block.text || '').split('\n')) {
    for (const wrapped of wrapText(line, printableColumns)) {
      lines.push(lineModel(wrapped, {
        align: block.align || 'left',
        bold: Boolean(block.bold),
        underline: Boolean(block.underline),
        widthMultiplier,
        heightMultiplier,
        printableColumns,
        editTarget: {
          field: 'text',
          label: 'Text',
          multiline: true
        }
      }));
    }
  }

  return lines;
}

function layoutItemizationBlock(block, paper) {
  const columns = paper.printableColumns || DEFAULT_PAPER.printableColumns;
  const useDutchBtw = hasDutchBtwItems(block.items);
  const itemNameWidth = useDutchBtw ? Math.max(12, columns - 22) : Math.max(16, columns - 17);
  const totals = calculateReceiptTotals(block.items, block.taxRate);
  const lines = [
    lineModel(itemHeaderLine(itemNameWidth, useDutchBtw), { printableColumns: columns }),
    lineModel('-'.repeat(columns), { printableColumns: columns })
  ];

  for (const item of block.items || []) {
    const label = truncate(String(item.label || ''), itemNameWidth);
    const quantity = formatQuantity(item.quantity);
    const amount = formatMoney((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0));
    const taxCategory = getDutchBtwCategory(item.taxCategory, block.taxRate);
    lines.push(lineModel(itemLineText(label, taxCategory.shortLabel, quantity, amount, itemNameWidth, useDutchBtw), {
      printableColumns: columns,
      editZones: itemEditZones(item, itemNameWidth, useDutchBtw)
    }));
  }

  lines.push(lineModel('-'.repeat(columns), { printableColumns: columns }));
  lines.push(lineModel(`${padRight('Subtotal', columns - 11)} ${padLeft(formatMoney(totals.subtotal), 10)}`, { printableColumns: columns }));
  if (block.showTax !== false) {
    if (totals.taxBreakdown) {
      for (const entry of totals.taxBreakdown) {
        lines.push(lineModel(`${padRight(btwTotalLabel(entry), columns - 11)} ${padLeft(formatMoney(entry.tax), 10)}`, { printableColumns: columns }));
      }
    } else {
      const taxLabel = `Tax ${Math.round((Number(block.taxRate) || 0) * 100)}%`;
      lines.push(lineModel(`${padRight(taxLabel, columns - 11)} ${padLeft(formatMoney(totals.tax), 10)}`, {
        printableColumns: columns,
        editTarget: {
          field: 'taxRate',
          label: 'Tax percent',
          inputType: 'number',
          min: 0,
          max: 99,
          step: 0.1
        }
      }));
    }
  }
  lines.push(lineModel(`${padRight('Total', columns - 11)} ${padLeft(formatMoney(totals.total), 10)}`, {
    printableColumns: columns,
    bold: true
  }));
  return lines;
}

function itemHeaderLine(itemNameWidth, useDutchBtw) {
  if (useDutchBtw) return `${padRight('Item', itemNameWidth)} ${padRight('BTW', 5)} ${padLeft('Qty', 4)} ${padLeft('Total', 10)}`;
  return `${padRight('Item', itemNameWidth)} ${padLeft('Qty', 4)} ${padLeft('Total', 10)}`;
}

function itemLineText(label, taxLabel, quantity, amount, itemNameWidth, useDutchBtw) {
  if (useDutchBtw) return `${padRight(label, itemNameWidth)} ${padRight(taxLabel, 5)} ${padLeft(quantity, 4)} ${padLeft(amount, 10)}`;
  return `${padRight(label, itemNameWidth)} ${padLeft(quantity, 4)} ${padLeft(amount, 10)}`;
}

function itemEditZones(item, itemNameWidth, useDutchBtw) {
  const zones = [
    {
      kind: 'item-label',
      field: 'label',
      itemId: item.id,
      label: 'Item label',
      leftColumns: 0,
      widthColumns: itemNameWidth
    }
  ];

  if (useDutchBtw) {
    zones.push({
      kind: 'item-taxCategory',
      field: 'taxCategory',
      itemId: item.id,
      label: 'BTW category',
      inputType: 'select',
      options: DUTCH_BTW_CATEGORIES,
      leftColumns: itemNameWidth + 1,
      widthColumns: 5
    });
  }

  zones.push(
    {
      kind: 'item-quantity',
      field: 'quantity',
      itemId: item.id,
      label: 'Quantity',
      inputType: 'number',
      min: 0.01,
      step: 0.01,
      leftColumns: useDutchBtw ? itemNameWidth + 7 : itemNameWidth + 1,
      widthColumns: 4
    },
    {
      kind: 'item-unitPrice',
      field: 'unitPrice',
      itemId: item.id,
      label: 'Unit price',
      inputType: 'number',
      min: 0,
      step: 0.01,
      leftColumns: useDutchBtw ? itemNameWidth + 12 : itemNameWidth + 6,
      widthColumns: 10
    }
  );

  return zones;
}

function btwTotalLabel(entry) {
  const percent = `${Math.round(entry.rate * 100)}%`;
  return entry.label.includes(percent) ? entry.label : `${entry.label} ${percent}`;
}

function lineModel(text, options = {}) {
  return {
    text,
    align: options.align || 'left',
    bold: Boolean(options.bold),
    underline: Boolean(options.underline),
    widthMultiplier: options.widthMultiplier || 1,
    heightMultiplier: options.heightMultiplier || 1,
    printableColumns: options.printableColumns || DEFAULT_PAPER.printableColumns,
    editTarget: options.editTarget || null,
    editZones: options.editZones || []
  };
}

function buildLinearBarcodeModel(block) {
  const barcodeType = normalizeBarcodeType(block.barcodeType);
  const widthDots = clampInt(block.width, 1, 6);
  const heightDots = clampInt(block.height, 1, 255);
  const bits = buildLinearBarcodeBits(barcodeType, block.value || '');

  return {
    ...bits,
    type: barcodeType,
    value: String(block.value || ''),
    align: block.align || 'center',
    hri: block.hri || 'below',
    widthDots,
    heightDots,
    quietZoneModules: 10
  };
}

function buildLinearBarcodeBits(type, value) {
  if (type === 'CODE128') {
    return buildCode128Modules(value);
  }

  if (type === 'EAN13') {
    return buildEan13Modules(value);
  }

  if (type === 'EAN8') {
    return buildEan8Modules(value);
  }

  if (type === 'UPC_A') {
    return buildUpcAModules(value);
  }

  if (type === 'UPC_E') {
    return buildUpcEModules(value);
  }

  if (type === 'CODE39') {
    return buildCode39Modules(value);
  }

  if (type === 'ITF') {
    return buildItfModules(value);
  }

  if (type === 'NW7') {
    return buildCodabarModules(value);
  }

  if (type === 'CODE93') {
    return buildCode93Modules(value);
  }

  return {
    type,
    codewords: [],
    bits: buildUnsupportedBarcodeBits()
  };
}

function buildUpcAModules(value) {
  const ean = buildEan13Modules(`0${digitsOnly(value)}`);
  return {
    type: 'UPC_A',
    codewords: ean.codewords.slice(1),
    bits: ean.bits
  };
}

function buildUpcEModules(value) {
  const digits = digitsOnly(value);
  const numberSystem = digits.length === 8 ? Number(digits[0]) : 0;
  const payload = digits.length === 8 ? digits.slice(1, 7) : digits.slice(0, 6);
  const checkDigit = digits.length === 8 ? Number(digits[7]) : Number(eanCheckDigit(expandUpcE(numberSystem, payload).slice(0, 11)));
  const parity = UPCE_PARITY[numberSystem]?.[checkDigit] || UPCE_PARITY[0][0];

  if (payload.length !== 6) return { type: 'UPC_E', codewords: [], bits: buildUnsupportedBarcodeBits() };

  const body = payload.split('').map((digit, index) => (parity[index] === 'G' ? EAN_G : EAN_L)[Number(digit)]).join('');
  return {
    type: 'UPC_E',
    codewords: [numberSystem, ...payload.split('').map(Number), checkDigit],
    bits: bitStringToArray(`101${body}010101`)
  };
}

function expandUpcE(numberSystem, payload) {
  const [a, b, c, d, e, f] = payload;
  if (['0', '1', '2'].includes(f)) return `${numberSystem}${a}${b}${f}0000${c}${d}${e}`;
  if (f === '3') return `${numberSystem}${a}${b}${c}00000${d}${e}`;
  if (f === '4') return `${numberSystem}${a}${b}${c}${d}00000${e}`;
  return `${numberSystem}${a}${b}${c}${d}${e}0000${f}`;
}

function buildCode39Modules(value) {
  const payload = String(value || '').toUpperCase().replace(/[^0-9A-Z ./$+%-]/g, '-');
  const codewords = ['*', ...payload.split(''), '*'];
  return {
    type: 'CODE39',
    codewords,
    bits: joinSymbolPatterns(codewords.map((char) => CODE39_PATTERNS[char] || CODE39_PATTERNS['-']), '0')
  };
}

function buildItfModules(value) {
  let digits = digitsOnly(value);
  if (digits.length % 2 === 1) digits = `0${digits}`;
  if (!digits) return { type: 'ITF', codewords: [], bits: buildUnsupportedBarcodeBits() };

  const bits = bitStringToArray('1010');
  const codewords = [];
  for (let index = 0; index < digits.length; index += 2) {
    const first = digits[index];
    const second = digits[index + 1];
    codewords.push(`${first}${second}`);
    const barPattern = ITF_PATTERNS[first];
    const spacePattern = ITF_PATTERNS[second];
    for (let element = 0; element < 5; element += 1) {
      pushModules(bits, 1, barPattern[element] === 'w' ? 3 : 1);
      pushModules(bits, 0, spacePattern[element] === 'w' ? 3 : 1);
    }
  }
  bits.push(...bitStringToArray('1101'));

  return {
    type: 'ITF',
    codewords,
    bits
  };
}

function buildCodabarModules(value) {
  let payload = String(value || '').toUpperCase().replace(/[^0-9ABCD:$/.+-]/g, '');
  if (!/^[ABCD]/.test(payload)) payload = `A${payload}`;
  if (!/[ABCD]$/.test(payload)) payload = `${payload}A`;
  const codewords = payload.split('');

  return {
    type: 'NW7',
    codewords,
    bits: joinSymbolPatterns(codewords.map((char) => CODABAR_PATTERNS[char] || CODABAR_PATTERNS['0']), '0')
  };
}

function buildCode93Modules(value) {
  const payload = String(value || '').toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '-');
  const dataCodewords = payload.split('');
  const checkC = code93Checksum(dataCodewords, 20);
  const checkK = code93Checksum([...dataCodewords, checkC], 15);
  const codewords = ['*', ...dataCodewords, checkC, checkK, '*'];

  return {
    type: 'CODE93',
    codewords,
    bits: [...joinSymbolPatterns(codewords.map((char) => CODE93_PATTERNS[char] || CODE93_PATTERNS['-']), ''), 1]
  };
}

function code93Checksum(codewords, maxWeight) {
  let weight = 1;
  let sum = 0;
  for (let index = codewords.length - 1; index >= 0; index -= 1) {
    sum += CODE93_CHARS.indexOf(codewords[index]) * weight;
    weight = weight === maxWeight ? 1 : weight + 1;
  }
  return CODE93_CHARS[sum % 47];
}

function buildEan13Modules(value) {
  const digits = withCheckDigit(digitsOnly(value), 13);
  if (digits.length !== 13) return { type: 'EAN13', codewords: [], bits: buildUnsupportedBarcodeBits() };

  const parity = EAN13_PARITY[Number(digits[0])];
  const left = digits.slice(1, 7).split('').map((digit, index) => (parity[index] === 'G' ? EAN_G : EAN_L)[Number(digit)]).join('');
  const right = digits.slice(7).split('').map((digit) => EAN_R[Number(digit)]).join('');

  return {
    type: 'EAN13',
    codewords: digits.split('').map(Number),
    bits: bitStringToArray(`101${left}01010${right}101`)
  };
}

function buildEan8Modules(value) {
  const digits = withCheckDigit(digitsOnly(value), 8);
  if (digits.length !== 8) return { type: 'EAN8', codewords: [], bits: buildUnsupportedBarcodeBits() };

  const left = digits.slice(0, 4).split('').map((digit) => EAN_L[Number(digit)]).join('');
  const right = digits.slice(4).split('').map((digit) => EAN_R[Number(digit)]).join('');

  return {
    type: 'EAN8',
    codewords: digits.split('').map(Number),
    bits: bitStringToArray(`101${left}01010${right}101`)
  };
}

function buildUnsupportedBarcodeBits() {
  return bitStringToArray('101000111011101000101110111010001010111011101000101');
}

function buildQrModel(block) {
  const size = clampInt(block.size, 1, 16);
  const level = String(block.level || 'M').toUpperCase();
  const qr = buildQrMatrix(String(block.value || ''), level);
  return {
    value: String(block.value || ''),
    align: block.align || 'center',
    version: qr.version,
    level: qr.level,
    moduleDots: size,
    sizeDots: qr.matrix.length * size,
    matrix: qr.matrix
  };
}

function buildQrMatrix(value, levelInput = 'M') {
  const level = QR_FORMAT_LEVEL_BITS[levelInput] === undefined ? 'M' : levelInput;
  const version = chooseQrVersion(value, level);
  const size = version * 4 + 17;
  const matrix = Array.from({ length: size }, () => Array.from({ length: size }, () => false));
  const reserved = Array.from({ length: size }, () => Array.from({ length: size }, () => false));

  placeFinder(matrix, reserved, 0, 0);
  placeFinder(matrix, reserved, size - 7, 0);
  placeFinder(matrix, reserved, 0, size - 7);
  placeAlignmentPatterns(matrix, reserved, version);
  reserveFormatAreas(reserved);

  for (let index = 8; index < size - 8; index += 1) {
    matrix[6][index] = index % 2 === 0;
    matrix[index][6] = index % 2 === 0;
    reserved[6][index] = true;
    reserved[index][6] = true;
  }
  const darkModuleY = 4 * version + 9;
  matrix[darkModuleY][8] = true;
  reserved[darkModuleY][8] = true;

  placeQrData(matrix, reserved, qrPayloadBits(value, level, version));
  const mask = chooseBestQrMask(matrix, reserved);
  applyQrMask(matrix, reserved, mask);
  placeFormatBits(matrix, level, mask);

  return {
    version,
    level,
    matrix: addQuietZone(matrix, 4)
  };
}

function placeFinder(matrix, reserved, originX, originY) {
  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      const xx = originX + x;
      const yy = originY + y;
      const filled = x === 0 || y === 0 || x === 6 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4);
      matrix[yy][xx] = filled;
      reserved[yy][xx] = true;
    }
  }

  for (let y = originY - 1; y <= originY + 7; y += 1) {
    for (let x = originX - 1; x <= originX + 7; x += 1) {
      if (matrix[y]?.[x] === undefined) continue;
      if (x >= originX && x <= originX + 6 && y >= originY && y <= originY + 6) continue;
      matrix[y][x] = false;
      reserved[y][x] = true;
    }
  }
}

function placeAlignmentPatterns(matrix, reserved, version) {
  const positions = QR_ALIGNMENT_PATTERNS[version] || [];
  for (const y of positions) {
    for (const x of positions) {
      if (reserved[y]?.[x]) continue;
      placeAlignmentPattern(matrix, reserved, x, y);
    }
  }
}

function placeAlignmentPattern(matrix, reserved, centerX, centerY) {
  for (let y = -2; y <= 2; y += 1) {
    for (let x = -2; x <= 2; x += 1) {
      const xx = centerX + x;
      const yy = centerY + y;
      const filled = Math.max(Math.abs(x), Math.abs(y)) !== 1;
      matrix[yy][xx] = filled;
      reserved[yy][xx] = true;
    }
  }
}

function reserveFormatAreas(reserved) {
  const size = reserved.length;
  for (let index = 0; index < 9; index += 1) {
    reserved[8][index] = true;
    reserved[index][8] = true;
  }
  for (let index = size - 8; index < size; index += 1) {
    reserved[8][index] = true;
    reserved[index][8] = true;
  }
}

function chooseQrVersion(value, level) {
  const bytes = new TextEncoder().encode(String(value || '')).length;
  for (const version of [1, 2, 3]) {
    if (bytes <= QR_CODEWORD_TABLE[version][level].data - 2) return version;
  }
  return 3;
}

function qrPayloadBits(value, level, version) {
  const bytes = Array.from(new TextEncoder().encode(String(value || '')));
  const { data: dataCodewords, ecc: eccCodewords } = QR_CODEWORD_TABLE[version][level];
  const bitBuffer = [];

  pushBits(bitBuffer, 0b0100, 4);
  pushBits(bitBuffer, bytes.length, 8);
  for (const byte of bytes) pushBits(bitBuffer, byte, 8);

  const maxDataBits = dataCodewords * 8;
  const terminator = Math.min(4, maxDataBits - bitBuffer.length);
  pushBits(bitBuffer, 0, Math.max(0, terminator));
  while (bitBuffer.length % 8 !== 0) bitBuffer.push(0);

  const payload = [];
  for (let index = 0; index < bitBuffer.length; index += 8) {
    payload.push(bitsToByte(bitBuffer.slice(index, index + 8)));
  }
  for (let pad = 0; payload.length < dataCodewords; pad += 1) {
    payload.push(pad % 2 === 0 ? 0xec : 0x11);
  }

  const codewords = [...payload, ...reedSolomonRemainder(payload, eccCodewords)];
  return codewords.flatMap((byte) => byteToBits(byte));
}

function placeQrData(matrix, reserved, bits) {
  const size = matrix.length;
  let bitIndex = 0;
  let upward = true;

  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right -= 1;
    for (let step = 0; step < size; step += 1) {
      const y = upward ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (reserved[y][x]) continue;
        matrix[y][x] = Boolean(bits[bitIndex]);
        bitIndex += 1;
      }
    }
    upward = !upward;
  }
}

function chooseBestQrMask(matrix, reserved) {
  let bestMask = 0;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = matrix.map((row) => row.slice());
    applyQrMask(candidate, reserved, mask);
    const penalty = qrPenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
    }
  }
  return bestMask;
}

function applyQrMask(matrix, reserved, mask) {
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix.length; x += 1) {
      if (reserved[y][x]) continue;
      if (qrMask(mask, x, y)) matrix[y][x] = !matrix[y][x];
    }
  }
}

function qrMask(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return false;
  }
}

function placeFormatBits(matrix, level, mask) {
  const size = matrix.length;
  const bits = formatBits(level, mask);
  const primary = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
  ];

  for (let index = 0; index < 15; index += 1) {
    const value = Boolean((bits >> index) & 1);
    matrix[primary[index][1]][primary[index][0]] = value;
    if (index < 8) {
      matrix[size - 1 - index][8] = value;
    } else {
      matrix[8][size - 15 + index] = value;
    }
  }
  matrix[8][size - 8] = true;
}

function formatBits(level, mask) {
  let data = (QR_FORMAT_LEVEL_BITS[level] << 3) | mask;
  let value = data << 10;
  const generator = 0b10100110111;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((value >> bit) & 1) value ^= generator << (bit - 10);
  }
  return (((data << 10) | (value & 0x3ff)) ^ 0b101010000010010) & 0x7fff;
}

function addQuietZone(matrix, quietZone) {
  const size = matrix.length + quietZone * 2;
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => matrix[y - quietZone]?.[x - quietZone] || false)
  );
}

function qrPenalty(matrix) {
  return qrRunPenalty(matrix) + qrRunPenalty(transpose(matrix)) + qrBlockPenalty(matrix) + qrRatioPenalty(matrix);
}

function qrRunPenalty(rows) {
  let penalty = 0;
  for (const row of rows) {
    let runValue = row[0];
    let runLength = 1;
    for (let index = 1; index <= row.length; index += 1) {
      if (row[index] === runValue) {
        runLength += 1;
      } else {
        if (runLength >= 5) penalty += 3 + runLength - 5;
        runValue = row[index];
        runLength = 1;
      }
    }
  }
  return penalty;
}

function qrBlockPenalty(matrix) {
  let penalty = 0;
  for (let y = 0; y < matrix.length - 1; y += 1) {
    for (let x = 0; x < matrix.length - 1; x += 1) {
      const value = matrix[y][x];
      if (matrix[y][x + 1] === value && matrix[y + 1][x] === value && matrix[y + 1][x + 1] === value) {
        penalty += 3;
      }
    }
  }
  return penalty;
}

function qrRatioPenalty(matrix) {
  const dark = matrix.flat().filter(Boolean).length;
  const percent = (dark * 100) / (matrix.length * matrix.length);
  return Math.floor(Math.abs(percent - 50) / 5) * 10;
}

function transpose(matrix) {
  return matrix[0].map((_, x) => matrix.map((row) => row[x]));
}

function renderBlockModel(block) {
  switch (block.type) {
    case 'text':
      return `<div class="thermal-block thermal-text-block" data-source-type="${escapeHtml(block.sourceType)}">${block.lines.map(renderThermalLine).join('')}</div>`;
    case 'barcode':
      return renderBarcode(block.barcode);
    case 'qr':
      return renderQr(block.qr);
    case 'spacer':
      return `<div class="thermal-spacer" ${editAttributes({
        field: 'lines',
        label: 'Spacer lines',
        inputType: 'number',
        min: 1,
        max: 12,
        step: 1
      })} style="--spacer-lines:${block.lines}"></div>`;
    default:
      return '';
  }
}

function renderThermalLine(line) {
  const classes = [
    'thermal-line',
    line.bold ? 'is-bold' : '',
    line.underline ? 'is-underlined' : ''
  ].filter(Boolean).join(' ');
  return `<div class="${classes}" data-align="${escapeHtml(line.align)}" ${editAttributes(line.editTarget)} style="--columns:${line.printableColumns};--width-multiplier:${line.widthMultiplier};--height-multiplier:${line.heightMultiplier}">${renderThermalLineRaster(line)}${renderEditZones(line)}</div>`;
}

function renderThermalLineRaster(line, className = 'thermal-line-raster') {
  const widthDots = line.printableColumns * FONT_A_CELL_WIDTH * line.widthMultiplier;
  const heightDots = FONT_A_LINE_HEIGHT * line.heightMultiplier;
  const contentDots = Math.min(line.text.length, line.printableColumns) * FONT_A_CELL_WIDTH * line.widthMultiplier;
  const startX = alignedStartX(line.align, widthDots, contentDots);
  const rects = [];

  for (let index = 0; index < Math.min(line.text.length, line.printableColumns); index += 1) {
    rects.push(...glyphRects(line.text[index], startX + index * FONT_A_CELL_WIDTH * line.widthMultiplier, line));
  }

  if (line.underline) {
    rects.push(`<rect class="thermal-underline" x="0" y="${22 * line.heightMultiplier}" width="${widthDots}" height="${line.heightMultiplier}"></rect>`);
  }

  return `<svg class="${className}" data-cell-dots="12x24" data-line-dots="30" viewBox="0 0 ${widthDots} ${heightDots}" style="--raster-width-dots:${widthDots};--raster-height-dots:${heightDots}" shape-rendering="crispEdges" role="img" aria-label="${escapeHtml(line.text)}">${rects.join('')}</svg>`;
}

function glyphRects(char, originX, line) {
  const rows = THERMAL_GLYPHS[char] || THERMAL_GLYPHS['?'];
  const rects = [];
  const pixelWidth = 2 * line.widthMultiplier;
  const pixelHeight = 3 * line.heightMultiplier;
  const xInset = line.widthMultiplier;
  const yInset = 2 * line.heightMultiplier;
  const boldExtra = line.bold ? line.widthMultiplier : 0;

  for (let y = 0; y < rows.length; y += 1) {
    for (let x = 0; x < rows[y].length; x += 1) {
      if (rows[y][x] !== '1') continue;
      rects.push(`<rect class="thermal-dot" x="${originX + xInset + x * pixelWidth}" y="${yInset + y * pixelHeight}" width="${pixelWidth + boldExtra}" height="${pixelHeight}"></rect>`);
    }
  }
  return rects;
}

function alignedStartX(align, widthDots, contentDots) {
  if (align === 'center') return Math.max(0, Math.floor((widthDots - contentDots) / 2));
  if (align === 'right') return Math.max(0, widthDots - contentDots);
  return 0;
}

function renderBarcode(barcode) {
  const hriAbove = barcode.hri === 'above' || barcode.hri === 'both';
  const hriBelow = barcode.hri === 'below' || barcode.hri === 'both';
  const hri = renderHri(barcode.value);
  return `
    <div class="thermal-barcode" data-align="${escapeHtml(barcode.align)}" data-barcode-type="${escapeHtml(barcode.type)}" ${editAttributes({
      field: 'value',
      label: 'Barcode value'
    })}>
      ${hriAbove ? hri : ''}
      ${renderBarcodeSvg(barcode)}
      ${hriBelow ? hri : ''}
    </div>
  `;
}

function renderHri(value) {
  const text = String(value || '');
  return `<div class="thermal-hri">${renderThermalLineRaster(lineModel(text, {
    printableColumns: Math.max(1, text.length)
  }), 'thermal-hri-raster')}</div>`;
}

function renderBarcodeSvg(barcode) {
  const moduleDots = barcode.widthDots;
  const quietDots = barcode.quietZoneModules * moduleDots;
  const bars = bitsToRuns(barcode.bits).map((run) => {
    const x = quietDots + run.start * moduleDots;
    return `<rect x="${x}" y="0" width="${run.length * moduleDots}" height="${barcode.heightDots}"></rect>`;
  }).join('');
  const widthDots = (barcode.bits.length + barcode.quietZoneModules * 2) * moduleDots;
  const codewords = barcode.codewords?.length ? ` data-codewords="${escapeHtml(barcode.codewords.join(' '))}"` : '';
  return `<svg class="thermal-barcode-svg" viewBox="0 0 ${widthDots} ${barcode.heightDots}" style="--barcode-width-dots:${widthDots};--barcode-height-dots:${barcode.heightDots}" shape-rendering="crispEdges" role="img" aria-label="${escapeHtml(barcode.type)} barcode"${codewords}>${bars}</svg>`;
}

function renderQr(qr) {
  const rects = qr.matrix.flatMap((row, y) =>
    row.map((filled, x) => (filled ? `<rect x="${x}" y="${y}" width="1" height="1"></rect>` : ''))
  ).join('');
  return `
    <div class="thermal-qr" data-align="${escapeHtml(qr.align)}" ${editAttributes({
      field: 'value',
      label: 'QR value',
      multiline: true
    })}>
      <svg class="thermal-qr-svg" viewBox="0 0 ${qr.matrix.length} ${qr.matrix.length}" style="--qr-size-dots:${qr.sizeDots}" shape-rendering="crispEdges" role="img" aria-label="QR preview">${rects}</svg>
    </div>
  `;
}

function renderEditZones(line) {
  return (line.editZones || []).map((zone) => {
    const left = (zone.leftColumns / line.printableColumns) * 100;
    const width = (zone.widthColumns / line.printableColumns) * 100;
    return `<span class="preview-edit-zone" ${editAttributes(zone)} style="--zone-left:${left}%;--zone-width:${width}%"></span>`;
  }).join('');
}

function editAttributes(target) {
  if (!target) return '';
  const attributes = [];
  if (target.kind) attributes.push(`data-preview-edit-kind="${escapeHtml(target.kind)}"`);
  if (target.field) attributes.push(`data-preview-edit-field="${escapeHtml(target.field)}"`);
  if (target.itemId) attributes.push(`data-preview-edit-item-id="${escapeHtml(target.itemId)}"`);
  if (target.label) attributes.push(`data-preview-edit-label="${escapeHtml(target.label)}"`);
  if (target.inputType) attributes.push(`data-preview-edit-input="${escapeHtml(target.inputType)}"`);
  if (target.multiline) attributes.push('data-preview-edit-multiline="true"');
  if (target.min !== undefined) attributes.push(`data-preview-edit-min="${escapeHtml(target.min)}"`);
  if (target.max !== undefined) attributes.push(`data-preview-edit-max="${escapeHtml(target.max)}"`);
  if (target.step !== undefined) attributes.push(`data-preview-edit-step="${escapeHtml(target.step)}"`);
  if (target.maxLength !== undefined) attributes.push(`data-preview-edit-maxlength="${escapeHtml(target.maxLength)}"`);
  if (target.options) attributes.push(`data-preview-edit-options="${escapeHtml(target.options.map((option) => `${option.value}:${option.label}`).join('|'))}"`);
  return attributes.join(' ');
}

function bitsToRuns(bits) {
  const runs = [];
  let start = null;
  for (let index = 0; index <= bits.length; index += 1) {
    if (bits[index] === 1 && start === null) {
      start = index;
    } else if (bits[index] !== 1 && start !== null) {
      runs.push({ start, length: index - start });
      start = null;
    }
  }
  return runs;
}

function joinSymbolPatterns(patterns, separator) {
  return bitStringToArray(patterns.filter(Boolean).join(separator));
}

function pushModules(bits, bit, count) {
  for (let index = 0; index < count; index += 1) {
    bits.push(bit);
  }
}

function normalizeCode128Payload(value) {
  const string = String(value || '');
  return string.startsWith('{B') ? string.slice(2) : string;
}

function clampCode128B(codeword) {
  if (codeword < 0 || codeword > 95) return 31;
  return codeword;
}

function patternToBits(pattern) {
  const bits = [];
  let bar = true;
  for (const width of pattern) {
    for (let index = 0; index < Number(width); index += 1) {
      bits.push(bar ? 1 : 0);
    }
    bar = !bar;
  }
  return bits;
}

function bitStringToArray(bits) {
  return Array.from(bits, (bit) => Number(bit));
}

function pushBits(bits, value, width) {
  for (let bit = width - 1; bit >= 0; bit -= 1) {
    bits.push((value >> bit) & 1);
  }
}

function byteToBits(byte) {
  return Array.from({ length: 8 }, (_, index) => (byte >> (7 - index)) & 1);
}

function bitsToByte(bits) {
  return bits.reduce((value, bit) => (value << 1) | bit, 0);
}

function reedSolomonRemainder(data, degree) {
  const generator = reedSolomonGenerator(degree);
  const result = [...data, ...Array.from({ length: degree }, () => 0)];
  for (let index = 0; index < data.length; index += 1) {
    const coefficient = result[index];
    if (coefficient === 0) continue;
    for (let offset = 0; offset < generator.length; offset += 1) {
      result[index + offset] ^= gfMultiply(generator[offset], coefficient);
    }
  }
  return result.slice(-degree);
}

function reedSolomonGenerator(degree) {
  let poly = [1];
  for (let index = 0; index < degree; index += 1) {
    poly = polynomialMultiply(poly, [1, gfPow(2, index)]);
  }
  return poly;
}

function polynomialMultiply(left, right) {
  const result = Array.from({ length: left.length + right.length - 1 }, () => 0);
  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      result[leftIndex + rightIndex] ^= gfMultiply(left[leftIndex], right[rightIndex]);
    }
  }
  return result;
}

function gfPow(value, exponent) {
  let result = 1;
  for (let index = 0; index < exponent; index += 1) {
    result = gfMultiply(result, value);
  }
  return result;
}

function gfMultiply(left, right) {
  let result = 0;
  let a = left;
  let b = right;
  while (b > 0) {
    if (b & 1) result ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11d;
    b >>= 1;
  }
  return result;
}

function withCheckDigit(digits, length) {
  if (digits.length === length) return digits;
  if (digits.length !== length - 1) return digits;
  return `${digits}${eanCheckDigit(digits)}`;
}

function eanCheckDigit(digits) {
  const sum = digits.split('').reverse().reduce((total, digit, index) => {
    const weight = index % 2 === 0 ? 3 : 1;
    return total + Number(digit) * weight;
  }, 0);
  return String((10 - (sum % 10)) % 10);
}

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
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

function clampInt(value, min, max) {
  const number = Number.isFinite(Number(value)) ? Math.round(Number(value)) : min;
  return Math.max(min, Math.min(max, number));
}

function formatQuantity(value) {
  const number = Number(value) || 0;
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
}

function formatMoney(value) {
  return (Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
