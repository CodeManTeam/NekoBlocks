const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const { decompileEntity } = require('../src/compiler/source-decompiler');

function project() {
  return { variable_order: ['score', 'local'], broadcasts: { scene: [] }, variables: { score: { id: 'score', name: 'score', is_global: true, type: 'any', value: 0 }, local: { id: 'local', name: 'i', is_global: false, current_entity: 'actor', type: 'any', value: 1 } }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } }, other: { block_data_json: { blocks: { root: { id: 'root', type: 'start_on_click', parent_id: null } }, connections: { root: {} }, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } };
}

test('JavaScript preserves existing null scalar values when compiling scoped changes', () => {
  const p = project(); p.variables.score.value = null;
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = 2; });');
  assert.equal(source.variables.find(v => v.id === 'score').initial, null);
  assert.deepEqual(compileSource(p, source, { scoped: true }).variables, p.variables);
});

test('JavaScript maps events, variables, functions and control flow to editable blocks', () => {
  const template = project();
  const js = `function add(n) { score += n; }\nonStart(() => { i = 3; repeat(2, () => { add(i * 2); }); if (score > 1) { moveTo(10, score); } else { penUp(); } });\nonClick(() => { wait(0.5); });`;
  const source = parseJavaScript(template, 'actors', 'actor', js);
  const output = compileSource(template, source, { scoped: true });
  assert.deepEqual(output.theatre.actors.other, template.theatre.actors.other);
  assert.deepEqual(output.variables, template.variables);
  const roundtrip = decompileEntity(output, 'actors', 'actor');
  assert.deepEqual(roundtrip, source);
  assert.ok(Object.values(output.theatre.actors.actor.block_data_json.blocks).some(block => block.type === 'procedures_2_callnoreturn'));
});

test('supports explicit local variable IDs and reports line and column for unsupported code', () => {
  const p = project(); p.variables.collision = { id: 'collision', name: 'i', is_global: true, type: 'any', value: 0 };
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => {\n i = 1;\n});'), /2:2: Ambiguous variable i/);
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setVar("local", getVar("local") + 1); });');
  const output = compileSource(p, source, { scoped: true });
  assert.equal(Object.values(output.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'variables_set').fields.VAR, 'local');
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => {\n while (true) {}\n});'), /2:2: Unsupported statement/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = 2 % 1; });'), /Unsupported expression/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (score === 1) {} });'), /Unsupported expression/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = score && i; });'), /Unsupported expression/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(wait) { wait(1); }'), /cannot shadow/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function score() {}'), /conflicting/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart?.(() => {});'), /Expected onStart/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (3) {} });'), /Conditions require a comparison/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if ((score > 0) && 1) {} });'), /Conditions require a comparison/);
  const booleanSource = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (equals(score, 1) || score > 2) { penUp(); } });');
  assert.equal(booleanSource.entities[0].scripts[0].body[0].else[0].test.type, 'compare');
});

test('keyboard and mouse sensors compile as boolean conditions', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (keyPressed("87") && touchingMouse()) { changeY(3); } if (mouseDown() || mouseClick()) { penDown(); } });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (keyPressed("W")) {} });'), /Unsupported expression/);
});

test('random and trigonometric expressions compile to native blocks', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = random(1, 10) + sin(30) + cos(60); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = unknownTrig(1); });'), /Unsupported expression/);
});

test('variable visibility uses an existing scalar variable ID', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { showVar("score"); hideVar("score"); });');
  const result = compileSource(p, source, { scoped: true });
  const visibility = Object.values(result.theatre.actors.actor.block_data_json.blocks).filter(block => block.type === 'show_hide_variable');
  assert.deepEqual(visibility.map(block => block.fields.FUNC), ['show', 'hide']);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { showVar("missing"); });'), /Unknown scalar variable ID/);
});

