'use strict';

// Kitten's serializer can drop the source URL after loading embedded assets.
// Only fill missing references for assets that still have the same identity.
function restorePreviewAssets(snapshot, original) {
  const result = structuredClone(snapshot);
  for (const [target, source] of [
    [result.theatre?.styles, original.theatre?.styles],
    [result.audio, original.audio],
  ]) {
    if (!target || !source) continue;
    for (const [id, asset] of Object.entries(target)) {
      const previous = source[id];
      if (!asset || !previous || asset.id !== previous.id || asset.name !== previous.name) continue;
      if (asset.url || asset.cdn_url) continue;
      for (const field of ['url', 'cdn_url']) {
        if (typeof previous[field] === 'string' && previous[field]) asset[field] = previous[field];
      }
    }
  }
  return result;
}

module.exports = { restorePreviewAssets };
