/* ============================================================
   V6.4 · 生化感染模式
   开局 8 名人类 → 3 秒后随机 1 人变异成僵尸 →
   僵尸每干掉一名人类，该人类变成僵尸 → 感染所有人类僵尸获胜
   ============================================================ */
const bio = {
  timeLeft: CFG.bioTime, zombieKills: 0, infections: 0,
  playerZombie: false, meleeAt: 0, pounceAt: 0, clawAt: 0, clawDir: 1, flash: 0, auras: [],
  phase: 'wait',          // wait：开局等待变异 / run：进行中 / over：未开始
  waitLeft: CFG.bioStartDelay,
  initialZombie: null,    // 'player' 或 bot.id
  attackQueue: [],        // 僵尸挥爪命中队列 { bot, target, hitAt }
};

function makeZombieAura(bot) {
  const mat = new T.SpriteMaterial({ map: TEX.glow, color: 0x9df58a, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending });
  const sp = new T.Sprite(mat);
  sp.position.y = 2.22;
  sp.scale.set(0.85, 0.85, 1);
  sp.visible = false;
  bot.root.add(sp);
  return { sp, mat, bot };
}

/* 切换模式时把所有 bot 还原成普通人类状态（非生化模式也调用） */
function applyBioAI(on, now) {
  const d = botDiff();
  for (const bot of bots) {
    if (!bot.bioAura) { bot.bioAura = makeZombieAura(bot); bio.auras.push(bot.bioAura); }
    bot.bioZombie = false;
    bot.bioDash = null; bot.clawSwingAt = 0; bot.pounceAt = 0; bot.bioAttackCount = 0;
    bot.nextShotAt = 0; bot.stunUntil = 0; bot.kbVx = 0; bot.kbVz = 0; bot.target = null; bot.path = null;
    if (bot.normalParts) bot.normalParts.root.visible = true;
    if (bot.zombieParts) bot.zombieParts.root.visible = false;
    bot.parts = bot.normalParts;
    bot.bioAura.sp.visible = false;
    bot.hpFill.material.color.set(bot.team === 'red' ? 0xff6b7a : 0x58c8ff);
    bot.maxHp = Math.round(100 * d.hp);
    bot.hp = bot.maxHp;
    bot.speed = (bot.baseSpeed || 3.6) * d.speed;
    bot.hpFill.scale.x = 1;
  }
  if (!on) { bio.attackQueue.length = 0; bio.phase = 'over'; }
}

function setGameMode(mode, now) {
  const m = (mode === 'bio' || mode === 'milk') ? mode : 'tdm';
  if (m === 'bio') {
    G.mode = 'bio';
    applyBioAI(true, now || 0);
    DOM.objectiveBar.classList.add('hidden');
    DOM.bioBar.classList.remove('hidden');
    DOM.goalText.textContent = '存活到倒计时结束，或感染所有人类';
    resetBio(now || 0);
  } else {
    applyBioAI(false, now || 0);
    player.bioZombie = false;
    player.maxHp = 100;
    player.hp = Math.min(player.hp, 100);
    bio.playerZombie = false;
    bio.pounceAt = 0;
    bio.attackQueue.length = 0;
    DOM.bioBar.classList.add('hidden');
    setBioSkillUI();
    setObjectiveMode(m, now);
  }
}

