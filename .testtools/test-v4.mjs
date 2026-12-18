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
  modes: [...document.querySelectorAll('.mode-btn')].map(b => b.dataset.mode),
  bioHidden: document.getElementById('bio-bar').classList.contains('hidden'),
  fatal: document.body.innerText.includes('游戏启动失败'),
}));
check('启动进入菜单', boot.state === 'menu' && !boot.fatal, JSON.stringify(boot));
check('版本号显示 V6 或更新', /V[56]/.test(boot.version || ''), boot.version);
check('三种模式齐全', boot.modes.join(',') === 'tdm,milk,bio', JSON.stringify(boot.modes));
check('默认隐藏生化状态条', boot.bioHidden);

await page.click('.mode-btn[data-mode="bio"]');
await sleep(250);
const selected = await page.evaluate(() => ({
  mode: window.__game.mode,
  bioHidden: document.getElementById('bio-bar').classList.contains('hidden'),
  objHidden: document.getElementById('objective-bar').classList.contains('hidden'),
  goal: document.getElementById('goal-text').textContent,
}));
check('切换到生化模式', selected.mode === 'bio' && !selected.bioHidden && selected.objHidden, JSON.stringify(selected));

// 生化感染开局：8 名人类，3 秒后随机 1 人变异
await page.evaluate(() => window.__game.start());
await sleep(500);
const started = await page.evaluate(() => ({
  state: window.__game.state,
  bio: window.__game.bio,
  humanHp: window.__game.bots.filter(b => !b.reinforcement).map(b => [b.maxHp, b.bioZombie]),
}));
check('生化模式开局 8 人全为人类', started.state === 'playing' && started.bio.phase === 'wait' && started.bio.humans === 8 && started.bio.zombies === 0 && started.humanHp.length === 7 && started.humanHp.every(h => h[0] === 100 && h[1] === false), JSON.stringify(started));

const infected = await page.evaluate(() => {
  const g = window.__game;
  g.stepTime(3.2);
  const first = { phase: g.bio.phase, playerZ: g.player.bioZombie, botsZ: g.bots.filter(b => b.bioZombie).length, humans: g.bio.humans };
  let zs = g.bots.filter(b => b.bioZombie);
  let tries = 0;
  while (zs.length === 0 && tries < 20) {
    g.setMode('bio'); g.start(); g.stepTime(3.2);
    zs = g.bots.filter(b => b.bioZombie); tries++;
  }
  return {
    first, bio: g.bio,
    zombies: zs.map(b => ({ maxHp: b.maxHp, speed: b.speed, base: b.baseSpeed, zm: b.zombieParts.root.visible, normal: b.normalParts.root.visible, partsZ: !!b.parts?.zombie, aura: b.bioAura.sp.visible })),
  };
});
check('3 秒后随机 1 人变异为僵尸', infected.first.phase === 'run' && infected.first.playerZ + infected.first.botsZ === 1 && infected.first.humans === 7 && infected.zombies.length === 1, JSON.stringify({ first: infected.first, bio: infected.bio }));
check('僵尸血量四分之一（2500）且速度为人类 1.6 倍（不再过快）', infected.zombies.every(z => z.maxHp === 2500 && z.speed >= z.base * 1.6 - 1e-6 && z.speed <= 8), JSON.stringify(infected.zombies));
check('僵尸使用专用模型并带光环', infected.zombies.every(z => z.zm === true && z.normal === false && z.partsZ === true && z.aura === true), JSON.stringify(infected.zombies));

// 人类击倒僵尸 -> 幸存者击倒数
const humanKill = await page.evaluate(() => {
  const g = window.__game;
  const idx = g.bots.findIndex(b => b.bioZombie && b.alive);
  g.bots[idx].invulnUntil = 0;
  g.killBot(idx);
  return { bio: g.bio, score: g.G.scores.blue };
});
check('击倒僵尸计入幸存者击倒数', humanKill.bio.zombieKills === 1 && humanKill.score === 1, JSON.stringify(humanKill));

// 玩家感染后可爪击感染人类 bot
const playerInfect = await page.evaluate(() => {
  const g = window.__game;
  const ok = g.infectPlayer();
  const idx = g.bots.findIndex(b => !b.bioZombie && b.alive && !b.reinforcement);
  const b = g.bots[idx];
  b.invulnUntil = 0;
  g.teleport(b.x - 1.8, b.z, -Math.PI / 2, 0);
  g.lookAtBot(idx);
  g.bioMelee();
  return { ok, bio: g.bio, botAlive: b.alive, botZombie: b.bioZombie, status: document.getElementById('bio-status').textContent };
});
check('玩家可被感染为生化奶龙', playerInfect.ok && playerInfect.bio.playerZombie, JSON.stringify(playerInfect.bio));
check('爪击可感染人类 bot（不死亡直接变异）', playerInfect.botAlive && playerInfect.botZombie && playerInfect.bio.infections >= 1, JSON.stringify(playerInfect));

