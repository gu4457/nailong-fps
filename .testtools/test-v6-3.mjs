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
const errors = [], external = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => { const u = r.url(); if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u); });
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2200);

// ---------- 启动 ----------
const boot = await page.evaluate(() => ({
  version: document.querySelector('#version-tag')?.textContent,
  fatal: document.body.innerText.includes('游戏启动失败'),
  viewCount: window.__game.viewmodels.length,
  bannerExists: !!document.getElementById('balance-banner'),
}));
check('启动正常且版本号为 V6.6', /V6\.6/.test(boot.version || '') && !boot.fatal, JSON.stringify(boot));
check('武器视图模型含金刚狼爪（共 5 套）', boot.viewCount === 5, String(boot.viewCount));
check('动态平衡提示条存在', boot.bannerExists);

// ---------- 动态平衡：玩家领先 -> 红队狂暴 + 增援 ----------
const lead = await page.evaluate(() => {
  const g = window.__game;
  g.start();
  const base = {
    redAlive: g.bots.filter(b => b.team === 'red' && b.alive).length,
    blueAlive: g.bots.filter(b => b.team === 'blue' && b.alive).length,
    reinforce: g.balance.reinforce,
    active: g.balance.active,
  };
  const bal = g.setBalanceGap(8, 0);
  const el = document.getElementById('balance-banner');
  return {
    base, bal,
    redAlive: g.bots.filter(b => b.team === 'red' && b.alive).length,
    boost: g.bots.filter(b => b.team === 'red' && b.balanceBoost).length,
    reinfAlive: g.bots.filter(b => b.reinforcement && b.alive).length,
    reinfVisible: g.bots.filter(b => b.reinforcement && b.alive && b.root.visible).length,
    bannerText: el.textContent,
    bannerShow: el.classList.contains('show'),
    bannerRed: el.classList.contains('red'),
  };
});
check('领先 8 分触发红队狂暴', lead.bal.active === 'redBoost' && lead.bal.level === 2 && lead.boost >= 5, JSON.stringify({ bal: lead.bal, boost: lead.boost }));
check('领先时红队增援 1 名且上场可见', lead.base.reinforce === 0 && lead.bal.reinforce === 1 && lead.redAlive === lead.base.redAlive + 1 && lead.reinfAlive === 1 && lead.reinfVisible === 1, JSON.stringify({ base: lead.base, redAlive: lead.redAlive, reinfAlive: lead.reinfAlive }));
check('领先提示条显示红队增援', lead.bannerShow && lead.bannerRed && /红队/.test(lead.bannerText) && /增援/.test(lead.bannerText), lead.bannerText);

// ---------- 动态平衡：领先恢复 -> 解除狂暴 ----------
const even = await page.evaluate(() => {
  const g = window.__game;
  const bal = g.setBalanceGap(3, 3);
  const el = document.getElementById('balance-banner');
  return {
    bal,
    boost: g.bots.filter(b => b.team === 'red' && b.balanceBoost).length,
    bannerShow: el.classList.contains('show'),
  };
});
check('比分接近时解除红队狂暴', even.bal.active === null && even.bal.level === 0 && even.boost === 0 && !even.bannerShow, JSON.stringify(even));

// ---------- 动态平衡：玩家落后 -> 蓝队补给 ----------
const behind = await page.evaluate(() => {
  const g = window.__game;
  g.player.invulnUntil = g.G.clock + 30;
  g.player.hp = 30; g.player.shield = 0;
  for (let i = 0; i < g.WEAPONS.length; i++) g.player.mags[i] = 0;
  const blue = g.bots.find(b => b.team === 'blue' && b.alive);
  blue.hp = 40;
  const bal = g.setBalanceGap(0, 8);
  const el = document.getElementById('balance-banner');
  return {
    bal,
    hp: g.player.hp, shield: g.player.shield,
    mags: [...g.player.mags], fullMags: g.WEAPONS.map(w => w.magSize),
    blueHp: blue.hp,
    boost: g.bots.filter(b => b.team === 'red' && b.balanceBoost).length,
    bannerText: el.textContent, bannerShow: el.classList.contains('show'), bannerBlue: el.classList.contains('blue'),
  };
});
check('落后 8 分触发蓝队补给', behind.bal.active === 'blueSupply' && behind.bal.level === -1, JSON.stringify(behind.bal));
check('补给为玩家回血回盾并补满弹药', behind.hp > 30 && behind.shield >= 35 && behind.mags.every((m, i) => m === behind.fullMags[i]), JSON.stringify({ hp: behind.hp, shield: behind.shield, mags: behind.mags }));
check('补给为蓝队队友回血并解除红队狂暴', behind.blueHp > 40 && behind.boost === 0, JSON.stringify({ blueHp: behind.blueHp, boost: behind.boost }));
check('落后提示条显示蓝队补给', behind.bannerShow && behind.bannerBlue && /蓝队补给/.test(behind.bannerText), behind.bannerText);

