import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

describe('electron ui shell', () => {
  it('contains an 80mm receipt preview and one-click printer action', async () => {
    const [html, css, renderer] = await Promise.all([
      readFile(new URL('../src/index.html', import.meta.url), 'utf8'),
      readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer.js', import.meta.url), 'utf8')
    ]);

    assert.match(html, /id="receipt-preview"/);
    assert.match(html, /id="preview-scale" type="range" min="75" max="135" value="100" step="5"/);
    assert.match(html, /id="print-button"/);
    assert.match(html, /id="printer-host"/);
    assert.match(css, /--receipt-width:\s*80mm/);
    assert.match(css, /\.receipt-paper/);
    assert.match(renderer, /function previewScaleFactor\(\)/);
    assert.match(renderer, /Number\(elements\.previewScale\.value\) \/ 100/);
    assert.match(renderer, /data-move-block/);
  });

  it('exposes a daily briefing tab backed by the Electron bridge', async () => {
    const [html, css, main, preload, renderer] = await Promise.all([
      readFile(new URL('../src/index.html', import.meta.url), 'utf8'),
      readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
      readFile(new URL('../src/main.cjs', import.meta.url), 'utf8'),
      readFile(new URL('../src/preload.cjs', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer.js', import.meta.url), 'utf8')
    ]);

    assert.match(html, /data-tab="designer"/);
    assert.match(html, /data-tab="daily-briefing"/);
    assert.match(html, /id="daily-briefing-panel"/);
    assert.match(html, /id="briefing-location"/);
    assert.match(html, /id="briefing-refresh"/);
    assert.match(html, /id="briefing-print"/);
    assert.match(html, /id="briefing-print-status"/);
    assert.match(html, /id="briefing-headlines"/);
    assert.match(html, /id="briefing-weather"/);
    assert.match(main, /ipcMain\.handle\('briefing:get'/);
    assert.match(main, /ipcMain\.handle\('briefing:print'/);
    assert.match(preload, /getDailyBriefing\(options\)/);
    assert.match(preload, /ipcRenderer\.invoke\('briefing:get', options\)/);
    assert.match(preload, /printDailyBriefing\(options\)/);
    assert.match(preload, /ipcRenderer\.invoke\('briefing:print', options\)/);
    assert.match(renderer, /window\.receiptStudio\?\.getDailyBriefing/);
    assert.match(renderer, /window\.receiptStudio\?\.printDailyBriefing/);
    assert.match(renderer, /new URL\('\/api\/daily-briefing'/);
    assert.match(renderer, /new URL\('\/api\/print-daily-briefing'/);
    assert.match(renderer, /locationQuery: elements\.briefingLocation\.value/);
    assert.match(renderer, /searchParams\.set\('location'/);
    assert.match(renderer, /elements\.briefingPrint\.addEventListener\('click'/);
    assert.match(renderer, /function handlePrintBriefing/);
    assert.match(renderer, /function switchTab/);
    assert.match(renderer, /function renderDailyBriefing/);
    assert.match(css, /max-height:\s*min\(560px, 62vh\)/);
    assert.match(css, /overflow-y:\s*auto/);
  });

  it('wires preview double-clicks to an inline editor on the receipt canvas', async () => {
    const [css, renderer] = await Promise.all([
      readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer.js', import.meta.url), 'utf8')
    ]);

    assert.match(renderer, /elements\.preview\.addEventListener\('dblclick', handlePreviewDoubleClick\)/);
    assert.match(renderer, /function handlePreviewDoubleClick/);
    assert.match(renderer, /function renderPreviewInlineEditor/);
    assert.match(renderer, /data-preview-editor-field/);
    assert.match(renderer, /handlePreviewEditorInput/);
    assert.match(css, /\.preview-inline-editor/);
  });

  it('exposes Dutch BTW category controls for each item row', async () => {
    const renderer = await readFile(new URL('../src/renderer.js', import.meta.url), 'utf8');

    assert.match(renderer, /DUTCH_BTW_CATEGORIES/);
    assert.match(renderer, /data-field="taxCategory"/);
  });
});
