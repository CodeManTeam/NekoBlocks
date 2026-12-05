'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { restorePreviewAssets } = require('./preview-assets');

test('restores missing image and sound references without mutating the project', () => {
  const original = { theatre: { styles: { a: { id: 'a', name: 'costume', url: 'data:image/png;base64,abc', cdn_url: 'https://example.com/a' } } }, audio: { b: { id: 'b', name: 'sound', url: 'data:audio/wav;base64,abc' } } };
  const snapshot = { theatre: { styles: { a: { id: 'a', name: 'costume', url: '', cdn_url: '' } } }, audio: { b: { id: 'b', name: 'sound', url: '' } } };
  const restored = restorePreviewAssets(snapshot, original);
  assert.equal(restored.theatre.styles.a.url, original.theatre.styles.a.url);
  assert.equal(restored.audio.b.url, original.audio.b.url);
  assert.equal(snapshot.theatre.styles.a.url, '');
});

test('does not restore a deleted, renamed, or replaced asset', () => {
  const original = { theatre: { styles: { a: { id: 'a', name: 'old', url: 'original' }, b: { id: 'b', name: 'same', url: 'old' } } } };
  const snapshot = { theatre: { styles: { a: { id: 'a', name: 'new', url: '' }, b: { id: 'b', name: 'same', url: 'new' } } } };
  const restored = restorePreviewAssets(snapshot, original);
  assert.equal(restored.theatre.styles.a.url, '');
  assert.equal(restored.theatre.styles.b.url, 'new');
  assert.equal(restored.theatre.styles.c, undefined);
});

test('embedded showcase images survive an empty editor snapshot and saved JSON round trip', () => {
  const dir = path.join(__dirname, '..', 'fixtures', 'feature-showcase', 'assets');
  const styles = Object.fromEntries(['snake', 'food', 'background'].map(name => [name, {
    id: name, name, url: 'data:image/png;base64,' + fs.readFileSync(path.join(dir, name + '.png')).toString('base64')
  }]));
  const original = { theatre: { styles } };
  const snapshot = { theatre: { styles: Object.fromEntries(Object.entries(styles).map(([id, value]) => [id, { id, name: value.name, url: '', cdn_url: '' }])) } };
  const savedAndReopened = JSON.parse(JSON.stringify(restorePreviewAssets(snapshot, original)));
  for (const [id, image] of Object.entries(styles)) assert.equal(savedAndReopened.theatre.styles[id].url, image.url);
  assert.equal(snapshot.theatre.styles.snake.url, '');
});
