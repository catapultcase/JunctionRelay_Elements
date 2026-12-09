import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = join(root, 'plugins');
const pluginNames = readdirSync(pluginsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

function readManifest(pluginName) {
  return JSON.parse(readFileSync(join(pluginsDir, pluginName, 'package.json'), 'utf8'));
}

function findLocalEntry(zip, entryName) {
  let offset = 0;

  while (offset + 30 <= zip.length && zip.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = zip.toString('utf8', nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;

    if (name === entryName) {
      return inflateRawSync(zip.subarray(dataStart, dataStart + compressedSize));
    }

    offset = dataStart + compressedSize;
  }

  return undefined;
}

test('plugin manifests follow the SensorTag naming rule', () => {
  for (const pluginName of pluginNames) {
    const manifest = readManifest(pluginName);
    const fields = [
      ['description', manifest.description],
      ['junctionrelay.description', manifest.junctionrelay.description],
      ['junctionrelay.displayName', manifest.junctionrelay.displayName],
    ];

    for (const [field, value] of fields) {
      if (typeof value === 'string') {
        assert.ok(!/sensor\s+tag/i.test(value), `${pluginName} ${field} must use "SensorTag"`);
      }
    }
  }
});

test('committed zip carries the current manifest', () => {
  for (const pluginName of pluginNames) {
    const elementName = readManifest(pluginName).junctionrelay.elementName;
    const zip = readFileSync(join(pluginsDir, pluginName, `${elementName}.zip`));
    const manifestBytes = readFileSync(join(pluginsDir, pluginName, 'package.json'));
    const embedded = findLocalEntry(zip, `${elementName}/package.json`);

    assert.ok(embedded, `${pluginName} zip must contain ${elementName}/package.json`);
    assert.deepEqual(embedded, manifestBytes, `${pluginName} zip must embed the current package.json`);
  }
});
