import puppeteer from 'puppeteer-core';
import path from 'node:path';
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
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await sleep(2200);

const EXPECT = {
  ship:   { name: '彩虹运输船', short: '运输船', halfX: 16, halfZ: 38, ramp: { x: 12.3, zBottom: 10.2 } },
  harbor: { name: '糖果码头',   short: '糖果码头', halfX: 22, halfZ: 24, ramp: { x: 17.4, zBottom: 9.9 } },
  ice:    { name: '极地冰堡',   short: '极地冰堡', halfX: 20, halfZ: 26, ramp: { x: 16.2, zBottom: 10.2 } },
};

// ---------- 1. 启动与菜单 ----------
const boot = await page.evaluate(() => ({
  state: window.__game?.state,
  version: document.querySelector('#version-tag')?.textContent,
  maps: window.__game?.maps,
  btns: [...document.querySelectorAll('.map-btn')].map(b => ({ key: b.dataset.map, text: b.innerText.replace(/\s+/g, ' '), active: b.classList.contains('active') })),
  ribbon: document.querySelector('.logo-sub .ribbon')?.textContent,
  mmSub: document.querySelector('.mm-head .mm-sub')?.textContent,
  fatal: document.body.innerText.includes('游戏启动失败'),
  stored: localStorage.getItem('nailong_fps_map'),
}));
check('启动进入菜单且版本号为 V6.6', boot.state === 'menu' && !boot.fatal && /V6\.6/.test(boot.version || ''), JSON.stringify({ state: boot.state, version: boot.version }));
check('菜单提供 3 张地图按钮（运输船 / 糖果码头 / 极地冰堡）', boot.btns.length === 3 && boot.btns.map(b => b.key).join(',') === 'ship,harbor,ice' && /彩虹运输船/.test(boot.btns[0].text) && /糖果码头/.test(boot.btns[1].text) && /极地冰堡/.test(boot.btns[2].text), JSON.stringify(boot.btns.map(b => b.key + ':' + b.text)));
check('默认选中彩虹运输船且标题/雷达同步', boot.btns[0].active && !boot.btns[1].active && !boot.btns[2].active && boot.ribbon === '彩虹运输船大作战' && boot.mmSub === '运输船', JSON.stringify({ ribbon: boot.ribbon, mmSub: boot.mmSub, active: boot.btns.map(b => b.active) }));

// ---------- 2. 点击切换地图（UI 与持久化） ----------
await page.click('.map-btn[data-map="harbor"]');
await sleep(400);
const afterHarbor = await page.evaluate(() => {
  const g = window.__game;
  return {
    key: g.map.key, name: g.map.name, halfX: g.map.halfX, halfZ: g.map.halfZ,
    active: [...document.querySelectorAll('.map-btn.active')].map(b => b.dataset.map),
    ribbon: document.querySelector('.logo-sub .ribbon')?.textContent,
    mmSub: document.querySelector('.mm-head .mm-sub')?.textContent,
    stored: localStorage.getItem('nailong_fps_map'),
    hasRoot: !!g.scene.getObjectByName('map-harbor'), oldRoot: !!g.scene.getObjectByName('map-ship'),
    children: g.scene.children.length,
  };
});
check('点击糖果码头按钮后切换到码头地图', afterHarbor.key === 'harbor' && afterHarbor.name === '糖果码头' && afterHarbor.halfX === 22 && afterHarbor.halfZ === 24, JSON.stringify(afterHarbor));
check('地图按钮高亮、标题缎带与雷达副标题同步', afterHarbor.active.join(',') === 'harbor' && afterHarbor.ribbon === '糖果码头大作战' && afterHarbor.mmSub === '糖果码头', JSON.stringify({ active: afterHarbor.active, ribbon: afterHarbor.ribbon, mmSub: afterHarbor.mmSub }));
check('切换地图后旧地图对象已从场景移除', afterHarbor.hasRoot && !afterHarbor.oldRoot, JSON.stringify({ hasRoot: afterHarbor.hasRoot, oldRoot: afterHarbor.oldRoot }));
check('地图选择写入 localStorage', afterHarbor.stored === 'harbor', String(afterHarbor.stored));

// 反复切换不泄漏场景节点
const leak = await page.evaluate(() => {
  const g = window.__game;
  const c0 = g.scene.children.length;
  for (let i = 0; i < 3; i++) { g.setMap('ice'); g.setMap('ship'); g.setMap('harbor'); }
  return { c0, c1: g.scene.children.length, key: g.map.key };
});
check('反复切换地图场景节点数稳定（无泄漏）', leak.c0 === leak.c1 && leak.key === 'harbor', JSON.stringify(leak));

