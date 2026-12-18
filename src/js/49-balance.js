/* ============================================================
   V6.3 · 动态平衡（橡皮筋机制）
   蓝队领先：红队更激进 + 增援 1 名；蓝队落后：蓝队补给
   ============================================================ */
const BALANCE = {
  leadGap: 4,        // 领先多少分触发
  checkEvery: 2.5,   // 检查间隔（秒）
  nextCheck: 0,
  active: null,      // 'redBoost' | 'blueSupply' | null
  lastLevel: 0,
  reinforcements: 0, // 已增援红队数量
  maxReinforce: 2,
};

/* 预创建的增援机器人：平时隐藏、不参与战斗 */
function createReinforcementBots() {
  const extra = [];
  for (let k = 0; k < BALANCE.maxReinforce; k++) {
    const holder = new T.Group();
    const model = buildNailong('red');
    holder.add(model.root);
    const zombieModel = buildZombieNailong();
    zombieModel.root.visible = false; holder.add(zombieModel.root);
    scene.add(holder);
    const bar = new T.Group();
    const border = new T.Mesh(new T.PlaneGeometry(1.06, 0.2), new T.MeshBasicMaterial({ color: 0xffffff })); bar.add(border);
    const bg = new T.Mesh(new T.PlaneGeometry(1.0, 0.14), new T.MeshBasicMaterial({ color: 0x1c2340 })); bg.position.z = 0.002; bar.add(bg);
    const fillGeo = new T.PlaneGeometry(0.92, 0.08); fillGeo.translate(0.46, 0, 0);
    const fill = new T.Mesh(fillGeo, new T.MeshBasicMaterial({ color: 0xff6b7a })); fill.position.set(-0.46, 0, 0.004); bar.add(fill);
    bar.visible = false; scene.add(bar);
    const sp = CFG.redSpawns[1 + k];
    const bot = {
      id: 100 + k, team: 'red', name: '红队增援', reinforcement: true,
      x: sp[0], z: sp[1], homeX: sp[0], homeZ: sp[1], feetY: 0, vy: 0, grounded: true,
      radius: 0.46, height: 1.75, yaw: Math.PI, hp: 100, maxHp: 100, alive: false,
      parts: model, root: holder, normalParts: model, zombieParts: zombieModel, hpBar: bar, hpFill: fill,
      phase: rand(0, 6.28), animPhase: rand(0, 6.28), moveAmt: 0, recoil: 0, flinch: 0, shootingT: 0,
      path: null, pathIdx: 0, goalIdx: -1, nextGoalAt: 0, target: null, targetSince: 0, targetDist: 99, nextThinkAt: 0,
      nextBurstAt: 0, burstLeft: 0, nextShotAt: 0, strafeDir: choice([-1, 1]), nextStrafeAt: 0,
      invulnUntil: 0, respawnAt: 0, deathT: 0, deathAnim: false, stuckCount: 0,
      lastX: sp[0], lastZ: sp[1], lastCheckT: 0, aggressive: true, speed: rand(3.6, 4.1), flashT: 0, moving: false,
      shield: 0, spicyUntil: 0, rainbowUntil: 0, stunUntil: 0, kbVx: 0, kbVz: 0, nextPickupAt: 0,
      nextChatAt: 0, chat: null, chatUntil: 0,
    };
    holder.visible = false;
    holder.position.set(bot.x, 0, bot.z);
    extra.push(bot);
  }
  return extra;
}

function resetBalance(now) {
  BALANCE.nextCheck = now + BALANCE.checkEvery;
  BALANCE.active = null;
  BALANCE.lastLevel = 0;
  BALANCE.reinforcements = 0;
  const el = document.getElementById('balance-banner');
  if (el) el.classList.remove('show');
}

function redBoost(on) {
  for (const b of bots) {
    if (b.team !== 'red') continue;
    b.balanceBoost = on;
    b.aggressive = on ? true : (Math.random() < 0.55);
  }
}

