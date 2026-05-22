import {
  DUTCH_BTW_CATEGORIES,
  LINEAR_BARCODE_TYPES,
  cloneReceiptDocument,
  createBlock,
  createDefaultReceiptDocument,
  createReceiptItem,
  getDutchBtwCategory,
  validateReceiptDocument
} from './receipt-schema.js';
import { renderThermalPreviewHtml } from './thermal-preview.js';

const state = {
  receipt: createDefaultReceiptDocument(),
  selectedBlockId: 'store-name',
  previewEditor: null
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

let renderingPreviewEditor = false;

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
  if (event.target.closest('.preview-inline-editor')) return;
  const block = event.target.closest('[data-block-id]');
  if (!block) return;
  selectPreviewBlock(block.dataset.blockId);
});
elements.preview.addEventListener('dblclick', handlePreviewDoubleClick);
elements.preview.addEventListener('input', handlePreviewEditorInput);
elements.preview.addEventListener('keydown', handlePreviewEditorKeyDown);
elements.preview.addEventListener('focusout', handlePreviewEditorFocusOut);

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
  applyFieldValue(block, field.dataset.field, value, field.dataset.itemId);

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

function applyFieldValue(block, fieldName, value, itemId = null) {
  if (itemId) {
    const item = block.items?.find((entry) => entry.id === itemId);
    if (!item) return;
    item[fieldName] = ['label', 'taxCategory'].includes(fieldName) ? value : Number(value);
    return;
  }

  block[fieldName] = coerceBlockValue(fieldName, value);
}

function coerceBlockValue(fieldName, value) {
  if (['width', 'height', 'lines', 'size'].includes(fieldName)) return Number(value);
  if (fieldName === 'taxRate') return Number(value) / 100;
  if (fieldName === 'character') return String(value).slice(0, 1);
  return value;
}

function handlePreviewDoubleClick(event) {
  const editTarget = event.target.closest('[data-preview-edit-field], [data-preview-edit-kind]');
  if (!editTarget || editTarget.closest('.preview-inline-editor')) return;

  const blockElement = editTarget.closest('[data-block-id]');
  if (!blockElement) return;

  const block = state.receipt.blocks.find((entry) => entry.id === blockElement.dataset.blockId);
  if (!block) return;

  const editor = previewEditorFromTarget(block, editTarget);
  if (!editor) return;

  event.preventDefault();
  state.selectedBlockId = block.id;
  state.previewEditor = editor;
  renderBlockList();
  renderInspector();
  renderPreview({ selectAll: true });
}

function handlePreviewEditorInput(event) {
  const field = event.target.closest('[data-preview-editor-field]');
  if (!field || !state.previewEditor) return;

  const selection = selectionFromField(field);
  state.previewEditor.value = readFieldValue(field);
  applyPreviewEditorValue(state.previewEditor.value);
  renderPreview({ selection });
  renderBlockList();
  renderInspector();
}

function handlePreviewEditorKeyDown(event) {
  const field = event.target.closest('[data-preview-editor-field]');
  if (!field || !state.previewEditor) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    applyPreviewEditorValue(state.previewEditor.originalValue);
    finishPreviewEdit();
    return;
  }

  const commandEnter = event.key === 'Enter' && (event.metaKey || event.ctrlKey);
  const singleLineEnter = event.key === 'Enter' && !state.previewEditor.multiline;
  if (commandEnter || singleLineEnter) {
    event.preventDefault();
    finishPreviewEdit();
  }
}

function handlePreviewEditorFocusOut(event) {
  if (renderingPreviewEditor || !event.target.closest('[data-preview-editor-field]')) return;
  window.setTimeout(() => {
    if (elements.preview.querySelector('.preview-inline-editor:focus-within')) return;
    finishPreviewEdit();
  }, 0);
}

function previewEditorFromTarget(block, target) {
  const field = target.dataset.previewEditField;
  if (!field) return null;

  const value = previewEditValue(block, field, target.dataset.previewEditItemId);
  const rect = previewEditorRect(target);

  return {
    blockId: block.id,
    field,
    itemId: target.dataset.previewEditItemId || null,
    label: target.dataset.previewEditLabel || 'Edit value',
    inputType: target.dataset.previewEditInput || 'text',
    multiline: target.dataset.previewEditMultiline === 'true',
    min: target.dataset.previewEditMin || '',
    max: target.dataset.previewEditMax || '',
    step: target.dataset.previewEditStep || '',
    maxLength: target.dataset.previewEditMaxlength || '',
    options: parsePreviewEditOptions(target.dataset.previewEditOptions || ''),
    originalValue: String(value ?? ''),
    value: String(value ?? ''),
    ...rect
  };
}

function previewEditorRect(target) {
  const paperRect = elements.preview.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const scale = Number(elements.previewScale.value) || 1;
  const left = Math.max(0, (targetRect.left - paperRect.left) / scale);
  const top = Math.max(0, (targetRect.top - paperRect.top) / scale);
  const paperWidth = paperRect.width / scale;
  const width = Math.min(Math.max(targetRect.width / scale, 72), Math.max(72, paperWidth - left));
  const height = Math.max(targetRect.height / scale, 24);

  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(width),
    height: Math.round(height)
  };
}

function previewEditValue(block, fieldName, itemId = null) {
  if (itemId) {
    const item = block.items?.find((entry) => entry.id === itemId);
    if (fieldName === 'taxCategory') return getDutchBtwCategory(item?.taxCategory, block.taxRate).value;
    return item?.[fieldName] ?? '';
  }
  if (fieldName === 'taxRate') return (Number(block.taxRate) || 0) * 100;
  return block[fieldName] ?? '';
}