/* 生化开局：8 名玩家（玩家 + 7 个 bot）全部是人类 */
function resetBio(now) {
  bio.timeLeft = CFG.bioTime;
  bio.zombieKills = 0; bio.infections = 0;
  bio.playerZombie = false; bio.meleeAt = 0; bio.pounceAt = 0; bio.clawAt = 0; bio.flash = 0;
  bio.phase = 'wait';
  bio.waitLeft = CFG.bioStartDelay;
  bio.initialZombie = null;
  bio.attackQueue.length = 0;
  G.scores.blue = 0; G.scores.red = 0;
  player.bioZombie = false;
  player.maxHp = 100; player.hp = 100; player.shield = 0;
  applyBioAI(true, now);
  for (const b of bots) {
    if (b.reinforcement) continue;
    b.alive = true; b.hp = b.maxHp; b.deathAnim = false; b.deathT = 0;
    b.x = b.homeX; b.z = b.homeZ; b.feetY = 0; b.vy = 0; b.grounded = true;
    b.yaw = b.team === 'blue' ? 0 : Math.PI;
    b.root.visible = true; b.root.scale.setScalar(1);
    b.root.rotation.set(0, b.yaw, 0);
    b.root.position.set(b.x, 0, b.z);
    b.hpBar.visible = false;
    b.path = null; b.pathIdx = 0; b.goalIdx = -1; b.nextGoalAt = 0;
    b.target = null; b.targetSince = 0; b.targetDist = 99; b.nextThinkAt = 0.2;
    b.burstLeft = 0; b.nextBurstAt = now + rand(0.6, 1.2);
    b.invulnUntil = now + 1.2; b.respawnAt = 0;
    b.stuckCount = 0; b.lastX = b.x; b.lastZ = b.z; b.lastCheckT = now;
  }
  DOM.bioBar.classList.remove('infected');
  setBioSkillUI();
  updateBioHUD();
}

function hideBioForMenu() {
  DOM.bioBar.classList.add('hidden');
}

/* 存活人类数量：人类玩家 + 尚未变异的人类 bot */
function bioHumansLeft() {
  let n = (player.alive && !player.bioZombie) ? 1 : 0;
  for (const b of bots) if (!b.reinforcement && b.alive && !b.bioZombie) n++;
  return n;
}

function updateBioHUD() {
  if (G.mode !== 'bio') return;
  setBioSkillUI();
  const t = Math.max(0, Math.ceil(bio.timeLeft));
  DOM.bioTimer.textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  const humans = bioHumansLeft();
  DOM.bioHumanFill.style.width = Math.min(100, humans / 8 * 100).toFixed(1) + '%';
  DOM.bioZombieFill.style.width = Math.min(100, (8 - humans) / 8 * 100).toFixed(1) + '%';
  DOM.bioBar.classList.toggle('infected', !!player.bioZombie);
  if (bio.phase === 'wait') {
    DOM.bioStatus.textContent = Math.max(1, Math.ceil(bio.waitLeft)) + ' 秒后随机一名玩家将变异成生化奶龙…';
  } else if (player.bioZombie) {
    DOM.bioStatus.textContent = '你已感染！爪击人类让其变异 ' + bio.infections + ' / ' + CFG.bioInfectTarget + ' · 人类剩余 ' + humans;
  } else {
    DOM.bioStatus.textContent = '幸存者 · 人类剩余 ' + humans + ' · 存活到倒计时结束';
  }
}

/* 玩家变成僵尸（不处理感染计数，由调用方决定） */
function makePlayerZombie(now) {
  const p = player;
  p.bioZombie = true;
  bio.playerZombie = true;
  bio.flash = now + 2;
  p.maxHp = CFG.bioZombiePlayerHp;
  p.hp = p.maxHp;
  p.shield = 0;
  p.invulnUntil = Math.max(p.invulnUntil, now + 1.5);
  Audio.infect();
  setBioSkillUI();
  updateBioHUD();
}

