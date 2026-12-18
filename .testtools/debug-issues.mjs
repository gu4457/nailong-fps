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
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await new Promise(r => setTimeout(r, 2000));

const state = () => page.evaluate(() => {
  const g = window.__game;
  const vm = g.viewmodels.map(v => ({ visible: v.group.visible, flash: v.flash.visible, aura: v.aura.visible,
    pos: v.group.position.toArray().map(n => +n.toFixed(3)), rot: v.group.rotation.toArray().slice(0,3).map(n => +n.toFixed(3)) }));
  const scope = document.getElementById('scope');
  return {
    weaponIdx: g.player.weaponIdx, switching: g.player.switching, adsT: +g.player.adsT.toFixed(2),
    aiming: g.G.mouse.aiming, flashT: +g.player.flashT.toFixed(3), nextFireAt: +g.player.nextFireAt.toFixed(2), clock: +g.G.clock.toFixed(2),
    scopeHidden: scope.classList.contains('hidden'), scopeDisplay: getComputedStyle(scope).display,
    crosshairOpacity: getComputedStyle(document.getElementById('crosshair')).opacity,
    vm,
  };
});

// 1) 初始步枪开镜
await page.evaluate(() => { const g = window.__game; g.start(); g.setAim(true); g.stepTime(0.6); });
await new Promise(r => setTimeout(r, 300));
console.log('rifle ADS:', JSON.stringify(await state()));
await page.screenshot({ path: path.join(here, 'debug-rifle-ads.png') });

// 2) 切匕首
await page.evaluate(() => { const g = window.__game; g.switchWeapon(3); g.stepTime(0.6); });
await new Promise(r => setTimeout(r, 250));
console.log('knife ADS:', JSON.stringify(await state()));
await page.screenshot({ path: path.join(here, 'debug-knife-ads.png') });

// 3) 切回步枪
await page.evaluate(() => { const g = window.__game; g.switchWeapon(0); g.stepTime(0.6); });
await new Promise(r => setTimeout(r, 250));
console.log('back rifle ADS:', JSON.stringify(await state()));
await page.screenshot({ path: path.join(here, 'debug-back-rifle.png') });

// 4) 匕首攻击后再切回
await page.evaluate(() => { const g = window.__game; g.switchWeapon(3); g.stepTime(0.5); g.fireOnce(); });
await page.evaluate(() => { const g = window.__game; g.switchWeapon(0); g.stepTime(0.6); });
await new Promise(r => setTimeout(r, 250));
console.log('after knife attack back rifle:', JSON.stringify(await state()));
await page.screenshot({ path: path.join(here, 'debug-attack-back.png') });

console.log('errors:', errors.slice(0, 8));
await browser.close();