// ---------- 增援上限：最多 2 名 ----------
const cap = await page.evaluate(() => {
  const g = window.__game;
  g.setBalanceGap(0, 0);
  g.setBalanceGap(8, 0);   // 第 2 次增援
  g.setBalanceGap(12, 0);  // 已是最高等级，不应再增援
  g.setBalanceGap(0, 0);
  g.setBalanceGap(16, 0);  // 增援已满，不应超过 2
  return {
    reinforce: g.balance.reinforce,
    reinfAlive: g.bots.filter(b => b.reinforcement && b.alive).length,
  };
});
check('红队增援最多 2 名', cap.reinforce === 2 && cap.reinfAlive === 2, JSON.stringify(cap));

// ---------- 生化僵尸：金刚狼爪模型 ----------
const zClaw = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  const parts = z.zombieParts;
  const info = {
    hasArms: !!parts.armL && !!parts.armR,
    hasClaws: !!parts.clawL && !!parts.clawR,
    clawLChildren: parts.clawL ? parts.clawL.children.length : 0,
    clawRChildren: parts.clawR ? parts.clawR.children.length : 0,
    clawLz: parts.clawL ? parts.clawL.position.z : 0,
    visible: parts.root.visible,
  };
  // 近战挥爪
  g.player.invulnUntil = g.G.clock + 30;
  g.teleport(12, 30, 0, 0);
  const zi = g.bots.indexOf(z);
  z.x = 12; z.z = 28.5; z.feetY = 0; z.yaw = 0; z.path = null;
  z.clawSwingAt = 0; z.clawSwingDir = 1; z.nextThinkAt = g.G.clock + 5;
  const before = {
    armLy: parts.armL.rotation.y, armLz: parts.armL.rotation.z,
    clawZ: parts.clawL.position.z, hp: g.player.hp,
  };
  g.player.invulnUntil = 0;
  const animAt = g.G.animTime;
  const swung = g.bioClawAI(zi);
  const swingDir = z.clawSwingDir;
  g.stepTime(0.12);
  const mid = {
    armLy: parts.armL.rotation.y, armLz: parts.armL.rotation.z,
    clawZ: parts.clawL.position.z,
  };
  g.stepTime(0.6);
  const end = { swingAt: z.clawSwingAt, armLy: parts.armL.rotation.y, clawZ: parts.clawL.position.z };
  return { info, before, swung, swingDir, animAt, mid, end, dmg: before.hp - g.player.hp };
});
check('生化僵尸双手都装有金刚狼利爪（每手 6 段：3 刃 + 3 尖）', zClaw.info.hasArms && zClaw.info.hasClaws && zClaw.info.clawLChildren === 6 && zClaw.info.clawRChildren === 6 && zClaw.info.visible, JSON.stringify(zClaw.info));
check('僵尸近战攻击触发挥爪动作', zClaw.swung && zClaw.swingDir === -1 && zClaw.mid.armLy < -0.3 && Math.abs(zClaw.mid.armLz - zClaw.before.armLz) > 0.5, JSON.stringify({ swung: zClaw.swung, dir: zClaw.swingDir, before: zClaw.before.armLz, mid: zClaw.mid }));
check('挥爪时利爪前伸并随后收回', zClaw.before.clawZ > -0.11 && zClaw.mid.clawZ < -0.15 && Math.abs(zClaw.end.clawZ + 0.1) < 0.02 && zClaw.end.swingAt === 0, JSON.stringify({ before: zClaw.before.clawZ, mid: zClaw.mid.clawZ, end: zClaw.end }));
check('僵尸挥爪造成伤害', zClaw.dmg > 0, 'dmg=' + zClaw.dmg);