/* 人类 bot 变异成僵尸（保留原位置，满血 + 3 倍速 + 僵尸模型） */
function convertBotToZombie(bot, now, opts) {
  if (!bot || !bot.alive || bot.bioZombie || bot.reinforcement) return false;
  const o = opts || {};
  bot.bioZombie = true;
  bot.maxHp = CFG.bioZombieHp;
  bot.hp = bot.maxHp;
  bot.shield = 0;
  if (!bot.baseSpeed) bot.baseSpeed = 3.6;
  bot.speed = bot.baseSpeed * CFG.bioZombieSpeedMul * botDiff().speed;
  if (bot.zombieParts) {
    bot.zombieParts.root.visible = true;
    bot.zombieParts.root.scale.setScalar(1);
    // 僵尸模型与人类模型共用同一个 holder 容器，模型自身保持在局部原点
    bot.zombieParts.root.rotation.set(0, 0, 0);
    bot.zombieParts.root.position.set(0, 0, 0);
    bot.normalParts.root.visible = false;
    bot.parts = bot.zombieParts;
  }
  if (bot.bioAura) bot.bioAura.sp.visible = true;
  bot.hpFill.material.color.set(0x9df58a);
  bot.target = null; bot.targetSince = now; bot.targetDist = 99;
  bot.path = null; bot.pathIdx = 0; bot.goalIdx = -1; bot.nextGoalAt = 0;
  bot.nextThinkAt = now + 0.15; bot.nextShotAt = now + 0.45; bot.nextBurstAt = now + 0.45; bot.burstLeft = 0;
  bot.pounceAt = now + rand(1.2, 2.2); bot.stunUntil = 0; bot.kbVx = 0; bot.kbVz = 0;
  bot.clawSwingAt = 0; bot.bioDash = null; bot.flinch = 1; bot.recoil = 0.4; bot.shootingT = 0;
  bot.invulnUntil = Math.max(bot.invulnUntil || 0, now + (o.initial ? 1.2 : 0.8));
  bot.deathAnim = false; bot.deathT = 0;
  bot.hpBar.visible = false;
  bot.lastX = bot.x; bot.lastZ = bot.z; bot.lastCheckT = now; bot.stuckCount = 0;
  Effects.burst(new T.Vector3(bot.x, bot.feetY + 1.0, bot.z), ['#9df58a', '#5fd36a', '#e8ffd0', '#ffffff'], 14, 4.2, 2.0, 0.45, 1.3);
  Effects.spawnStar(new T.Vector3(bot.x, 1.2, bot.z), '#9df58a', 0.5, 3.2, 0.45, 5);
  Audio.infect();
  if (o.initial) {
    showBanner('生化变异！', bot.name + ' 变成了第一只生化奶龙！', 'yellow', 2.2);
  } else {
    bio.infections++;
    G.scores.red = bio.infections;
    showBanner('感染扩散！', bot.name + ' 被感染成生化奶龙 (' + bio.infections + '/' + CFG.bioInfectTarget + ')', 'yellow', 1.7);
    addKillFeed(o.killerName || '生化奶龙', 'red', bot.name, 'blue', false, '爪击', '感染了');
    checkBioEnd();
  }
  updateBioHUD();
  return true;
}

/* 3 秒等待结束：随机一名玩家（可能是玩家自己）变异成第一只僵尸 */
function triggerInitialInfection(now, force) {
  if (bio.phase !== 'wait') return false;
  bio.phase = 'run';
  bio.timeLeft = CFG.bioTime;
  const pool = [];
  if (player.alive && !player.bioZombie) pool.push('player');
  for (const b of bots) if (b.alive && !b.bioZombie && !b.reinforcement) pool.push(b);
  if (!pool.length) return false;
  let pick;
  if (force === 'player') pick = pool.includes('player') ? 'player' : choice(pool);
  else if (typeof force === 'number' && bots[force] && pool.includes(bots[force])) pick = bots[force];
  else pick = choice(pool);
  if (pick === 'player') {
    makePlayerZombie(now);
    bio.initialZombie = 'player';
    player.invulnUntil = Math.max(player.invulnUntil, now + 2.0);
    showBanner('你变异了！', '你是第一只生化奶龙，抓伤人类让他们变异！', 'yellow', 2.3);
  } else {
    bio.initialZombie = pick.id;
    convertBotToZombie(pick, now, { initial: true });
  }
  updateBioHUD();
  return true;
}

function checkBioEnd() {
  if (G.mode !== 'bio' || G.state !== 'playing') return false;
  if (bio.infections >= CFG.bioInfectTarget) {
    endMatch('bio');
    return true;
  }
  return false;
}

function updateBio(dt, now) {
  if (G.mode !== 'bio' || G.state !== 'playing') return;
  if (bio.phase === 'wait') {
    bio.waitLeft -= dt;
    updateBioHUD();
    if (bio.waitLeft <= 0) triggerInitialInfection(now);
    return;
  }
  if (bio.phase !== 'run') return;
  bio.timeLeft -= dt;
  if (bio.timeLeft <= 0) {
    bio.timeLeft = 0;
    G.scores.blue = bio.zombieKills; G.scores.red = bio.infections;
    endMatch('time');
    return;
  }
  updateBioAttacks(now);
  updateBioPounces(dt, now);
  updateBioHUD();
}

