import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fontSource = join(root, 'plugins', 'junctionrelay.ascii-art', 'src', 'font.ts');
const bundleDir = mkdtempSync(join(tmpdir(), 'junctionrelay-font-'));
const bundleFile = join(bundleDir, 'font.mjs');

buildSync({
  entryPoints: [fontSource],
  bundle: true,
  format: 'esm',
  outfile: bundleFile,
});

const { GLYPHS, renderAsciiArt } = await import(pathToFileURL(bundleFile).href);

test.after(() => {
  rmSync(bundleDir, { recursive: true, force: true });
});

test('every glyph has 5 rows of equal width', () => {
  for (const [character, rows] of Object.entries(GLYPHS)) {
    assert.equal(rows.length, 5, `glyph "${character}" must have 5 rows`);
    assert.equal(new Set(rows.map((row) => row.length)).size, 1, `glyph "${character}" rows must all be the same width`);
  }
});

test('rendered rows stay aligned after a comma', () => {
  for (const rows of [renderAsciiArt('1,234'), renderAsciiArt('3,5', '█')]) {
    assert.equal(rows.length, 5);
    assert.equal(new Set(rows.map((row) => row.length)).size, 1);
  }
});
