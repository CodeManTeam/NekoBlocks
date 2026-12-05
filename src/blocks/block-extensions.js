'use strict';
// Each extension claims only its own names. Undefined means the hook did not match.
const extensions = [require('./ai-blocks'), require('./data-blocks'), require('./sound-blocks'), require('./standard-blocks'), require('./control-blocks'), require('./video-blocks'), require('./microbit-blocks'), require('./wood-blocks'), require('./arduino-blocks'), require('./physics-blocks'), require('./mobile-blocks'), require('./language-blocks'), require('./weeemake-blocks')];
function runHook(name, ...args) {
  for (const extension of extensions) {
    const result = extension[name]?.(...args);
    if (result !== undefined) return result;
  }
}
module.exports = { extensions, runHook };