/* ---------- 僵尸爪击（延迟到挥爪到位时结算） ---------- */
const ZOMBIE_ATTACK_CD = 0.9;
const ZOMBIE_HIT_DELAY = 0.18;
const ZOMBIE_ATTACK_RANGE = 2.3;

function bioZombieMelee(bot, target, now) {
  if (!target || !bot.bioZombie || bot.bioDash || now < bot.nextShotAt) return false;
  const tx = target.x, tz = target.z;
  const ty = target.kind === 'player' ? player.feetY : (target.ref ? target.ref.feetY : 0);
  const dist = Math.hypot(tx - bot.x, tz - bot.z);
  if (dist > ZOMBIE_ATTACK_RANGE || Math.abs(ty - bot.feetY) > 1.5) return false;
  bot.nextShotAt = now + ZOMBIE_ATTACK_CD;
  bot.clawSwingAt = G.animTime; bot.clawSwingDir = -(bot.clawSwingDir || 1);
  bot.recoil = 0.7; bot.shootingT = 0.32;
  bot.bioAttackCount = (bot.bioAttackCount || 0) + 1;
  if (Math.hypot(player.x - bot.x, player.z - bot.z) < 8) Audio.claw();
  bio.attackQueue.push({ bot, target, hitAt: now + ZOMBIE_HIT_DELAY });
  return true;
}

function updateBioAttacks(now) {
  for (let i = bio.attackQueue.length - 1; i >= 0; i--) {
    const a = bio.attackQueue[i];
    if (now < a.hitAt) continue;
    bio.attackQueue.splice(i, 1);
    resolveBioAttack(a, now);
  }
}

function resolveBioAttack(a, now) {
  const bot = a.bot;
  if (!bot || !bot.alive || !bot.bioZombie) return;
  const t = a.target;
  if (!t) return;
  let tx, tz, ty, alive;
  if (t.kind === 'player') {
    alive = player.alive && !player.bioZombie; tx = player.x; tz = player.z; ty = player.feetY;
  } else {
    const r = t.ref;
    alive = !!(r && r.alive && !r.bioZombie);
    tx = r ? r.x : 0; tz = r ? r.z : 0; ty = r ? r.feetY : 0;
  }
  if (!alive) return;
  const d = Math.hypot(tx - bot.x, tz - bot.z);
  if (d > 2.9 || Math.abs(ty - bot.feetY) > 1.6) return;
  const point = new T.Vector3(tx, ty + 1.0, tz);
  Effects.burst(point, ['#a6ff7a', '#5fd36a', '#e8ffd0'], 7, 3.2, 1.8, 0.38, 1);
  const dir = new T.Vector3(tx - bot.x, 0, tz - bot.z);
  if (d > 1e-3) { dir.x /= d; dir.z /= d; } else dir.set(0, 0, -1);
  if (t.kind === 'player') {
    applyPlayerDamage(rand(15, 19), bot, point);
    if (Math.hypot(player.x - bot.x, player.z - bot.z) < 8) Audio.claw();
  } else if (t.ref && t.ref.alive) {
    damageBot(t.ref, rand(16, 20), bot, false, point, dir, '生化爪击');
  }
}

/* ---------- 僵尸扑击：平滑突进（不再瞬间位移） ---------- */
const POUNCE_CD = 6.0;
const POUNCE_MIN = 3.0;
const POUNCE_RANGE = 9.0;
const POUNCE_TRAVEL = 5.2;
const POUNCE_TIME = 0.34;

