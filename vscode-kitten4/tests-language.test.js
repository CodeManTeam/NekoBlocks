'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildItems,signatureAt}=require('./completions');
const catalog=require('./api-catalog.json');
const grammar=require('./syntaxes/kitten4.tmLanguage.json');
const config=require('./language-configuration.json');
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
