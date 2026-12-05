'use strict';

function accessibleVariables(project, entityId) {
  return Object.entries(project.variables || {})
    .filter(([, v]) => v.is_global || v.current_entity === entityId)
    .map(([key, v]) => ({
      id: v.id || key,
      name: v.name,
      ...(v.type === 'list' ? { kind: 'list' } : {}),
      global: !!v.is_global,
      ...(!v.is_global ? { entityId } : {}),
      initial: v.value === undefined ? (v.type === 'list' ? [] : 0) : v.value,
    }));
}

function createVariableResolver(project, entityId, ast, fail) {
  const variables = accessibleVariables(project, entityId);
  const byName = new Map();
  for (const variable of variables)
    byName.set(variable.name, [...(byName.get(variable.name) || []), variable]);
  const refId = (node) => {
    if (node?.type !== 'Literal' || typeof node.value !== 'string')
      fail(node || ast, 'Expected a variable ID string');
    const variable = variables.find((value) => value.id === node.value);
    if (!variable || variable.kind === 'list')
      fail(node, `Unknown scalar variable ID ${node.value}`);
    return { name: variable.name, variableId: variable.id };
  };
  const listId = (node) => {
    if (node?.type !== 'Literal' || typeof node.value !== 'string')
      fail(node || ast, 'Expected a list ID string');
    const list = variables.find(
      (value) => value.id === node.value && value.kind === 'list',
    );
    if (!list)
      fail(
        node,
        `Unknown global list ID or accessible local list ID ${node.value}`,
      );
    return { name: list.name, variableId: list.id };
  };
  const ref = (node) => {
    if (node.type !== 'Identifier') fail(node, 'Expected a variable name');
    const matches = byName.get(node.name) || [];
    if (matches.length !== 1)
      fail(
        node,
        matches.length
          ? `Ambiguous variable ${node.name}`
          : `Unknown variable ${node.name}`,
      );
    const variable = matches[0];
    if (variable.kind === 'list')
      fail(
        node,
        'List variables are not supported by this JavaScript frontend',
      );
    return {
      name: variable.name,
      ...(!variable.global ? { variableId: variable.id } : {}),
    };
  };
  return { variables, byName, refId, listId, ref };
}

module.exports = { createVariableResolver };
