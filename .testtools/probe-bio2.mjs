import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox','--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors=[]; page.on('pageerror', e=>errors.push(e.message)); page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
await page.goto('file:///' + html.replace(/\\/g,'/'), { waitUntil: 'load' });
await new Promise(r=>setTimeout(r,2000));

const r1 = await page.evaluate(() => {
  const g = window.__game; g.setMode('bio'); g.start();
  const a = { bio: g.bio, hp: g.bots.map(b => [b.maxHp, b.bioZombie]), status: document.getElementById('bio-status').textContent };
  g.stepTime(1.2); const b = { bio: g.bio };
  g.stepTime(2.0); const c = { bio: g.bio };
  return { a, b, c };
});
console.log('1) start/wait/infect:', JSON.stringify(r1));

// 2) 随机性
const r2 = await page.evaluate(() => {
  const g = window.__game; const picks = [];
  for (let i = 0; i < 30; i++) {
    g.setMode('bio'); g.start(); g.bioForceStart();
    picks.push(g.bio.initialZombie);
  }
  return picks;
});
console.log('2) picks:', JSON.stringify(r2));

// 3) 僵尸追击 + 攻击频率
const r3 = await page.evaluate(() => {
  const g = window.__game; g.setMode('bio'); g.start();
  const zi = g.bots.findIndex((b,i) => i === 0);
  g.bioForceStart(zi);
  const z = g.bots[zi];
  const h = g.bots.find(b => b !== z && !b.bioZombie);
  // 把玩家移开，观察僵尸追人类 bot
  g.teleport(0, 34, 0, 0);
  z.x = 12; z.z = 30; z.feetY = 0; z.pounceAt = g.G.clock + 99;
  h.x = 12; h.z = 25; h.feetY = 0; h.maxHp = 100000; h.hp = 100000; h.invulnUntil = 0;
  h.path = null; h.target = null; h.nextThinkAt = g.G.clock + 99; h.speed = 0;
  const start = { zx: z.x, zz: z.z };
  const trace = [];
  for (let i = 0; i < 120; i++) {
    g.stepTime(0.05);
    trace.push([+z.x.toFixed(2), +z.z.toFixed(2), z.bioAttackCount, +z.hp.toFixed(0), +h.hp.toFixed(0)]);
  }
  return { trace: trace.filter((t,i) => i % 6 === 0), attacks: z.bioAttackCount, hHp: h.hp, hBio: h.bioZombie, dist: Math.hypot(h.x-z.x, h.z-z.z) };
});
console.log('3) chase/attacks:', JSON.stringify(r3));

// 4) 扑击平滑度
const r4 = await page.evaluate(() => {
  const g = window.__game; g.setMode('bio'); g.start();
  g.bioForceStart(0);
  const z = g.bots[0];
  g.player.invulnUntil = g.G.clock + 99;
  g.teleport(0, 10, 0, 0);
  z.x = 0; z.z = 16; z.feetY = 0; z.pounceAt = 0; z.stunUntil = 0; z.bioDash = null;
  z.target = { kind: 'player', x: 0, z: 10 };
  const ok = g.bioPounce(0);
  const trace = [];
  let px = z.x, pz = z.z, maxStep = 0;
  for (let i = 0; i < 16; i++) {
    g.stepTime(0.033);
    const d = Math.hypot(z.x - px, z.z - pz);
    maxStep = Math.max(maxStep, d);
    px = z.x; pz = z.z;
    trace.push([+z.x.toFixed(2), +z.z.toFixed(2), d.toFixed(2), z.bioDash ? 1 : 0]);
  }
  return { ok, maxStep: +maxStep.toFixed(2), moved: +(16 - z.z).toFixed(2), trace };
});
console.log('4) pounce:', JSON.stringify(r4));
console.log('errors:', errors);
await browser.close();