function activateReinforcement(now) {
  if (BALANCE.reinforcements >= BALANCE.maxReinforce) return false;
  const bot = bots.find(b => b.reinforcement && !b.alive);
  if (!bot) return false;
  bot.alive = true; bot.hp = bot.maxHp; bot.deathAnim = false; bot.deathT = 0;
  bot.invulnUntil = now + 1.4; bot.respawnAt = 0; bot.nextThinkAt = now + 0.3;
  bot.root.visible = true; bot.root.scale.setScalar(1);
  bot.root.position.set(bot.x, 0, bot.z); bot.root.rotation.set(0, bot.yaw, 0);
  bot.hpBar.visible = false;
  BALANCE.reinforcements++;
  Effects.spawnStar(new T.Vector3(bot.x, 1.2, bot.z), '#ff6b7a', 0.5, 3.2, 0.45, 5);
  Audio.spawn();
  return true;
}

function blueSupply(now) {
  const p = player;
  if (p.alive) {
    p.hp = Math.min(p.maxHp, p.hp + 45);
    p.shield = Math.min(p.maxShield || 60, p.shield + 35);
    for (let i = 0; i < WEAPONS.length; i++) p.mags[i] = WEAPONS[i].magSize;
    Effects.pickupPop(new T.Vector3(p.x, p.feetY + 1.0, p.z), '#7fd4ff');
  }
  for (const b of bots) {
    if (b.team !== 'blue' || !b.alive) continue;
    b.hp = Math.min(b.maxHp, b.hp + 40);
    Effects.spawnStar(new T.Vector3(b.x, 1.0, b.z), '#8fd4ff', 0.4, 2.4, 0.4, 4);
  }
  Audio.pickup('airdrop');
}

function updateBalance(dt, now) {
  if (G.mode === 'bio' || G.state !== 'playing') return;
  if (now < BALANCE.nextCheck) return;
  BALANCE.nextCheck = now + BALANCE.checkEvery;
  const gap = G.scores.blue - G.scores.red;
  let level = 0;
  if (gap >= BALANCE.leadGap) level = Math.min(2, Math.floor(gap / BALANCE.leadGap));
  else if (gap <= -BALANCE.leadGap) level = -1;
  if (level === BALANCE.lastLevel) return;
  const prevLevel = BALANCE.lastLevel;
  BALANCE.lastLevel = level;
  const el = document.getElementById('balance-banner');
  if (level > 0) {
    redBoost(true);
    // 仅在领先等级上升时增援，避免等级回落又重复增援
    const added = level > prevLevel ? activateReinforcement(now) : false;
    BALANCE.active = 'redBoost';
    showBanner('红队增援！', added ? '蓝队领先太多，红队获得一名增援并进入狂暴状态' : '蓝队领先太多，红队进入狂暴状态', 'red', 2.2);
    if (el) { el.textContent = '⚔ 红队狂暴' + (added ? ' + 增援' : ''); el.classList.add('show', 'red'); }
    G.fun.balanceEvents = (G.fun.balanceEvents || 0) + 1;
  } else if (level < 0) {
    blueSupply(now);
    redBoost(false);
    BALANCE.active = 'blueSupply';
    showBanner('蓝队补给！', '落后不要紧，全体回血补弹，重整旗鼓', 'blue', 2.2);
    if (el) { el.textContent = '🍼 蓝队补给已送达'; el.classList.add('show', 'blue'); }
    G.fun.balanceEvents = (G.fun.balanceEvents || 0) + 1;
  } else {
    redBoost(false);
    BALANCE.active = null;
    if (el) el.classList.remove('show');
  }
}

function drawBalanceMinimap(ctx) {
  if (G.mode === 'bio') return;
  for (const b of bots) {
    if (!b.alive || !b.reinforcement) continue;
    const x = MM.cx + b.x * MM.s, y = MM.cy + b.z * MM.s;
    ctx.beginPath(); ctx.arc(x, y, 6.2, 0, 7);
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
  }
}
