import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(root, 'src');
const jsDir = path.join(srcDir, 'js');
const outName = process.argv[2] || '奶龙突击队-运输船.html';

const tpl = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');
const css = fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8');
const three = fs.readFileSync(path.join(root, 'vendor', 'three.min.js'), 'utf8');

const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
const jsParts = files.map(f => `\n/* ==================== ${f} ==================== */\n` + fs.readFileSync(path.join(jsDir, f), 'utf8'));
const js = `(function(){\n'use strict';\n${jsParts.join('\n')}\n})();`;

const safeThree = three.replace(/<\/script/gi, '<\\/script');
const safeJs = js.replace(/<\/script/gi, '<\\/script');

let html = tpl
  .replace('/*__CSS__*/', () => css)
  .replace('/*__THREE__*/', () => safeThree)
  .replace('/*__JS__*/', () => safeJs);

const outPath = path.join(root, outName);
fs.writeFileSync(outPath, html, 'utf8');
// GitHub Pages 入口：同步输出一份 index.html（与中文文件名成品完全一致）
const indexName = 'index.html';
if (outName !== indexName) fs.writeFileSync(path.join(root, indexName), html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[build] ${outName}${outName !== indexName ? ' + ' + indexName : ''}  ${kb} KB  (js modules: ${files.join(', ')})`);
