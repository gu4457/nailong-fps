import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2200);

// 1) 生化僵尸近景（面向玩家）：静止 + 挥爪中
await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.setMode('bio');
  g.player.invulnUntil = g.G.clock + 999;
  g.teleport(12, 30, 0, 0);
  const z = g.bots.find(b => b.bioZombie && b.alive);
  window.__zc = z;
  z.x = 12; z.z = 27.5; z.feetY = 0; z.yaw = Math.PI; z.path = null;
  z.nextThinkAt = g.G.clock + 999; z.nextShotAt = g.G.clock + 999; z.pounceAt = g.G.clock + 999;
  z.speed = 0; z.stunUntil = g.G.clock + 999;
  g.lookAtBot(g.bots.indexOf(z));
});
await sleep(1600);
await page.screenshot({ path: path.join(here, 'claw-zombie-idle.png') });
await page.screenshot({ path: path.join(here, 'claw-zombie-idle-zoom.png'), clip: { x: 360, y: 160, width: 420, height: 360 } });

await page.evaluate(() => {
  const g = window.__game, z = window.__zc;
  z.clawSwingAt = g.G.animTime; z.clawSwingDir = 1;
});
await sleep(170);
await page.screenshot({ path: path.join(here, 'claw-zombie-swing.png') });
await page.screenshot({ path: path.join(here, 'claw-zombie-swing-zoom.png'), clip: { x: 360, y: 160, width: 420, height: 360 } });

// 2) 感染玩家第一人称爪子
await page.evaluate(() => {
  const g = window.__game;
  g.teleport(12, 30, 0, 0);
  g.infectPlayer();
});
await sleep(500);
await page.screenshot({ path: path.join(here, 'claw-player-view.png') });

await page.evaluate(() => {
  const g = window.__game;
  g.teleport(12, 30, 0, 0);
  g.bioMelee();
});
await sleep(150);
await page.screenshot({ path: path.join(here, 'claw-player-swing.png') });

console.log('errors', errors);
await browser.close();
