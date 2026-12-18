import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function check(name, ok, detail = '') { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`); }
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2000);

// 当前设计（V5 起）：只有带瞄准镜的狙击枪开镜时隐藏枪模型并显示瞄准镜遮罩；
// 步枪 / 霰弹枪开镜保留枪模型、不显示遮罩；匕首开镜不受影响。
for (const [idx, name] of [[0, '步枪'], [1, '霰弹枪']]) {
  const r = await page.evaluate((i) => {
    const g = window.__game;
    g.start(); g.switchWeapon(i); g.stepTime(0.5);
    g.setAim(true); g.stepTime(0.7);
    const adsOn = { adsT: +g.player.adsT.toFixed(2), vmVisible: g.viewmodels[i].group.visible, scopeHidden: document.getElementById('scope').classList.contains('hidden') };
    g.setAim(false); g.stepTime(0.8);
    const adsOff = { adsT: +g.player.adsT.toFixed(2), vmVisible: g.viewmodels[i].group.visible, scopeHidden: document.getElementById('scope').classList.contains('hidden') };
    return { adsOn, adsOff };
  }, idx);
  check(`${name}开镜保留枪模型且不显示瞄准镜遮罩`, r.adsOn.adsT > 0.8 && r.adsOn.vmVisible === true && r.adsOn.scopeHidden === true && r.adsOff.adsT < 0.1 && r.adsOff.vmVisible === true && r.adsOff.scopeHidden === true, JSON.stringify(r));
}
const sniper = await page.evaluate(() => {
  const g = window.__game;
  g.switchWeapon(2); g.stepTime(0.5); g.setAim(true); g.stepTime(0.7);
  const on = { adsT: +g.player.adsT.toFixed(2), vmVisible: g.viewmodels[2].group.visible, scopeHidden: document.getElementById('scope').classList.contains('hidden') };
  g.setAim(false); g.stepTime(0.8);
  const off = { adsT: +g.player.adsT.toFixed(2), vmVisible: g.viewmodels[2].group.visible, scopeHidden: document.getElementById('scope').classList.contains('hidden') };
  return { on, off };
});
check('狙击枪开镜隐藏枪模型并显示瞄准镜遮罩，松开恢复', sniper.on.adsT > 0.8 && sniper.on.vmVisible === false && sniper.on.scopeHidden === false && sniper.off.adsT < 0.1 && sniper.off.vmVisible === true && sniper.off.scopeHidden === true, JSON.stringify(sniper));
const knife = await page.evaluate(() => {
  const g = window.__game;
  g.switchWeapon(3); g.stepTime(0.5); g.setAim(true); g.stepTime(0.7);
  return { adsT: +g.player.adsT.toFixed(2), vmVisible: g.viewmodels[3].group.visible, scopeHidden: document.getElementById('scope').classList.contains('hidden') };
});
check('匕首开镜不隐藏模型', knife.adsT > 0.8 && knife.vmVisible === true && knife.scopeHidden === true, JSON.stringify(knife));
check('无运行时错误', errors.length === 0, errors.slice(0, 3).join(' | '));
const pass = results.filter(r => r.ok).length;
console.log(`\n==== 开镜遮挡验证：${pass}/${results.length} 通过 ====`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
