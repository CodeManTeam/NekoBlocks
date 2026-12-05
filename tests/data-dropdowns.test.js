const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const { decompileEntity } = require('../src/compiler/source-decompiler');
const { specs, actions } = require('../src/blocks/data-blocks');
function template() { const ws=()=>({blocks:{},connections:{},comments:{}});return {variable_order:['v'], broadcasts:{scene:[]}, variables:{v:{id:'v',name:'v',is_global:true,type:'any',value:0}}, theatre:{actors:{actor:{scene:'scene',block_data_json:ws()}},scenes:{scene:{block_data_json:ws()}}}}; }
test('all declared operator and sensor dropdown values survive a round trip', () => {
  const p=template();
  for (const [name,spec] of Object.entries(specs)) {
    if (!spec.values) continue;
    for (const value of spec.values) {
      const args=[JSON.stringify(value), ...spec.inputs.map(([, ,type]) => type === 'number' ? '2' : type === 'boolean' ? "boolValue('TRUE')" : "'abc'")];
      const expr=`${name}(${args.join(',')})`;
      const code=spec.boolean ? `onStart(() => { if (${expr}) { v = 1; } });` : `onStart(() => { v = ${expr}; });`;
      const source=parseJavaScript(p,'actors','actor',code), output=compileSource(p,source,{scoped:true});
      assert.deepEqual(decompileEntity(output,'actors','actor'),source,`${name}/${value}`);
    }
  }
  for (const [name,spec] of Object.entries(actions)) for(const value of spec.values) {
    const source=parseJavaScript(p,'actors','actor',`onStart(() => { ${name}('${value}'); });`), output=compileSource(p,source,{scoped:true});
    assert.deepEqual(decompileEntity(output,'actors','actor'),source,`${name}/${value}`);
  }
});
