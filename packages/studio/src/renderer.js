import {
  LINEAR_BARCODE_TYPES,
  cloneReceiptDocument,
  createBlock,
  createDefaultReceiptDocument,
  createReceiptItem,
  validateReceiptDocument
} from './receipt-schema.js';
import { renderThermalPreviewHtml } from './thermal-preview.js';

const state = {
  receipt: createDefaultReceiptDocument(),
  selectedBlockId: 'store-name'
};

const elements = {
  preview: document.getElementById('receipt-preview'),
  blockList: document.getElementById('block-list'),
  inspector: document.getElementById('inspector-form'),
  selectedType: document.getElementById('selected-type'),
  printerHost: document.getElementById('printer-host'),
  printerPort: document.getElementById('printer-port'),
  printButton: document.getElementById('print-button'),
  printStatus: document.getElementById('print-status'),
  deleteBlock: document.getElementById('delete-block'),
  previewScale: document.getElementById('preview-scale')
};

document.querySelectorAll('[data-add-block]').forEach((button) => {
  button.addEventListener('click', () => {
    const block = createBlock(button.dataset.addBlock);
    state.receipt.blocks.push(block);
    state.selectedBlockId = block.id;
    render();
  });
});

elements.blockList.addEventListener('click', (event) => {
  const moveButton = event.target.closest('[data-move-block]');
  if (moveButton) {
    moveBlock(moveButton.dataset.blockId, Number(moveButton.dataset.moveBlock));
    return;
  }

  const button = event.target.closest('[data-block-id]');
  if (!button) return;
  state.selectedBlockId = button.dataset.blockId;
  render();
});

elements.preview.addEventListener('click', (event) => {
  const block = event.target.closest('[data-block-id]');
  if (!block) return;
  state.selectedBlockId = block.dataset.blockId;
  render();
});

elements.deleteBlock.addEventListener('click', () => {
  if (state.receipt.blocks.length <= 1) return;
  const index = state.receipt.blocks.findIndex((block) => block.id === state.selectedBlockId);
  if (index === -1) return;
  state.receipt.blocks.splice(index, 1);
  state.selectedBlockId = state.receipt.blocks[Math.max(0, index - 1)]?.id || state.receipt.blocks[0]?.id;
  render();
});

elements.printerHost.addEventListener('input', syncPrinterInputs);
elements.printerPort.addEventListener('input', syncPrinterInputs);
elements.previewScale.addEventListener('input', () => {
  elements.preview.style.setProperty('--preview-scale', elements.previewScale.value);
});

elements.inspector.addEventListener('input', handleInspectorInput);
elements.inspector.addEventListener('change', handleInspectorInput);
elements.inspector.addEventListener('click', handleInspectorClick);
elements.printButton.addEventListener('click', handlePrint);

function syncPrinterInputs() {
  state.receipt.printer.host = elements.printerHost.value.trim();
  state.receipt.printer.port = Number(elements.printerPort.value) || 9100;
}

async function handlePrint() {
  syncPrinterInputs();
  const validation = validateReceiptDocument(state.receipt);
  if (!validation.valid) {
    setPrintStatus(validation.errors[0], 'error');
    return;
  }

  if (!window.receiptStudio?.print) {
    setPrintStatus('Electron print bridge is not available.', 'error');
    return;
  }

  elements.printButton.disabled = true;
  setPrintStatus('Printing...', '');
  try {
    const result = await window.receiptStudio.print(cloneReceiptDocument(state.receipt));
    setPrintStatus(`Sent ${result.bytesWritten} bytes to ${result.target.host}:${result.target.port}`, 'ok');
  } catch (error) {
    setPrintStatus(error.message || String(error), 'error');
  } finally {
    elements.printButton.disabled = false;
  }
}

function setPrintStatus(message, tone) {
  elements.printStatus.textContent = message;
  elements.printStatus.classList.toggle('is-error', tone === 'error');
  elements.printStatus.classList.toggle('is-ok', tone === 'ok');
}

