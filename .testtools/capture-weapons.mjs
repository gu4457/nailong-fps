import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await new Promise(r => setTimeout(r, 2000));
for (const [idx, name] of [[0, 'rifle'], [1, 'shotgun'], [2, 'sniper'], [3, 'knife']]) {
  await page.evaluate((i) => { const g = window.__game; g.start(); g.switchWeapon(i); g.stepTime(0.6); }, idx);
  await new Promise(r => setTimeout(r, 300));
  await page.screenshot({ path: path.join(here, `weapon-${name}.png`) });
}
await browser.close();
console.log('captured');
