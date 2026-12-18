import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox','--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1280,760'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('file:///' + html.replace(/\\/g,'/'), { waitUntil: 'load' });
await sleep(2200);
await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start();
  g.player.invulnUntil = g.G.clock + 999;
  g.teleport(12, 30, 0, 0);
  const z = g.bots.find(b => b.bioZombie && b.alive);
  window.__z = z;
  z.x = 12; z.z = 26.5; z.feetY = 0; z.yaw = Math.PI; z.path = null;
  z.nextThinkAt = g.G.clock + 999; z.nextShotAt = g.G.clock + 999; z.pounceAt = g.G.clock + 999; z.stunUntil = g.G.clock + 999;
  g.lookAtBot(g.bots.indexOf(z));
});
await sleep(2400);
await page.screenshot({ path: path.join(here, 'bio-fix-timer.png') });
// 触发一次扑击，约半程截图
await page.evaluate(() => {
  const g = window.__game, z = window.__z;
  z.stunUntil = 0; z.pounceAt = 0; z.nextShotAt = 0; z.target = { kind: 'player', x: g.player.x, z: g.player.z, feetY: 0 };
  g.bioPounce(g.bots.indexOf(z));
});
await sleep(110);
await page.screenshot({ path: path.join(here, 'bio-fix-dash.png') });
console.log('errors', errors);
await browser.close();
