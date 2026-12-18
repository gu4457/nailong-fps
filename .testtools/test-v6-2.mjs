import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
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
const errors = [], external = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => { const u = r.url(); if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u); });
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2200);

const boot = await page.evaluate(() => ({
  version: document.querySelector('#version-tag')?.textContent,
  diffBtns: [...document.querySelectorAll('[data-diff-group] .diff-btn')].map(b => b.dataset.diff),
  skill: document.querySelector('#skill-bubble .skill-label')?.textContent,
  fatal: document.body.innerText.includes('游戏启动失败'),
}));
check('启动正常且版本号不低于 V6.2', /V6\.[23456]/.test(boot.version || '') && !boot.fatal, JSON.stringify(boot));
check('人机强度四档按钮齐全', boot.diffBtns.length === 8 && boot.diffBtns.slice(0, 4).join(',') === 'easy,normal,hard,insane', JSON.stringify(boot.diffBtns));
check('技能名显示为手榴弹', boot.skill === '手榴弹', boot.skill);

// 人机强度：切换后血量与伤害倍率变化
const diff = await page.evaluate(() => {
  const g = window.__game;
  g.start();
  g.setDifficulty('normal');
  const normalHp = g.bots.map(b => b.maxHp);
  g.setDifficulty('insane');
  const insaneHp = g.bots.map(b => b.maxHp);
  g.setDifficulty('easy');
  const easyHp = g.bots.map(b => b.maxHp);
  const activeLabel = document.querySelector('[data-diff-group] .diff-btn.active')?.dataset.diff;
  return { normalHp, insaneHp, easyHp, activeLabel, cur: g.difficulty };
});
check('难度切换改变机器人血量', diff.normalHp[0] === 100 && diff.insaneHp[0] === 150 && diff.easyHp[0] === 80, JSON.stringify(diff));
check('难度按钮状态同步', diff.activeLabel === 'easy' && diff.cur === 'easy', JSON.stringify(diff));

// 手榴弹：投掷后飞行、延时爆炸、范围伤害
const grenade = await page.evaluate(() => {
  const g = window.__game;
  g.setDifficulty('normal'); g.start();
  const idx = g.bots.findIndex(b => b.team === 'red' && b.alive);
  const b = g.bots[idx];
  b.invulnUntil = 0; b.hp = 100; b.x = 0; b.z = 8; b.feetY = 0;
  b.kbVx = 0; b.kbVz = 0;
  g.teleport(0, 12, 0, 0); // yaw=0 朝 -Z，目标在 z=8 即正前方
  g.stepTime(0.3);
  const beforeCount = g.grenades.length;
  g.bubble();
  // 让手榴弹停在目标脚边，稳定验证延时爆炸的范围伤害
  const gr = g.grenades[g.grenades.length - 1];
  if (gr) { gr.x = 0; gr.y = 1.0; gr.z = 8.8; gr.vx = 0; gr.vy = 0; gr.vz = 0; }
  const afterThrow = { count: g.grenades.length, cd: g.grenadeCd(), fuse: g.grenades[0]?.fuse };
  g.stepTime(0.3);
  const flying = { count: g.grenades.length, y: g.grenades[0]?.y, hp: b.hp };
  g.stepTime(2.0);
  const afterBlast = { count: g.grenades.length, hp: b.hp, kb: Math.abs(b.kbVx || 0) + Math.abs(b.kbVz || 0), shots: g.G.fun.grenades };
  return { beforeCount, afterThrow, flying, afterBlast };
});
check('G 键投出手榴弹并进入冷却', grenade.afterThrow.count === grenade.beforeCount + 1 && grenade.afterThrow.cd > 9, JSON.stringify(grenade.afterThrow));
check('手榴弹延时爆炸并造成范围伤害', grenade.afterBlast.count === 0 && grenade.afterBlast.hp < 100 && grenade.afterBlast.shots >= 1, JSON.stringify(grenade.afterBlast));

// 手榴弹自伤
const selfDmg = await page.evaluate(() => {
  const g = window.__game;
  g.start();
  const hp0 = g.player.hp;
  g.player.invulnUntil = 0;
  g.teleport(0, 0, 0, 0);
  g.bubble();
  // 让手榴弹停在脚边，稳定验证爆炸自伤
  const gr = g.grenades[g.grenades.length - 1];
  if (gr) { gr.vx = 0; gr.vz = 0; gr.vy = 0; }
  g.stepTime(2.2);
  return { hp0, hp1: g.player.hp };
});
check('手榴弹近距离会误伤自己', selfDmg.hp1 < selfDmg.hp0, JSON.stringify(selfDmg));

// 枪口方块移除：检查模型子节点数量（步枪/霰弹枪不再有准星 box）
const models = await page.evaluate(() => {
  const g = window.__game;
  const counts = g.viewmodels.map(v => v.group.children.length);
  return counts;
});
check('四把武器 + 金刚爪模型正常构建', models.length === 5 && models.every(n => n > 5), JSON.stringify(models));

await page.screenshot({ path: path.join(here, 'v6-2-play.png') });
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));
const pass = results.filter(r => r.ok).length;
console.log(`\n==== V6.2 测试：${pass}/${results.length} 通过 ====`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
