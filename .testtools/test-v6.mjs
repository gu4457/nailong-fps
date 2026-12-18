import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
}

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });
const errors = [], external = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('request', r => {
  const u = r.url();
  if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
});
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2200);

const boot = await page.evaluate(() => ({
  state: window.__game?.state,
  version: document.querySelector('#version-tag')?.textContent,
  slots: [...document.querySelectorAll('.wc-slot')].map(e => e.textContent.trim()),
  scope: !!document.getElementById('scope'),
  viewmodels: window.__game?.viewmodels?.length,
  weapons: window.__game?.weapons?.map(w => w.id),
  fatal: document.body.innerText.includes('游戏启动失败'),
}));
check('启动正常且版本为 V6', boot.state === 'menu' && /V6/.test(boot.version || '') && !boot.fatal, JSON.stringify(boot));
check('四把武器与四个 HUD 槽位齐全', boot.slots.length === 4 && boot.weapons?.join(',') === 'rifle,shotgun,sniper,knife', JSON.stringify(boot.slots));

// 三种模式都能使用四把武器
for (const mode of ['tdm', 'milk', 'bio']) {
  const r = await page.evaluate((m) => {
    const g = window.__game;
    g.setMode(m); g.start();
    g.switchWeapon(2); g.stepTime(0.5);
    const sniper = g.player.weaponIdx === 2 && g.player.mags[2] === 5;
    g.switchWeapon(3); g.stepTime(0.5);
    const knife = g.player.weaponIdx === 3 && document.getElementById('ammo-mag').textContent === '∞';
    return { mode: g.mode, sniper, knife };
  }, mode);
  check(`${mode} 模式可切换狙击枪与匕首`, r.sniper && r.knife, JSON.stringify(r));
}

// 狙击枪：开镜倍率 + 高伤 + 消耗弹药
await page.evaluate(() => { const g = window.__game; g.setMode('tdm'); g.start(); g.switchWeapon(2); });
await page.keyboard.down('KeyQ'); // 触发一次按键（Q 循环）后恢复
await page.keyboard.up('KeyQ');
const sniper = await page.evaluate(() => {
  const g = window.__game;
  g.switchWeapon(2);
  const idx = g.bots.findIndex(b => b.team === 'red' && b.alive);
  const b = g.bots[idx];
  b.invulnUntil = 0;
  g.teleport(b.x, b.z + 4, 0, 0);
  g.stepTime(0.6);
  g.lookAtBot(idx);
  const hp0 = b.hp;
  const mag0 = g.player.mags[2];
  g.fireOnce();
  const fov = g.camera.fov;
  g.G.mouse.aiming = true;
  g.stepTime(0.6);
  const scopeOn = !document.getElementById('scope').classList.contains('hidden');
  const adsFov = g.camera.fov;
  g.G.mouse.aiming = false;
  return { hp0, hp1: b.hp, mag0, mag1: g.player.mags[2], fov, adsFov, scopeOn, adsCfg: g.weapons[2].adsFov };
});
check('狙击枪高伤害且消耗弹药', sniper.hp0 - sniper.hp1 >= 90 && sniper.mag1 === sniper.mag0 - 1, JSON.stringify(sniper));
check('狙击枪开镜大幅缩小 FOV 并显示狙击镜', sniper.adsFov < sniper.fov - 25 && sniper.adsCfg === 24 && sniper.scopeOn, JSON.stringify(sniper));

// 匕首：近距离高伤 + 不消耗弹药 + 远距离打不到
const knife = await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.switchWeapon(3);
  const idx = g.bots.findIndex(b => b.team === 'red' && b.alive);
  const b = g.bots[idx];
  b.invulnUntil = 0; b.hp = 100;
  const farX = b.x, farZ = b.z;
  g.teleport(farX, farZ + 14, 0, 0);
  g.lookAtBot(idx);
  g.stepTime(0.5);
  const hpFar = b.hp;
  g.fireOnce();
  const hpAfterFar = b.hp;
  g.teleport(farX, farZ + 1.9, 0, 0);
  g.lookAtBot(idx);
  g.stepTime(0.5);
  const mag0 = g.player.mags[3];
  g.player.nextFireAt = 0;
  g.fireOnce();
  return { hpFar, hpAfterFar, hpNear: b.hp, mag0, mag1: g.player.mags[3], ammo: document.getElementById('ammo-mag').textContent };
});
check('匕首近战造成伤害且远距离无效', knife.hpFar === knife.hpAfterFar && knife.hpNear <= 45, JSON.stringify(knife));
check('匕首无弹药消耗且显示 ∞', knife.mag0 === knife.mag1 && knife.ammo === '∞', JSON.stringify(knife));

// 数字键 / Q / 滚轮切换
const keys = await page.evaluate(() => { window.__game.start(); return window.__game.player.weaponIdx; });
await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' })); window.__game.stepTime(0.5); });
const k3 = await page.evaluate(() => window.__game.player.weaponIdx);
await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit4' })); window.__game.stepTime(0.5); });
const k4 = await page.evaluate(() => window.__game.player.weaponIdx);
await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); window.__game.stepTime(0.5); });
const q = await page.evaluate(() => window.__game.player.weaponIdx);
check('数字键 3/4 与 Q 循环切枪正常', k3 === 2 && k4 === 3 && q === 0, JSON.stringify({ keys, k3, k4, q }));

// 感染玩家后 G 仍是僵尸扑击，不被匕首影响
const infect = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.infectPlayer(); g.stepTime(1);
  g.switchWeapon(3); g.stepTime(0.5);
  g.bioPounce();
  return { zombie: g.player.bioZombie, cd: g.bioPounceCd, weapon: g.player.weaponIdx };
});
check('感染后 G 键扑击与匕首共存不冲突', infect.zombie && infect.cd >= 5.9 && infect.weapon === 3, JSON.stringify(infect));

// 截图（狙击枪开镜）
await page.evaluate(() => {
  const g = window.__game;
  g.setMode('tdm'); g.start(); g.switchWeapon(2);
  g.G.mouse.aiming = true; g.stepTime(0.8);
});
await sleep(350);
await page.screenshot({ path: path.join(here, 'v6-play.png') });
check('截图已保存', fs.existsSync(path.join(here, 'v6-play.png')));
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== V6 测试：${pass}/${results.length} 通过 ====`);
if (errors.length) console.log('错误:', errors.slice(0, 10));
await browser.close();
process.exit(pass === results.length ? 0 : 1);
