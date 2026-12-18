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
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('request', r => {
  const u = r.url();
  if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
});
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2200);

// ---------- 启动与文案 ----------
const boot = await page.evaluate(() => ({
  state: window.__game?.state,
  version: document.querySelector('#version-tag')?.textContent,
  bioBtn: document.querySelector('.mode-btn[data-mode="bio"]')?.innerText.replace(/\s+/g, ' '),
  bioHidden: document.getElementById('bio-bar').classList.contains('hidden'),
  fatal: document.body.innerText.includes('游戏启动失败'),
}));
check('启动进入菜单且版本号为 V6.6', boot.state === 'menu' && !boot.fatal && /V6\.6/.test(boot.version || ''), JSON.stringify(boot));
check('生化模式按钮说明新玩法', /8 人开局/.test(boot.bioBtn) && /3 秒/.test(boot.bioBtn) && /感染/.test(boot.bioBtn), boot.bioBtn);
check('默认隐藏生化状态条', boot.bioHidden);

await page.click('.mode-btn[data-mode="bio"]');
await sleep(200);
const selected = await page.evaluate(() => ({
  mode: window.__game.mode,
  bioHidden: document.getElementById('bio-bar').classList.contains('hidden'),
  goal: document.getElementById('goal-text').textContent,
  status: document.getElementById('bio-status').textContent,
  timer: document.getElementById('timer').textContent,
}));
check('切换到生化模式', selected.mode === 'bio' && !selected.bioHidden, JSON.stringify(selected));
check('生化目标与默认状态文案', /存活到倒计时结束/.test(selected.goal) && /秒后随机一名玩家将变异|8 名玩家开局/.test(selected.status), selected.goal + ' | ' + selected.status);

// ---------- 开局：8 人全人类 + 等待阶段 ----------
const start = await page.evaluate(() => {
  const g = window.__game; g.start();
  return {
    state: g.state,
    bio: g.bio,
    player: { hp: g.player.hp, maxHp: g.player.maxHp, zombie: g.player.bioZombie, alive: g.player.alive },
    bots: g.bots.filter(b => !b.reinforcement).map(b => ({ zombie: b.bioZombie, alive: b.alive, hp: b.hp, maxHp: b.maxHp, speed: b.speed, normal: b.normalParts.root.visible, zm: b.zombieParts.root.visible, aura: b.bioAura.sp.visible })),
    topTimer: document.getElementById('timer').textContent,
    bioTimer: document.getElementById('bio-timer').textContent,
    status: document.getElementById('bio-status').textContent,
    humanFill: document.getElementById('bio-human-fill').style.width,
    zombieFill: document.getElementById('bio-zombie-fill').style.width,
  };
});
check('开局 8 名玩家全部是人类', start.state === 'playing' && start.bio.phase === 'wait' && start.bio.humans === 8 && start.bio.zombies === 0 && start.bio.infections === 0 && start.bio.timeLeft === 120 && start.bio.waitLeft > 2.9, JSON.stringify(start.bio));
check('开局 bot 均为普通人类形态（100 血 / 普通速度 / 无僵尸模型）', start.bots.length === 7 && start.bots.every(b => b.zombie === false && b.alive && b.hp === 100 && b.maxHp === 100 && b.speed < 5 && b.normal && !b.zm && !b.aura), JSON.stringify(start.bots));
check('玩家开局为人类 100 血', !start.player.zombie && start.player.alive && start.player.hp === 100 && start.player.maxHp === 100, JSON.stringify(start.player));
check('等待阶段顶部与生化倒计时同步为 02:00', start.topTimer === '02:00' && start.bioTimer === '02:00', start.topTimer + ' / ' + start.bioTimer);
check('等待阶段进度条为 8 人类 / 0 僵尸', parseFloat(start.humanFill) === 100 && parseFloat(start.zombieFill) === 0, start.humanFill + ' / ' + start.zombieFill);
check('等待阶段提示随机变异倒计时', /秒后随机一名玩家将变异成生化奶龙/.test(start.status), start.status);

