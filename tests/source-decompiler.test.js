const test = require('node:test');
const assert = require('node:assert/strict');
const { compileSource } = require('../src/compiler/source-compiler');
const { decompileEntity } = require('../src/compiler/source-decompiler');

function template() {
  return { variables: {}, variable_order: [], broadcasts: { scene: [] }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } };
}

test('preserves null scalar initial values in new and existing variables', () => {
  const source = { version: 1, variables: [{ id: 'nullable', name: 'nullable', global: true, initial: null }], entities: [{ kind: 'actors', id: 'actor', scripts: [] }] };
  const created = compileSource(template(), source);
  assert.equal(created.variables.nullable.value, null);
  assert.deepEqual(decompileEntity(created, 'actors', 'actor'), source);
  const updated = compileSource(created, decompileEntity(created, 'actors', 'actor'), { scoped: true });
  assert.deepEqual(updated.variables, created.variables);
});

test('round trips supported source through editable workspaces and back', () => {
  const source = {
    version: 1,
    variables: [{ id: 'score-id', name: 'score', global: true, initial: 4 }],
    entities: [{ kind: 'actors', id: 'actor', scripts: [
      { event: 'start', body: [{ type: 'set', name: 'score', value: { type: 'binary', operator: 'ADD', left: { type: 'variable', name: 'score' }, right: { type: 'number', value: 2 } } }, { type: 'change', name: 'score', value: { type: 'number', value: -1 } }] },
      { event: 'start', body: [] }
    ] }]
  };
  const project = compileSource(template(), source);
  const result = decompileEntity(project, 'actors', 'actor');
  assert.deepEqual(result, source);
});

test('fails explicitly on unsupported blocks with their id and type', () => {
  const project = template();
  const id = 'unknown-block-id';
  project.theatre.actors.actor.block_data_json = { blocks: { [id]: { id, type: 'repeat_forever', parent_id: null } }, connections: { [id]: {} }, comments: {} };
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), new RegExp(`${id} \\(repeat_forever\\): unsupported top-level event`));
});

test('round trips repeat and simple if/else control flow', () => {
  const source = {
    version: 1,
    variables: [{ id: 'score-id', name: 'score', global: true, initial: 0 }],
    entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
      { type: 'repeat', times: { type: 'number', value: 2 }, body: [{ type: 'change', name: 'score', value: { type: 'number', value: 1 } }] },
      { type: 'forever', body: [{ type: 'set', name: 'score', value: { type: 'number', value: 3 } }] },
      { type: 'if', test: { type: 'compare', operator: 'GT', left: { type: 'variable', name: 'score' }, right: { type: 'number', value: 0 } }, then: [{ type: 'change', name: 'score', value: { type: 'number', value: 1 } }], else: [{ type: 'set', name: 'score', value: { type: 'number', value: 0 } }] }
    ] }] }]
  };
  assert.deepEqual(decompileEntity(compileSource(template(), source), 'actors', 'actor'), source);
});

test('rejects elseif mutation explicitly', () => {
  const project = template();
  const start = 'start-id';
  const id = 'if-id';
  project.theatre.actors.actor.block_data_json = { blocks: { [start]: { id: start, type: 'start_on_click', parent_id: null }, [id]: { id, type: 'controls_if', parent_id: start, mutation: '<mutation elseif="1"/>' } }, connections: { [start]: { [id]: { type: 'next' } }, [id]: {} }, comments: {} };
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), /elseif branches are not supported/);
});

test('round trips function definitions, calls, and scoped parameter references', () => {
  const source = {
    version: 1,
    variables: [{ id: 'score-id', name: 'score', global: true, initial: 0 }],
    entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'call', name: 'addScore', parameters: ['amount'], args: [{ type: 'number', value: 5 }] }] }], functions: [{ name: 'addScore', parameters: ['amount'], body: [{ type: 'change', name: 'score', value: { type: 'parameter', name: 'amount' } }] }] }]
  };
  const compiled = compileSource(template(), source);
  const workspace = compiled.theatre.actors.actor.block_data_json;
  const definition = Object.values(workspace.blocks).find(block => block.type === 'procedures_2_defnoreturn');
  const parameterInput = Object.entries(workspace.connections[definition.id]).find(([, connection]) => connection.input_name === 'PARAMS0');
  assert.ok(parameterInput);
  assert.equal(parameterInput[1].input_type, 'value');
  assert.equal(workspace.blocks[parameterInput[0]].type, 'procedures_2_stable_parameter');
  assert.equal(workspace.blocks[parameterInput[0]].fields.param_name, 'amount');
  assert.deepEqual(decompileEntity(compiled, 'actors', 'actor'), source);
});

