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
  active: document.querySelector('.mode-btn.active')?.dataset.mode,
  barHidden: document.getElementById('objective-bar').classList.contains('hidden'),
  goal: document.getElementById('goal-text').textContent,
  fatal: document.body.innerText.includes('游戏启动失败'),
}));
check('启动进入菜单', boot.state === 'menu' && !boot.fatal, JSON.stringify(boot));
check('版本号显示 V3 或更新', /V[3-6]/.test(boot.version || ''), boot.version);
check('三种模式可选且默认团队竞技', boot.modes.join(',') === 'tdm,milk,bio' && boot.active === 'tdm', JSON.stringify(boot));
check('TDM 下占领条隐藏', boot.barHidden && /25/.test(boot.goal), JSON.stringify(boot));

// 切换到奶瓶模式
await page.click('.mode-btn[data-mode="milk"]');
await sleep(250);
const milkMenu = await page.evaluate(() => ({
  mode: window.__game.mode,
  barHidden: document.getElementById('objective-bar').classList.contains('hidden'),
  goal: document.getElementById('goal-text').textContent,
  rootVisible: window.__game.objective && !!document.getElementById('objective-bar'),
}));
check('切换到奶瓶争夺战', milkMenu.mode === 'milk' && !milkMenu.barHidden && /3/.test(milkMenu.goal), JSON.stringify(milkMenu));

await page.evaluate(() => window.__game.start());
await sleep(600);
check('奶瓶模式开局', await page.evaluate(() => window.__game.state === 'playing' && window.__game.mode === 'milk'));

// 站在奶瓶圈内控制权上升
const captureProgress = await page.evaluate(() => {
  const g = window.__game;
  g.teleport(0, 0, 0, 0);
  g.player.invulnUntil = g.G.clock + 60;
  g.setControl(0);
  g.stepTime(2.0);
  const o = g.objective;
  return { control: o.control, blueN: o.blueN, status: document.getElementById('obj-status').textContent };
});
check('进入奶瓶圈开始占领', captureProgress.control > 8 && captureProgress.blueN >= 1, JSON.stringify(captureProgress));

// 双方同时在圈内显示争夺
const contested = await page.evaluate(() => {
  const g = window.__game;
  const red = g.bots.find(b => b.team === 'red' && b.alive);
  red.x = 0.5; red.z = 0.5; red.feetY = 0; red.invulnUntil = g.G.clock + 60;
  g.setControl(30);
  g.stepTime(0.2);
  return { ...g.objective, status: document.getElementById('obj-status').textContent };
});
check('双方同圈显示争夺状态', contested.redN >= 1 && contested.blueN >= 1 && /争夺/.test(contested.status), JSON.stringify(contested));

// 蓝队占领得分
const blueScore = await page.evaluate(() => {
  const g = window.__game;
  g.setControl(0);
  return g.award('blue');
});
check('蓝队占领得分', blueScore.blue === 1, JSON.stringify(blueScore));

// 红队占领得分
const redScore = await page.evaluate(() => window.__game.award('red'));
check('红队占领得分', redScore.red === 1, JSON.stringify(redScore));

// 击杀不再直接加分
const killScore = await page.evaluate(() => {
  const g = window.__game;
  const before = { ...g.objective.scores };
  g.killBot(g.bots.findIndex(b => b.team === 'red' && b.alive));
  return { before, after: { ...g.objective.scores } };
});
check('奶瓶模式击杀不直接加分', killScore.before.blue === killScore.after.blue, JSON.stringify(killScore));

// 占领三次获胜
const win = await page.evaluate(() => {
  const g = window.__game;
  g.start();
  g.award('blue'); g.award('blue'); g.award('blue');
  return { state: g.state, scores: { ...g.objective.scores }, title: document.getElementById('end-title').textContent };
});
check('占领 3 次直接结束比赛', win.state === 'ended' && win.scores.blue === 3 && /胜/.test(win.title), JSON.stringify(win));

// 返回菜单隐藏占领 HUD
await page.evaluate(() => window.__game.returnToMenu());
await sleep(300);
check('返回菜单隐藏占领条', await page.evaluate(() => document.getElementById('objective-bar').classList.contains('hidden')));

// AI 会朝奶瓶靠拢
const botMove = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('milk'); g.start();
  const dist = () => g.bots.filter(b => b.alive).reduce((s, b) => s + Math.hypot(b.x, b.z), 0) / Math.max(1, g.bots.filter(b => b.alive).length);
  const before = dist();
  g.stepTime(9);
  return { before, after: dist() };
});
check('AI 向中央奶瓶靠拢', botMove.after < botMove.before, JSON.stringify(botMove));

// 切回团队竞技，击杀恢复加分
const backTdm = await page.evaluate(() => {
  const g = window.__game;
  g.setMode('tdm'); g.start();
  const before = g.G.scores.blue;
  g.killBot(g.bots.findIndex(b => b.team === 'red' && b.alive));
  return { mode: g.mode, before, after: g.G.scores.blue, barHidden: document.getElementById('objective-bar').classList.contains('hidden') };
});
check('切回团队竞技击杀恢复加分', backTdm.mode === 'tdm' && backTdm.after === backTdm.before + 1 && backTdm.barHidden, JSON.stringify(backTdm));

// 截图：奶瓶模式实战
await page.evaluate(() => { window.__game.setMode('milk'); window.__game.start(); window.__game.teleport(0, 4.5, 0, 0); window.__game.stepTime(1.2); });
await sleep(400);
await page.screenshot({ path: path.join(here, 'v3-play.png') });
check('截图已保存', fs.existsSync(path.join(here, 'v3-play.png')));
check('无运行时错误', errors.length === 0, errors.slice(0, 5).join(' | '));
check('无外部网络请求', external.length === 0, external.slice(0, 5).join(' | '));

const pass = results.filter(r => r.ok).length;
console.log(`\n==== V3 测试：${pass}/${results.length} 通过 ====`);
if (errors.length) console.log('错误:', errors.slice(0, 10));
await browser.close();
process.exit(pass === results.length ? 0 : 1);