// 等待阶段：时间不扣、人类不会被打死、1 秒后仍是等待
const wait = await page.evaluate(() => {
  const g = window.__game;
  g.teleport(0, 34, 0, 0);
  const idx = 3, b = g.bots[idx];
  b.x = 0; b.z = 31; b.feetY = 0; b.invulnUntil = 0;
  g.lookAtBot(idx);
  const hits0 = g.player.stats.hits;
  g.fireOnce();
  g.stepTime(1.2);
  return {
    bio: g.bio, hits: g.player.stats.hits - hits0, botHp: b.hp, botAlive: b.alive,
    topTimer: document.getElementById('timer').textContent,
    status: document.getElementById('bio-status').textContent,
  };
});
check('等待阶段不扣倒计时且未产生僵尸', wait.bio.phase === 'wait' && wait.bio.waitLeft > 1.5 && wait.bio.timeLeft === 120 && wait.bio.zombies === 0 && wait.topTimer === '02:00', JSON.stringify(wait.bio) + ' top=' + wait.topTimer);
check('等待阶段人类之间不会互相伤害（无僵尸/不开火命中）', wait.hits === 0 && wait.botHp === 100 && wait.botAlive, JSON.stringify({ hits: wait.hits, hp: wait.botHp, alive: wait.botAlive }));
check('等待阶段状态文案实时倒计时', /^[12] 秒后随机一名玩家将变异/.test(wait.status), wait.status);

// 3 秒后自动随机变异
const auto = await page.evaluate(() => {
  const g = window.__game;
  g.stepTime(2.0);
  const b = g.bio;
  return {
    bio: b,
    playerZ: g.player.bioZombie,
    playerHp: [g.player.hp, g.player.maxHp],
    zombies: g.bots.filter(x => x.bioZombie).length,
    topTimer: document.getElementById('timer').textContent,
    bioTimer: document.getElementById('bio-timer').textContent,
    status: document.getElementById('bio-status').textContent,
    humanFill: document.getElementById('bio-human-fill').style.width,
    zombieFill: document.getElementById('bio-zombie-fill').style.width,
  };
});
const autoTotalZ = auto.zombies + (auto.playerZ ? 1 : 0);
check('3 秒后随机 1 人变异成僵尸', auto.bio.phase === 'run' && autoTotalZ === 1 && auto.bio.humans === 7 && auto.bio.initialZombie !== null && (auto.bio.initialZombie === 'player') === auto.playerZ, JSON.stringify({ bio: auto.bio, playerZ: auto.playerZ, botZ: auto.zombies }));
const autoTick = await page.evaluate(() => {
  const g = window.__game; g.stepTime(2.2);
  return { top: document.getElementById('timer').textContent, bio: document.getElementById('bio-timer').textContent, left: g.bio.timeLeft };
});
check('变异后倒计时同步（顶部=生化）且已开始倒数', auto.topTimer === auto.bioTimer && auto.bio.timeLeft < 120 && autoTick.top === autoTick.bio && /^01:5\d$/.test(autoTick.top) && autoTick.left < 119, JSON.stringify({ auto: [auto.topTimer, auto.bioTimer, auto.bio.timeLeft], tick: autoTick }));
check('变异后进度条 7 人类 / 1 僵尸', auto.humanFill === '87.5%' && auto.zombieFill === '12.5%', auto.humanFill + ' / ' + auto.zombieFill);
check('变异后状态文案区分阵营', /幸存者|你已感染/.test(auto.status), auto.status);

// 首只僵尸 bot 的属性（强制指定 bot 0 变异，避免随机到玩家）
const firstBot = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  return {
    bio: g.bio,
    z: { id: z.id, hp: z.hp, maxHp: z.maxHp, speed: z.speed, base: z.baseSpeed, zm: z.zombieParts.root.visible, normal: z.normalParts.root.visible, partsZ: !!z.parts?.zombie, aura: z.bioAura.sp.visible },
    modelPos: {
      local: z.zombieParts.root.position.toArray(),
      holder: z.root.position.toArray(),
      world: z.zombieParts.root.getWorldPosition(new g.camera.position.constructor()).toArray(),
    },
  };
});
check('首只僵尸：2500 血 / 1.6 倍速（低于玩家冲刺 6.7）/ 僵尸模型与光环', firstBot.bio.zombies === 1 && firstBot.bio.humans === 7 && firstBot.bio.initialZombie === 0 && firstBot.z.maxHp === 2500 && firstBot.z.hp === 2500 && firstBot.z.speed >= firstBot.z.base * 1.6 - 1e-6 && firstBot.z.speed <= 8 && firstBot.z.speed < 6.7 && firstBot.z.zm && !firstBot.z.normal && firstBot.z.partsZ && firstBot.z.aura, JSON.stringify(firstBot));
check('僵尸模型与 bot 位置重合（局部原点，无错位）', firstBot.modelPos.local.every(v => Math.abs(v) < 1e-6) && Math.hypot(firstBot.modelPos.world[0] - firstBot.modelPos.holder[0], firstBot.modelPos.world[2] - firstBot.modelPos.holder[2]) < 0.01, JSON.stringify(firstBot.modelPos));

