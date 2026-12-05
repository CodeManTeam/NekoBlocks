const { parseJavaScript } = require('./javascript-source');
const { compileSource } = require('./source-compiler');

// Each entry is parsed against the preceding result so shared globals are resolved by ID.
function compileJavaScriptProject(template, entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('Project must contain at least one entity');
  let result = structuredClone(template);
  const seen = new Set();
  for (const entry of entries) {
    if (!entry || !['actors', 'scenes'].includes(entry.kind) || typeof entry.id !== 'string' || typeof entry.source !== 'string') throw new Error('Each entry requires kind, id and JavaScript source');
    const key = `${entry.kind}/${entry.id}`;
    if (seen.has(key)) throw new Error(`Duplicate entity ${key}`);
    seen.add(key);
    try {
      const source = parseJavaScript(result, entry.kind, entry.id, entry.source);
      result = compileSource(result, source, { scoped: true });
    } catch (error) { throw new Error(`${entry.label || key}: ${error.message}`); }
  }
  return result;
}

module.exports = { compileJavaScriptProject };
