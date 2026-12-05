'use strict';

const { unescapeXml } = require('../shared/xml-values');

function createWorkspaceReader(workspace, label) {
  const blocks = workspace.blocks;
  const failBlock = (id, message) => {
    const block = blocks[id];
    throw new Error(
      `${label}: block ${id} (${block?.type || 'missing'}): ${message}`,
    );
  };
  const decodeMutationValue = (id, value) => {
    try {
      return unescapeXml(value);
    } catch (error) {
      failBlock(id, error.message);
    }
  };
  const children = (id) =>
    Object.entries(workspace.connections[id] || {}).map(
      ([child, connection]) => ({ child, ...connection }),
    );
  const visited = new Set();
  const claim = (id) => {
    if (visited.has(id)) failBlock(id, 'block is shared or cyclic');
    visited.add(id);
  };
  const input = (id, name, expectedKind) => {
    const matches = children(id).filter(
      (item) => item.type === 'input' && item.input_name === name,
    );
    if (
      matches.length !== 1 ||
      (expectedKind && matches[0].input_type !== expectedKind)
    )
      failBlock(id, `expected one ${expectedKind || ''} input ${name}`.trim());
    return matches[0].child;
  };
  return { failBlock, decodeMutationValue, children, visited, claim, input };
}

module.exports = { createWorkspaceReader };
