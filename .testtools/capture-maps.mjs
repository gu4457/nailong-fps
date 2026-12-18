import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox','--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await page.goto('file:///' + html.replace(/\\/g,'/'), { waitUntil: 'load' });
await sleep(1800);

for (const key of ['harbor', 'ice']) {
  await page.evaluate((key) => { const g = window.__game; g.returnToMenu(); g.setMap(key); }, key);
  await sleep(900);
  await page.screenshot({ path: path.join(here, `map-${key}-menu.png`) });
}
// 码头：出生点视角
await page.evaluate(() => {
  const g = window.__game;
  g.returnToMenu(); g.setMap('harbor'); g.setMode('tdm'); g.startAt(0, 22.5, 0, -0.06);
  g.player.invulnUntil = g.G.clock + 99; g.G.debugFreeze = true;
  document.getElementById('banner').style.display = 'none';
});
await sleep(400);
await page.screenshot({ path: path.join(here, 'map-harbor-view.png') });
// 码头：东侧高台
await page.evaluate(() => {
  const g = window.__game;
  g.G.debugFreeze = false; g.returnToMenu(); g.setMap('harbor'); g.setMode('tdm'); g.startAt(17.4, 2.2, 1.2, -0.22);
  g.player.invulnUntil = g.G.clock + 99; g.player.feetY = 1.6;
  document.getElementById('banner').style.display = 'none';
});
await sleep(350);
await page.evaluate(() => { window.__game.G.debugFreeze = true; });
await sleep(200);
await page.screenshot({ path: path.join(here, 'map-harbor-platform.png') });
// 冰堡：出生点视角
await page.evaluate(() => {
  const g = window.__game;
  g.G.debugFreeze = false; g.returnToMenu(); g.setMap('ice'); g.setMode('tdm'); g.startAt(0, 24.5, 0, -0.05);
  g.player.invulnUntil = g.G.clock + 99; g.G.debugFreeze = true;
  document.getElementById('banner').style.display = 'none';
});
await sleep(400);
await page.screenshot({ path: path.join(here, 'map-ice-view.png') });
// 冰堡：东侧高台看堡垒
await page.evaluate(() => {
  const g = window.__game;
  g.G.debugFreeze = false; g.returnToMenu(); g.setMap('ice'); g.setMode('tdm'); g.startAt(16.2, 2.2, 0.95, -0.16);
  g.player.invulnUntil = g.G.clock + 99; g.player.feetY = 1.6;
  document.getElementById('banner').style.display = 'none';
});
await sleep(350);
await page.evaluate(() => { window.__game.G.debugFreeze = true; });
await sleep(200);
await page.screenshot({ path: path.join(here, 'map-ice-platform.png') });
await browser.close();
