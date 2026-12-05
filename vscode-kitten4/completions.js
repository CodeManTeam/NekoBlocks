'use strict';
const names=require('./api-catalog.json');
const signatures=require('./api-signatures.json');
const snippets={
  onStart:'onStart(() => {\n\t$0\n});',
  onClick:'onClick(() => {\n\t$0\n});',
  onCloneStart:'onCloneStart(() => {\n\t$0\n});',
  onMessage:'onMessage(${1:"消息"}, () => {\n\t$0\n});',
  onCondition:'onCondition(${1:condition}, () => {\n\t$0\n});',
  repeat:'repeat(${1:10}, () => {\n\t$0\n});',
  repeatTimes:'repeatTimes(${1:10}, () => {\n\t$0\n});',
  repeatUntil:'repeatUntil(${1:condition}, () => {\n\t$0\n});',
  forever:'forever(() => {\n\t$0\n});',
  warp:'warp(() => {\n\t$0\n});'
};
function buildItems(vscode) {
  return names.map(name=>{
    const item=new vscode.CompletionItem(name,vscode.CompletionItemKind.Function);
    const params=signatures[name];item.detail=params?`${name}(${params.join(', ')}) · Kitten4`:'Kitten4 积木 API';
    item.documentation=new vscode.MarkdownString(`Kitten4 积木接口 \`${name}\`。可用参数及限制请参阅项目 API 文档。`);
    const args=params?.map((param,index)=>`\${${index+1}:${param}}`).join(', ');
    item.insertText=new vscode.SnippetString(snippets[name] || (params ? `${name}(${args})$0` : `${name}($0)`));
    return item;
  });
}
// Track balanced delimiters while ignoring strings and comments so commas in
// nested expressions do not change the active argument.
function signatureAt(text) {
  const stack=[]; let quote='',comment='';
  for(let i=0;i<text.length;i++) {
    const c=text[i],next=text[i+1];
    if(comment==='line'){if(c==='\n')comment='';continue;}
    if(comment==='block'){if(c==='*'&&next==='/'){comment='';i++;}continue;}
    if(quote){if(c==='\\'){i++;continue;}if(c===quote)quote='';continue;}
    if(c==='/'&&next==='/'){comment='line';i++;continue;}
    if(c==='/'&&next==='*'){comment='block';i++;continue;}
    if(c==='"'||c==="'"||c==='`'){quote=c;continue;}
    if('([{'.includes(c)) {
      const match=c==='('?/([A-Za-z_$][\w$]*)\s*$/.exec(text.slice(0,i)):null;
      stack.push({open:c,name:match?.[1],argument:0});
    } else if(')]}'.includes(c)) {
      const expected={')':'(',']':'[','}':'{'}[c];if(stack.at(-1)?.open===expected)stack.pop();
    } else if(c===','&&stack.length)stack.at(-1).argument++;
  }
  if(quote||comment)return;
  const call=stack.at(-1);if(!call||call.open!=='('||!Object.hasOwn(signatures,call.name))return;
  return {name:call.name,params:signatures[call.name],argument:call.argument};
}
function signatureProvider(vscode) {
  return {provideSignatureHelp(document,position) {
    const match=signatureAt(document.getText(new vscode.Range(new vscode.Position(0,0),position)));if(!match)return;
    const info=new vscode.SignatureInformation(`${match.name}(${match.params.join(', ')})`);
    info.parameters=match.params.map(p=>new vscode.ParameterInformation(p));
    const help=new vscode.SignatureHelp();help.signatures=[info];help.activeSignature=0;help.activeParameter=Math.min(match.argument,Math.max(0,match.params.length-1));return help;
  }};
}
module.exports={buildItems,signatureAt,signatureProvider};
