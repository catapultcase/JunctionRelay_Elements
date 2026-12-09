import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = join(root, 'plugins');
const pluginNames = readdirSync(pluginsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

function readManifest(pluginName) {
  return JSON.parse(readFileSync(join(pluginsDir, pluginName, 'package.json'), 'utf8'));
}

test('every plugin pack script stays inside its folder', () => {
  for (const pluginName of pluginNames) {
    const manifest = readManifest(pluginName);

    assert.equal(manifest.scripts.pack, 'node pack.mjs', `${pluginName} pack script must use the local copy`);
    for (const [name, value] of Object.entries(manifest.scripts)) {
      assert.ok(!value.includes('..'), `${pluginName} script "${name}" must not escape the plugin folder`);
    }
    assert.ok(existsSync(join(pluginsDir, pluginName, 'pack.mjs')), `${pluginName} must ship pack.mjs`);
  }
});

test('a copied plugin packs outside the monorepo', () => {
  for (const pluginName of pluginNames) {
    const sourceDir = join(pluginsDir, pluginName);
    const manifest = readManifest(pluginName);
    const elementName = manifest.junctionrelay.elementName;
    const copyDir = mkdtempSync(join(tmpdir(), 'junctionrelay-pack-'));

    try {
      writeFileSync(join(copyDir, 'package.json'), readFileSync(join(sourceDir, 'package.json')));
      writeFileSync(join(copyDir, 'pack.mjs'), readFileSync(join(sourceDir, 'pack.mjs')));
      mkdirSync(join(copyDir, 'dist'));
      writeFileSync(join(copyDir, 'dist', 'index.js'), 'export default 1;\n');

      execFileSync(process.execPath, [join(copyDir, 'pack.mjs')], { cwd: copyDir, stdio: 'pipe' });

      const zip = readFileSync(join(copyDir, `${elementName}.zip`));
      assert.ok(zip.includes(Buffer.from(`${elementName}/package.json`)), `${pluginName} zip must contain its manifest`);
      assert.ok(zip.includes(Buffer.from(`${elementName}/dist/index.js`)), `${pluginName} zip must contain its bundle`);
    } finally {
      rmSync(copyDir, { recursive: true, force: true });
    }
  }
});

test('pack.mjs copies are identical', () => {
  const hashes = pluginNames.map((pluginName) =>
    createHash('sha256').update(readFileSync(join(pluginsDir, pluginName, 'pack.mjs'))).digest('hex'),
  );

  assert.equal(new Set(hashes).size, 1, 'every plugin must ship the same pack.mjs');
});
