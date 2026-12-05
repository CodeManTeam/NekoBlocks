'use strict';

function collectSourceVariables(project, entityId, label) {
  const variables = project.variables || {};
  const variableById = new Map();
  const sourceVariables = [];
  const exportedVariableIds = new Set();
  for (const [key, variable] of Object.entries(variables)) {
    if (!variable || typeof variable.name !== 'string' || !variable.name.trim())
      throw new Error(`${label}: variable ${key} has invalid name`);
    const id = variable.id || key;
    if (exportedVariableIds.has(id))
      throw new Error(`${label}: duplicate variable id ${id}`);
    exportedVariableIds.add(id);
    variableById.set(id, variable);
    if (key !== id) {
      if (variableById.has(key) && variableById.get(key) !== variable)
        throw new Error(`${label}: variable key/id collision ${key}`);
      variableById.set(key, variable);
    }
    if (variable.is_global || variable.current_entity === entityId)
      sourceVariables.push({
        id,
        name: variable.name,
        ...(variable.type === 'list' ? { kind: 'list' } : {}),
        global: !!variable.is_global,
        ...(!variable.is_global ? { entityId } : {}),
        initial:
          variable.value === undefined
            ? variable.type === 'list'
              ? []
              : 0
            : variable.value,
      });
  }
  return { variables, variableById, sourceVariables };
}

module.exports = { collectSourceVariables };