// ---------- 生化僵尸：扑击同样触发挥爪 ----------
const zPounce = await page.evaluate(() => {
  const g = window.__game;
  g.player.invulnUntil = g.G.clock + 30;
  g.teleport(12, 30, 0, 0);
  const z = g.bots.find(b => b.bioZombie && b.alive);
  z.x = 12; z.z = 25; z.feetY = 0; z.pounceAt = 0; z.clawSwingAt = 0; z.clawSwingDir = 1;
  z.target = { kind: 'player', x: g.player.x, z: g.player.z, feetY: 0 };
  const animAt = g.G.animTime;
  const ok = g.bioPounce(g.bots.indexOf(z));
  return { ok, swingAt: z.clawSwingAt, animAt, dir: z.clawSwingDir };
});
check('僵尸扑击同样触发挥爪动作', zPounce.ok && zPounce.swingAt === zPounce.animAt && zPounce.dir === -1, JSON.stringify(zPounce));

// ---------- 感染玩家：第一人称金刚狼爪视图 + 挥爪 ----------
const pView = await page.evaluate(() => {
  const g = window.__game;
  g.start(); g.setMode('bio');
  g.infectPlayer();
  g.stepTime(0.1);
  const vm = g.viewmodels;
  const visible = vm.map(v => v.group.visible);
  const claw = vm[4].group;
  const h = g.bots.find(b => b.team === 'blue' && b.alive);
  g.player.invulnUntil = g.G.clock + 30;
  h.x = 12; h.z = 28.5; h.feetY = 0; h.invulnUntil = 0;
  g.teleport(12, 30, 0, 0);
  g.lookAtBot(g.bots.indexOf(h));
  g.stepTime(0.05);
  const before = { x: claw.position.x, y: claw.position.y, z: claw.position.z, ry: claw.rotation.y, rz: claw.rotation.z };
  g.bioMelee();
  g.stepTime(0.12);
  const mid = { x: claw.position.x, y: claw.position.y, z: claw.position.z, ry: claw.rotation.y, rz: claw.rotation.z };
  g.stepTime(0.6);
  const end = { x: claw.position.x, ry: claw.rotation.y };
  const label = document.querySelector('#skill-bubble .skill-label')?.textContent;
  const botZombie = h.bioZombie;
  // 切回团队竞技后恢复普通武器视图
  g.setMode('tdm');
  g.stepTime(0.1);
  const backVisible = vm.map(v => v.group.visible);
  return { visible, before, mid, end, botZombie, infections: g.bio.infections, label, backVisible };
});
check('玩家感染后显示金刚狼爪第一人称视图', pView.visible.length === 5 && pView.visible[4] === true && pView.visible.slice(0, 4).every(v => !v), JSON.stringify(pView.visible));
check('感染玩家左键挥爪动画（横扫前伸后收回）', pView.mid.x < pView.before.x - 0.1 && pView.mid.ry < -0.6 && pView.mid.z < pView.before.z - 0.05 && Math.abs(pView.end.x - pView.before.x) < 0.08, JSON.stringify({ before: pView.before, mid: pView.mid, end: pView.end }));
check('感染玩家挥爪可感染人类奶龙', pView.botZombie && pView.infections >= 1 && pView.label === '僵尸扑击', JSON.stringify({ botZombie: pView.botZombie, infections: pView.infections, label: pView.label }));
check('切回团队竞技后恢复普通武器视图', pView.backVisible[4] === false && pView.backVisible.slice(0, 4).some(v => v), JSON.stringify(pView.backVisible));

await page.screenshot({ path: path.join(here, 'v6-3-play.png') });
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));
const pass = results.filter(r => r.ok).length;
console.log(`\n==== V6.3 测试：${pass}/${results.length} 通过 ====`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
