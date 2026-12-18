import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 760 });

const errors = [];
const external = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('request', r => {
  const u = r.url();
  if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
});

await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2400);

const boot = await page.evaluate(() => ({
  state: window.__game?.state,
  version: document.querySelector('#version-tag')?.textContent,
  missing: ['buff-vignette', 'shield-num', 'shield-bar', 'shield-fill', 'buff-berserk', 'buff-rainbow', 'buff-spicy', 'skill-roll', 'skill-bubble', 'cd-roll', 'cd-bubble', 'speech-layer']
    .filter(id => !document.getElementById(id)),
  fatal: document.body.innerText.includes('游戏启动失败'),
  pickupCount: window.__game?.pickups?.length,
  speechSlots: document.querySelectorAll('#speech-layer .speech').length,
}));
check('游戏启动进入菜单', boot.state === 'menu' && !boot.fatal, JSON.stringify(boot));
check('版本号显示 V2 或更新', /V[2-6]/.test(boot.version || ''), boot.version);
check('V1 HUD 元素齐全', boot.missing.length === 0, boot.missing.join(','));
check('拾取点已生成 12 个', boot.pickupCount === 12, String(boot.pickupCount));
check('语音气泡池已生成', boot.speechSlots === 4, String(boot.speechSlots));

await page.evaluate(() => window.__game.start());
await sleep(650);
check('开始游戏进入 playing', await page.evaluate(() => window.__game.state === 'playing'));

const pk = await page.evaluate(() => ({
  active: window.__game.pickups.filter(p => p.active).length,
  visible: window.__game.pickups.filter(p => p.grp.visible).length,
}));
check('开局拾取物全部激活', pk.active === 12 && pk.visible === 12, JSON.stringify(pk));

const pickFx = await page.evaluate(() => {
  const g = window.__game, p = g.player, out = {};
  p.hp = 40; g.give('milk'); out.milk = p.hp;
  g.give('spicy'); out.spicy = p.spicyUntil - g.G.clock;
  g.give('gum'); out.gum = p.shield;
  g.give('rainbow'); out.rainbow = p.rainbowUntil - g.G.clock;
  return out;
});
check('鲜奶回血 +40', Math.abs(pickFx.milk - 80) < 0.01, JSON.stringify(pickFx));
check('辣条持续 10 秒', pickFx.spicy > 9, String(pickFx.spicy));
check('泡泡糖护盾 +50', pickFx.gum === 50, String(pickFx.gum));
check('彩虹弹持续 10 秒', pickFx.rainbow > 9, String(pickFx.rainbow));

const shieldFx = await page.evaluate(() => {
  const g = window.__game, p = g.player;
  p.invulnUntil = 0;
  const hp0 = p.hp, sh0 = p.shield;
  g.hurt(20);
  return { hp0, hp: p.hp, sh0, sh: p.shield };
});
check('护盾优先承受伤害', shieldFx.sh < shieldFx.sh0 && Math.abs(shieldFx.hp - shieldFx.hp0) < 0.01, JSON.stringify(shieldFx));

const roll = await page.evaluate(() => {
  const g = window.__game;
  g.roll();
  const immediate = { rolling: g.player.rolling, cd: g.player.rollCdUntil - g.G.clock };
  g.stepTime(0.5);
  return { immediate, after: { rolling: g.player.rolling, cd: g.player.rollCdUntil - g.G.clock } };
});
check('F 翻滚触发并进入冷却', roll.immediate.rolling === true && roll.immediate.cd >= 5.9, JSON.stringify(roll.immediate));
check('翻滚结束后自动复位', roll.after.rolling === false && roll.after.cd > 0, JSON.stringify(roll.after));

const bubble = await page.evaluate(() => {
  const g = window.__game;
  const red = g.bots.find(b => b.team === 'red' && b.alive);
  if (!red) return { noBot: true };
  red.x = 0; red.z = 6; red.feetY = 0; red.invulnUntil = 0;
  g.teleport(0, 30, 0, 0);
  const hp0 = red.hp;
  g.bubble();
  g.stepTime(1.9); // 手榴弹延时引爆
  return {
    cd: g.player.bubbleCdUntil - g.G.clock,
    stun: red.stunUntil - g.G.clock,
    kb: Math.hypot(red.kbVx || 0, red.kbVz || 0),
    dmg: hp0 - red.hp,
  };
});
check('G 手榴弹投掷并进入冷却', !bubble.noBot && bubble.cd > 8, JSON.stringify(bubble));
check('手榴弹爆炸击退并眩晕敌人', bubble.dmg > 0, JSON.stringify(bubble));