function applyPreviewEditorValue(value) {
  const editor = state.previewEditor;
  if (!editor) return;

  const block = state.receipt.blocks.find((entry) => entry.id === editor.blockId);
  if (!block) return;

  applyFieldValue(block, editor.field, value, editor.itemId);
}

function selectionFromField(field) {
  if (typeof field.selectionStart !== 'number') return null;
  return {
    start: field.selectionStart,
    end: field.selectionEnd
  };
}

function finishPreviewEdit() {
  state.previewEditor = null;
  renderPreview();
  renderBlockList();
  renderInspector();
}

function selectPreviewBlock(blockId) {
  state.selectedBlockId = blockId;
  renderBlockList();
  renderInspector();
  updatePreviewSelection();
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

function renderPreview(options = {}) {
  renderPreviewWithOptions(options);
}

function renderPreviewWithOptions(options = {}) {
  renderingPreviewEditor = true;
  elements.preview.innerHTML = `${renderThermalPreviewHtml(state.receipt, state.selectedBlockId)}${renderPreviewInlineEditor()}`;
  renderingPreviewEditor = false;
  focusPreviewEditor(options);
}

function updatePreviewSelection() {
  elements.preview.querySelectorAll('.preview-block').forEach((block) => {
    block.classList.toggle('is-selected', block.dataset.blockId === state.selectedBlockId);
  });
}

function renderPreviewInlineEditor() {
  const editor = state.previewEditor;
  if (!editor) return '';

  const width = Math.max(editor.width, editor.multiline ? 168 : 84);
  const height = Math.max(editor.height, editor.multiline ? 42 : 24);
  const style = `left:${editor.left}px;top:${editor.top}px;width:${width}px;min-height:${height}px`;
  const attributes = previewEditorAttributes(editor);

  if (editor.multiline) {
    const textareaAttributes = previewEditorAttributes(editor, { includeType: false });
    return `
      <label class="preview-inline-editor" style="${style}">
        <textarea ${textareaAttributes}>${escapeHtml(editor.value)}</textarea>
      </label>
    `;
  }

  if (editor.inputType === 'select') {
    const selectAttributes = previewEditorAttributes(editor, { includeType: false });
    return `
      <label class="preview-inline-editor" style="${style}">
        <select ${selectAttributes}>
          ${editor.options.map((option) => `<option value="${escapeHtml(option.value)}" ${option.value === editor.value ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
        </select>
      </label>
    `;
  }

  return `
    <label class="preview-inline-editor" style="${style}">
      <input ${attributes} value="${escapeHtml(editor.value)}">
    </label>
  `;
}

function parsePreviewEditOptions(value) {
  return String(value || '').split('|').filter(Boolean).map((entry) => {
    const [optionValue, ...labelParts] = entry.split(':');
    return {
      value: optionValue,
      label: labelParts.join(':') || optionValue
    };
  });
}

function previewEditorAttributes(editor, options = {}) {
  const attributes = [
    `data-preview-editor-field="${escapeHtml(editor.field)}"`,
    `aria-label="${escapeHtml(editor.label)}"`,
    'autocomplete="off"',
    'spellcheck="false"'
  ];
  if (options.includeType !== false) attributes.splice(2, 0, `type="${escapeHtml(editor.inputType)}"`);
  if (editor.itemId) attributes.push(`data-preview-editor-item-id="${escapeHtml(editor.itemId)}"`);
  if (editor.min) attributes.push(`min="${escapeHtml(editor.min)}"`);
  if (editor.max) attributes.push(`max="${escapeHtml(editor.max)}"`);
  if (editor.step) attributes.push(`step="${escapeHtml(editor.step)}"`);
  if (editor.maxLength) attributes.push(`maxlength="${escapeHtml(editor.maxLength)}"`);
  return attributes.join(' ');
}

function focusPreviewEditor(options = {}) {
  if (!state.previewEditor) return;
  const field = elements.preview.querySelector('[data-preview-editor-field]');
  if (!field) return;

  field.focus({ preventScroll: true });
  if (options.selectAll && typeof field.select === 'function') {
    field.select();
  } else if (options.selection && typeof field.setSelectionRange === 'function') {
    field.setSelectionRange(options.selection.start, options.selection.end);
  }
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
          ${block.items.map((item) => itemMarkup(item, block.taxRate)).join('')}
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

function itemMarkup(item, fallbackTaxRate = 0.21) {
  return `
    <div class="item-line">
      <input data-item-id="${escapeHtml(item.id)}" data-field="label" value="${escapeHtml(item.label)}" aria-label="Item label">
      ${itemTaxField(item, fallbackTaxRate)}
      <input data-item-id="${escapeHtml(item.id)}" data-field="quantity" type="number" min="0.01" step="0.01" value="${Number(item.quantity)}" aria-label="Quantity">
      <input data-item-id="${escapeHtml(item.id)}" data-field="unitPrice" type="number" min="0" step="0.01" value="${Number(item.unitPrice)}" aria-label="Unit price">
      <button type="button" data-delete-item="${escapeHtml(item.id)}" aria-label="Delete item">x</button>
    </div>
  `;
}

function itemTaxField(item, fallbackTaxRate) {
  const current = getDutchBtwCategory(item.taxCategory, fallbackTaxRate).value;
  return `
    <select data-item-id="${escapeHtml(item.id)}" data-field="taxCategory" aria-label="BTW category">
      ${DUTCH_BTW_CATEGORIES.map((category) => `<option value="${escapeHtml(category.value)}" ${category.value === current ? 'selected' : ''}>${escapeHtml(category.shortLabel)}</option>`).join('')}
    </select>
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