test('function mutation escapes and restores XML metacharacters', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'call', name: 'draw & "turn"', parameters: ['x < y & "z"'], args: [{ type: 'number', value: 5 }] }] }], functions: [{ name: 'draw & "turn"', parameters: ['x < y & "z"'], body: [{ type: 'goForward', steps: { type: 'parameter', name: 'x < y & "z"' } }] }] }] };
  const compiled = compileSource(template(), source);
  const definition = Object.values(compiled.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'procedures_2_defnoreturn');
  assert.match(definition.mutation, /&lt;.*&amp;.*&quot;/);
  assert.deepEqual(decompileEntity(compiled, 'actors', 'actor'), source);
  const invalid = structuredClone(source); invalid.entities[0].functions[0].parameters[0] = 'bad\u0001';
  assert.throws(() => compileSource(template(), invalid), /Invalid XML text/);
  const whitespace = structuredClone(source); whitespace.entities[0].functions[0].parameters[0] = 'x\t\n\ry';
  whitespace.entities[0].functions[0].body[0].steps.name = 'x\t\n\ry';
  whitespace.entities[0].scripts[0].body[0].parameters[0] = 'x\t\n\ry';
  const encoded = compileSource(template(), whitespace);
  const def = Object.values(encoded.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'procedures_2_defnoreturn');
  assert.match(def.mutation, /x&#9;&#10;&#13;y/);
  assert.deepEqual(decompileEntity(encoded, 'actors', 'actor'), whitespace);
  def.mutation = '<mutation><arg name="bad&amp"/></mutation>';
  assert.throws(() => decompileEntity(encoded, 'actors', 'actor'), new RegExp(`${def.id}.*Invalid XML entity`));
});

test('round trips basic pen statements', () => {
  const source = {
    version: 1,
    variables: [],
    entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'penDown' }, { type: 'penUp' }] }] }]
  };
  assert.deepEqual(decompileEntity(compileSource(template(), source), 'actors', 'actor'), source);
});

test('rejects pen blocks with fields outside the verified schema', () => {
  const project = template();
  const start = 'start-id';
  const pen = 'pen-id';
  project.theatre.actors.actor.block_data_json = {
    blocks: { [start]: { id: start, type: 'start_on_click', parent_id: null }, [pen]: { id: pen, type: 'self_pen_up', parent_id: start, fields: { unexpected: true }, mutation: '', shadows: {} } },
    connections: { [start]: { [pen]: { type: 'next' } }, [pen]: {} }, comments: {}
  };
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), /pen block schema does not match/);
});

test('round trips 2D moveTo coordinates and nested expressions', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'moveTo', x: { type: 'number', value: -12 }, y: { type: 'binary', operator: 'MULTIPLY', left: { type: 'number', value: 3 }, right: { type: 'number', value: 4 } } }] }] }] };
  const project = compileSource(template(), source);
  const workspace = project.theatre.actors.actor.block_data_json;
  const move = Object.values(workspace.blocks).find(block => block.type === 'self_move_to');
  assert.deepEqual(Object.values(workspace.connections[move.id]).map(connection => connection.input_name).sort(), ['x', 'y']);
  assert.deepEqual(decompileEntity(project, 'actors', 'actor'), source);
});

test('rejects self_move_to schema outside the verified two-coordinate shape', () => {
  const project = template();
  const start = 'start-id';
  const move = 'move-id';
  project.theatre.actors.actor.block_data_json = { blocks: { [start]: { id: start, type: 'start_on_click', parent_id: null }, [move]: { id: move, type: 'self_move_to', parent_id: start, fields: { extra: 'x' }, shadows: {}, mutation: '' } }, connections: { [start]: { [move]: { type: 'next' } }, [move]: {} }, comments: {} };
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), /move block schema does not match/);
});

test('round trips verified SIN and COS trig expressions', () => {
  for (const operator of ['SIN', 'COS']) {
    const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'moveTo', x: { type: 'trig', operator, value: { type: 'number', value: 30 } }, y: { type: 'number', value: 2 } }] }] }] };
    const project = compileSource(template(), source);
    const trig = Object.values(project.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'math_trig');
    assert.equal(trig.fields.OP, operator);
    assert.deepEqual(decompileEntity(project, 'actors', 'actor'), source);
  }
});