function handleInspectorInput(event) {
  const field = event.target.closest('[data-field]');
  if (!field) return;
  const block = getSelectedBlock();
  if (!block) return;

  const value = readFieldValue(field);
  const fieldName = field.dataset.field;

  if (field.dataset.itemId) {
    const item = block.items.find((entry) => entry.id === field.dataset.itemId);
    if (!item) return;
    item[fieldName] = fieldName === 'label' ? value : Number(value);
  } else {
    block[fieldName] = coerceBlockValue(fieldName, value);
  }

  renderPreview();
  renderBlockList();
}

function handleInspectorClick(event) {
  const addItem = event.target.closest('[data-add-item]');
  if (addItem) {
    const block = getSelectedBlock();
    if (block?.type === 'itemization') {
      block.items.push(createReceiptItem());
      render();
    }
    return;
  }

  const deleteItem = event.target.closest('[data-delete-item]');
  if (deleteItem) {
    const block = getSelectedBlock();
    if (block?.type === 'itemization' && block.items.length > 1) {
      block.items = block.items.filter((item) => item.id !== deleteItem.dataset.deleteItem);
      render();
    }
  }
}

function readFieldValue(field) {
  if (field.type === 'checkbox') return field.checked;
  return field.value;
}

function coerceBlockValue(fieldName, value) {
  if (['width', 'height', 'lines', 'size'].includes(fieldName)) return Number(value);
  if (fieldName === 'taxRate') return Number(value) / 100;
  return value;
}

function getSelectedBlock() {
  return state.receipt.blocks.find((block) => block.id === state.selectedBlockId) || state.receipt.blocks[0];
}

function moveBlock(blockId, direction) {
  const index = state.receipt.blocks.findIndex((block) => block.id === blockId);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= state.receipt.blocks.length) return;

  const [block] = state.receipt.blocks.splice(index, 1);
  state.receipt.blocks.splice(nextIndex, 0, block);
  state.selectedBlockId = blockId;
  render();
}

function render() {
  elements.printerHost.value = state.receipt.printer.host;
  elements.printerPort.value = state.receipt.printer.port;
  renderBlockList();
  renderPreview();
  renderInspector();
}

function renderBlockList() {
  elements.blockList.innerHTML = state.receipt.blocks.map((block, index) => `
    <li class="block-list-item">
      <button type="button" data-block-id="${escapeHtml(block.id)}" class="block-button ${block.id === state.selectedBlockId ? 'is-selected' : ''}">
        <span>${escapeHtml(blockLabel(block))}</span>
        <span class="block-kind">${index + 1}</span>
      </button>
      <span class="block-actions">
        <button type="button" data-block-id="${escapeHtml(block.id)}" data-move-block="-1" aria-label="Move block up" ${index === 0 ? 'disabled' : ''}>^</button>
        <button type="button" data-block-id="${escapeHtml(block.id)}" data-move-block="1" aria-label="Move block down" ${index === state.receipt.blocks.length - 1 ? 'disabled' : ''}>v</button>
      </span>
    </li>
  `).join('');
}

function renderPreview() {
  elements.preview.innerHTML = renderThermalPreviewHtml(state.receipt, state.selectedBlockId);
}

function renderInspector() {
  const block = getSelectedBlock();
  if (!block) return;

  elements.selectedType.textContent = block.type;
  elements.inspector.innerHTML = inspectorMarkup(block);
}