function tryBioPounceAI(bot, target, now) {
  if (!target || !bot.bioZombie || bot.bioDash || now < (bot.pounceAt || 0) || now < (bot.stunUntil || 0)) return false;
  const dx = target.x - bot.x, dz = target.z - bot.z;
  const d = Math.hypot(dx, dz);
  if (d < POUNCE_MIN || d > POUNCE_RANGE) return false;
  const ty = target.kind === 'player' ? player.feetY : (target.ref ? target.ref.feetY : 0);
  if (Math.abs(ty - bot.feetY) > 1.2) return false;
  const ux = dx / d, uz = dz / d;
  if (raycastWorld(bot.x, bot.feetY + 0.9, bot.z, ux, 0, uz, d) < d - 0.8) return false;
  bot.pounceAt = now + POUNCE_CD;
  bot.nextShotAt = Math.max(bot.nextShotAt, now + 0.55);
  bot.clawSwingAt = G.animTime; bot.clawSwingDir = -(bot.clawSwingDir || 1);
  bot.recoil = 0.9; bot.shootingT = 0.45;
  bot.bioAttackCount = (bot.bioAttackCount || 0) + 1;
  bot.yaw = yawFromDir(dx, dz);
  const dashLen = Math.min(d - 1.5, POUNCE_TRAVEL);
  bot.bioDash = { t: 0, dur: POUNCE_TIME, ux, uz, speed: dashLen / POUNCE_TIME, target, hit: false };
  Effects.burst(new T.Vector3(bot.x, bot.feetY + 0.8, bot.z), ['#c9ff8a', '#7ad64f', '#eaffcf'], 11, 3.6, 1.8, 0.34, 1.2);
  Audio.pounce();
  if (Math.hypot(player.x - bot.x, player.z - bot.z) < 9) Audio.claw();
  return true;
}

function applyBioPounceHit(bot, target, ux, uz, now) {
  const point = new T.Vector3(bot.x, bot.feetY + 1.05, bot.z);
  Effects.burst(point, ['#b6ff7a', '#5fd36a', '#fff4c4'], 14, 5.2, 1.2, 0.42, 1.4);
  if (target.kind === 'player') {
    if (player.alive && !player.bioZombie && Math.hypot(player.x - bot.x, player.z - bot.z) <= 2.6) {
      player.vx += ux * 5.5; player.vz += uz * 5.5;
      applyPlayerDamage(rand(30, 38), bot, point);
    }
  } else if (target.ref && target.ref.alive && !target.ref.bioZombie && Math.hypot(target.ref.x - bot.x, target.ref.z - bot.z) <= 2.6) {
    target.ref.kbVx = (target.ref.kbVx || 0) + ux * 12;
    target.ref.kbVz = (target.ref.kbVz || 0) + uz * 12;
    target.ref.stunUntil = now + 0.55;
    damageBot(target.ref, rand(30, 38), bot, false, point, new T.Vector3(ux, 0, uz), '僵尸扑击');
  }
}

function updateBioPounces(dt, now) {
  for (const bot of bots) {
    if (!bot.alive || !bot.bioDash) continue;
    const d = bot.bioDash;
    const step = Math.min(dt, Math.max(0, d.dur - d.t));
    d.t += dt;
    if (step > 0) {
      updateEntityPhysics(bot, d.ux * d.speed * step, d.uz * d.speed * step, step);
      bot.root.position.set(bot.x, bot.feetY, bot.z);
      bot.root.rotation.y = bot.yaw;
      bot.moveAmt = 1;
      if (Math.random() < dt * 30) {
        Effects.burst(new T.Vector3(bot.x, bot.feetY + 0.5, bot.z), ['#c9ff8a', '#7ad64f', '#eaffcf'], 2, 1.2, 0.8, 0.28, 0.7);
      }
      if (!d.hit) {
        const t = d.target;
        let tx, tz, ok = false;
        if (t && t.kind === 'player') { tx = player.x; tz = player.z; ok = player.alive && !player.bioZombie; }
        else if (t && t.ref) { tx = t.ref.x; tz = t.ref.z; ok = t.ref.alive && !t.ref.bioZombie; }
        if (ok && Math.hypot(tx - bot.x, tz - bot.z) <= 2.1) {
          d.hit = true;
          applyBioPounceHit(bot, t, d.ux, d.uz, now);
          bot.bioDash = null;
          continue;
        }
      }
    }
    if (d.t >= d.dur) bot.bioDash = null;
  }
}

/* 玩家（僵尸形态）按 G 扑击：短促突进并感染沿途人类 */
function pounceDash(e, ux, uz, dist) {
  const step = 0.18;
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i < steps; i++) {
    const ox = e.x, oz = e.z;
    updateEntityPhysics(e, ux * step, uz * step, 1 / 60);
    if (Math.hypot(e.x - ox, e.z - oz) < 0.02) break; // 撞到掩体
  }
}