test('rejects unverified trigonometric operators and schema', () => {
  assert.throws(() => compileSource(template(), { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'moveTo', x: { type: 'trig', operator: 'INVALID', value: { type: 'number', value: 1 } }, y: { type: 'number', value: 0 } }] }] }] }), /Unsupported trigonometric operator INVALID/);
  const project = template();
  const start = 'start-id';
  const trig = 'trig-id';
  project.theatre.actors.actor.block_data_json = { blocks: { [start]: { id: start, type: 'start_on_click', parent_id: null }, [trig]: { id: trig, type: 'math_trig', parent_id: start, fields: { OP: 'SIN', EXTRA: 'x' }, mutation: '', is_output: null } }, connections: { [start]: { [trig]: { type: 'next' } }, [trig]: {} }, comments: {} };
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), /unsupported statement block/);
});

test('round trips list references and first-value access', () => {
  const source = { version: 1, variables: [{ id: 'xs', name: 'X', kind: 'list', global: true, initial: [1, 2] }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'set', name: 'score', value: { type: 'listValue', name: 'X', mode: 'first', index: { type: 'number', value: 1 } } }] }] }] };
  source.variables.push({ id: 'score', name: 'score', global: true, initial: 0 });
  assert.deepEqual(decompileEntity(compileSource(template(), source), 'actors', 'actor'), source);
});

test('enforces list shadow shape and rejects scalar operations on list variables', () => {
  const source = { version: 1, variables: [{ name: 'X', kind: 'list', global: true, initial: [] }, { name: 'n', global: true, initial: 0 }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'set', name: 'n', value: { type: 'number', value: 1 } }] }] }] };
  const project = compileSource(template(), source);
  const workspace = project.theatre.actors.actor.block_data_json;
  const list = Object.values(workspace.blocks).find(block => block.type === 'math_number');
  list.type = 'lists_get';
  list.is_shadow = false;
  list.fields = { VAR: Object.keys(project.variables).find(id => project.variables[id].name === 'X') };
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), /invalid list reference/);
  assert.throws(() => compileSource(template(), { version: 1, variables: [{ name: 'X', kind: 'list', global: true }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'set', name: 'X', value: { type: 'number', value: 1 } }] }] }] }), /Unknown scalar variable X/);
});

test('round trips warp statements and backdrop change events', () => {
  const project = template();
  project.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'backdropChange', sceneId: 'scene', body: [{ type: 'warp', body: [{ type: 'appear' }] }] }, { event: 'start', body: [{ type: 'warp', body: [{ type: 'disappear' }] }] }] } ] };
  const compiled = compileSource(templateWithScene(), source);
  assert.deepEqual(Object.values(compiled.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'warp').shadows, { DO: '' });
  assert.deepEqual(decompileEntity(compiled, 'actors', 'actor'), source);
  function templateWithScene() { const t = template(); t.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } }; return t; }
});

test('round trips wait, pointTowards, and key check expressions', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'wait', time: { type: 'number', value: 0.5 } }, { type: 'pointTowards', degrees: { type: 'number', value: 90 } }, { type: 'if', test: { type: 'keyPressed', event: 'down', key: '87' }, then: [{ type: 'appear' }] }] }] }] };
  assert.deepEqual(decompileEntity(compileSource(template(), source), 'actors', 'actor'), source);
});

test('rejects unverified key states and key codes', () => {
  assert.throws(() => compileSource(template(), { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'if', test: { type: 'keyPressed', event: 'invalid', key: '87' }, then: [] }] }] }] }), /Only numeric key codes/);
  assert.throws(() => compileSource(template(), { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'if', test: { type: 'keyPressed', event: 'down', key: 'space' }, then: [] }] }] }] }), /Only numeric key codes/);
});

test('round trips visibility statements and variable visibility', () => {
  const source = { version: 1, variables: [{ id: 'score', name: 'score', global: true, initial: 0 }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'appear' }, { type: 'showVariable', name: 'score' }, { type: 'hideVariable', name: 'score' }, { type: 'disappear' }] }] }] };
  assert.deepEqual(decompileEntity(compileSource(template(), source), 'actors', 'actor'), source);
});

