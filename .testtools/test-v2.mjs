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
  crates: window.__game?.props?.filter(p => p.kind === 'crate').length,
  barrels: window.__game?.props?.filter(p => p.kind === 'barrel').length,
  fatal: document.body.innerText.includes('游戏启动失败'),
}));
check('启动进入菜单', boot.state === 'menu' && !boot.fatal, JSON.stringify(boot));
check('版本号显示 V2 或更新', /V[2-6]/.test(boot.version || ''), boot.version);
check('木箱/油桶已注册', boot.crates === 22 && boot.barrels === 6, JSON.stringify(boot));

await page.evaluate(() => window.__game.start());
await sleep(700);
check('开始游戏', await page.evaluate(() => window.__game.state === 'playing'));

// 木箱射击破坏（通过真实射线 + tryShoot）
const crateShot = await page.evaluate(() => {
  const g = window.__game;
  const idx = g.props.findIndex(p => p.kind === 'crate' && p.y === 0);
  const p = g.props[idx];
  g.teleport(p.x, p.z + 4.5, 0, 0);
  g.lookAtProp(idx);
  g.player.mags[g.player.weaponIdx] = 30;
  const before = { alive: p.alive, hp: p.hp, boxDead: p.box.dead, kills: g.fun.crates };
  for (let i = 0; i < 6; i++) { g.lookAtProp(idx); g.fireOnce(); }
  return { before, after: { alive: p.alive, hp: p.hp, boxDead: p.box.dead, kills: g.fun.crates }, idx };
});
check('射击木箱可摧毁', crateShot.before.alive && !crateShot.after.alive && crateShot.after.kills === 1, JSON.stringify(crateShot));
check('木箱破坏后碰撞体失效', crateShot.after.boxDead === true, JSON.stringify(crateShot.after));

// 木箱重生
const crateRespawn = await page.evaluate((idx) => {
  const g = window.__game, p = g.props[idx];
  g.stepTime(19);
  return { alive: p.alive, hp: p.hp, boxDead: p.box.dead, visible: p.mesh.visible };
}, crateShot.idx);
check('木箱定时重生', crateRespawn.alive && crateRespawn.hp > 0 && !crateRespawn.boxDead && crateRespawn.visible, JSON.stringify(crateRespawn));

// 油桶爆炸伤害附近敌人
const barrelBlast = await page.evaluate(() => {
  const g = window.__game;
  const idx = g.props.findIndex(p => p.kind === 'barrel' && p.y === 0);
  const b = g.props[idx];
  const red = g.bots.find(x => x.team === 'red' && x.alive);
  red.x = b.x + 1.2; red.z = b.z + 0.4; red.feetY = 0; red.invulnUntil = 0;
  g.teleport(b.x - 10, b.z, 0, 0);
  const hp0 = red.hp;
  g.explodeProp(idx);
  return { idx, alive: b.alive, kills: g.fun.barrels, dmg: hp0 - red.hp, redAlive: red.alive, boxDead: b.box.dead };
});
check('油桶爆炸摧毁桶体', !barrelBlast.alive && barrelBlast.kills >= 1 && barrelBlast.boxDead, JSON.stringify(barrelBlast));
check('爆炸伤害附近敌人', barrelBlast.dmg > 0, JSON.stringify(barrelBlast));

// 连锁爆炸：把两个油桶挪近后引爆一个
const chain = await page.evaluate(() => {
  const g = window.__game;
  const barrels = g.props.filter(p => p.kind === 'barrel');
  // 找两个还没爆的桶
  const a = barrels.find(p => p.alive), b = barrels.find(p => p.alive && p !== a);
  if (!a || !b) return { skip: true };
  b.x = a.x + 2.2; b.z = a.z + 0.5;
  b.box.minX = b.x - 0.4; b.box.maxX = b.x + 0.4; b.box.minZ = b.z - 0.4; b.box.maxZ = b.z + 0.4;
  b.mesh.position.x = b.x; b.mesh.position.z = b.z;
  g.teleport(a.x - 12, a.z, 0, 0);
  const beforeB = b.alive;
  g.hurtProp(g.props.indexOf(a), 999);
  g.stepTime(0.8);
  return { beforeB, afterB: b.alive, aAlive: a.alive };
});
check('油桶连锁引爆', chain.skip || (!chain.beforeB === false && !chain.afterB), JSON.stringify(chain));

// 玩家自伤
const selfDamage = await page.evaluate(() => {
  const g = window.__game;
  const idx = g.props.findIndex(p => p.kind === 'barrel' && p.alive);
  if (idx < 0) return { skip: true };
  const b = g.props[idx];
  g.teleport(b.x + 1.4, b.z + 0.3, 0, 0);
  g.player.invulnUntil = 0;
  const hp0 = g.player.hp;
  g.explodeProp(idx);
  return { hp0, hp: g.player.hp };
});
check('爆炸会伤到自己', selfDamage.skip || selfDamage.hp < selfDamage.hp0, JSON.stringify(selfDamage));

// 泡泡冲击引爆油桶
const bubbleBlast = await page.evaluate(() => {
  const g = window.__game;
  g.start();
  const idx = g.props.findIndex(p => p.kind === 'barrel' && p.alive);
  const b = g.props[idx];
  b.x = 0; b.z = 6; b.feetY = 0; if (b.box) { b.box.minX=-0.4; b.box.maxX=0.4; b.box.minZ=5.6; b.box.maxZ=6.4; }
  g.teleport(0, 30, 0, 0);
  const before = b.alive;
  g.bubble();
  g.stepTime(1.9); // 手榴弹延时引爆
  return { before, after: b.alive, cd: g.player.bubbleCdUntil - g.G.clock, bx: +b.x.toFixed(1), bz: +b.z.toFixed(1) };
});
check('手榴弹可引爆油桶', bubbleBlast.before && !bubbleBlast.after, JSON.stringify(bubbleBlast));

// 返回菜单清理
await page.evaluate(() => window.__game.returnToMenu());
await sleep(350);
const menu = await page.evaluate(() => ({
  state: window.__game.state,
  visible: window.__game.props.filter(p => p.mesh.visible).length,
}));
check('返回菜单隐藏可破坏物', menu.state === 'menu' && menu.visible === 0, JSON.stringify(menu));

// 重开一局全部恢复
await page.evaluate(() => window.__game.start());
await sleep(500);
const restart = await page.evaluate(() => ({
  alive: window.__game.props.filter(p => p.alive).length,
  total: window.__game.props.length,
  deadBoxes: window.__game.props.filter(p => p.box && p.box.dead).length,
}));
check('重开一局全部恢复', restart.alive === restart.total && restart.deadBoxes === 0, JSON.stringify(restart));

await page.screenshot({ path: path.join(here, 'v2-play.png') });
check('截图已保存', fs.existsSync(path.join(here, 'v2-play.png')));
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== V2 测试：${pass}/${results.length} 通过 ====`);
if (errors.length) console.log('错误:', errors.slice(0, 10));
await browser.close();
process.exit(pass === results.length ? 0 : 1);
