import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
}
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const errors = [], external = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => { const u = r.url(); if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u); });
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2000);

// 1) 狙击开镜：镜片显示、枪模型隐藏
const sniperAds = await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.switchWeapon(2); g.stepTime(0.5);
  g.setAim(true); g.stepTime(0.6);
  return {
    weapon: g.player.weaponIdx, adsT: +g.player.adsT.toFixed(2),
    scopeHidden: document.getElementById('scope').classList.contains('hidden'),
    allViewHidden: g.viewmodels.every(v => !v.group.visible),
  };
});
check('狙击开镜显示镜片且隐藏枪模型', sniperAds.weapon === 2 && sniperAds.adsT > 0.8 && !sniperAds.scopeHidden && sniperAds.allViewHidden, JSON.stringify(sniperAds));
await page.screenshot({ path: path.join(here, 'fix-scope.png') });

// 2) 开镜 -> 松开 -> 镜筒模型回来
const sniperHip = await page.evaluate(() => {
  const g = window.__game;
  g.setAim(false); g.stepTime(0.8);
  return { adsT: +g.player.adsT.toFixed(2), scopeHidden: document.getElementById('scope').classList.contains('hidden'), vm2: g.viewmodels[2].group.visible };
});
check('松开右键后狙击枪模型恢复', sniperHip.adsT < 0.1 && sniperHip.scopeHidden && sniperHip.vm2, JSON.stringify(sniperHip));

// 3) 匕首切换到其他枪：nextFireAt/semiUsed 不残留，可立即开火
const switchBack = await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.switchWeapon(3); g.stepTime(0.5);
  g.fireOnce(); // 挥砍
  g.switchWeapon(0); g.stepTime(0.5);
  const before = { clock: g.G.clock, next: g.player.nextFireAt };
  g.fireOnce();
  return { before, mag: g.player.mags[0], semi: g.G.mouse.semiUsed, swing: g.player.knifeSwingStart };
});
check('匕首切回步枪可立即开火（无冷却残留）', switchBack.before.next <= switchBack.before.clock && switchBack.mag === 29 && switchBack.swing === -99, JSON.stringify(switchBack));

// 4) 匕首挥砍：伤害延后到挥到位
const swing = await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.switchWeapon(3); g.stepTime(0.5);
  const idx = g.bots.findIndex(b => b.team === 'red' && b.alive);
  const b = g.bots[idx];
  b.invulnUntil = 0; b.hp = 100;
  g.teleport(b.x, b.z + 1.9, 0, 0);
  g.lookAtBot(idx);
  g.stepTime(0.3);
  g.fireOnce();
  const justAfter = { hp: b.hp, swingStart: g.player.knifeSwingStart, hit: g.player.knifeSwingHit };
  g.stepTime(0.1); // 累计约 0.1s，未到 0.16s
  const mid = { hp: b.hp, hit: g.player.knifeSwingHit };
  g.stepTime(0.12); // 超过 0.16s
  const after = { hp: b.hp, hit: g.player.knifeSwingHit };
  return { justAfter, mid, after };
});
check('挥砍刚开始不造成伤害', swing.justAfter.hp === 100 && !swing.justAfter.hit, JSON.stringify(swing.justAfter));
check('挥砍到位后造成伤害（约0.16s）', swing.after.hp <= 45 && swing.after.hit, JSON.stringify(swing));

// 5) 挥砍动画期间 viewmodel 有旋转变化
const anim = await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.switchWeapon(3); g.stepTime(0.5);
  g.fireOnce(); g.stepTime(0.16);
  return { rotY: +g.viewmodels[3].group.rotation.y.toFixed(3), rotZ: +g.viewmodels[3].group.rotation.z.toFixed(3), visible: g.viewmodels[3].group.visible };
});
check('挥砍时匕首模型有动画旋转', anim.visible && Math.abs(anim.rotY) > 0.1, JSON.stringify(anim));

// 需要在 updateViewmodel 里真的加了挥砍动画才会通过；若失败说明动画没接上
await page.screenshot({ path: path.join(here, 'fix-knife.png') });
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== 修复验证：${pass}/${results.length} 通过 ====`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