// ---------- 随机性：40 次覆盖玩家与多名 bot ----------
const picks = await page.evaluate(() => {
  const g = window.__game; const arr = [];
  for (let i = 0; i < 40; i++) {
    g.setMode('bio'); g.start(); g.bioForceStart();
    arr.push(g.bio.initialZombie);
  }
  return arr;
});
const distinct = new Set(picks);
const botPicks = picks.filter(p => typeof p === 'number');
check('随机变异覆盖玩家与多个不同 bot', picks.includes('player') && new Set(botPicks).size >= 5 && distinct.size >= 6, JSON.stringify({ player: picks.filter(p => p === 'player').length, bots: [...new Set(botPicks)] }));

// ---------- 强制玩家变异 ----------
const pz = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart('player'); g.stepTime(0.2);
  return {
    bio: g.bio,
    hp: g.player.hp, maxHp: g.player.maxHp, zombie: g.player.bioZombie,
    vm: g.viewmodels.map(v => v.group.visible),
    weapon: document.getElementById('weapon-name').textContent,
    ammo: document.getElementById('ammo-mag').textContent,
    label: document.querySelector('#skill-bubble .skill-label').textContent,
    status: document.getElementById('bio-status').textContent,
    banner: document.getElementById('banner-title')?.textContent || document.body.innerText.slice(0, 0),
  };
});
check('玩家可成为首只僵尸（600 血）', pz.zombie && pz.bio.playerZombie && pz.bio.initialZombie === 'player' && pz.maxHp === 600 && pz.hp === 600 && pz.bio.humans === 7 && pz.bio.zombies === 0, JSON.stringify({ bio: pz.bio, hp: pz.hp, maxHp: pz.maxHp }));
check('感染玩家显示金刚狼爪视图与技能', pz.vm[4] === true && pz.vm.slice(0, 4).every(v => !v) && pz.weapon === '金刚狼爪' && pz.ammo === '∞' && pz.label === '僵尸扑击', JSON.stringify({ vm: pz.vm, weapon: pz.weapon, ammo: pz.ammo, label: pz.label }));
check('感染玩家状态文案显示感染进度', /你已感染！.*0 \/ 7.*人类剩余 7/.test(pz.status), pz.status);

// ---------- AI 僵尸爪击：延迟结算 + 频率 ----------
const claw = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  g.teleport(12, 30, 0, 0);
  g.player.invulnUntil = 0; g.player.hp = 100; g.player.shield = 0;
  z.x = 12; z.z = 28.5; z.feetY = 0; z.nextShotAt = 0; z.pounceAt = g.G.clock + 99; z.stunUntil = 0;
  const hp0 = g.player.hp;
  const animAt = g.G.animTime;
  const ok = g.bioClawAI(0);
  const swingAt = z.clawSwingAt, cnt = z.bioAttackCount, cd = z.nextShotAt - g.G.clock;
  g.stepTime(0.1);
  const hpEarly = g.player.hp;
  g.stepTime(0.15);
  return { ok, swingAt, animAt, cnt, cd, hp0, hpEarly, hpLater: g.player.hp };
});
check('僵尸爪击触发挥爪并进入冷却', claw.ok && claw.swingAt === claw.animAt && claw.cnt === 1 && claw.cd > 0.8 && claw.cd <= 0.9, JSON.stringify(claw));
check('爪击伤害在挥爪到位后结算', claw.hpEarly === claw.hp0 && claw.hp0 - claw.hpLater >= 15 && claw.hp0 - claw.hpLater <= 19, JSON.stringify({ hp0: claw.hp0, early: claw.hpEarly, later: claw.hpLater }));

