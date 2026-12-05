'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { findWorkForSource, manageWork } = require('./work-manager');

test('finds the project containing an actor script, not an unrelated source', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-find-'));
  try {
    fs.mkdirSync(path.join(dir, 'actors'));
    fs.writeFileSync(path.join(dir, 'work.json'), JSON.stringify({scenes:[{file:'scene.js', actors:[{file:'actors/player.kitten.js'}]}]}));
    assert.equal(findWorkForSource(path.join(dir, 'actors/player.kitten.js')), path.join(dir, 'work.json'));
    assert.equal(findWorkForSource(path.join(dir, 'actors/other.kitten.js')), undefined);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});

test('project management edits variables and scene order in the open document', async () => {
  const config={version:1,scenes:[{name:'A',actors:[]},{name:'B',actors:[]}]};
  let text=JSON.stringify(config), picks=[];
  const doc={version:1,getText:()=>text,positionAt:value=>value};
  class WorkspaceEdit { replace(_uri,_range,value){this.value=value;} }
  class Range { constructor(start,end){this.start=start;this.end=end;} }
  const vscode={WorkspaceEdit,Range,workspace:{openTextDocument:async()=>doc,applyEdit:async edit=>{text=edit.value;doc.version++;return true;}},window:{showQuickPick:async options=>picks.shift()(options),showInputBox:async()=> 'count',showTextDocument:async()=>{},showInformationMessage:()=>{}}};
  picks=[items=>items.find(x=>x.id==='variables'),items=>items[0],items=>items[0],items=>items[0]];
  let calls=0;vscode.window.showInputBox=async()=>++calls===1?'count':'3';
  await manageWork(vscode,{scheme:'file',fsPath:'work.json'});
  assert.deepEqual(JSON.parse(text).variables,[{name:'count',value:3}]);
  picks=[items=>items.find(x=>x.id==='scenes'),items=>items[1],items=>items[0]];
  await manageWork(vscode,{scheme:'file',fsPath:'work.json'});
  assert.deepEqual(JSON.parse(text).scenes.map(x=>x.name),['B','A']);
});

test('variable and list monitor settings become project initial properties', async () => {
  const { createStageProject } = require('../src/project/stage-project');
  const config = {version:1,name:'Monitor',variables:[{name:'score',value:0},{id:'items',name:'items',type:'list',value:[1]}],scenes:[{name:'Main',actors:[]}]};
  let text=JSON.stringify(config), picks=[], inputs=[];
  const doc={version:1,getText:()=>text,positionAt:value=>value};
  class WorkspaceEdit { replace(_uri,_range,value){this.value=value;} }
  class Range { constructor(start,end){this.start=start;this.end=end;} }
  const vscode={WorkspaceEdit,Range,workspace:{openTextDocument:async()=>doc,applyEdit:async edit=>{text=edit.value;doc.version++;return true;}},window:{showQuickPick:async options=>picks.shift()(options),showInputBox:async()=>inputs.shift(),showTextDocument:async()=>{},showInformationMessage:()=>{}}};
  async function edit(index, action, values) {
    picks=[items=>items.find(x=>x.id==='variables'),items=>items[0],items=>items[index+1],items=>items.find(x=>x.id===action)];
    inputs=values; await manageWork(vscode,{scheme:'file',fsPath:'work.json'});
  }
  await edit(0,'position',['120','-40']);
  await edit(1,'offset',['15','25']);
  const parsed=JSON.parse(text);
  assert.deepEqual(parsed.variables[0].position,{x:120,y:-40});
  assert.deepEqual(parsed.variables[1].offset,{x:15,y:25});
  const project=createStageProject(parsed,()=>'',()=>{});
  const score=Object.values(project.variables).find(v=>v.name==='score');
  assert.deepEqual(score.position,{x:120,y:-40});
  assert.deepEqual(project.variables.items.offset,{x:15,y:25});
  assert.deepEqual(Object.keys(Object.values(project.theatre.scenes)[0].block_data_json.blocks),[]);
});