test('round trips verified motion, scale, costume, layer, effects, and cloud blocks', () => {
  const projectTemplate = template();
  projectTemplate.cloud_variables = {
    cloud: { id: 'cloud', name: 'Rank', type: 'private' },
    chat: { id: 'chat', name: 'Chat', type: 'public_list' }
  };
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'goForward', steps: { type: 'number', value: 10 } },
    { type: 'setScale', scale: { type: 'number', value: 120 } },
    { type: 'setCostume', index: { type: 'costume', styleId: 'style-1' } },
    { type: 'theatreLayer', layer: 'peak' },
    { type: 'setEffect', scope: '2', value: { type: 'number', value: 80 } },
    { type: 'if', test: { type: 'compare', operator: 'EQ', left: { type: 'cloudVariable', id: 'cloud' }, right: { type: 'number', value: 1 } }, then: [
      { type: 'showCloudList', id: 'chat' }, { type: 'hideCloudList', id: 'chat' }
    ] }
  ] }] }] };
  const compiled = compileSource(projectTemplate, source);
  const blocks = compiled.theatre.actors.actor.block_data_json.blocks;
  assert.ok(Object.values(blocks).some(block => block.type === 'self_go_forward'));
  assert.ok(Object.values(blocks).some(block => block.type === 'set_scale'));
  assert.ok(Object.values(blocks).some(block => block.type === 'set_costume'));
  assert.ok(Object.values(blocks).some(block => block.type === 'cloud_variables_get' && block.fields.VAR === 'cloud'));
  assert.ok(Object.values(blocks).some(block => block.type === 'controller_shadow' && block.fields.NUM === '80'));
  assert.equal(Object.values(blocks).filter(block => block.type === 'show_hide_cloud_list').length, 2);
  assert.deepEqual(decompileEntity(compiled, 'actors', 'actor'), source);
});

test('rejects unknown cloud references and unverified effect/layer variants', () => {
  const base = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [] }] }] };
  const withNode = node => ({ ...base, entities: [{ ...base.entities[0], scripts: [{ event: 'start', body: [node] }] }] });
  assert.throws(() => compileSource(template(), withNode({ type: 'showCloudList', id: 'absent' })), /Unknown cloud list/);
  assert.throws(() => compileSource(template(), withNode({ type: 'setEffect', scope: '8', value: { type: 'number', value: 2 } })), /Unsupported effect scope/);
  assert.throws(() => compileSource(template(), withNode({ type: 'theatreLayer', layer: 'ground' })), /Unsupported theatre layer/);
});

test('round trips rotation and scene switch and rejects missing scenes', () => {
  const t = template();
  t.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'rotate', degrees: { type: 'number', value: 15 } },
    { type: 'switchScreen', sceneId: 'scene' }
  ] }] }] };
  const result = compileSource(t, source);
  const workspace = result.theatre.actors.actor.block_data_json;
  const rotation = Object.values(workspace.blocks).find(block => block.type === 'self_rotate');
  assert.equal(Object.values(workspace.connections[rotation.id]).find(c => c.type === 'input').input_name, 'degrees');
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  delete result.theatre.scenes.scene;
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /scene shadow schema/);
});

test('scoped recompilation preserves other entities and same-named locals by id', () => {
  const t = template();
  t.theatre.actors.other = { block_data_json: { blocks: { root: { id: 'root', type: 'start_on_click', parent_id: null } }, connections: { root: {} }, comments: {} } };
  t.variables = {
    global: { id: 'global', name: 'score', is_global: true, type: 'any', value: 4, custom: 'keep' },
    localA: { id: 'localA', name: 'i', is_global: false, current_entity: 'actor', type: 'any', value: 1, custom: 'keep' },
    localB: { id: 'localB', name: 'i', is_global: false, current_entity: 'other', type: 'any', value: 2 }
  };
  const source = { version: 1, variables: [
    { id: 'global', name: 'score', global: true, initial: 4 },
    { id: 'localA', name: 'i', global: false, entityId: 'actor', initial: 1 }
  ], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'set', name: 'i', variableId: 'localA', value: { type: 'variable', name: 'score' } }
  ] }] }] };
  const result = compileSource(t, source, { scoped: true });
  assert.deepEqual(result.variables, t.variables);
  assert.deepEqual(result.theatre.actors.other, t.theatre.actors.other);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.deepEqual(compileSource(result, decompileEntity(result, 'actors', 'actor'), { scoped: true }).variables, t.variables);
  const bad = structuredClone(source);
  bad.entities[0].scripts[0].body[0].variableId = 'localB';
  assert.throws(() => compileSource(t, bad, { scoped: true }), /Unknown variable/);
  const altered = structuredClone(source);
  altered.variables[0].initial = 99;
  assert.throws(() => compileSource(t, altered, { scoped: true }), /initial value differs/);
});