// 追击 + 攻击频率（约每 0.9 秒一次），且逐帧位移平滑无瞬移
const chase = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  const h = g.bots.find(b => b !== z && !b.bioZombie);
  g.teleport(0, 36, 0, 0);
  z.x = 12; z.z = 30; z.feetY = 0; z.pounceAt = g.G.clock + 999; z.stunUntil = 0; z.bioDash = null;
  h.x = 12; h.z = 25; h.feetY = 0; h.maxHp = 100000; h.hp = 100000; h.invulnUntil = 0;
  h.path = null; h.target = null; h.nextThinkAt = g.G.clock + 999; h.speed = 0;
  let px = z.x, pz = z.z, maxStep = 0;
  const attackTimes = [];
  let last = z.bioAttackCount || 0;
  for (let i = 0; i < 210; i++) {
    g.stepTime(0.033);
    const d = Math.hypot(z.x - px, z.z - pz);
    if (d > maxStep) maxStep = d;
    px = z.x; pz = z.z;
    if ((z.bioAttackCount || 0) > last) { attackTimes.push(+g.G.clock.toFixed(2)); last = z.bioAttackCount; }
  }
  return { attacks: z.bioAttackCount, attackTimes, maxStep, hHp: h.hp, hZombie: h.bioZombie, dist: Math.hypot(h.x - z.x, h.z - z.z) };
});
const gaps = chase.attackTimes.slice(1).map((t, i) => +(t - chase.attackTimes[i]).toFixed(2));
check('僵尸贴身后攻击频率恢复（7 秒内 ≥6 次）', chase.attacks >= 6 && chase.hHp < 100000, JSON.stringify({ attacks: chase.attacks, times: chase.attackTimes, gaps }));
check('僵尸攻击间隔约 0.9 秒', gaps.length >= 5 && gaps.every(g => g >= 0.85 && g <= 1.0), JSON.stringify(gaps));
check('僵尸追击逐帧平滑（单帧位移 < 0.5m）', chase.maxStep < 0.5 && chase.maxStep > 0.15, 'maxStep=' + chase.maxStep.toFixed(3));

// ---------- 扑击平滑（逐帧突进 + 命中伤害） ----------
const pounce = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  g.teleport(0, 26, 0, 0);
  g.player.invulnUntil = 0; g.player.hp = 600; g.player.shield = 0;
  z.x = 0; z.z = 32; z.feetY = 0; z.pounceAt = 0; z.stunUntil = 0; z.bioDash = null;
  z.target = { kind: 'player', x: 0, z: 26 };
  const ok = g.bioPounce(0);
  let px = z.x, pz = z.z, maxStep = 0;
  let dashFrames = 0;
  for (let i = 0; i < 15; i++) {
    g.stepTime(0.033);
    const d = Math.hypot(z.x - px, z.z - pz);
    if (d > maxStep) maxStep = d;
    px = z.x; pz = z.z;
    if (z.bioDash) dashFrames++;
  }
  return { ok, maxStep, dashFrames, dist: Math.hypot(g.player.x - z.x, g.player.z - z.z), hp: g.player.hp, cd: z.pounceAt - g.G.clock, dashEnd: !!z.bioDash };
});
check('AI 扑击为多帧平滑突进（非瞬移）', pounce.ok && pounce.dashFrames >= 8 && pounce.maxStep < 0.5 && !pounce.dashEnd, JSON.stringify({ ok: pounce.ok, dashFrames: pounce.dashFrames, maxStep: +pounce.maxStep.toFixed(3), dashEnd: pounce.dashEnd }));
check('扑击命中造成 30~38 伤害并进入冷却', pounce.dist <= 2.6 && 600 - pounce.hp >= 30 && 600 - pounce.hp <= 38 && pounce.cd > 4, JSON.stringify({ dist: +pounce.dist.toFixed(2), dmg: 600 - pounce.hp, cd: +pounce.cd.toFixed(1) }));

