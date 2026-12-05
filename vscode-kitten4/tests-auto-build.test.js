'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAutoBuild } = require('./auto-build');

test('saved project builds, preserves stale output on errors and refuses external edits', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-auto-'));
  try {
    const config = path.join(dir, 'work.json'), source = path.join(dir, 'actor.kitten.js');
    fs.writeFileSync(config, JSON.stringify({version:1,name:'Test',scenes:[{name:'Main',actors:[{name:'Actor',file:'actor.kitten.js'}]}]}));
    fs.writeFileSync(source, 'onStart(() => { changeX(1); });');
    const errors = [], status = {show() {}, dispose() {}};
    const vscode = { StatusBarAlignment:{Left:1}, workspace:{textDocuments:[]}, window:{createStatusBarItem:()=>status,showErrorMessage:message=>errors.push(message)} };
    const load = (_vscode,name) => require(`../src/project/${name}`);
    const auto = createAutoBuild(vscode, load);
    const save = file => auto.onSave({uri:{scheme:'file',fsPath:file}});
    const output = path.join(dir,'dist','work.bcm4');
    save(config); await auto.whenIdle();
    const first = fs.readFileSync(output,'utf8');
    assert.ok(JSON.parse(first).theatre);
    assert.match(status.text, /已构建/);
    fs.writeFileSync(source, 'onStart(() => { changeX(2); });');
    save(source); await auto.whenIdle();
    const second = fs.readFileSync(output,'utf8');
    assert.notEqual(second, first);
    fs.writeFileSync(source, 'onStart(() => { invalid(); });');
    save(source); await auto.whenIdle();
    assert.equal(fs.readFileSync(output,'utf8'), second);
    assert.match(status.text, /过期/);
    fs.writeFileSync(output, 'external');
    fs.writeFileSync(source, 'onStart(() => {});');
    save(source); await auto.whenIdle();
    assert.equal(fs.readFileSync(output,'utf8'), 'external');
    assert.match(errors.at(-1), /不会覆盖/);
    auto.dispose();
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('auto build refuses unowned outputs and references outside the project', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-auto-boundary-'));
  try {
    const config = path.join(dir, 'work.json'), source = path.join(dir, 'actor.kitten.js');
    const outputDir = path.join(dir, 'dist'); fs.mkdirSync(outputDir);
    const output = path.join(outputDir, 'work.bcm4'); fs.writeFileSync(output, 'user-owned');
    fs.writeFileSync(config, JSON.stringify({version:1,name:'Test',scenes:[{name:'Main',actors:[{name:'Actor',file:'actor.kitten.js'}]}]}));
    fs.writeFileSync(source, 'onStart(() => {});');
    const errors = [], status = {show() {}, dispose() {}};
    const vscode = { StatusBarAlignment:{Left:1}, workspace:{textDocuments:[]}, window:{createStatusBarItem:()=>status,showErrorMessage:message=>errors.push(message)} };
    const load = (_vscode,name) => require(`../src/project/${name}`);
    const auto = createAutoBuild(vscode, load);
    auto.onSave({uri:{scheme:'file',fsPath:source}}); await auto.whenIdle();
    assert.equal(fs.readFileSync(output,'utf8'), 'user-owned');
    assert.match(status.text, /已有文件未更改/);
    assert.match(errors.at(-1), /不会覆盖/);
    fs.unlinkSync(output);
    const outside = path.join(path.dirname(dir), `${path.basename(dir)}-outside.kitten.js`);
    fs.writeFileSync(outside, 'onStart(() => {});');
    try {
      fs.writeFileSync(config, JSON.stringify({version:1,name:'Test',scenes:[{name:'Main',actors:[{name:'Actor',file:`../${path.basename(outside)}`}]}]}));
      auto.onSave({uri:{scheme:'file',fsPath:config}}); await auto.whenIdle();
      assert.equal(fs.existsSync(output), false);
      assert.match(errors.at(-1), /越过项目目录/);
    } finally { fs.rmSync(outside,{force:true}); }
    auto.dispose();
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
