import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const modules = ['math.js', 'scales.js', 'transforms.js', 'renderers.js', 'annotations.js', 'engine.js'];
const parts = modules.map((file) => {
  const fullPath = path.join(root, 'src/js/chart', file);
  return `  // --- ${file} ---\n` + fs.readFileSync(fullPath, 'utf8').trim();
});

const bundle = [
  '/* KAUI Chart v2: dependency-free Universal Multi-Layer Canvas 2D Engine. */',
  '(function (global) {',
  "  'use strict';",
  '  var K = {};',
  '',
  parts.join('\n\n'),
  '})(typeof window !== \'undefined\' ? window : globalThis);',
  ''
].join('\n');

// Safe whitespace/comment compaction that preserves string literals and regexes
function minifyConservative(source) {
  const lines = source.split('\n');
  const out = [];
  let inBlock = false;
  for (let line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (inBlock) {
      const end = trimmed.indexOf('*/');
      if (end !== -1) {
        inBlock = false;
        const rest = trimmed.slice(end + 2).trim();
        if (rest) out.push(rest);
      }
      continue;
    }
    if (trimmed.startsWith('/*')) {
      const end = trimmed.indexOf('*/', 2);
      if (end === -1) {
        inBlock = true;
        continue;
      }
      const rest = trimmed.slice(end + 2).trim();
      if (rest) out.push(rest);
      continue;
    }
    if (trimmed.startsWith('//')) continue;
    out.push(trimmed);
  }
  return out.join('\n') + '\n';
}

const minBundle = minifyConservative(bundle);
// Syntax check both outputs
new Function(bundle);
new Function(minBundle);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'src/js/kaui-chart.js'), bundle, 'utf8');
fs.writeFileSync(path.join(root, 'dist/kaui-chart.js'), bundle, 'utf8');
fs.writeFileSync(path.join(root, 'dist/kaui-chart.min.js'), minBundle, 'utf8');

console.log(
  `[build:chart:js] Built src/js/kaui-chart.js & dist/kaui-chart.js (${bundle.length} B), dist/kaui-chart.min.js (${minBundle.length} B).`
);
