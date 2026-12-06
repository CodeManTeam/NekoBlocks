'use strict';

const { randomUUID } = require('node:crypto');

function isJsonScalar(value) {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function prepareVariables(output, program, options) {
  if (!output.variables || typeof output.variables !== 'object')
    output.variables = {};
  const variablesByName = new Map();
  const variablesById = new Set();
  const existingNames = new Set(
    Object.values(output.variables).map((variable) => variable.name),
  );
  for (const variable of program.variables) {
    if (
      !variable ||
      typeof variable.name !== 'string' ||
      !variable.name.trim() ||
      typeof variable.global !== 'boolean'
    )
      throw new Error('Each variable needs a non-empty name and global flag');
    if (
      !variable.global &&
      (!options.scoped ||
        typeof variable.entityId !== 'string' ||
        (!output.theatre.actors?.[variable.entityId] &&
          !output.theatre.scenes?.[variable.entityId]))
    )
      throw new Error(
        `Local variables require scoped mode and a valid entityId: ${variable.name}`,
      );
    if (
      variable.id !== undefined &&
      (typeof variable.id !== 'string' || !variable.id.trim())
    )
      throw new Error(
        `Variable id must be a non-empty string: ${variable.name}`,
      );
    const kind = variable.kind === 'list' ? 'list' : 'scalar';
    if (
      variable.kind !== undefined &&
      !['list', 'scalar'].includes(variable.kind)
    )
      throw new Error(`Unsupported variable kind: ${variable.name}`);
    if (
      kind === 'list'
        ? variable.initial !== undefined &&
          (!Array.isArray(variable.initial) ||
            variable.initial.some((value) => !isJsonScalar(value)))
        : variable.initial !== undefined && !isJsonScalar(variable.initial)
    )
      throw new Error(
        `Variable initial value must be a JSON scalar or list array: ${variable.name}`,
      );
    const id = variable.id ?? randomUUID();
    if (variablesById.has(id)) throw new Error(`Duplicate variable id: ${id}`);
    const existing = output.variables[id];
    if (existing) {
      if (
        !options.scoped ||
        existing.name !== variable.name ||
        existing.is_global !== variable.global ||
        (!variable.global && existing.current_entity !== variable.entityId) ||
        (existing.type === 'list') !== (kind === 'list')
      )
        throw new Error(`Duplicate variable id: ${id}`);
      if (
        variable.initial !== undefined &&
        JSON.stringify(variable.initial) !== JSON.stringify(existing.value)
      )
        throw new Error(
          `Existing variable initial value differs from template: ${variable.name}`,
        );
      variablesById.add(id);
      if (variable.global) variablesByName.set(variable.name, id);
      continue;
    }
    if (existingNames.has(variable.name) || variablesByName.has(variable.name))
      throw new Error(`Duplicate variable name: ${variable.name}`);
    if (!variable.global)
      throw new Error(
        `Scoped local variables must already exist in the template: ${variable.name}`,
      );
    variablesById.add(id);
    variablesByName.set(variable.name, id);
    const width =
      Number.isFinite(output.size?.width) && output.size.width > 0
        ? output.size.width
        : 960;
    const height =
      Number.isFinite(output.size?.height) && output.size.height > 0
        ? output.size.height
        : 720;
    output.variables[id] = {
      id,
      type: kind === 'list' ? 'list' : 'any',
      is_global: variable.global,
      scale: 1,
      visible: false,
      theme: 'common',
      value:
        variable.initial === undefined
          ? kind === 'list'
            ? []
            : 0
          : variable.initial,
      name: variable.name,
      offset: { x: 0, y: 0 },
      position: { x: -width / 2 + 10, y: height / 2 - 60 },
      ...(variable.generated ? { __ctk_generated: structuredClone(variable.generated) } : {}),
    };
    if (!Array.isArray(output.variable_order))
      throw new Error(
        'Template variable_order must be an array when adding variables',
      );
    output.variable_order.push(id);
  }

  return { variablesByName, variablesById };
}

module.exports = { prepareVariables };