// ---------- 感染链：僵尸 AI 干掉人类 bot → 该 bot 变僵尸 ----------
const chain = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  const h = g.bots[1];
  g.teleport(0, 36, 0, 0);
  z.x = 12; z.z = 30; z.feetY = 0; z.pounceAt = g.G.clock + 999; z.nextShotAt = 0; z.stunUntil = 0;
  z.target = null; z.path = null; z.nextThinkAt = 0; z.nextGoalAt = 0;
  h.x = 12; h.z = 28.6; h.feetY = 0; h.hp = 8; h.maxHp = 100; h.invulnUntil = 0; h.speed = 0; h.nextThinkAt = g.G.clock + 999; h.path = null; h.target = null;
  const before = { inf: g.bio.infections, humans: g.bio.humans, z: g.bio.zombies };
  for (let i = 0; i < 60 && !h.bioZombie; i++) g.stepTime(0.05);
  return {
    before,
    after: g.bio,
    h: { alive: h.alive, zombie: h.bioZombie, hp: h.hp, maxHp: h.maxHp, speed: h.speed, base: h.baseSpeed, zm: h.zombieParts.root.visible, normal: h.normalParts.root.visible, partsZ: !!h.parts?.zombie, aura: h.bioAura.sp.visible },
    feed: document.getElementById('killfeed').textContent,
    scoreRed: g.G.scores.red,
  };
});
check('僵尸干掉人类 bot 后该 bot 立即变成僵尸', chain.h.zombie && chain.h.alive && chain.after.infections === chain.before.inf + 1 && chain.after.zombies === chain.before.z + 1 && chain.after.humans === chain.before.humans - 1, JSON.stringify({ before: chain.before, after: chain.after, h: chain.h }));
check('被感染 bot 切换为僵尸模型/光环/2500 血/1.6 倍速', chain.h.maxHp === 2500 && chain.h.hp === 2500 && chain.h.speed >= chain.h.base * 1.6 - 1e-6 && chain.h.speed <= 8 && chain.h.zm && !chain.h.normal && chain.h.partsZ && chain.h.aura, JSON.stringify(chain.h));
check('感染播报与红方比分更新', /感染了/.test(chain.feed) && chain.scoreRed === 1, JSON.stringify({ feed: chain.feed, red: chain.scoreRed }));

// ---------- 玩家人类被僵尸杀死 → 玩家变成僵尸并重生为僵尸 ----------
const pk = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  g.teleport(12, 28.5, 0, 0);
  g.player.invulnUntil = 0; g.player.hp = 10; g.player.shield = 0;
  z.x = 12; z.z = 30; z.feetY = 0; z.nextShotAt = 0; z.pounceAt = g.G.clock + 999; z.stunUntil = 0;
  const ok = g.bioClawAI(0);
  g.stepTime(0.25);
  const mid = { ok, zombie: g.player.bioZombie, alive: g.player.alive, maxHp: g.player.maxHp, inf: g.bio.infections, humans: g.bio.humans, killer: document.getElementById('rs-killer').textContent, feed: document.getElementById('killfeed').textContent };
  g.stepTime(g.CFG.playerRespawn + 0.6);
  return { mid, after: { alive: g.player.alive, zombie: g.player.bioZombie, hp: g.player.hp, maxHp: g.player.maxHp, x: g.player.x, z: g.player.z, vm4: g.viewmodels[4].group.visible } };
});
check('人类玩家被僵尸杀死后变异为僵尸（感染 +1）', pk.mid.ok && pk.mid.zombie && pk.mid.maxHp === 600 && pk.mid.inf === 1 && pk.mid.humans === 6 && /感染了/.test(pk.mid.feed), JSON.stringify(pk.mid));
check('玩家变异后重生为生化奶龙（600 血 / 红方出生点 / 爪视图）', pk.after.alive && pk.after.zombie && pk.after.hp === 600 && pk.after.maxHp === 600 && pk.after.z < -20 && pk.after.vm4, JSON.stringify(pk.after));

// ---------- 僵尸 bot 被人类击倒 → 作为僵尸重生 ----------
const zr = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  z.invulnUntil = 0;
  g.killBot(0);
  const dead = { alive: z.alive, kills: g.bio.zombieKills, blue: g.G.scores.blue };
  g.stepTime(g.CFG.botRespawn + 0.6);
  return { dead, after: { alive: z.alive, zombie: z.bioZombie, hp: z.hp, maxHp: z.maxHp, zm: z.zombieParts.root.visible, normal: z.normalParts.root.visible, aura: z.bioAura.sp.visible } };
});
check('人类击倒僵尸计入幸存者击倒数', !zr.dead.alive && zr.dead.kills === 1 && zr.dead.blue === 1, JSON.stringify(zr.dead));
check('僵尸 bot 被击倒后重生仍为僵尸', zr.after.alive && zr.after.zombie && zr.after.hp === 2500 && zr.after.maxHp === 2500 && zr.after.zm && !zr.after.normal && zr.after.aura, JSON.stringify(zr.after));