function tryBioPouncePlayer(now) {
  const p = player;
  if (G.mode !== 'bio' || !p.alive || !p.bioZombie || now < bio.pounceAt) return;
  bio.pounceAt = now + POUNCE_CD;
  bio.meleeAt = Math.max(bio.meleeAt, now + 0.7);
  bio.clawAt = now; bio.clawDir = -bio.clawDir;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const sx = p.x, sz = p.z;
  Effects.burst(new T.Vector3(p.x, p.feetY + 0.8, p.z), ['#c9ff8a', '#7ad64f', '#eaffcf'], 11, 3.6, 1.8, 0.34, 1.2);
  pounceDash(p, fx, fz, POUNCE_TRAVEL);
  Effects.burst(new T.Vector3(p.x, p.feetY + 0.3, p.z), ['#b6ff7a', '#5fd36a', '#fff4c4'], 14, 5.2, 1.2, 0.42, 1.4);
  Audio.pounce();
  p.camShake = Math.min(1, p.camShake + 0.28);
  p.vx = fx * 3.2; p.vz = fz * 3.2;
  const attacker = { bioZombie: true, team: 'red', name: '变异奶龙' };
  const ex = p.x - sx, ez = p.z - sz, len2 = ex * ex + ez * ez || 1;
  for (const bot of bots) {
    if (!bot.alive || bot.bioZombie || bot.reinforcement) continue;
    const t = clamp(((bot.x - sx) * ex + (bot.z - sz) * ez) / len2, 0, 1);
    const px = sx + ex * t, pz = sz + ez * t;
    if (Math.hypot(bot.x - px, bot.z - pz) > 1.65) continue;
    const target = new T.Vector3(bot.x, bot.feetY + 0.95, bot.z);
    const lx = target.x - p.x, ly = target.y - (p.feetY + 1.1), lz = target.z - p.z;
    const l = Math.hypot(lx, ly, lz) || 1;
    if (raycastWorld(p.x, p.feetY + 1.1, p.z, lx / l, ly / l, lz / l, l) < l - 0.45) continue;
    bot.kbVx = (bot.kbVx || 0) + fx * 11;
    bot.kbVz = (bot.kbVz || 0) + fz * 11;
    bot.stunUntil = now + 0.5;
    damageBot(bot, 999, attacker, false, target, new T.Vector3(fx, 0, fz), '僵尸扑击感染');
  }
  updateBioHUD();
}

function setBioSkillUI() {
  const label = DOM.skillBubble && DOM.skillBubble.querySelector('.skill-label');
  if (!label) return;
  const infected = !!player.bioZombie;
  label.textContent = infected ? '僵尸扑击' : '手榴弹';
  DOM.cdBubble.textContent = infected && G.clock < bio.pounceAt ? Math.ceil(bio.pounceAt - G.clock) : '';
}

/* 玩家（僵尸形态）左键爪击：一击让人类 bot 变异 */
function tryBioMelee(now) {
  const p = player;
  if (!p.alive || !p.bioZombie || now < bio.meleeAt) return;
  bio.meleeAt = now + 0.86;
  bio.clawAt = now; bio.clawDir = -bio.clawDir;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const origin = new T.Vector3(p.x, p.feetY + 1.15, p.z);
  Effects.burst(new T.Vector3(p.x + fx * 1.1, p.feetY + 1.2, p.z + fz * 1.1), ['#d8e2f0', '#a6ff7a', '#ffffff'], 9, 4.2, 1.6, 0.32, 1);
  Audio.claw();
  p.camShake = Math.min(1, p.camShake + 0.16);
  const attacker = { bioZombie: true, team: 'red', name: '生化奶龙' };
  for (const bot of bots) {
    if (!bot.alive || bot.bioZombie || bot.reinforcement) continue;
    const dx = bot.x - p.x, dz = bot.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 2.75 || d < 1e-3) continue;
    if ((dx / d) * fx + (dz / d) * fz < 0.45) continue;
    const target = new T.Vector3(bot.x, bot.feetY + 0.95, bot.z);
    const lx = target.x - origin.x, ly = target.y - origin.y, lz = target.z - origin.z;
    const len = Math.hypot(lx, ly, lz) || 1;
    const wt = raycastWorld(origin.x, origin.y, origin.z, lx / len, ly / len, lz / len, len);
    if (wt < len - 0.35) continue;
    damageBot(bot, 999, attacker, false, target, new T.Vector3(fx, 0, fz), '生化感染');
  }
}