// AI 僵尸扑击：多帧突进 + 伤害 + 击退眩晕 + 冷却
const aiPounce = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0);
  const z = g.bots[0];
  const h = g.bots.find(b => b !== z && !b.bioZombie);
  g.teleport(0, 36, 0, 0);
  z.x = 12; z.z = 30; z.feetY = 0; z.invulnUntil = 0; z.pounceAt = 0; z.stunUntil = 0; z.bioDash = null; z.nextShotAt = 0; z.nextThinkAt = g.G.clock + 999;
  h.x = 12; h.z = 25; h.feetY = 0; h.invulnUntil = 0; h.hp = 100; h.speed = 0; h.nextThinkAt = g.G.clock + 999; h.path = null; h.target = null;
  z.target = { kind: 'bot', ref: h, x: h.x, z: h.z };
  const before = { x: z.x, z: z.z, hp: h.hp };
  const ok = g.bioPounce(0);
  const immediate = Math.hypot(z.x - before.x, z.z - before.z);
  let maxStep = 0, px = z.x, pz = z.z;
  for (let i = 0; i < 16; i++) {
    g.stepTime(0.033);
    const d = Math.hypot(z.x - px, z.z - pz);
    if (d > maxStep) maxStep = d;
    px = z.x; pz = z.z;
  }
  return {
    ok, immediate, moved: Math.hypot(z.x - before.x, z.z - before.z), maxStep,
    damage: before.hp - h.hp,
    knocked: Math.abs(h.kbVx || 0) + Math.abs(h.kbVz || 0),
    stunned: h.stunUntil > g.G.clock,
    cd: z.pounceAt - g.G.clock,
  };
});
check('AI 僵尸扑击：逐帧突进并造成伤害（非瞬移）', aiPounce.ok && aiPounce.immediate < 0.01 && aiPounce.moved > 1 && aiPounce.maxStep < 0.5 && aiPounce.damage > 0, JSON.stringify(aiPounce));
check('AI 僵尸扑击：带击退眩晕与冷却', aiPounce.knocked > 0 && aiPounce.stunned && aiPounce.cd > 4, JSON.stringify({ knocked: aiPounce.knocked, stunned: aiPounce.stunned, cd: aiPounce.cd }));

// 感染玩家按 G 僵尸扑击（突进 + 沿途感染）
const playerPounce = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart('player'); g.stepTime(0.2);
  const h = g.bots.find(b => !b.bioZombie && b.alive);
  h.x = 12; h.z = 25; h.feetY = 0; h.invulnUntil = 0; h.speed = 0; h.nextThinkAt = g.G.clock + 999;
  g.teleport(12, 30, 0, 0);
  g.lookAtBot(g.bots.indexOf(h));
  const sx = g.player.x, sz = g.player.z;
  g.bioPounce();
  return {
    moved: Math.hypot(g.player.x - sx, g.player.z - sz),
    botAlive: h.alive, botZombie: h.bioZombie, infections: g.bio.infections,
    cd: g.bioPounceCd, label: document.querySelector('#skill-bubble .skill-label').textContent,
  };
});
check('感染玩家 G 键扑击：突进并感染目标', playerPounce.moved > 1 && playerPounce.botAlive && playerPounce.botZombie && playerPounce.infections >= 1, JSON.stringify(playerPounce));
check('感染后技能栏显示僵尸扑击', playerPounce.label === '僵尸扑击', playerPounce.label);

// 感染全部 7 名人类 -> 僵尸获胜
const bioWin = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart('player');
  for (let i = 0; i < 10 && g.state === 'playing'; i++) {
    const idx = g.bots.findIndex(b => !b.bioZombie && b.alive && !b.reinforcement);
    if (idx < 0) { g.stepTime(0.5); continue; }
    g.bioInfect(idx);
  }
  return { state: g.state, bio: g.bio, title: document.getElementById('end-title').textContent };
});
check('感染全部 7 名人类结束比赛（僵尸胜）', bioWin.state === 'ended' && bioWin.bio.infections >= 7 && /胜/.test(bioWin.title) && !/惜败/.test(bioWin.title), JSON.stringify(bioWin));

// 时间耗尽且有人类存活 -> 人类获胜
const timeWin = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0); g.setBioTime(0.01); g.stepTime(0.1);
  return { state: g.state, title: document.getElementById('end-title').textContent, sub: document.getElementById('end-sub').textContent };
});
check('时间耗尽人类获胜', timeWin.state === 'ended' && /活到了最后/.test(timeWin.sub) && /胜/.test(timeWin.title) && !/惜败/.test(timeWin.title), JSON.stringify(timeWin));

// 切回团队竞技状态恢复
const backTdm = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('tdm'); g.start();
  return {
    mode: g.mode, zombies: g.bots.filter(b => b.bioZombie).length,
    hp: g.bots.map(b => b.maxHp),
    bioHidden: document.getElementById('bio-bar').classList.contains('hidden'),
    models: g.bots.map(b => [b.normalParts?.root.visible, b.zombieParts ? b.zombieParts.root.visible : false, !!b.parts?.zombie]),
  };
});
check('切回团队竞技恢复普通奶龙', backTdm.mode === 'tdm' && backTdm.zombies === 0 && backTdm.hp.every(h => h === 100) && backTdm.bioHidden && backTdm.models.every(m => m[0] === true && m[1] === false && !m[2]), JSON.stringify(backTdm));

await page.evaluate(() => window.__game.returnToMenu());
await sleep(250);
check('返回菜单隐藏生化条', await page.evaluate(() => document.getElementById('bio-bar').classList.contains('hidden')));

// 截图
await page.evaluate(() => {
  const g = window.__game;
  g.setMode('bio'); g.start(); g.bioForceStart(0); g.stepTime(0.5);
  const b = g.bots[0];
  g.teleport(b.x, b.z + 4.2, 0, 0);
  g.lookAtBot(0);
  g.stepTime(0.1);
  g.G.debugFreeze = true;
  b.yaw = Math.PI; b.root.rotation.y = Math.PI;
});
await sleep(400);
await page.screenshot({ path: path.join(here, 'v4-play.png') });
check('截图已保存', fs.existsSync(path.join(here, 'v4-play.png')));
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== V4 测试：${pass}/${results.length} 通过 ====`);
if (errors.length) console.log('错误:', errors.slice(0, 10));
await browser.close();
process.exit(pass === results.length ? 0 : 1);
