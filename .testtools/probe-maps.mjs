import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox','--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.goto('file:///' + html.replace(/\\/g,'/'), { waitUntil: 'load' });
await new Promise(r=>setTimeout(r,1800));
const boot = await page.evaluate(() => ({ state: window.__game.state, version: document.getElementById('version-tag').textContent, maps: window.__game.maps }));
console.log('boot', JSON.stringify(boot));
for (const key of ['ship', 'harbor', 'ice']) {
  const r = await page.evaluate((key) => {
    const g = window.__game;
    const set = g.setMap(key);
    const m = g.map;
    // 出生点是否可站立
    const spawnOk = [...m.blueSpawns, ...m.redSpawns].map(([x, z]) => !g.solids.some(s => x > s.minX - 0.46 && x < s.maxX + 0.46 && z > s.minZ - 0.46 && z < s.maxZ + 0.46 && s.maxY > 0.5));
    // 路径连通性
    const paths = g.pathTest();
    const badPaths = paths.filter(p => p.len < 0);
    // 拾取点是否卡在实体里
    const pkBad = g.pickups.filter(pk => g.solids.some(s => pk.x > s.minX - 0.2 && pk.x < s.maxX + 0.2 && pk.z > s.minZ - 0.2 && pk.z < s.maxZ + 0.2 && s.maxY > pk.baseY + 0.3));
    return { set, m, spawnOk, paths: paths.length, badPaths, pkBad: pkBad.map(p => [p.x, p.z]), nav: g.navStats(), destr: g.props.length };
  }, key);
  console.log(key, JSON.stringify(r));
}
console.log('errs', JSON.stringify(errs.slice(0, 10)));
await browser.close();