test('text, ask, answers and actor costumes compile with validation', () => {
  const p = project(); p.theatre.actors.actor.styles = ['style'];
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { ask(joinText("hello ", username())); setVar("score", answer()); setCostume("style"); nextCostume(); });');
  const result = compileSource(p, source, { scoped: true });
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(block => block.type);
  for (const type of ['text', 'text_join', 'username_get', 'get_answer', 'self_ask', 'set_costume', 'self_prev_next_style']) assert.ok(types.includes(type));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setCostume("missing"); });'), /Unknown costume/);
  assert.throws(() => parseJavaScript(p, 'scenes', 'scene', 'onStart(() => { nextCostume(); });'), /requires an actor/);
  assert.throws(() => parseJavaScript(p, 'scenes', 'scene', 'onStart(() => { setCostume("style"); });'), /requires an actor/);
});

test('cloud APIs require matching existing cloud types and compile expressions', () => {
  const p = project(); p.cloud_variables = { score: { type: 'private' }, chat: { type: 'public_list' } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setCloud("score", cloudValue("score") + 1); appendCloudList("chat", username()); deleteCloudList("chat", cloudListLength("chat")); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setCloud("chat", 1); });'), /existing private,public cloud ID/);
});

test('ranking, cloud list visibility and verified effect/fill controls compile', () => {
  const p = project(); p.cloud_variables = { score: { type: 'private' }, chat: { type: 'public_list' } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { showRanking("score"); hideRanking(); showCloudList("chat"); hideCloudList("chat"); setEffect("2", 80); setFillColor("#3BCD00"); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setEffect("8", 80); });'), /Unsupported call/);
});

test('clone start and actor clone calls use known actor IDs', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cloneActor("actor"); }); onCloneStart(() => { changeX(30); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cloneActor("missing"); });'), /Unknown actor/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cloneActor("other"); });'), /another scene/);
  assert.throws(() => parseJavaScript(p, 'scenes', 'scene', 'onCloneStart(() => {});'), /requires an actor/);
});

test('warp, sampled self attributes and terminal stop compile without changing DSL semantics', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { warp(() => { moveTo(selfAttribute("0"), selfAttribute("1")); }); stop("2"); });');
  const output = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(output, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = selfAttribute("9"); });'), /Unsupported expression/);
  assert.throws(() => compileSource(p, parseJavaScript(p, 'actors', 'actor', 'onStart(() => { stop("1"); penUp(); });'), { scoped: true }), /Stop must be the final/);
});

