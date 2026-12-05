'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildItems,signatureAt}=require('./completions');
const catalog=require('./api-catalog.json');
const grammar=require('./syntaxes/kitten4.tmLanguage.json');
const config=require('./language-configuration.json');
const {memberContext,classContext,oopSignature}=require('./oop-completions');
const acorn=require('acorn');
test('catalog exposes known APIs with callback snippets and native comment syntax',()=>{
 class CompletionItem{constructor(label,kind){this.label=label;this.kind=kind;}}
 class SnippetString{constructor(value){this.value=value;}}
 class MarkdownString{constructor(value){this.value=value;}}
 const items=buildItems({CompletionItem,SnippetString,MarkdownString,CompletionItemKind:{Function:1}});
 assert.equal(new Set(catalog).size,catalog.length);assert.ok(catalog.includes('setEffect'));assert.ok(catalog.includes('onCondition'));
 assert.match(items.find(x=>x.label==='onStart').insertText.value,/\(\) =>/);
 assert.match('onStart(',new RegExp(grammar.patterns[0].match));
 assert.equal(config.comments.lineComment,'//');assert.deepEqual(config.comments.blockComment,['/*','*/']);
});
test('signature help tracks nested expressions and ignores string commas',()=>{
 const result=signatureAt('listIndexOf("a,b", nested(1, 2), ');
 assert.equal(result.name,'listIndexOf');assert.equal(result.argument,2);
 assert.equal(signatureAt('// setEffect('),undefined);
 assert.equal(signatureAt('unknown('),undefined);
});
test('OOP completion infers only simple local new and alias references',()=>{
 const source='class Counter { value = 0; constructor(n) { this.value = n; } add(n) { this.value += n; } }\nonStart(() => { let first = new Counter(1); let alias = first; alias.; });';
 const pos=source.indexOf('alias.;')+'alias.'.length;
 assert.deepEqual(memberContext(source,pos,acorn).info.members.map(x=>x.name),['value','add']);
 const unknown=source.replace('let alias = first;', 'let alias = unknown;');
 assert.equal(memberContext(unknown,unknown.indexOf('alias.;')+6,acorn).info,undefined);
 const changed=source.replace('alias.;','alias = 3; alias.;');
 assert.equal(memberContext(changed,changed.lastIndexOf('alias.;')+6,acorn).info,undefined);
 const valid=source.replace('alias.;','alias.value;');
 const thisPos=valid.indexOf('this.value')+5;
 assert.equal(memberContext(valid,thisPos,acorn).info.name,'Counter');
});
test('OOP constructor completion and method signature use declared class',()=>{
 const source='class Counter { value = 0; constructor(n) {} add(n) {} } onStart(() => { let first = new Counter(1); first.add(3); let next = new ; });';
 const pos=source.lastIndexOf('new ')+4;
 assert.deepEqual(classContext(source,pos,acorn).map(x=>x.name),['Counter']);
 const complete=source.replace('new ;','new Counter();');
 const call=signatureAt(complete.slice(0,complete.indexOf('first.add(3)')+'first.add('.length),true);
 assert.deepEqual(oopSignature(complete,complete.indexOf('first.add(3)')+10,call,acorn),{name:'first.add',params:['n'],argument:0});
});
test('OOP completion and signature include no-argument return methods',()=>{
 const source='class Counter { value = 1; getValue() { return this.value; } } onStart(() => { let first = new Counter(); first.; });';
 const pos=source.indexOf('first.;')+'first.'.length;
 assert.ok(memberContext(source,pos,acorn).info.members.some(m=>m.name==='getValue'));
 const complete=source.replace('first.;','first.getValue();');
 const offset=complete.indexOf('first.getValue(')+'first.getValue('.length;
 const call=signatureAt(complete.slice(0,offset),true);
 assert.deepEqual(oopSignature(complete,offset,call,acorn).params,[]);
});
test('OOP signature includes parameters of pure return methods',()=>{
 const source='class C { x = 0; sum(a, b) { return a + b + this.x; } } onStart(() => { let c = new C(); c.sum(1, 2); });';
 const offset=source.indexOf('c.sum(1, 2)')+'c.sum(1, '.length;
 const call=signatureAt(source.slice(0,offset),true);
 assert.deepEqual(oopSignature(source,offset,call,acorn),{name:'c.sum',params:['a','b'],argument:1});
});
test('OOP signature help works while typing incomplete calls',()=>{
 const prefix='class Counter { value = 0; constructor(n) {} add(n) {} } onStart(() => { const first = new Counter(1); ';
 for (const [callText,expected] of [['first.add(', 'first.add'],['new Counter(', 'new Counter']]) {
  const before=prefix+callText, source=before+'; });';
  const call=signatureAt(before,true);
  assert.deepEqual(oopSignature(source,before.length,call,acorn),{name:expected,params:['n'],argument:0});
 }
});
