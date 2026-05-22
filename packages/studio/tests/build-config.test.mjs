import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

async function readJson(url) {
  return JSON.parse(await readFile(url, 'utf8'));
}

describe('macOS build configuration', () => {
  it('exposes root and studio scripts for building a macOS app package', async () => {
    const [rootPackage, studioPackage] = await Promise.all([
      readJson(new URL('../../../package.json', import.meta.url)),
      readJson(new URL('../package.json', import.meta.url))
    ]);

    assert.equal(rootPackage.scripts['studio:mcp'], 'npm run mcp-server --prefix packages/studio');
    assert.equal(rootPackage.scripts['studio:build:mac'], 'npm run build:mac --prefix packages/studio');
    assert.equal(studioPackage.scripts['mcp-server'], 'node src/mcp-server.js');
    assert.equal(studioPackage.scripts['build:mac'], 'electron-builder --mac dmg zip');
    assert.equal(studioPackage.devDependencies['electron-builder'], '^26.0.12');
  });

  it('configures Electron Builder for unsigned macOS dmg and zip artifacts', async () => {
    const studioPackage = await readJson(new URL('../package.json', import.meta.url));

    assert.equal(studioPackage.build.appId, 'com.blacksphere.receiptstudio');
    assert.equal(studioPackage.build.productName, 'Receipt Studio');
    assert.equal(studioPackage.build.artifactName, '${productName}-${version}-${os}-${arch}.${ext}');
    assert.deepEqual(studioPackage.build.mac.target, ['dmg', 'zip']);
    assert.equal(studioPackage.build.mac.identity, null);
    assert.equal(studioPackage.build.zip, undefined);
  });
});
