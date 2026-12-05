const fs = require('node:fs');
const editor = process.argv[2];
if (!editor) throw new Error('Usage: node tools/block-inventory.js <kitten-editor-bundle.js>');
const text = fs.readFileSync(editor, 'utf8');
const compiler = fs.readFileSync('src/compiler/source-compiler.js', 'utf8');
const entries = new Map();
for (const match of text.matchAll(/\b[A-Za-z_$][\w$]*\.([a-zA-Z][\w]*)=\{type:"([a-zA-Z][\w]*)"/g)) {
  if (match[1] !== match[2]) continue;
  const type = match[1];
  entries.set(type, { type, mentionedInCompiler: compiler.includes(`'${type}'`) });
}
const items = [...entries.values()].sort((a,b) => a.type.localeCompare(b.type));
process.stdout.write(JSON.stringify({ method: 'Static scan of literal Blockly definitions; dynamic definitions may be missed. Compiler mentions are candidates, not proof of support.', count: items.length, mentioned: items.filter(x => x.mentionedInCompiler).length, items }, null, 2) + '\n');