// ---------- 感染 7 名人类 → 僵尸获胜（玩家为僵尸） ----------
const zWin = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart('player');
  let n = 0;
  for (let i = 0; i < 7 && g.state === 'playing'; i++) {
    const idx = g.bots.findIndex(b => b.alive && !b.bioZombie);
    if (idx < 0) break;
    if (g.bioInfect(idx)) n++;
  }
  return { n, state: g.state, bio: g.bio, title: document.getElementById('end-title').textContent, sub: document.getElementById('end-sub').textContent };
});
check('感染全部 7 名人类后僵尸获胜（玩家僵尸显示胜利）', zWin.n === 7 && zWin.state === 'ended' && zWin.bio.infections === 7 && zWin.bio.humans === 0 && zWin.title === '胜利！' && /全员变异成功/.test(zWin.sub), JSON.stringify({ n: zWin.n, state: zWin.state, bio: zWin.bio, title: zWin.title, sub: zWin.sub }));

// 人类玩家作为最后一名人类被感染 → 感染数达到 7 结束（玩家变为僵尸方获胜）
const lastHuman = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  for (let i = 0; i < 6 && g.state === 'playing'; i++) {
    const idx = g.bots.findIndex(b => b.alive && !b.bioZombie);
    if (idx < 0) break;
    g.bioInfect(idx);
  }
  const mid = { inf: g.bio.infections, humans: g.bio.humans, state: g.state };
  const z = g.bots.find(b => b.bioZombie && b.alive);
  g.teleport(12, 28.5, 0, 0);
  g.player.invulnUntil = 0; g.player.hp = 10; g.player.shield = 0;
  z.x = 12; z.z = 30; z.feetY = 0; z.nextShotAt = 0; z.pounceAt = g.G.clock + 999; z.stunUntil = 0;
  z.target = { kind: 'player', x: 12, z: 28.5 };
  const ok = g.bioClawAI(g.bots.indexOf(z));
  g.stepTime(0.3);
  return { mid, ok, state: g.state, bio: g.bio, title: document.getElementById('end-title').textContent, sub: document.getElementById('end-sub').textContent };
});
check('最后一名人类（玩家）被感染时立即结束并判定僵尸胜', lastHuman.mid.inf === 6 && lastHuman.mid.humans === 1 && lastHuman.ok && lastHuman.state === 'ended' && lastHuman.bio.infections === 7 && lastHuman.bio.humans === 0 && lastHuman.bio.playerZombie && lastHuman.title === '胜利！' && /全员变异成功/.test(lastHuman.sub), JSON.stringify(lastHuman));

// 僵尸玩家时间耗尽且仍有人类存活 → 僵尸方失败
const zTimeout = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart('player');
  g.setBioTime(0.01); g.stepTime(0.08);
  return { state: g.state, title: document.getElementById('end-title').textContent, sub: document.getElementById('end-sub').textContent };
});
check('僵尸玩家倒计时结束仍有人类存活则失败', zTimeout.state === 'ended' && zTimeout.title === '惜败…' && /人类守住了阵地/.test(zTimeout.sub), JSON.stringify(zTimeout));

// ---------- 时间耗尽且有人类存活 → 人类获胜 ----------
const timeWin = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  g.setBioTime(0.01); g.stepTime(0.08);
  return { state: g.state, title: document.getElementById('end-title').textContent, sub: document.getElementById('end-sub').textContent, bio: g.bio };
});
check('倒计时结束仍有幸存者则人类获胜', timeWin.state === 'ended' && timeWin.title === '胜利！' && /活到了最后/.test(timeWin.sub) && timeWin.bio.infections === 0, JSON.stringify({ state: timeWin.state, title: timeWin.title, sub: timeWin.sub, bio: timeWin.bio }));

