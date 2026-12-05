'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { importBcm4 } = require('../src/project/import-project');
const { switchEntityMode } = require('./native-project-manager');

test('mode switch explicitly takes over one entity and can return it to template blocks', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-mode-'));
  try {
    const source = path.join(dir, 'source.bcm4');
    fs.writeFileSync(source, JSON.stringify({theatre:{actors:{a:{name:'A',block_data_json:{blocks:{},connections:{},comments:{}}}},scenes:{s:{name:'S',block_data_json:{blocks:{},connections:{},comments:{}}}}}}));
    const projectDir = path.join(dir, 'project'); importBcm4(source, projectDir);
    const configPath = path.join(projectDir, 'work.json');
    let configText = fs.readFileSync(configPath,'utf8'), picks = [], confirm = '切换';
    const configDoc = {uri:{scheme:'file',fsPath:configPath},version:1,isDirty:false,getText:()=>configText,positionAt:value=>value,save:async()=>{fs.writeFileSync(configPath,configText);return true;}};
    class WorkspaceEdit { constructor(){this.ops=[];} createFile(uri,options){this.ops.push({type:'create',uri,options});} insert(uri,position,text){this.ops.push({type:'insert',uri,position,text});} replace(uri,range,text){this.ops.push({type:'replace',uri,text});} }
    class Range { constructor(start,end){this.start=start;this.end=end;} }
    class Position { constructor(line,character){this.line=line;this.character=character;} }
    const vscode={Uri:{file:fsPath=>({scheme:'file',fsPath})},WorkspaceEdit,Range,Position,workspace:{openTextDocument:async uri=> uri.fsPath===configPath?configDoc:{isDirty:false,save:async()=>true},applyEdit:async edit=>{for(const op of edit.ops){if(op.type==='create'){fs.writeFileSync(op.uri.fsPath,'',{flag:'wx'});}if(op.type==='insert')fs.writeFileSync(op.uri.fsPath,op.text);if(op.type==='replace'){configText=op.text;configDoc.version++;}}return true;}},window:{showQuickPick:async items=>picks.shift()(items),showWarningMessage:async()=>confirm,showTextDocument:async()=>{},showInformationMessage:()=>{}}};
    picks=[items=>items.find(item=>item.entity.kind==='actors')];
    await switchEntityMode(vscode,{scheme:'file',fsPath:configPath});
    let manifest=JSON.parse(configText), actor=manifest.entities.find(entity=>entity.kind==='actors');
    assert.equal(actor.mode,'code');
    assert.equal(fs.readFileSync(path.join(projectDir,actor.file),'utf8').includes('onStart'),true);
    picks=[items=>items.find(item=>item.entity.kind==='actors')];
    await switchEntityMode(vscode,{scheme:'file',fsPath:configPath});
    manifest=JSON.parse(configText); actor=manifest.entities.find(entity=>entity.kind==='actors');
    assert.equal(actor.mode,'blocks');
    assert.equal(fs.readFileSync(path.join(projectDir,actor.file),'utf8').includes('onStart'),true);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
