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
    assert.match(html, /id="print-button"/);
    assert.match(html, /id="printer-host"/);
    assert.match(css, /--receipt-width:\s*80mm/);
    assert.match(css, /\.receipt-paper/);
    assert.match(renderer, /data-move-block/);
  });
});