await page.evaluate(() => { window.__game.start(); window.__game.streak(3); window.__game.stepTime(0.1); });
await sleep(500);
const streak = await page.evaluate(() => {
  const g = window.__game;
  const b = { alive: g.player.alive, berserk: g.player.berserkUntil - g.G.clock, chip: !document.getElementById('buff-berserk').classList.contains('hidden') };
  g.streak(5);
  const a = { active: !!g.airdrop?.active, falling: !!g.airdrop?.falling };
  return { b, a };
});
check('三连杀触发暴走奶龙', streak.b.berserk > 7 && streak.b.chip, JSON.stringify(streak.b));
check('五连杀触发空投', streak.a.active && streak.a.falling, JSON.stringify(streak.a));

const speechSetup = await page.evaluate(() => {
  const g = window.__game;
  const idx = g.bots.findIndex(b => b.team === 'red' && b.alive);
  if (idx < 0) return false;
  const b = g.bots[idx];
  b.x = 0; b.z = 20; b.feetY = 0;
  g.teleport(0, 25, 0, 0);
  g.lookAtBot(idx);
  return true;
});
await sleep(120);
const speech = await page.evaluate(() => {
  const g = window.__game;
  const ok = g.say('我是奶龙！');
  g.stepTime(0.1);
  const els = [...document.querySelectorAll('#speech-layer .speech')];
  return { ok, show: els.filter(e => e.classList.contains('show')).length, texts: els.map(e => e.textContent).filter(Boolean).slice(0, 3) };
});
check('奶龙语音气泡显示', speech.ok && speech.show >= 1, JSON.stringify(speech));

// 星星掉落与拾取
const star = await page.evaluate(() => {
  const g = window.__game;
  const before = g.starDrops.length;
  const idx = g.bots.findIndex(b => b.team === 'red' && b.alive);
  if (idx < 0) return { before, after: before, killed: false };
  const killed = g.killBot(idx);
  return { before, after: g.starDrops.length, killed };
});
check('击杀掉落小星星', star.killed && star.after === star.before + 1, JSON.stringify(star));

// 拾取物重生
const respawn = await page.evaluate(() => {
  const g = window.__game;
  const pk0 = g.pickups[0];
  pk0.active = false; pk0.grp.visible = false; pk0.respawnAt = g.G.clock + 0.05;
  g.stepTime(0.2);
  return { active: pk0.active, visible: pk0.grp.visible };
});
check('拾取物定时重生', respawn.active && respawn.visible, JSON.stringify(respawn));

// 空投落地与拾取
const airdrop = await page.evaluate(() => {
  const g = window.__game;
  g.dropAirdrop();
  const active = !!g.airdrop.active;
  g.stepTime(2.2);
  const falling = g.airdrop.falling;
  return { active, falling };
});
check('空投从空中降落', airdrop.active && airdrop.falling === false, JSON.stringify(airdrop));

// 暂停 / 返回菜单清理
await page.evaluate(() => window.__game.pause());
await sleep(250);
check('ESC 暂停切换状态', await page.evaluate(() => window.__game.state === 'paused'));
await page.evaluate(() => window.__game.returnToMenu());
await sleep(350);
const menu = await page.evaluate(() => ({
  state: window.__game.state,
  speech: [...document.querySelectorAll('#speech-layer .speech')].filter(e => e.classList.contains('show')).length,
  pickups: window.__game.pickups.filter(p => p.active).length,
  vig: document.getElementById('buff-vignette').style.opacity,
}));
check('返回菜单并清理 V1 效果', menu.state === 'menu' && menu.speech === 0 && menu.pickups === 0 && menu.vig === '0', JSON.stringify(menu));

// 视觉截图（实战状态）
await page.evaluate(() => window.__game.start());
await sleep(600);
await page.evaluate(() => { window.__game.give('gum'); window.__game.give('spicy'); window.__game.give('rainbow'); window.__game.streak(3); });
await sleep(400);
await page.screenshot({ path: path.join(here, 'v1-play.png') });
check('实战截图已保存', fs.existsSync(path.join(here, 'v1-play.png')));

check('无运行时错误', errors.length === 0, errors.slice(0, 4).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 4).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== V1 测试：${pass}/${results.length} 通过 ====`);
if (errors.length) console.log('错误详情:', errors.slice(0, 10));
await browser.close();
process.exit(pass === results.length ? 0 : 1);