test('rejects event calls with unknown functions or wrong signatures', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', functions: [{ name: 'f', parameters: ['x'], body: [] }], scripts: [{ event: 'start', body: [{ type: 'call', name: 'missing', parameters: [], args: [] }] }] }] };
  assert.throws(() => compileSource(template(), source), /Unknown function missing/);
  source.entities[0].scripts[0].body[0] = { type: 'call', name: 'f', parameters: ['wrong'], args: [{ type: 'number', value: 1 }] };
  assert.throws(() => compileSource(template(), source), /Call signature mismatch/);
});

test('round trips verified pen size, color, and clear drawing', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'setPenColor', color: '#2689b7' }, { type: 'setPenSize', size: { type: 'number', value: 2 } }, { type: 'clearDrawing' }] }] }] };
  const project = compileSource(template(), source);
  assert.deepEqual(decompileEntity(project, 'actors', 'actor'), source);
  const color = Object.values(project.theatre.actors.actor.block_data_json.blocks).find(b => b.type === 'self_set_pen_color');
  color.fields.extra = 'invalid';
  assert.throws(() => decompileEntity(project, 'actors', 'actor'), /pen statement schema/);
});

test('round trips verified cloud writes, mouse collision, and mirror', () => {
  const t = template();
  t.cloud_variables = { cloud: { id: 'cloud', type: 'private', name: 'score' } };
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'setCloudVariable', id: 'cloud', value: { type: 'number', value: 8 } },
    { type: 'mirror', actorId: 'actor' },
    { type: 'if', test: { type: 'touchingMouse' }, then: [{ type: 'appear' }] }
  ] }] }] };
  const result = compileSource(t, source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const bump = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'bump');
  bump.fields.sprite2 = '__unknown_edge';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /collision schema/);
});

test('round trips mouse events, coordinate changes, and stop scopes', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'changeCoordinate', axis: 'x', value: { type: 'number', value: 4 } },
    { type: 'changeCoordinate', axis: 'y', value: { type: 'number', value: -80 } },
    { type: 'if', test: { type: 'mouse', event: 'click' }, then: [{ type: 'stop', scope: '1' }] },
    { type: 'if', test: { type: 'mouse', event: 'down' }, then: [{ type: 'stop', scope: '2' }] }
  ] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const stop = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'stop');
  stop.fields.scope = '4';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /stop schema/);
});

test('round trips sprite click, self attributes, and list length', () => {
  const source = { version: 1, variables: [{ id: 'items', name: 'items', global: true, kind: 'list', initial: [] }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'spriteClick', body: [{ type: 'goForward', steps: { type: 'listLength', name: 'items' } }, { type: 'rotate', degrees: { type: 'attribute', attribute: '0' } }] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const getter = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'get_3');
  getter.fields.attribute = '99';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /attribute schema/);
});

test('round trips mirror start, transitions, next costume, random and modulo', () => {
  const number = value => ({ type: 'number', value });
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'mirrorStart', body: [
    { type: 'sceneTransition', transition: 'fadeInOut' }, { type: 'nextCostume' },
    { type: 'goForward', steps: { type: 'random', from: number(1), to: number(5) } },
    { type: 'rotate', degrees: { type: 'modulo', left: number(64), right: number(3) } }
  ] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const transition = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'set_scene_transition');
  transition.fields.transition = 'other';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /statement schema/);
});

test('round trips message event, logical operation and hide ranking', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'message', message: '画蛇 & 食物', body: [{ type: 'if', test: { type: 'logical', operator: 'AND', left: { type: 'touchingMouse' }, right: { type: 'mouse', event: 'click' } }, then: [{ type: 'hideRanking' }] }] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const listen = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'self_listen');
  assert.match(listen.shadows.message, /&amp;/);
  const message = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'broadcast_input');
  message.is_shadow = false;
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /message shadow schema/);
});

test('round trips broadcast with wait, tell body and ranking display', () => {
  const t = template();
  t.cloud_variables = { rank: { id: 'rank', type: 'private' } };
  t.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'broadcastAndWait', message: '画食物' }, { type: 'tell', actorId: 'other', body: [{ type: 'appear' }] }, { type: 'showRanking', id: 'rank' }
  ] }] }] };
  const result = compileSource(t, source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const tell = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'tell');
  tell.fields.sprite = 'missing';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /tell schema/);
});