function inspectorMarkup(block) {
  switch (block.type) {
    case 'text':
      return `
        <label><span>Text</span><textarea data-field="text">${escapeHtml(block.text || '')}</textarea></label>
        <label><span>Align</span>${selectField('align', ['left', 'center', 'right'], block.align)}</label>
        <div class="field-row">
          <label><span>Width</span><input data-field="width" type="number" min="1" max="4" value="${Number(block.width || 1)}"></label>
          <label><span>Height</span><input data-field="height" type="number" min="1" max="4" value="${Number(block.height || 1)}"></label>
        </div>
        <label class="check-row"><input data-field="bold" type="checkbox" ${block.bold ? 'checked' : ''}> Bold</label>
        <label class="check-row"><input data-field="underline" type="checkbox" ${block.underline ? 'checked' : ''}> Underline</label>
      `;
    case 'itemization':
      return `
        <div class="field-row">
          <label><span>Tax %</span><input data-field="taxRate" type="number" min="0" max="99" step="0.1" value="${Number(block.taxRate || 0) * 100}"></label>
          <label class="check-row"><input data-field="showTax" type="checkbox" ${block.showTax === false ? '' : 'checked'}> Show tax</label>
        </div>
        <div class="item-editor">
          ${block.items.map((item) => itemMarkup(item)).join('')}
          <button type="button" class="secondary-command" data-add-item="true">Add item</button>
        </div>
      `;
    case 'divider':
      return `<label><span>Character</span><input data-field="character" maxlength="1" value="${escapeHtml(block.character || '-')}"></label>`;
    case 'barcode':
      return `
        <label><span>Type</span>${selectField('barcodeType', LINEAR_BARCODE_TYPES.map((type) => type.value), block.barcodeType, LINEAR_BARCODE_TYPES)}</label>
        <label><span>Value</span><input data-field="value" value="${escapeHtml(block.value || '')}"></label>
        <div class="field-row">
          <label><span>Width</span><input data-field="width" type="number" min="1" max="6" value="${Number(block.width || 3)}"></label>
          <label><span>Height</span><input data-field="height" type="number" min="24" max="180" value="${Number(block.height || 80)}"></label>
        </div>
        <label><span>Text</span>${selectField('hri', ['none', 'above', 'below', 'both'], block.hri || 'below')}</label>
      `;
    case 'qr':
      return `
        <label><span>Value</span><textarea data-field="value">${escapeHtml(block.value || '')}</textarea></label>
        <div class="field-row">
          <label><span>Size</span><input data-field="size" type="number" min="1" max="16" value="${Number(block.size || 6)}"></label>
          <label><span>Level</span>${selectField('level', ['L', 'M', 'Q', 'H'], block.level || 'M')}</label>
        </div>
      `;
    case 'spacer':
      return `<label><span>Lines</span><input data-field="lines" type="number" min="1" max="12" value="${Number(block.lines || 1)}"></label>`;
    default:
      return '';
  }
}

function itemMarkup(item) {
  return `
    <div class="item-line">
      <input data-item-id="${escapeHtml(item.id)}" data-field="label" value="${escapeHtml(item.label)}" aria-label="Item label">
      <input data-item-id="${escapeHtml(item.id)}" data-field="quantity" type="number" min="0.01" step="0.01" value="${Number(item.quantity)}" aria-label="Quantity">
      <input data-item-id="${escapeHtml(item.id)}" data-field="unitPrice" type="number" min="0" step="0.01" value="${Number(item.unitPrice)}" aria-label="Unit price">
      <button type="button" data-delete-item="${escapeHtml(item.id)}" aria-label="Delete item">x</button>
    </div>
  `;
}

function selectField(field, values, current, labels = null) {
  return `
    <select data-field="${field}">
      ${values.map((value) => {
        const label = labels?.find((entry) => entry.value === value)?.label || value;
        return `<option value="${escapeHtml(value)}" ${value === current ? 'selected' : ''}>${escapeHtml(label)}</option>`;
      }).join('')}
    </select>
  `;
}

function blockLabel(block) {
  if (block.type === 'text') return block.text?.split('\n')[0] || 'Text';
  if (block.type === 'itemization') return `${block.items.length} items`;
  if (block.type === 'barcode') return `${block.barcodeType} ${block.value}`;
  if (block.type === 'qr') return 'QR code';
  if (block.type === 'divider') return 'Divider';
  if (block.type === 'spacer') return `${block.lines} line space`;
  return block.type;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

render();