test('JavaScript CLI writes a scoped project and refuses overwriting', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-js-'));
  try {
    const template = path.join(dir, 'template.bcm4'), js = path.join(dir, 'input.js'), output = path.join(dir, 'output.bcm4');
    fs.writeFileSync(template, JSON.stringify(project()));
    fs.writeFileSync(js, 'onStart(() => { score = 7; });');
    const run = () => spawnSync(process.execPath, [path.join(__dirname, '../src/cli/javascript-source-cli.js'), '--bcm4', template, 'actors', 'actor', js, output], { encoding: 'utf8' });
    assert.equal(run().status, 0);
    const result = JSON.parse(fs.readFileSync(output, 'utf8'));
    assert.equal(decompileEntity(result, 'actors', 'actor').entities[0].scripts[0].body[0].value.value, 7);
    assert.notEqual(run().status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('supports declarations, message events and migrated movement and pen APIs', () => {
  const p = project();
  const code = `let extra = 4; onMessage("go", () => { changeX(extra); changeY(1); moveSteps(modulo(7, 3)); turn(15); setPenColor("#3BCD00"); });`;
  const source = parseJavaScript(p, 'actors', 'actor', code);
  const output = compileSource(p, source, { scoped: true });
  assert.equal(Object.values(output.variables).find(v => v.name === 'extra').value, 4);
  const types = Object.values(output.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['self_listen', 'self_change_coordinate', 'self_go_forward', 'math_modulo', 'self_rotate', 'self_set_pen_color']) assert.ok(types.includes(type));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'let i = 0;'), /non-global template variable/);
});

test('new variables and messages update native order and owning scene registry', () => {
  const p = project();
  p.variable_order = ['score', 'local'];
  p.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  p.theatre.actors.actor.scene = 'scene';
  p.broadcasts = { scene: ['existing'] };
  const source = parseJavaScript(p, 'actors', 'actor', 'let created = 3; onMessage("new", () => { created += 1; broadcastAndWait("new"); });');
  const result = compileSource(p, source, { scoped: true });
  const created = Object.values(result.variables).find(v => v.name === 'created');
  assert.deepEqual(result.variable_order, ['score', 'local', created.id]);
  assert.deepEqual(result.broadcasts.scene, ['existing', 'new']);
  assert.deepEqual(p.broadcasts.scene, ['existing']);
  p.theatre.actors.actor.scene = 'missing';
  assert.throws(() => compileSource(p, source, { scoped: true }), /Cannot register message/);
  const missingOrder = project(); delete missingOrder.variable_order;
  assert.throws(() => compileSource(missingOrder, parseJavaScript(missingOrder, 'actors', 'actor', 'let created = 1;'), { scoped: true }), /variable_order must be an array/);
  const missingBroadcasts = project(); delete missingBroadcasts.broadcasts;
  assert.throws(() => compileSource(missingBroadcasts, parseJavaScript(missingBroadcasts, 'actors', 'actor', 'onMessage("new", () => {});'), { scoped: true }), /broadcasts registry is required/);
});

test('list APIs resolve global lists by ID and create connected list blocks', () => {
  const p = project();
  p.variables.list = { id: 'list', name: 'items', is_global: true, type: 'list', value: [] };
  const code = 'onStart(() => { appendList("list", 3); insertList("list", 1, listLength("list")); score = listItem("list", 1); deleteListItem("list", 1); clearList("list"); });';
  const source = parseJavaScript(p, 'actors', 'actor', code);
  const output = compileSource(p, source, { scoped: true });
  const types = Object.values(output.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['lists_append', 'lists_insert_value', 'lists_length', 'lists_get_value', 'lists_delete']) assert.ok(types.includes(type));
  assert.doesNotThrow(() => decompileEntity(output, 'actors', 'actor'));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { clearList("missing"); });'), /Unknown global list ID/);
});

test('backdrop events, scene switches and broadcasts compile and validate scene IDs', () => {
  const p = project();
  p.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onBackdropChange("scene", () => { broadcastAndWait("go & wait"); switchScreen("scene"); });');
  const output = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(output, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { switchScreen("missing"); });'), /Unknown scene missing/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onBackdropChange("missing", () => {});'), /Unknown scene missing/);
});

test('logical conditions preserve short-circuit order around list reads', () => {
  const p = project(); p.variables.list = { id: 'list', name: 'items', type: 'list', is_global: true, value: [] };
  const code = 'onStart(() => { if (listLength("list") > 0 && equals(listItem("list", 1), 3)) { penDown(); } else { penUp(); } });';
  const source = parseJavaScript(p, 'actors', 'actor', code);
  const first = source.entities[0].scripts[0].body[0];
  assert.equal(first.test.left.type, 'listLength');
  assert.equal(first.then[0].test.left.type, 'listValue');
  assert.equal(first.else[0].type, 'penUp');
  const output = compileSource(p, source, { scoped: true });
  const decoded = decompileEntity(output, 'actors', 'actor').entities[0].scripts[0].body[0];
  assert.equal(decoded.test.left.type, 'listLength');
  assert.equal(decoded.then[0].test.left.type, 'listValue');
  assert.equal(decoded.else[0].type, 'penUp');
  const or = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (score > 0 || equals(listItem("list", 1), 3)) { penDown(); } });');
  assert.equal(or.entities[0].scripts[0].body[0].else[0].test.left.type, 'listValue');
});