// ---------- 3. 三张地图的几何 / 寻路 / 拾取物 / 破坏物 ----------
const mapData = {};
for (const key of ['ship', 'harbor', 'ice']) {
  await page.click(`.map-btn[data-map="${key}"]`);
  await sleep(350);
  const r = await page.evaluate((key) => {
    const g = window.__game, m = g.map;
    const spawns = [...m.blueSpawns, ...m.redSpawns];
    const spawnBlocked = spawns.filter(([x, z]) => g.solids.some(s => x > s.minX - 0.46 && x < s.maxX + 0.46 && z > s.minZ - 0.46 && z < s.maxZ + 0.46 && s.maxY > 0.5));
    const spawnOOB = spawns.filter(([x, z]) => Math.abs(x) > m.halfX - 0.5 || Math.abs(z) > m.halfZ - 0.5);
    const paths = g.pathTest();
    const badPaths = paths.filter(p => p.len < 0);
    const pkBad = g.pickups.filter(pk => g.solids.some(s => pk.x > s.minX - 0.2 && pk.x < s.maxX + 0.2 && pk.z > s.minZ - 0.2 && pk.z < s.maxZ + 0.2 && s.maxY > pk.baseY + 0.3));
    const pkOOB = g.pickups.filter(pk => Math.abs(pk.x) > m.halfX - 0.4 || Math.abs(pk.z) > m.halfZ - 0.4);
    const flat = g.supports.filter(s => s.h0 === undefined);
    const ramps = g.supports.filter(s => s.h0 !== undefined);
    const flatTops = flat.map(p => +g.sampleSupport((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2).toFixed(2));
    const rampMids = ramps.map(p => +g.sampleSupport((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2).toFixed(2));
    const milkBlocked = g.solids.some(s => s.minY < 1.5 && s.maxY > 0.4 && m.milk.x > s.minX - 0.4 && m.milk.x < s.maxX + 0.4 && m.milk.z > s.minZ - 0.4 && m.milk.z < s.maxZ + 0.4);
    // 坡底到高台的寻路连通
    const rampUpPaths = m.ramps.length;
    const milkNode = g.NAV.nearest(m.milk.x, m.milk.z);
    const milkPaths = m.blueSpawns.map(([sx, sz]) => g.NAV.findPath(g.NAV.nearest(sx, sz), milkNode)).map(p => p ? p.length : -1);
    return {
      key: m.key, halfX: m.halfX, halfZ: m.halfZ, name: m.name, shortName: m.shortName,
      spawnBlocked, spawnOOB, paths: paths.length, badPaths: badPaths.length,
      pickups: g.pickups.length, pkBad: pkBad.length, pkOOB: pkOOB.length,
      milk: m.milk, milkBlocked, milkPaths,
      platforms: m.platforms, ramps: m.ramps, flatCount: flat.length, rampCount: ramps.length, flatTops, rampMids,
      containers: m.containers, crates: m.crates, barrels: m.barrels, destructibles: m.destructibles,
      nodes: m.nodes, edges: g.navStats().edges,
      boundsOk: g.solids.every(s => s.maxX <= m.halfX + 2.6 && s.minX >= -m.halfX - 2.6 && s.maxZ <= m.halfZ + 2.6 && s.minZ >= -m.halfZ - 2.6),
      walls: g.solids.filter(s => s.minY === -2 && s.maxY === 9).length,
    };
  }, key);
  mapData[key] = r;
  const E = EXPECT[key];
  check(`[${E.name}] 尺寸与地图注册一致`, r.key === key && r.halfX === E.halfX && r.halfZ === E.halfZ && r.name === E.name, JSON.stringify({ key: r.key, halfX: r.halfX, halfZ: r.halfZ }));
  check(`[${E.name}] 10 个出生点均在地图内且不被实体阻挡`, r.spawnBlocked.length === 0 && r.spawnOOB.length === 0, JSON.stringify({ blocked: r.spawnBlocked, oob: r.spawnOOB }));
  check(`[${E.name}] 蓝红出生点 25 条寻路全部连通`, r.paths === 25 && r.badPaths === 0, `paths=${r.paths} bad=${r.badPaths}`);
  check(`[${E.name}] 寻路网格与实体边界合法（四周 4 面边界墙）`, r.nodes > 300 && r.edges > r.nodes && r.boundsOk && r.walls === 4, JSON.stringify({ nodes: r.nodes, edges: r.edges, boundsOk: r.boundsOk, walls: r.walls }));
  check(`[${E.name}] 12 个拾取点不卡实体且在地图内`, r.pickups === 12 && r.pkBad === 0 && r.pkOOB === 0, JSON.stringify({ pickups: r.pickups, bad: r.pkBad, oob: r.pkOOB }));
  check(`[${E.name}] 奶瓶点 (${r.milk.x},${r.milk.z}) 无遮挡且从出生点可达`, !r.milkBlocked && r.milkPaths.every(l => l > 0), JSON.stringify({ milk: r.milk, blocked: r.milkBlocked, paths: r.milkPaths }));
  check(`[${E.name}] 两侧高台与坡道支撑高度正确（顶 1.6 / 坡中 0.8）`, r.platforms === 2 && r.flatCount === 2 && r.flatTops.every(t => Math.abs(t - 1.6) < 0.01) && r.rampCount >= 4 && r.rampMids.every(t => Math.abs(t - 0.8) < 0.35), JSON.stringify({ flatTops: r.flatTops, rampMids: r.rampMids }));
  check(`[${E.name}] 集装箱 / 木箱 / 油桶与可破坏物已生成`, r.containers >= 6 && r.crates >= 16 && r.barrels >= 4 && r.destructibles >= r.crates + r.barrels - 2, JSON.stringify({ containers: r.containers, crates: r.crates, barrels: r.barrels, destructibles: r.destructibles }));
}

// ---------- 4. 各图实机：上坡、出生分配、模式流程 ----------
for (const key of ['ship', 'harbor', 'ice']) {
  const E = EXPECT[key];
  await page.click(`.map-btn[data-map="${key}"]`);
  await sleep(300);
  const tdm = await page.evaluate((ramp) => {
    const g = window.__game;
    g.setMode('tdm');
    g.start();
    g.player.invulnUntil = g.G.clock + 60;
    const botHomes = g.bots.map(b => ({ team: b.team, x: +b.homeX.toFixed(2), z: +b.homeZ.toFixed(2), x0: +b.x.toFixed(2), z0: +b.z.toFixed(2) }));
    const m = g.map;
    // 沿坡道从底部走到高台
    g.startAt(ramp.x, ramp.zBottom, 0, 0);
    g.G.keys.KeyW = true;
    g.stepTime(2.6);
    g.G.keys.KeyW = false;
    const walked = { x: +g.player.x.toFixed(2), z: +g.player.z.toFixed(2), feetY: +g.player.feetY.toFixed(2), hp: g.player.hp, alive: g.player.alive };
    const res = g.stepTime(1.2);
    const botOOB = g.bots.filter(b => b.alive && (Math.abs(b.x) > m.halfX + 0.2 || Math.abs(b.z) > m.halfZ + 0.2 || b.feetY < -0.1)).map(b => [b.name, +b.x.toFixed(1), +b.z.toFixed(1), +b.feetY.toFixed(2)]);
    const botBadHome = botHomes.filter(h => Math.abs(h.x) > m.halfX || Math.abs(h.z) > m.halfZ);
    return { state: g.state, walked, res, botOOB, botBadHome, botCount: botHomes.length, homes: botHomes.slice(0, 4) };
  }, E.ramp);
  check(`[${E.name}] 团队竞技开局正常、人机出生点在新地图内`, tdm.state === 'playing' && tdm.botCount >= 7 && tdm.botBadHome.length === 0, JSON.stringify({ state: tdm.state, bad: tdm.botBadHome, homes: tdm.homes }));
  check(`[${E.name}] 玩家可从坡底沿坡道走上 1.6m 高台`, tdm.walked.alive && tdm.walked.z < E.ramp.zBottom - 2 && tdm.walked.feetY > 1.45 && Math.abs(tdm.walked.x - E.ramp.x) < 0.4, JSON.stringify(tdm.walked));
  check(`[${E.name}] 快进对局人机不越界、不穿地`, tdm.res.state === 'playing' && tdm.botOOB.length === 0, JSON.stringify({ state: tdm.res.state, oob: tdm.botOOB }));

  // 奶瓶争夺战
  const milk = await page.evaluate(() => {
    const g = window.__game;
    g.returnToMenu();
    g.setMode('milk');
    g.start();
    g.player.invulnUntil = g.G.clock + 60;
    const o0 = g.objective;
    g.teleport(g.map.milk.x, g.map.milk.z + 2.2, 0, 0);
    g.stepTime(1.5);
    const o1 = g.objective;
    return { state: g.state, control0: o0.control, control1: o1.control, milk: g.map.milk, goal: document.getElementById('goal-text').textContent };
  });
  check(`[${E.name}] 奶瓶争夺战在本地图运行（奶瓶位置与地图同步）`, milk.state === 'playing' && Number.isFinite(milk.control1) && milk.milk.x === 0 && milk.milk.z === 0 && /奶瓶/.test(milk.goal), JSON.stringify(milk));

  // 生化感染
  const bio = await page.evaluate(() => {
    const g = window.__game;
    g.returnToMenu();
    g.setMode('bio');
    g.start();
    g.player.invulnUntil = g.G.clock + 60;
    g.stepTime(3.4);
    const b1 = g.bio;
    const res = g.stepTime(2.5);
    const m = g.map;
    const zombies = g.bots.filter(b => b.bioZombie && b.alive);
    const zOOB = zombies.filter(b => Math.abs(b.x) > m.halfX + 0.2 || Math.abs(b.z) > m.halfZ + 0.2 || b.feetY < -0.1).map(b => [b.name, +b.x.toFixed(1), +b.z.toFixed(1), +b.feetY.toFixed(2)]);
    const inZone = zombies.filter(b => b.z >= 4 - 2 && b.z <= 20 + 2).length;
    return { b1, res, zOOB, zCount: zombies.length, inZone, playerZ: g.player.bioZombie, playerPos: [+g.player.x.toFixed(1), +g.player.z.toFixed(1), +g.player.feetY.toFixed(2)] };
  });
  check(`[${E.name}] 生化感染：3 秒后随机 1 人变异并正常推进`, bio.b1.phase === 'run' && bio.b1.humans === 7 && bio.b1.humans + bio.b1.zombies + (bio.playerZ ? 1 : 0) === 8 && (bio.b1.zombies === 1 || bio.playerZ) && bio.res.state === 'playing', JSON.stringify(bio.b1));
  check(`[${E.name}] 生化僵尸在本地图内移动（不越界/不穿地）`, bio.zOOB.length === 0, JSON.stringify({ z: bio.zCount, oob: bio.zOOB, playerPos: bio.playerPos }));
  await page.evaluate(() => window.__game.returnToMenu());
  await sleep(150);
}

// ---------- 5. 游戏中禁止切图 & 结算文案带地图名 ----------
const guard = await page.evaluate(() => {
  const g = window.__game;
  g.returnToMenu();
  g.setMap('ice');
  g.setMode('tdm');
  g.start();
  const before = g.map.key;
  const ret = g.setMap('ship');
  const after = g.map.key;
  // 结算（非生化 TDM 文案不带地图名，用生化模式验证带地图名）
  g.returnToMenu();
  g.setMap('ice');
  g.setMode('bio');
  g.start();
  g.endMatch('test');
  return { before, ret, after, endSub: document.getElementById('end-sub')?.textContent || document.querySelector('.end-sub')?.textContent, endVisible: !document.getElementById('end-screen')?.classList.contains('hidden') };
});
check('对局进行中不允许切换地图', guard.before === 'ice' && guard.after === 'ice' && guard.ret === 'ice', JSON.stringify(guard));
check('结算文案包含当前地图名', /极地冰堡/.test(guard.endSub || ''), guard.endSub);

// ---------- 6. 刷新后保持上次选择的地图 ----------
await page.evaluate(() => { localStorage.setItem('nailong_fps_map', 'ice'); });
await page.reload({ waitUntil: 'load', timeout: 60000 });
await sleep(2200);
const persisted = await page.evaluate(() => ({
  key: window.__game.map.key,
  active: [...document.querySelectorAll('.map-btn.active')].map(b => b.dataset.map),
  ribbon: document.querySelector('.logo-sub .ribbon')?.textContent,
  mmSub: document.querySelector('.mm-head .mm-sub')?.textContent,
  halfX: window.__game.map.halfX, halfZ: window.__game.map.halfZ,
}));
check('刷新后自动恢复上次选择的地图（极地冰堡）', persisted.key === 'ice' && persisted.active.join(',') === 'ice' && persisted.ribbon === '极地冰堡大作战' && persisted.mmSub === '极地冰堡' && persisted.halfX === 20 && persisted.halfZ === 26, JSON.stringify(persisted));

// 回到默认地图，避免影响后续手动游玩
await page.evaluate(() => { localStorage.removeItem('nailong_fps_map'); });
await page.click('.map-btn[data-map="ship"]');
await sleep(250);

check('全程无页面错误 / 控制台错误', errors.length === 0, JSON.stringify(errors.slice(0, 6)));

const pass = results.filter(r => r.ok).length;
const failed = results.filter(r => !r.ok);
console.log(`\n==== V6.6 多地图测试：${pass}/${results.length} 通过 ====`);
if (failed.length) { console.log('失败项：'); for (const f of failed) console.log(' -', f.name, '->', f.detail); }
await browser.close();
process.exitCode = failed.length ? 1 : 0;