// ---------- 玩家僵尸爪击/扑击感染 ----------
const pAtk = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart('player'); g.stepTime(0.2);
  const h = g.bots.find(b => b.alive && !b.bioZombie);
  h.x = 12; h.z = 28.5; h.feetY = 0; h.invulnUntil = 0;
  g.teleport(12, 30, 0, 0);
  g.lookAtBot(g.bots.indexOf(h));
  g.bioMelee();
  const melee = { botZombie: h.bioZombie, alive: h.alive, inf: g.bio.infections };
  const h2 = g.bots.find(b => b.alive && !b.bioZombie);
  h2.x = 12; h2.z = 25; h2.feetY = 0; h2.invulnUntil = 0; h2.speed = 0; h2.nextThinkAt = g.G.clock + 999;
  g.teleport(12, 30, 0, 0);
  g.player.yaw = 0;
  g.bioPounce();
  const pounce = { botZombie: h2.bioZombie, inf: g.bio.infections, cd: g.bioPounceCd };
  return { melee, pounce };
});
check('僵尸玩家左键爪击一击感染人类 bot', pAtk.melee.botZombie && pAtk.melee.alive && pAtk.melee.inf === 1, JSON.stringify(pAtk.melee));
check('僵尸玩家 G 键扑击沿途感染人类 bot', pAtk.pounce.botZombie && pAtk.pounce.inf === 2 && pAtk.pounce.cd > 5, JSON.stringify(pAtk.pounce));

// ---------- 切回团队竞技恢复 ----------
const back = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('tdm'); g.start();
  return {
    mode: g.mode, zombies: g.bots.filter(b => b.bioZombie).length,
    hp: g.bots.map(b => b.maxHp),
    pMax: g.player.maxHp, pZombie: g.player.bioZombie,
    bioHidden: document.getElementById('bio-bar').classList.contains('hidden'),
    models: g.bots.map(b => [b.normalParts.root.visible, b.zombieParts.root.visible, !!b.parts?.zombie]),
    vm: g.viewmodels.map(v => v.group.visible),
    topTimer: document.getElementById('timer').textContent,
  };
});
check('切回团队竞技恢复普通奶龙与普通视图', back.mode === 'tdm' && back.zombies === 0 && back.hp.every(h => h === 100) && back.pMax === 100 && !back.pZombie && back.bioHidden && back.models.every(m => m[0] && !m[1] && !m[2]) && back.vm[4] === false, JSON.stringify(back));
check('团队竞技倒计时恢复为 05:00 起', /^0[45]:\d\d$/.test(back.topTimer), back.topTimer);

// ---------- 截图：开局等待 + 首只僵尸 + 玩家僵尸 ----------
await page.evaluate(() => { const g = window.__game; g.setMode('bio'); g.start(); g.stepTime(1.0); g.G.debugFreeze = true; });
await sleep(350);
await page.screenshot({ path: path.join(here, 'v6-4-wait.png') });
await page.evaluate(() => {
  const g = window.__game;
  g.G.debugFreeze = false;
  g.setMode('bio'); g.start(); g.bioForceStart(0); g.stepTime(0.4);
  const b = g.bots[0];
  g.teleport(b.x, b.z + 4.2, 0, 0);
  g.lookAtBot(0);
  g.stepTime(0.1);
  // 冻结并让僵尸面向镜头，便于展示模型
  g.G.debugFreeze = true;
  b.yaw = Math.PI; b.root.rotation.y = Math.PI;
});
await sleep(350);
await page.screenshot({ path: path.join(here, 'v6-4-zombie.png') });
await page.evaluate(() => {
  const g = window.__game;
  g.G.debugFreeze = false;
  g.setMode('bio'); g.start(); g.bioForceStart('player'); g.stepTime(0.3);
  g.teleport(0, 26, 0, 0);
  g.player.invulnUntil = g.G.clock + 30;
  g.stepTime(0.2);
  g.G.debugFreeze = true;
});
await sleep(350);
await page.screenshot({ path: path.join(here, 'v6-4-player-zombie.png') });
await page.evaluate(() => { window.__game.G.debugFreeze = false; });
check('截图已保存（等待/僵尸/玩家僵尸）', ['v6-4-wait.png', 'v6-4-zombie.png', 'v6-4-player-zombie.png'].every(f => fs.existsSync(path.join(here, f))));

await page.evaluate(() => window.__game.returnToMenu());
await sleep(200);
check('返回菜单隐藏生化条', await page.evaluate(() => document.getElementById('bio-bar').classList.contains('hidden')));
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== V6.5 感染模式测试：${pass}/${results.length} 通过 ====`);
if (errors.length) console.log('错误:', errors.slice(0, 10));
await browser.close();
process.exit(pass === results.length ? 0 : 1);