test('mixed logical conditions execute one branch with JavaScript short-circuit order', () => {
  const p = project();
  for (const condition of [
    '(keyPressed("1") && keyPressed("2")) || keyPressed("3")',
    'keyPressed("1") && (keyPressed("2") || keyPressed("3"))'
  ]) {
    const source = parseJavaScript(p, 'actors', 'actor', `onStart(() => { if (${condition}) { penDown(); } else { penUp(); } });`);
    const root = source.entities[0].scripts[0].body[0];
    for (let bits = 0; bits < 8; bits++) {
      const values = [!!(bits & 1), !!(bits & 2), !!(bits & 4)];
      const actualOrder = [], expectedOrder = [], actions = [];
      const key = (index, order) => { order.push(String(index + 1)); return values[index]; };
      const [a, b, c] = [0, 1, 2].map(index => () => key(index, expectedOrder));
      const wanted = condition.startsWith('(') ? (a() && b()) || c() : a() && (b() || c());
      const run = statements => { for (const statement of statements) {
        if (statement.type === 'if') run(key(Number(statement.test.key) - 1, actualOrder) ? statement.then : statement.else || []);
        else actions.push(statement.type);
      } };
      run([root]);
      assert.equal(actions.length, 1);
      assert.equal(actions[0], wanted ? 'penDown' : 'penUp');
      assert.deepEqual(actualOrder, expectedOrder);
    }
  }
  const oversized = Array(258).fill('keyPressed("1")').join(' && ');
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { if (${oversized}) {} });`), /Condition is too complex/);
});

test('rejects known text concatenation and inherited object names as actions', () => {
  const p = project();
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = "x" + 1; });'), /Text concatenation with \+ is unsupported/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = username() + "x"; });'), /Text concatenation with \+ is unsupported/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = answer() + 1; });'), /Text concatenation with \+ is unsupported/);
  for (const call of ['toString()', 'constructor(1)', 'valueOf()']) assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { ${call}; });`), /Unsupported call/);
  const source = parseJavaScript(p, 'actors', 'actor', 'function toString() { penUp(); } onStart(() => { toString(); });');
  assert.doesNotThrow(() => compileSource(p, source, { scoped: true }));
});

test('rejects statically nonfinite repeat counts that could loop forever', () => {
  const p = project();
  for (const count of ['1 / 0', '0 / 0', '(1e308 * 1e308)']) assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { repeat(${count}, () => { penUp(); }); });`), /Repeat count must not be NaN or infinite/);
  assert.doesNotThrow(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { repeat(score, () => { penUp(); }); });'));
});

test('mouse coordinates compile to native blocks and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { moveTo(mouseX(), mouseY()); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.deepEqual(Object.values(result.theatre.actors.actor.block_data_json.blocks).filter(b => b.type === 'get_mouse_info').map(b => b.fields.position).sort(), ['x', 'y']);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = mouseX(1); });'), /Unsupported expression/);
});

test('face recognition blocks compile and decompile with their native types', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { captureFace(); score = faceAge(); ask(joinText(faceEmotion(), faceShape())); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['capture_or_upload_face_pic', 'get_face_age', 'get_emotion_result', 'get_face_shape_result']) assert.ok(types.includes(type));
});

test('face predicates validate options and round trip through native blocks', () => {
  const p = project();
  const text = 'onStart(() => { if (faceEmotionIs("happy") && faceShapeIs("round")) { score = 1; } if (faceGenderIs("male") || faceGlassesIs("none")) { score = 2; } });';
  const source = parseJavaScript(p, 'actors', 'actor', text);
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['get_emotion', 'get_face_shape', 'get_gender', 'get_glasses']) assert.ok(types.includes(type));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (faceEmotionIs("wrong")) {} });'), /Invalid faceEmotionIs option/);
});

test('camera controls and motion sensor validate and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cameraOn(); cameraOpacity(50); score = cameraMotion("stage", "motion"); score = cameraMotion("__self", "direction"); cameraOff(); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = cameraMotion("stage", "bad"); });'), /cameraMotion requires/);
});

test('camera data permits another actor in the current scene only', () => {
 const p=project(); p.theatre.actors.other.scene='scene';
 const source=parseJavaScript(p,'actors','actor','onStart(() => { score = cameraMotion("other", "motion"); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 p.theatre.actors.other.scene='another';
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { score = cameraMotion("other", "motion"); });'),/valid target/);
});
