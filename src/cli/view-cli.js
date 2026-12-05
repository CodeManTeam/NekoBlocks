const { exportViews } = require('../project/workspace-view');
try {
  const [source, output] = process.argv.slice(2);
  if (!source || !output || process.argv.length !== 4) throw new Error('Usage: node src/cli/view-cli.js <export-directory> <new-view-directory>');
  const entries = exportViews(source, output);
  console.log(`Exported ${entries.length} views, ${entries.reduce((sum, item) => sum + item.blocks, 0)} blocks`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