test('round trips fill color, ask and joined text', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'setFillColor', color: '#3BCD00' }, { type: 'ask', text: { type: 'join', items: [{ type: 'text', value: '你好' }, { type: 'number', value: 1 }] } }
  ] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const join = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'text_join');
  join.mutation = '<mutation items="3"/>';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /text join schema/);
});

test('round trips list deletion and cloud list append', () => {
  const t = template();
  t.cloud_variables = { chat: { id: 'chat', type: 'public_list' } };
  const source = { version: 1, variables: [{ id: 'items', name: 'items', kind: 'list', global: true, initial: [] }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'deleteList', name: 'items', mode: 'all' }, { type: 'deleteList', name: 'items', mode: 'first', index: { type: 'number', value: 1 } }, { type: 'appendCloudList', id: 'chat', value: { type: 'text', value: 'hello' } }
  ] }] }] };
  const result = compileSource(t, source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const append = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'cloud_lists_append');
  append.fields.POS = 'middle';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /cloud list append schema/);
});

test('round trips list append and username expression', () => {
  const source = { version: 1, variables: [{ id: 'items', name: 'items', kind: 'list', global: true, initial: [] }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'appendList', name: 'items', value: { type: 'username' } }] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const username = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'username_get');
  username.fields.extra = 'bad';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /username schema/);
});

test('round trips loose parameter blocks and time expressions', () => {
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'goForward', steps: { type: 'time', part: 'year' } }] }], looseParameters: [{ block: { id: 'loose', type: 'procedures_2_parameter', parent_id: null, fields: { param_name: 'x' }, location: [229, 2034], mutation: '', shadows: {}, is_output: null, custom: 'preserved' } }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const loose = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'procedures_2_parameter');
  loose.fields.extra = 'bad';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /loose parameter schema/);
});

test('round trips list insert and answer expression', () => {
  const source = { version: 1, variables: [{ id: 'items', name: 'items', kind: 'list', global: true, initial: [] }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'insertList', name: 'items', value: { type: 'answer' }, index: { type: 'number', value: 1 } }] }] }] };
  const result = compileSource(template(), source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const insert = Object.values(result.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'lists_insert_value');
  insert.fields.extra = 'bad';
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /list insert schema/);
});

test('round trips cloud list length and validates the cloud reference', () => {
  const t = template(); t.cloud_variables = { chat: { type: 'public_list' } };
  const source = { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'goForward', steps: { type: 'cloudListLength', id: 'chat' } }, { type: 'deleteCloudList', id: 'chat', index: { type: 'connectedUsers' } }] }] }] };
  const result = compileSource(t, source);
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  delete result.cloud_variables.chat;
  assert.throws(() => decompileEntity(result, 'actors', 'actor'), /cloud list length schema/);
});

test('all-entity roundtrip CLI checks and writes a new file without overwriting', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-roundtrip-'));
  try {
    const input = path.join(dir, 'input.bcm4');
    const output = path.join(dir, 'output.bcm4');
    fs.writeFileSync(input, JSON.stringify(template()));
    const cli = path.join(__dirname, '../src/cli/source-roundtrip-cli.js');
    const run = () => spawnSync(process.execPath, [cli, input, output], { encoding: 'utf8' });
    assert.equal(run().status, 0);
    const before = fs.readFileSync(output, 'utf8');
    assert.notEqual(run().status, 0);
    assert.equal(fs.readFileSync(output, 'utf8'), before);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('connected list, scene and text shadows carry matching ids and fields', () => {
  const t = template(); t.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  const source = { version: 1, variables: [{ id: 'list', name: 'list', global: true, kind: 'list', initial: [] }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [
    { type: 'deleteList', name: 'list', mode: 'all' }, { type: 'switchScreen', sceneId: 'scene' }, { type: 'ask', text: { type: 'text', value: 'A & B' } }
  ] }] }] };
  const workspace = compileSource(t, source).theatre.actors.actor.block_data_json;
  for (const [parentType, name, fieldValue] of [['lists_delete', 'VAR', 'list'], ['switch_to_screen', 'screen', 'scene'], ['self_ask', 'text', 'A &amp; B']]) {
    const parent = Object.values(workspace.blocks).find(block => block.type === parentType);
    const [id] = Object.entries(workspace.connections[parent.id]).find(([, conn]) => conn.input_name === name);
    assert.ok(parent.shadows[name].includes(`id="${id}"`));
    assert.ok(parent.shadows[name].includes(`>${fieldValue}</field>`));
  }
});