/* ---------- 伤害 / 死亡回调 ---------- */
function onBioKillBot(bot, attacker, now) {
  if (G.mode !== 'bio' || !bot.bioZombie) return;
  const byHuman = attacker === 'player' ? !player.bioZombie : !!(attacker && !attacker.bioZombie);
  if (byHuman) {
    bio.zombieKills++;
    G.scores.blue = bio.zombieKills;
  }
  updateBioHUD();
}

function onBioKillPlayer(killer, now) {
  if (G.mode !== 'bio') return;
  // 人类玩家被僵尸击倒 → 变异成僵尸（计入感染数）
  if (!player.bioZombie && killer && killer.bioZombie) {
    bio.infections++;
    G.scores.red = bio.infections;
    makePlayerZombie(now);
    showBanner('你被感染了！', '左键爪击 / G 键僵尸扑击，感染所有人类！', 'yellow', 2.1);
    addKillFeed(killer.name || '生化奶龙', 'red', '你', 'blue', false, '爪击', '感染了');
    checkBioEnd();
  }
}

function infectPlayerState(now) {
  if (G.mode !== 'bio') return;
  if (bio.phase === 'wait') bio.phase = 'run';
  if (!player.bioZombie) makePlayerZombie(now);
}

/* ---------- 僵尸追击辅助（botAct / botThink 使用） ---------- */
function targetFeetY(t) {
  if (!t) return 0;
  if (t.kind === 'player') return player.feetY;
  return t.ref ? t.ref.feetY : 0;
}

/* 目标在高台上时，僵尸先走到最近坡道底再沿坡道上台 */
function zombieWaypoint(bot, tx, tz, ty) {
  if (ty > bot.feetY + 0.7) {
    if (bot.feetY > 0.8) return { x: tx, z: tz, onRamp: false };
    const routes = curMap().rampRoutes || [];
    if (!routes.length) return { x: tx, z: tz, onRamp: false };
    let best = null, bestScore = Infinity;
    for (const r of routes) {
      const dTop = Math.hypot(r.x - tx, r.z1 - tz);
      const dBot = Math.hypot(r.x - bot.x, r.z0 - bot.z);
      const score = dTop * 1.2 + dBot * 0.5;
      if (score < bestScore) { bestScore = score; best = r; }
    }
    const halfLen = Math.abs(best.z1 - best.z0) / 2 + 0.4;
    const midZ = (best.z0 + best.z1) / 2;
    const onRamp = Math.abs(bot.x - best.x) < 2.1 && Math.abs(bot.z - midZ) <= halfLen;
    if (onRamp || Math.hypot(best.x - bot.x, best.z0 - bot.z) < 1.8) return { x: best.x, z: best.z1, onRamp: true };
    return { x: best.x, z: best.z0, onRamp: false };
  }
  return { x: tx, z: tz, onRamp: false };
}

function animateBio(dt, now) {
  if (G.mode !== 'bio') return;
  for (const a of bio.auras) {
    if (!a.bot.bioZombie || !a.bot.alive) { a.sp.visible = false; continue; }
    a.sp.visible = true;
    a.mat.opacity = 0.36 + Math.sin(G.animTime * 5 + a.bot.phase) * 0.16;
    a.sp.scale.setScalar(0.8 + Math.sin(G.animTime * 3.5 + a.bot.phase) * 0.09);
  }
  if (now < bio.flash) DOM.bioBar.classList.add('infected');
}

function drawBioMinimap(ctx) {
  if (G.mode !== 'bio') return;
  for (const bot of bots) {
    if (!bot.alive || !bot.bioZombie) continue;
    const x = MM.cx + bot.x * MM.s, y = MM.cy + bot.z * MM.s;
    ctx.beginPath(); ctx.arc(x, y, 5.2, 0, 7);
    ctx.lineWidth = 1.3; ctx.strokeStyle = '#9df58a'; ctx.stroke();
  }
}
