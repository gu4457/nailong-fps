/* ============================================================
   游戏主逻辑：玩家 / 武器 / 奶龙 AI / 界面 / 比赛流程
   ============================================================ */
const DOM = {
  hud: $('hud'), start: $('start-screen'), pause: $('pause-screen'), end: $('end-screen'),
  scoreBlue: $('score-blue'), scoreRed: $('score-red'), timer: $('timer'),
  hpCard: $('health-card'), hpFill: $('hp-fill'), hpNum: $('hp-num'), invulnTag: $('invuln-tag'),
  weaponName: $('weapon-name'), ammoMag: $('ammo-mag'), ammoMax: $('ammo-max'),
  slot0: $('slot-0'), slot1: $('slot-1'), slot2: $('slot-2'), slot3: $('slot-3'), scope: $('scope'),
  reloadBar: $('reload-bar'), reloadFill: $('reload-fill'), reloadText: $('reload-text'),
  crosshair: $('crosshair'), hitmarker: $('hitmarker'), reloadIndicator: $('reload-indicator'), reloadRing: document.querySelector('.ri-ring'), ammoHint: $('ammo-hint'),
  vignette: $('vignette'), damageDir: $('damage-dir'),
  banner: $('banner'), bannerTitle: $('banner-title'), bannerSub: $('banner-sub'),
  respawn: $('respawn-overlay'), rsKiller: $('rs-killer'), rsCount: $('rs-count'),
  killfeed: $('killfeed'), dmgLayer: $('dmg-layer'), toast: $('toast'),
  minimap: $('minimap'),
  endTitle: $('end-title'), endSub: $('end-sub'), endScoreBlue: $('end-score-blue'), endScoreRed: $('end-score-red'),
  statKills: $('stat-kills'), statDeaths: $('stat-deaths'), statHeadshots: $('stat-headshots'), statAccuracy: $('stat-accuracy'),
  sensStart: $('sens-start'), sensStartVal: $('sens-start-val'), sensPause: $('sens-pause'), sensPauseVal: $('sens-pause-val'),
  btnStart: $('btn-start'), btnResume: $('btn-resume'), btnRestartPause: $('btn-restart-pause'), btnMenuPause: $('btn-menu-pause'),
  btnAgain: $('btn-again'), btnMenuEnd: $('btn-menu-end'),
  shieldNum: $('shield-num'), shieldBar: $('shield-bar'), shieldFill: $('shield-fill'),
  buffVignette: $('buff-vignette'), buffBerserk: $('buff-berserk'), buffRainbow: $('buff-rainbow'), buffSpicy: $('buff-spicy'),
  skillRoll: $('skill-roll'), skillBubble: $('skill-bubble'), cdRoll: $('cd-roll'), cdBubble: $('cd-bubble'),
  speechLayer: $('speech-layer'), versionTag: $('version-tag'),
  objectiveBar: $('objective-bar'), objFill: $('obj-fill'), objStatus: $('obj-status'), goalText: $('goal-text'),
  bioBar: $('bio-bar'), bioTimer: $('bio-timer'), bioHumanFill: $('bio-human-fill'), bioZombieFill: $('bio-zombie-fill'), bioStatus: $('bio-status'),
};
const canvasEl = $('game-canvas');
const UP = new T.Vector3(0, 1, 0);
const V_FWD = new T.Vector3(), V_RIGHT = new T.Vector3(), V_UP2 = new T.Vector3(), V_TMP = new T.Vector3(), V_TMP2 = new T.Vector3();

const G = {
  state: 'menu',
  clock: 0, animTime: 0, timeLeft: CFG.matchTime,
  scores: { blue: 0, red: 0 },
  keys: {}, mouse: { firing: false, aiming: false, semiUsed: false },
  pointerLocked: false, pending: null,
  sensitivity: 1.0,
  difficulty: 'normal',
  streak: { count: 0, last: -99 },
  justStarted: false,
  debugFreeze: false,
  mode: 'tdm',
  fun: { speechCount: 0, pickups: 0, rolls: 0, bubbles: 0, airdrops: 0, stars: 0, barrels: 0, crates: 0, grenades: 0 },
};

const player = {
  x: 0, z: 34, feetY: 0, vy: 0, grounded: true, radius: CFG.playerRadius, height: CFG.playerHeight,
  yaw: 0, pitch: 0, vx: 0, vz: 0, hp: 100, maxHp: 100, alive: true,
  invulnUntil: 0, respawnAt: 0, lastDamageTime: -99, deathT: 0, killerName: '',
  recoilPitch: 0, recoilYaw: 0, camShake: 0, bobPhase: 0, bobAmt: 0, speedCur: 0, sprinting: false, aiming: false, adsT: 0, fovCur: CFG.baseFov,
  weaponIdx: 0, mags: WEAPONS.map(w => w.magSize),
  reloading: false, reloadStart: 0, reloadEnd: 0, reloadWeapon: 0,
  switching: false, switchStart: 0, switchTarget: 0, switchSwapped: false, nextFireAt: 0,
  weaponKick: 0, flashT: 0, swayX: 0, swayY: 0, hurtFlash: 0, dirFlash: 0, hurtAngle: 0, landDip: 0,
  knifeSwingStart: -99, knifeSwingHit: true, knifeSwingDir: 1,
  stepPhase: 0, aimOnEnemy: false, aliveTime: 0,
  shield: 0, maxShield: 60, shieldFlash: 0, berserkUntil: 0, rainbowUntil: 0, spicyUntil: 0,
  rolling: false, rollStart: 0, rollUntil: 0, rollCdUntil: 0, rollDirX: 0, rollDirZ: 0, rollSide: -1,
  bubbleCdUntil: 0, bioZombie: false,
  stats: { kills: 0, deaths: 0, headshots: 0, shots: 0, hits: 0, damage: 0 },
};

let bots = [];
let toastTimer = 0;
let hmTimer = 0;

/* ============================================================
   界面辅助
   ============================================================ */
function toast(msg) {
  DOM.toast.textContent = msg;
  DOM.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => DOM.toast.classList.remove('show'), 2300);
}
function showBanner(title, sub, cls, dur) {
  DOM.bannerTitle.textContent = title;
  DOM.bannerSub.textContent = sub || '';
  DOM.banner.className = cls || '';
  DOM.banner.style.setProperty('--dur', (dur || 1.8) + 's');
  void DOM.banner.offsetWidth;
  DOM.banner.classList.add('show');
}
function hitmarker(type) {
  DOM.hitmarker.className = '';
  void DOM.hitmarker.offsetWidth;
  DOM.hitmarker.className = (type === 'kill' ? 'kill ' : (type === 'head' ? 'head ' : '')) + 'show';
  clearTimeout(hmTimer);
  hmTimer = setTimeout(() => { DOM.hitmarker.className = ''; }, 340);
}
function clearCombatUI() {
  DOM.killfeed.innerHTML = '';
  DOM.respawn.classList.add('hidden');
  DOM.hitmarker.className = '';
  DOM.vignette.style.opacity = '0';
  DOM.damageDir.style.opacity = '0';
  DOM.banner.classList.remove('show');
  for (const d of dmgPool) { clearTimeout(d.t); d.busy = false; d.el.classList.remove('show'); }
}

function addKillFeed(killerName, killerTeam, victimName, victimTeam, byPlayer, weaponName, verb) {
  const el = document.createElement('div');
  el.className = 'kf-item' + (byPlayer ? ' me' : '');
  const mk = (txt, cls) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = txt; return s; };
  el.appendChild(mk(killerName, killerName === '你' ? 'kf-you' : (killerTeam === 'blue' ? 'kf-blue' : 'kf-red')));
  if (weaponName) el.appendChild(mk(weaponName, 'kf-weapon'));
  el.appendChild(mk(verb || '淘汰了'));
  el.appendChild(mk(victimName, victimName === '你' ? 'kf-you' : (victimTeam === 'blue' ? 'kf-blue' : 'kf-red')));
  DOM.killfeed.prepend(el);
  while (DOM.killfeed.children.length > 5) DOM.killfeed.lastElementChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 4200);
}

/* 伤害数字池 */
const dmgPool = [];
for (let i = 0; i < 20; i++) {
  const el = document.createElement('div');
  el.className = 'dmg-num';
  DOM.dmgLayer.appendChild(el);
  dmgPool.push({ el, busy: false, t: 0 });
}
function spawnDamageNumber(worldPos, amount, isHead, killed) {
  camera.updateMatrixWorld();
  V_TMP.copy(worldPos).project(camera);
  if (V_TMP.z > 1 || V_TMP.z < -1) return;
  const x = (V_TMP.x * 0.5 + 0.5) * window.innerWidth + rand(-12, 12);
  const y = (-V_TMP.y * 0.5 + 0.5) * window.innerHeight + rand(-8, 8);
  const item = dmgPool.find(d => !d.busy) || dmgPool[0];
  item.busy = true;
  item.el.className = 'dmg-num';
  item.el.style.left = x + 'px'; item.el.style.top = y + 'px';
  item.el.textContent = killed ? (isHead ? '爆头淘汰!' : '淘汰!') : (isHead ? Math.round(amount) + ' 爆头' : String(Math.round(amount)));
  void item.el.offsetWidth;
  item.el.classList.add('show');
  if (isHead) item.el.classList.add('head');
  if (killed) item.el.classList.add('kill');
  clearTimeout(item.t);
  item.t = setTimeout(() => { item.el.classList.remove('show'); item.busy = false; }, 840);
}

/* ============================================================
   小地图
   ============================================================ */
const MM = { w: 168, h: 246, cx: 84, cy: 123, s: 2.8, stat: null };
function mmX(x) { return MM.cx + x * MM.s; }
function mmY(z) { return MM.cy + z * MM.s; }
function initMinimap() {
  const m = curMap();
  MM.s = Math.min((MM.w - 14) / (m.halfX * 2), (MM.h - 14) / (m.halfZ * 2));
  MM.cx = MM.w / 2; MM.cy = MM.h / 2;
  const c = document.createElement('canvas');
  c.width = MM.w * 2; c.height = MM.h * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  // 甲板 / 地面
  rr(g, mmX(-m.halfX), mmY(-m.halfZ), m.halfX * 2 * MM.s, m.halfZ * 2 * MM.s, 6);
  g.fillStyle = m.minimapGround || '#e8b96f'; g.fill();
  g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
  // 出生区
  for (const team of ['blue', 'red']) {
    const sp = team === 'blue' ? m.blueSpawns[0] : m.redSpawns[0];
    g.beginPath(); g.arc(mmX(sp[0]), mmY(sp[1]), 5.2 * MM.s, 0, 7);
    g.fillStyle = team === 'blue' ? 'rgba(47,140,255,0.3)' : 'rgba(255,77,95,0.3)'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = team === 'blue' ? 'rgba(47,140,255,0.9)' : 'rgba(255,77,95,0.9)'; g.stroke();
  }
  // 高台与坡道
  for (const p of MAPDATA.platforms) {
    g.fillStyle = m.platformColor || '#2f86d8'; g.strokeStyle = INK; g.lineWidth = 1.2;
    g.fillRect(mmX(p.minX), mmY(p.minZ), (p.maxX - p.minX) * MM.s, (p.maxZ - p.minZ) * MM.s);
    g.strokeRect(mmX(p.minX), mmY(p.minZ), (p.maxX - p.minX) * MM.s, (p.maxZ - p.minZ) * MM.s);
  }
  for (const r of MAPDATA.ramps) {
    g.fillStyle = '#ffd23f';
    g.fillRect(mmX(r.x - r.w / 2), mmY(r.minZ), r.w * MM.s, (r.maxZ - r.minZ) * MM.s);
  }
  // 集装箱
  for (const c2 of MAPDATA.containers) {
    g.fillStyle = c2.color; g.strokeStyle = 'rgba(28,35,64,0.9)'; g.lineWidth = 1.2;
    g.fillRect(mmX(c2.x - c2.sx / 2), mmY(c2.z - c2.sz / 2), c2.sx * MM.s, c2.sz * MM.s);
    g.strokeRect(mmX(c2.x - c2.sx / 2), mmY(c2.z - c2.sz / 2), c2.sx * MM.s, c2.sz * MM.s);
  }
  // 地图自定义静态结构（中央船舱 / 冰堡等）
  if (m.drawStatics) m.drawStatics(g);
  // 木箱与油桶改为动态绘制（被破坏后小地图同步消失）
  MM.stat = c;
  const sub = document.querySelector('.mm-head .mm-sub');
  if (sub) sub.textContent = m.shortName;
}

function drawMinimap() {
  const ctx = DOM.minimap.getContext('2d');
  ctx.save();
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, MM.w, MM.h);
  if (MM.stat) ctx.drawImage(MM.stat, 0, 0, MM.w, MM.h);
  // 视野扇形 + 玩家
  ctx.save();
  ctx.translate(mmX(player.x), mmY(player.z));
  ctx.rotate(-player.yaw);
  const coneR = 15 * MM.s;
  const grd = ctx.createRadialGradient(0, 0, 2, 0, 0, coneR);
  grd.addColorStop(0, 'rgba(255,255,255,0.28)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, coneR, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52); ctx.closePath(); ctx.fill();
  // 玩家箭头
  ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(4.8, 4.8); ctx.lineTo(0, 2.2); ctx.lineTo(-4.8, 4.8); ctx.closePath();
  ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
  // 奶龙点位（生化模式：僵尸绿色、人类蓝色）
  for (const bot of bots) {
    if (!bot.alive) continue;
    const x = mmX(bot.x), y = mmY(bot.z);
    const isZ = G.mode === 'bio' ? bot.bioZombie : bot.team === 'red';
    ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7);
    ctx.fillStyle = G.mode === 'bio' ? (bot.bioZombie ? '#9df58a' : '#35b7ff') : (bot.team === 'red' ? '#ff4757' : '#35b7ff');
    ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#fff'; ctx.stroke();
    if (isZ && bot.flashT > 0) {
      ctx.beginPath(); ctx.arc(x, y, 5.6, 0, 7);
      ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,220,100,0.9)'; ctx.stroke();
    }
  }
  drawFunMinimap(ctx);
  drawBalanceMinimap(ctx);
  drawDestructMinimap(ctx);
  drawObjectiveMinimap(ctx);
  drawBioMinimap(ctx);
  ctx.restore();
}

/* ============================================================
   输入
   ============================================================ */
function resetInputState() {
  G.keys = {};
  G.mouse.firing = false; G.mouse.aiming = false; G.mouse.semiUsed = false;
  player.sprinting = false;
}

function requestLock(pending) {
  if (G.pending) return;
  G.pending = pending;
  try {
    const p = canvasEl.requestPointerLock();
    if (p && typeof p.catch === 'function') {
      p.catch(() => { if (G.pending === pending) { G.pending = null; toast('鼠标锁定失败，请稍等片刻后再点击'); } });
    }
  } catch (e) {
    G.pending = null;
    toast('鼠标锁定失败，请稍等片刻后再点击');
  }
}

function bindInput() {
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvasEl;
    G.pointerLocked = locked;
    if (locked) {
      const p = G.pending; G.pending = null;
      if (p === 'start' || p === 'restart') { initMatch(); enterPlaying(); }
      else if (p === 'resume') { enterPlaying(); }
    } else if (G.state === 'playing') {
      enterPause();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    G.pending = null;
    toast('鼠标锁定失败，请稍等片刻后再点击按钮');
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) {
      Audio.unlock();
      const m = Audio.toggleMute();
      toast(m ? '已静音（按 M 恢复）' : '声音已开启');
    }
    if (G.state === 'playing' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    G.keys[e.code] = true;
    if (e.repeat) return;
    if (G.state === 'playing') {
      const now = G.clock;
      if (e.code === 'KeyR') tryReload(now);
      else if (e.code === 'Digit1') switchWeapon(0, now);
      else if (e.code === 'Digit2') switchWeapon(1, now);
      else if (e.code === 'Digit3') switchWeapon(2, now);
      else if (e.code === 'Digit4') switchWeapon(3, now);
      else if (e.code === 'KeyQ') switchWeapon((player.weaponIdx + 1) % WEAPONS.length, now);
      else if (e.code === 'Space') tryJump();
      else if (e.code === 'KeyF') tryRoll(now);
      else if (e.code === 'KeyG') {
        if (G.mode === 'bio' && player.bioZombie) tryBioPouncePlayer(now);
        else tryBubbleBlast(now);
      }
      else if (e.code === 'Escape' && !G.pointerLocked) enterPause();
    }
  });
  window.addEventListener('keyup', (e) => { G.keys[e.code] = false; });

  document.addEventListener('mousedown', (e) => {
    if (G.state !== 'playing' || !player.alive) return;
    if (e.button === 0) { G.mouse.firing = true; G.mouse.semiUsed = false; }
    else if (e.button === 2) { G.mouse.aiming = true; }
  });
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) { G.mouse.firing = false; G.mouse.semiUsed = false; }
    else if (e.button === 2) { G.mouse.aiming = false; }
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (G.state !== 'playing' || !G.pointerLocked || !player.alive) return;
    const sens = 0.0021 * G.sensitivity * (player.adsT > 0.5 ? 0.62 : 1);
    player.yaw -= e.movementX * sens;
    player.pitch = clamp(player.pitch - e.movementY * sens, -1.45, 1.45);
    player.swayX = clamp(player.swayX + e.movementX * 0.00055, -0.07, 0.07);
    player.swayY = clamp(player.swayY + e.movementY * 0.00055, -0.06, 0.06);
  });
  document.addEventListener('wheel', (e) => {
    if (G.state === 'playing' && player.alive) switchWeapon((player.weaponIdx + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length, G.clock);
  }, { passive: true });

  window.addEventListener('blur', () => { if (G.state === 'playing') resetInputState(); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.state === 'playing') {
      enterPause();
      if (document.pointerLockElement === canvasEl) { try { document.exitPointerLock(); } catch (err) { /* ignore */ } }
    }
  });
}

/* ============================================================
   物理与移动
   ============================================================ */
function updateEntityPhysics(e, mx, mz, dt) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(mz)) / 0.18));
  const sx = mx / steps, sz = mz / steps;
  for (let i = 0; i < steps; i++) {
    const nx = clamp(e.x + sx, -CFG.deckHalfX, CFG.deckHalfX);
    if (!blockedAt(nx, e.z, e.feetY, e.radius, e.height)) e.x = nx;
    const nz = clamp(e.z + sz, -CFG.deckHalfZ, CFG.deckHalfZ);
    if (!blockedAt(e.x, nz, e.feetY, e.radius, e.height)) e.z = nz;
  }
  const sup = sampleSupport(e.x, e.z);
  e.landed = false;
  if (e.grounded) {
    if (sup >= e.feetY - 0.45) { e.feetY = sup; e.vy = 0; }
    else { e.grounded = false; e.vy = 0; }
  }
  if (!e.grounded) {
    e.vy -= CFG.gravity * dt;
    e.feetY += e.vy * dt;
    if (e.feetY <= sup && e.vy <= 0) { e.feetY = sup; e.vy = 0; e.grounded = true; e.landed = true; }
  }
}

function tryJump() {
  const p = player;
  if (!p.alive || !p.grounded || p.switching) return;
  p.grounded = false;
  p.vy = CFG.jumpSpeed;
  Audio.jump();
}

/* ============================================================
   武器逻辑
   ============================================================ */
function updateWeaponHUD() {
  const w = WEAPONS[player.weaponIdx];
  DOM.weaponName.textContent = w.name;
  [DOM.slot0, DOM.slot1, DOM.slot2, DOM.slot3].forEach((el, i) => el && el.classList.toggle('active', player.weaponIdx === i));
}
function startReload(now) {
  const p = player;
  if (!p.alive || p.reloading || p.switching) return;
  const idx = p.weaponIdx, w = WEAPONS[idx];
  if (w.melee || p.mags[idx] >= w.magSize) return;
  p.reloading = true; p.reloadStart = now; p.reloadEnd = now + w.reloadTime; p.reloadWeapon = idx;
  Audio.reloadStart();
}
function tryReload(now) { startReload(now); }
function switchWeapon(idx, now) {
  const p = player;
  if (!p.alive || p.switching || idx === p.weaponIdx || idx < 0 || idx >= WEAPONS.length) return;
  p.reloading = false;
  p.switching = true; p.switchStart = now; p.switchTarget = idx; p.switchSwapped = false;
  p.adsT = 0; p.aiming = false;
  // 清除上一把武器（尤其匕首）留下的射击状态，避免切回后无法开火或准星异常
  p.nextFireAt = now + 0.12; G.mouse.semiUsed = false;
  p.weaponKick = 0; p.flashT = 0; p.knifeSwingStart = -99; p.knifeSwingHit = true;
  Audio.click();
}
function updateWeaponState(now) {
  const p = player;
  if (p.switching) {
    const t = (now - p.switchStart) / 0.34;
    if (t >= 0.5 && !p.switchSwapped) {
      p.switchSwapped = true;
      p.weaponIdx = p.switchTarget;
      p.flashT = 0;
      updateWeaponHUD();
    }
    if (t >= 1) p.switching = false;
  }
  if (p.reloading && now >= p.reloadEnd) {
    p.reloading = false;
    p.mags[p.reloadWeapon] = WEAPONS[p.reloadWeapon].magSize;
    Audio.reloadEnd();
  }
}

/* 该 bot 对玩家是否敌对：生化模式按阵营（人类/僵尸），其他模式按红蓝队 */
function botHostileToPlayer(bot) {
  if (!bot || !bot.alive) return false;
  if (G.mode === 'bio') return player.bioZombie ? !bot.bioZombie : bot.bioZombie;
  return bot.team === 'red';
}

function tracePlayerShot(ox, oy, oz, dx, dy, dz, maxDist) {
  let hitT = raycastWorld(ox, oy, oz, dx, dy, dz, maxDist);
  const worldT = hitT;
  let hitBot = null, hitHead = false;
  for (const bot of bots) {
    if (!botHostileToPlayer(bot)) continue;
    const bx = bot.x - ox, bz = bot.z - oz;
    const along = bx * dx + bz * dz;
    if (along < -1.2 || along > hitT + 1.2) continue;
    const th = raySphere(ox, oy, oz, dx, dy, dz, bot.x, bot.feetY + 1.42, bot.z, 0.4);
    const tb = raySphere(ox, oy, oz, dx, dy, dz, bot.x, bot.feetY + 0.82, bot.z, 0.52);
    let t = -1, head = false;
    if (th >= 0 && (tb < 0 || th <= tb + 0.02)) { t = th; head = true; }
    else if (tb >= 0) { t = tb; head = false; }
    if (t >= 0 && t < hitT) { hitT = t; hitBot = bot; hitHead = head; }
  }
  if (hitBot) {
    return { bot: hitBot, head: hitHead, t: hitT, point: new T.Vector3(ox + dx * hitT, oy + dy * hitT, oz + dz * hitT), worldHit: false };
  }
  if (worldT < maxDist - 0.001) {
    const point = new T.Vector3(ox + dx * worldT, oy + dy * worldT, oz + dz * worldT);
    const pr = raycastProps(ox, oy, oz, dx, dy, dz, worldT + 0.02);
    if (pr.prop && pr.t <= worldT + 0.02) {
      return { bot: null, prop: pr.prop, head: false, t: worldT, point, worldHit: false };
    }
    return { bot: null, t: worldT, point, worldHit: true };
  }
  return { bot: null, t: maxDist, point: new T.Vector3(ox + dx * maxDist, oy + dy * maxDist, oz + dz * maxDist), worldHit: false };
}

const KNIFE_SWING_TIME = 0.36;   // 一次挥砍动画总时长
const KNIFE_HIT_AT = 0.16;       // 刀刃挥到正前方、判定伤害的时刻

function tryKnife(now) {
  const p = player;
  if (p.rolling || now < p.nextFireAt) return;
  p.nextFireAt = now + WEAPONS[3].interval;
  p.stats.shots++;
  // 只启动挥砍动作，伤害延后到刀刃挥到位时结算
  p.knifeSwingStart = now;
  p.knifeSwingHit = false;
  p.knifeSwingDir = -p.knifeSwingDir;
  Audio.knife();
}

function applyKnifeDamage(now) {
  const p = player;
  camera.getWorldDirection(V_FWD);
  const dirX = V_FWD.x, dirZ = V_FWD.z;
  const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  Effects.burst(new T.Vector3(p.x + fx * 1.15, p.feetY + 1.15, p.z + fz * 1.15),
    ['#fff1c9', '#8ff7ff', '#ff8fc0'], 7, 2.6, 1.2, 0.25, 0.85);
  for (const bot of bots) {
    if (!botHostileToPlayer(bot)) continue;
    const dx = bot.x - p.x, dz = bot.z - p.z, d = Math.hypot(dx, dz);
    if (d > 2.9 || d < 1e-3) continue;
    if ((dx / d) * dirX + (dz / d) * dirZ < 0.4) continue;
    if (Math.abs(bot.feetY - p.feetY) > 1.4) continue;
    const target = new T.Vector3(bot.x, bot.feetY + 0.95, bot.z);
    const lx = target.x - ox, ly = target.y - oy, lz = target.z - oz;
    const l = Math.hypot(lx, ly, lz) || 1;
    if (raycastWorld(ox, oy, oz, lx / l, ly / l, lz / l, l) < l - 0.4) continue;
    const dmg = Math.round(WEAPONS[3].damage * (now < p.berserkUntil ? 1.2 : 1));
    damageBot(bot, dmg, 'player', false, target, new T.Vector3(dirX, 0, dirZ), '奶龙匕首');
  }
}

function updateKnifeSwing(now) {
  const p = player;
  if (p.weaponIdx !== 3 || p.knifeSwingHit || p.knifeSwingStart < 0) return;
  if (now - p.knifeSwingStart < KNIFE_HIT_AT) return;
  p.knifeSwingHit = true;
  if (p.alive && G.state === 'playing') applyKnifeDamage(now);
}

function tryShoot(now) {
  const p = player;
  const idx = p.weaponIdx, w = WEAPONS[idx];
  if (p.rolling) return;
  if (w.melee) { tryKnife(now); return; }
  if (p.mags[idx] <= 0) {
    Audio.empty();
    if (!p.reloading && !p.switching) startReload(now);
    return;
  }
  const berserk = now < p.berserkUntil, rainbow = now < p.rainbowUntil, spicy = now < p.spicyUntil;
  let interval = w.interval;
  if (spicy) interval *= 0.78;
  if (berserk) interval *= 0.72;
  p.mags[idx]--;
  p.nextFireAt = now + Math.max(0.042, interval);
  p.stats.shots++;

  camera.getWorldDirection(V_FWD);
  V_RIGHT.crossVectors(V_FWD, UP).normalize();
  V_UP2.crossVectors(V_RIGHT, V_FWD).normalize();
  const fx = V_FWD.x, fy = V_FWD.y, fz = V_FWD.z;
  const rx = V_RIGHT.x, ry = V_RIGHT.y, rz = V_RIGHT.z;
  const ux = V_UP2.x, uy = V_UP2.y, uz = V_UP2.z;
  const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;

  const spreadBase = (lerp(w.spreadHip, w.spreadAds, p.adsT)
    + (p.grounded ? 0 : 0.02)
    + clamp(p.speedCur / CFG.walkSpeed, 0, 1.3) * w.spreadMove * (1 - p.adsT * 0.4)) * (berserk ? 0.7 : 1);

  // 后坐力
  p.recoilPitch += w.recoilPitch * (p.adsT > 0.5 ? 0.8 : 1) * rand(0.85, 1.15);
  p.recoilYaw += rand(-1, 1) * w.recoilYaw;
  p.weaponKick = Math.min(1.6, p.weaponKick + (w.id === 'shotgun' ? 1.35 : 0.62));
  p.flashT = 0.055;
  p.camShake = Math.min(1, p.camShake + (w.id === 'shotgun' ? 0.55 : 0.1));
  Audio.shoot(w.id);

  // 枪口世界位置（视觉）
  const mx = ox + fx * 0.72 + rx * 0.22 - ux * 0.17;
  const my = oy + fy * 0.72 + ry * 0.22 - uy * 0.17;
  const mz = oz + fz * 0.72 + rz * 0.22 - uz * 0.17;
  const muzzle = new T.Vector3(mx, my, mz);

  const hits = new Map();
  let propHit = false;
  for (let i = 0; i < w.pellets; i++) {
    const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * spreadBase;
    const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
    let dx = fx + rx * ca + ux * sa, dy = fy + ry * ca + uy * sa, dz = fz + rz * ca + uz * sa;
    const il = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
    dx *= il; dy *= il; dz *= il;
    const res = tracePlayerShot(ox, oy, oz, dx, dy, dz, w.range);
    let col = w.tracerColor;
    if (rainbow) col = choice(RAINBOW_COLORS);
    else if (w.pellets > 1) col = choice(['#ffd23f', '#ff6fa5', '#8ff7ff', '#7df0b0', '#c59bff']);
    Effects.tracer(muzzle, res.point, col, rainbow ? w.tracerRadius * 1.55 : w.tracerRadius, rainbow ? 0.09 : 0.065);
    if (res.bot) {
      let dmg = w.damage * (res.head ? w.headMul : 1) * (rainbow ? 1.42 : 1) * (berserk ? 1.2 : 1);
      if (res.t > w.falloffStart) {
        const k = clamp(1 - (res.t - w.falloffStart) / (w.falloffEnd - w.falloffStart) * (1 - w.minDmg), w.minDmg, 1);
        dmg *= k;
      }
      const rec = hits.get(res.bot);
      if (rec) { rec.dmg += dmg; rec.head = rec.head || res.head; }
      else hits.set(res.bot, { dmg, head: res.head, point: res.point.clone() });
    } else if (res.prop) {
      if (!propHit) { hitmarker('normal'); propHit = true; }
      damageProp(res.prop, w.damage * (rainbow ? 1.42 : 1) * (berserk ? 1.2 : 1), 'player', now, res.point);
    } else if (res.worldHit) {
      if (w.pellets === 1 || i < 4) Effects.worldImpact(res.point, '#fff3c4');
    }
  }
  let anyHit = false;
  for (const [bot, rec] of hits) {
    if (!bot.alive) continue;
    anyHit = true;
    damageBot(bot, rec.dmg, 'player', rec.head, rec.point, V_FWD, w.name);
  }
  if (anyHit || propHit) p.stats.hits++;
}

function checkAimOnEnemy() {
  camera.getWorldDirection(V_FWD);
  const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;
  const dx = V_FWD.x, dy = V_FWD.y, dz = V_FWD.z;
  const worldT = raycastWorld(ox, oy, oz, dx, dy, dz, 95);
  for (const bot of bots) {
    if (!botHostileToPlayer(bot)) continue;
    const bx = bot.x - ox, bz = bot.z - oz;
    const along = bx * dx + bz * dz;
    if (along < -1 || along > worldT + 1) continue;
    const th = raySphere(ox, oy, oz, dx, dy, dz, bot.x, bot.feetY + 1.42, bot.z, 0.43);
    const tb = raySphere(ox, oy, oz, dx, dy, dz, bot.x, bot.feetY + 0.82, bot.z, 0.55);
    const t = (th >= 0 && (tb < 0 || th <= tb + 0.02)) ? th : tb;
    if (t >= 0 && t < worldT) return true;
  }
  return false;
}

/* ============================================================
   伤害 / 淘汰
   ============================================================ */
function damageBot(bot, amount, attacker, isHead, hitPoint, dir, weaponName) {
  if (!bot.alive) return false;
  const now = G.clock;
  if (now < bot.invulnUntil) return false;
  if (G.mode === 'bio' && bio.phase === 'wait') return false; // 等待随机变异期间全员无敌
  amount = Math.round(amount);
  if (amount <= 0) return false;
  bot.flinch = 1;
  const byPlayer = attacker === 'player';
  if (bot.shield > 0) {
    const absorbed = Math.min(bot.shield, amount);
    bot.shield -= absorbed;
    amount -= absorbed;
    if (hitPoint) Effects.hitSpark(hitPoint, false, 'blue');
    Audio.shieldHit();
  }
  if (amount <= 0) return false;
  bot.hp -= amount;
  if (byPlayer) player.stats.damage += amount;
  if (bot.hp <= 0) {
    bot.hp = 0;
    killBot(bot, attacker, isHead, hitPoint, dir, weaponName);
    return true;
  }
  Effects.hitSpark(hitPoint, isHead, 'red');
  if (byPlayer) {
    spawnDamageNumber(hitPoint, amount, isHead, false);
    hitmarker(isHead ? 'head' : 'normal');
    Audio.hit(isHead);
    bot.nextThinkAt = Math.min(bot.nextThinkAt, now);
    if (Math.random() < 0.2) botSay(bot, choice(CHAT_LINES.hurt), now, 1.25);
  }
  return false;
}

function killBot(bot, attacker, isHead, hitPoint, dir, weaponName) {
  const now = G.clock;
  const byPlayer = attacker === 'player';
  // 生化感染：人类被击倒 → 立即变异成僵尸（保留在原地）
  if (G.mode === 'bio' && !bot.bioZombie) {
    const killerName = byPlayer ? '你' : ((attacker && attacker.name) || '生化奶龙');
    if (hitPoint) Effects.hitSpark(hitPoint, isHead, 'red');
    convertBotToZombie(bot, now, { killerName });
    return;
  }
  if (!byPlayer && attacker && Math.random() < 0.75) botSay(attacker, choice(CHAT_LINES.kill), now);
  bot.alive = false; bot.hp = 0; bot.deathT = 0; bot.deathAnim = true;
  bot.respawnAt = now + CFG.botRespawn;
  bot.path = null; bot.target = null; bot.burstLeft = 0; bot.moveAmt = 0; bot.flashT = 0; bot.shootingT = 0;
  bot.hpBar.visible = false;
  let killerTeam = byPlayer ? 'blue' : ((attacker && attacker.team) || 'blue');
  let victimTeam = bot.team;
  if (G.mode === 'bio') {
    const killerZombie = byPlayer ? !!player.bioZombie : !!(attacker && attacker.bioZombie);
    killerTeam = killerZombie ? 'red' : 'blue';
    victimTeam = bot.bioZombie ? 'red' : 'blue';
  }
  const killerName = byPlayer ? '你' : ((attacker && attacker.name) || '蓝队');
  if (hitPoint) Effects.hitSpark(hitPoint, isHead, 'red');
  if (G.mode !== 'milk' && G.mode !== 'bio') { if (killerTeam === 'blue') G.scores.blue++; else G.scores.red++; }
  const feedWeapon = byPlayer ? (weaponName && Math.random() < 0.45 ? weaponName : choice(KILL_FEED_WEAPONS)) : '水枪';
  addKillFeed(killerName, killerTeam, bot.name, victimTeam, byPlayer, feedWeapon);
  // 击杀掉落小星星：回复少量生命并补弹
  spawnStarDrop(bot.x, bot.z, bot.feetY, now);
  G.fun.stars++;
  if (byPlayer) {
    player.stats.kills++;
    if (isHead) player.stats.headshots++;
    spawnDamageNumber(hitPoint || new T.Vector3(bot.x, bot.feetY + 1.5, bot.z), 0, isHead, true);
    hitmarker('kill');
    Audio.kill();
    if (now - G.streak.last < 3.4) G.streak.count++; else G.streak.count = 1;
    G.streak.last = now;
    onPlayerStreak(now, G.streak.count);
  }
  onBioKillBot(bot, attacker, now);
  if (G.mode !== 'milk' && G.mode !== 'bio' && (G.scores.blue >= CFG.winScore || G.scores.red >= CFG.winScore)) endMatch('score');
}

function applyPlayerDamage(amount, attacker, hitPoint) {
  const p = player;
  if (!p.alive) return;
  const now = G.clock;
  if (now < p.invulnUntil) return;
  if (p.shield > 0) {
    const absorbed = Math.min(p.shield, amount);
    p.shield -= absorbed; amount -= absorbed;
    p.shieldFlash = 1;
    Audio.shieldHit();
    if (hitPoint) Effects.hitSpark(hitPoint, false, 'blue');
    if (p.shield <= 0) toast('泡泡护盾碎啦！');
  }
  if (amount <= 0) { p.lastDamageTime = now; return; }
  p.hp -= amount;
  p.lastDamageTime = now;
  p.hurtFlash = Math.min(1, p.hurtFlash + 0.42 + amount * 0.03);
  p.camShake = Math.min(1, p.camShake + 0.45);
  const ax = attacker ? attacker.x : p.x, az = attacker ? attacker.z : p.z - 5;
  const yawTo = yawFromDir(ax - p.x, az - p.z);
  p.hurtAngle = p.yaw - yawTo;
  p.dirFlash = 1;
  Audio.hurt();
  if (p.hp <= 0) { p.hp = 0; killPlayer(attacker); }
}

function killPlayer(killer) {
  const p = player;
  if (!p.alive) return;
  const now = G.clock;
  const wasZombie = !!p.bioZombie;
  const killerZombie = !!(killer && killer.bioZombie);
  p.alive = false; p.hp = 0; p.deathT = 0; p.respawnAt = now + CFG.playerRespawn;
  p.reloading = false; p.switching = false; p.adsT = 0; p.aiming = false;
  p.vx = 0; p.vz = 0; p.vy = 0; p.sprinting = false;
  p.killerName = killer ? killer.name : (G.mode === 'bio' ? '生化奶龙' : '红队奶龙');
  p.stats.deaths++;
  resetFunPlayer(p);
  G.streak.count = 0; G.streak.last = -99;
  if (G.mode !== 'milk' && G.mode !== 'bio') G.scores.red++;
  onBioKillPlayer(killer, now);
  if (!(G.mode === 'bio' && !wasZombie && killerZombie)) {
    if (G.mode === 'bio' && wasZombie) addKillFeed(p.killerName, 'blue', '你', 'red', false, '水枪');
    else addKillFeed(p.killerName, 'red', '你', 'blue', false, '水枪');
  }
  DOM.rsKiller.textContent = wasZombie && G.mode === 'bio' ? '被 ' + p.killerName + ' 击倒 · 重生为生化奶龙' : '被 ' + p.killerName + ' 击倒';
  DOM.respawn.classList.remove('hidden');
  if (G.mode !== 'milk' && G.mode !== 'bio' && G.scores.red >= CFG.winScore) endMatch('score');
}

function respawnPlayer(now) {
  const p = player;
  const isBioZ = G.mode === 'bio' && p.bioZombie;
  const sp = isBioZ ? choice(CFG.redSpawns) : CFG.blueSpawns[0];
  p.x = sp[0]; p.z = sp[1]; p.feetY = 0; p.vy = 0; p.grounded = true; p.vx = 0; p.vz = 0;
  p.yaw = isBioZ ? Math.PI : 0; p.pitch = 0;
  if (isBioZ) { p.maxHp = CFG.bioZombiePlayerHp; p.hp = p.maxHp; }
  else { p.maxHp = 100; p.hp = p.maxHp; }
  p.shield = 0;
  p.alive = true; p.invulnUntil = now + 1.6;
  p.recoilPitch = 0; p.recoilYaw = 0; p.hurtFlash = 0; p.dirFlash = 0; p.weaponKick = 0; p.flashT = 0; p.camShake = 0;
  p.knifeSwingStart = -99; p.knifeSwingHit = true;
  p.reloading = false; p.switching = false; p.adsT = 0; p.fovCur = CFG.baseFov;
  for (let i = 0; i < WEAPONS.length; i++) p.mags[i] = WEAPONS[i].magSize;
  p.nextFireAt = now + 0.25;
  resetFunPlayer(p);
  DOM.respawn.classList.add('hidden');
  Audio.spawn();
}

/* ============================================================
   玩家更新
   ============================================================ */
function updatePlayer(dt, now) {
  const p = player;
  p.swayX = damp(p.swayX, 0, 9, dt); p.swayY = damp(p.swayY, 0, 9, dt);
  p.recoilPitch = damp(p.recoilPitch, 0, 7.5, dt); p.recoilYaw = damp(p.recoilYaw, 0, 7.5, dt);
  p.camShake = damp(p.camShake, 0, 8, dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 1.9);
  p.dirFlash = Math.max(0, p.dirFlash - dt * 1.15);
  p.weaponKick = Math.max(0, p.weaponKick - dt * 11);
  p.flashT = Math.max(0, p.flashT - dt);
  p.landDip = damp(p.landDip, 0, 9, dt);
  if (!p.alive) {
    p.deathT += dt;
    p.bobAmt = 0;
    if (now >= p.respawnAt) respawnPlayer(now);
    return;
  }
  p.aliveTime += dt;
  p.shieldFlash = Math.max(0, p.shieldFlash - dt * 2.2);
  // 生命恢复（僵尸形态回血更快）
  if (now - p.lastDamageTime > 5 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + (G.mode === 'bio' && p.bioZombie ? 26 : 9) * dt);
  }

  // 移动
  const k = G.keys;
  const spicy = now < p.spicyUntil;
  let ix = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
  let iz = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
  const movingInput = (ix !== 0 || iz !== 0);
  if (movingInput) { const l = Math.hypot(ix, iz); ix /= l; iz /= l; }
  const wantAim = G.mouse.aiming && !p.reloading && !p.switching && !p.rolling;
  p.aiming = wantAim;
  p.adsT = damp(p.adsT, wantAim ? 1 : 0, 12, dt);
  p.sprinting = !p.rolling && !!(k.ShiftLeft || k.ShiftRight) && iz > 0.3 && !wantAim && !p.reloading && p.grounded;
  let speed = wantAim ? CFG.aimSpeed : (p.sprinting ? CFG.sprintSpeed : CFG.walkSpeed);
  if (spicy) speed *= 1.32;
  if (G.mode === 'bio' && p.bioZombie) speed *= 1.2;
  if (p.reloading) speed = Math.min(speed, CFG.walkSpeed * 0.9);
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  if (p.rolling) {
    // 奶龙翻滚：短时高速位移，忽略常规加速度
    const rollT = clamp((now - p.rollStart) / ROLL_TIME, 0, 1);
    const rollK = 1 - rollT * rollT;
    p.vx = p.rollDirX * ROLL_SPEED * rollK;
    p.vz = p.rollDirZ * ROLL_SPEED * rollK;
    if (now >= p.rollUntil) { p.rolling = false; p.vx *= 0.45; p.vz *= 0.45; }
    if (rollT < 0.5 && Math.random() < dt * 26) {
      Effects.burst(new T.Vector3(p.x, p.feetY + 0.16, p.z), ['#fff8e6', '#ffe9b8'], 1, 1.1, 0.7, 0.26, 0.5);
    }
  } else {
    const tvx = (fx * iz + rx * ix) * speed;
    const tvz = (fz * iz + rz * ix) * speed;
    p.vx = damp(p.vx, tvx, movingInput ? 13 : 16, dt);
    p.vz = damp(p.vz, tvz, movingInput ? 13 : 16, dt);
  }
  if (Math.abs(p.vx) < 0.01) p.vx = 0;
  if (Math.abs(p.vz) < 0.01) p.vz = 0;
  updateEntityPhysics(p, p.vx * dt, p.vz * dt, dt);
  if (p.landed) { p.landDip = 1; Audio.land(); }

  const hSpeed = Math.hypot(p.vx, p.vz);
  p.speedCur = hSpeed;
  const bobTarget = p.grounded ? clamp(hSpeed / CFG.walkSpeed, 0, 1.2) : 0;
  p.bobAmt = damp(p.bobAmt, bobTarget, 10, dt);
  if (p.grounded && hSpeed > 0.5) {
    p.bobPhase += dt * (6.0 + hSpeed * 1.15);
    p.stepPhase += dt * hSpeed;
    if (p.stepPhase > 2.15) { p.stepPhase = 0; Audio.step(); }
  }
  updateWeaponState(now);
  updateKnifeSwing(now);
  const w = WEAPONS[p.weaponIdx];
  const fovTarget = lerp(CFG.baseFov + (p.sprinting ? 3.5 : 0), w.adsFov, p.adsT);
  p.fovCur = damp(p.fovCur, fovTarget, 10, dt);
}

function updatePlayerFiring(now) {
  const p = player;
  if (!G.mouse.firing || p.switching || p.reloading || now < p.nextFireAt) return;
  if (G.mode === 'bio' && p.bioZombie) { tryBioMelee(now); return; }
  const w = WEAPONS[p.weaponIdx];
  if (w.auto) tryShoot(now);
  else if (!G.mouse.semiUsed) { G.mouse.semiUsed = true; tryShoot(now); }
}

function updateCamera(dt, now) {
  const p = player;
  if (p.alive) {
    const bobY = Math.sin(p.bobPhase * 2) * 0.036 * p.bobAmt * (1 - p.adsT * 0.6);
    const bobX = Math.cos(p.bobPhase) * 0.026 * p.bobAmt * (1 - p.adsT * 0.6);
    const shX = p.camShake > 0.001 ? rand(-1, 1) * p.camShake * 0.028 : 0;
    const shY = p.camShake > 0.001 ? rand(-1, 1) * p.camShake * 0.028 : 0;
    const eye = CFG.eyeHeight - p.landDip * 0.07 - p.adsT * 0.02 - (p.rolling ? 0.16 : 0);
    camera.position.set(p.x + bobX, p.feetY + eye + bobY + shY, p.z);
    const rollTilt = p.rolling ? Math.sin(clamp((now - p.rollStart) / ROLL_TIME, 0, 1) * Math.PI) * 0.34 * p.rollSide : 0;
    camera.rotation.set(clamp(p.pitch + p.recoilPitch + shX, -1.5, 1.5), p.yaw + p.recoilYaw + shY * 0.5, Math.sin(p.bobPhase) * 0.006 * p.bobAmt + rollTilt);
    camera.fov = p.fovCur;
  } else {
    const t = Math.min(1, p.deathT / 0.7);
    const e = easeOutCubic(t);
    camera.position.set(p.x, p.feetY + lerp(CFG.eyeHeight, 0.42, e), p.z);
    camera.rotation.set(clamp(lerp(p.pitch, -0.12, e), -1.5, 1.5), p.yaw, lerp(0, 0.42, e));
    camera.fov = CFG.baseFov;
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/* ============================================================
   第一人称武器动画
   ============================================================ */
function updateViewmodel(dt, now) {
  const p = player, idx = p.weaponIdx, w = WEAPONS[idx];
  // 狙击枪开镜时隐藏第一人称枪模型：否则镜片中央会被枪上的瞄准镜筒模型挡住
  const scopedIn = !!w.scope && p.adsT > 0.5 && p.alive && G.state === 'playing';
  if (DOM.scope) DOM.scope.classList.toggle('hidden', !(G.state === 'playing' && p.alive && !!w.scope && p.adsT > 0.5));
  // 玩家感染成僵尸时显示金刚狼爪视图（VIEWMODELS[4]）
  const infected = G.mode === 'bio' && p.bioZombie;
  const viewIdx = infected ? 4 : idx;
  for (let i = 0; i < VIEWMODELS.length; i++) VIEWMODELS[i].group.visible = (i === viewIdx) && p.alive && !scopedIn;
  const vm = VIEWMODELS[viewIdx];
  if (!vm.group.visible) return;
  const at = infected ? 0 : p.adsT;
  const hip = infected ? [0.3, -0.08, -0.52] : (w.id === 'knife' ? [0.32, -0.3, -0.52] : (w.id === 'sniper' ? [0.26, -0.21, -0.6] : [0.26, -0.22, -0.58]));
  // 机瞄时照门贴近准心；狙击镜开镜会隐藏枪模型，所以镜筒位置不影响镜片视野
  const ads = infected ? [0.28, -0.05, -0.5] : (w.id === 'knife' ? [0.22, -0.28, -0.48] : (w.id === 'sniper' ? [0.0, -0.205, -0.56] : [0.0, -0.142, -0.55]));
  let px = lerp(hip[0], ads[0], at), py = lerp(hip[1], ads[1], at), pz = lerp(hip[2], ads[2], at);
  const bobK = 1 - at * 0.78;
  px += Math.sin(p.bobPhase) * 0.012 * p.bobAmt * bobK;
  py += Math.abs(Math.cos(p.bobPhase)) * 0.014 * p.bobAmt * bobK - 0.006 * p.bobAmt * bobK;
  py += Math.sin(G.animTime * 1.9) * 0.0035 * (1 - at * 0.6);
  px += -p.swayX * 0.9 * (1 - at * 0.5);
  py += p.swayY * 0.7 * (1 - at * 0.5);
  if (p.sprinting) { px += 0.02; py -= 0.028; }
  if (!p.grounded) py -= 0.012;
  pz += p.weaponKick * 0.075 * (1 - at * 0.35);
  let rx = p.swayY * 0.9 + p.weaponKick * 0.1 + 0.02 * (1 - at), ry = -p.swayX * 1.1 + 0.17 * (1 - at), rz = -p.swayX * 0.8 - 0.055 * (1 - at);
  if (p.reloading) {
    const rp = clamp((now - p.reloadStart) / (p.reloadEnd - p.reloadStart), 0, 1);
    const tilt = Math.sin(rp * Math.PI);
    py -= 0.145 * tilt; px -= 0.03 * tilt;
    rx -= 0.62 * tilt; rz += 0.38 * tilt; ry += 0.25 * tilt;
  }
  if (p.switching) {
    const sp = clamp((now - p.switchStart) / 0.34, 0, 1);
    const lower = sp < 0.5 ? sp * 2 : (1 - sp) * 2;
    const e = easeOutCubic(lower);
    py -= 0.42 * e; rx -= 0.7 * e;
  }
  // 匕首挥砍动画：抬起 → 横扫 → 收回，左右手交替
  if (w.id === 'knife' && p.knifeSwingStart >= 0) {
    const kt = clamp((now - p.knifeSwingStart) / KNIFE_SWING_TIME, 0, 1);
    if (kt < 1) {
      const sweep = Math.sin(kt * Math.PI);
      const dir = p.knifeSwingDir || 1;
      px += dir * 0.26 * sweep;
      py += 0.14 * sweep;
      pz -= 0.2 * sweep;
      rx += 0.5 * Math.sin(kt * Math.PI * 2);
      ry += dir * 1.35 * sweep;
      rz -= dir * 0.85 * sweep;
    }
  }
  // 感染玩家挥爪动画
  if (infected && bio.clawAt > 0) {
    const ct = clamp((now - bio.clawAt) / 0.42, 0, 1);
    if (ct < 1) {
      const sweep = Math.sin(ct * Math.PI);
      const dir = bio.clawDir || 1;
      px += dir * 0.3 * sweep;
      py += 0.1 * sweep;
      pz -= 0.22 * sweep;
      ry += dir * 1.5 * sweep;
      rz -= dir * 0.9 * sweep;
    }
  }
  vm.group.position.set(px, py, pz);
  vm.group.rotation.set(rx, ry, rz);
  // 枪口火焰
  const showFlash = p.flashT > 0 && !vm.noFlash;
  vm.flash.visible = showFlash;
  if (showFlash) {
    const k = p.flashT / 0.055;
    const sc = (w.id === 'shotgun' ? 1.35 : (w.id === 'sniper' ? 1.5 : 0.82)) * (0.75 + 0.45 * Math.random()) * (0.6 + 0.4 * k);
    vm.flash.scale.set(sc, sc, 1);
    vm.flash.rotation.z = rand(0, 6.28);
    vm.flashMat.opacity = Math.min(0.95, k * 1.7);
    vm.flashMat.color.set(w.id === 'shotgun' ? '#ffd9a0' : (w.id === 'sniper' ? '#d8b4ff' : '#c8fbff'));
  }
  // 暴走奶龙金色光环
  const bers = now < p.berserkUntil;
  vm.aura.visible = bers;
  if (bers) {
    vm.auraMat.opacity = 0.5 + Math.sin(G.animTime * 10) * 0.14;
    const as = 1.55 + Math.sin(G.animTime * 8) * 0.14;
    vm.aura.scale.set(as, as * 0.9, 1);
  }
  weaponCamera.fov = lerp(CFG.weaponFov, 46, at);
  weaponCamera.updateProjectionMatrix();
}

/* ============================================================
   奶龙 AI
   ============================================================ */
function createBots() {
  bots = BOT_DEFS.map((def, i) => {
    const holder = new T.Group();
    const model = buildNailong(def.team);
    holder.add(model.root);
    // 生化模式专用僵尸奶龙模型（每个 bot 都可被感染，统一预创建）与常规模型共用同一个 root 容器
    const zombieModel = buildZombieNailong();
    zombieModel.root.visible = false;
    holder.add(zombieModel.root);
    scene.add(holder);
    // 血条
    const bar = new T.Group();
    const border = new T.Mesh(new T.PlaneGeometry(1.06, 0.2), new T.MeshBasicMaterial({ color: 0xffffff }));
    bar.add(border);
    const bg = new T.Mesh(new T.PlaneGeometry(1.0, 0.14), new T.MeshBasicMaterial({ color: 0x1c2340 }));
    bg.position.z = 0.002; bar.add(bg);
    const fillGeo = new T.PlaneGeometry(0.92, 0.08); fillGeo.translate(0.46, 0, 0);
    const fillMat = new T.MeshBasicMaterial({ color: def.team === 'red' ? 0xff6b7a : 0x58c8ff });
    const fill = new T.Mesh(fillGeo, fillMat);
    fill.position.set(-0.46, 0, 0.004);
    bar.add(fill);
    bar.visible = false;
    scene.add(bar);
    const spawn = def.team === 'blue' ? CFG.blueSpawns[i + 1] : CFG.redSpawns[i - 3];
    const baseSpeed = rand(3.25, 3.95);
    const bot = {
      id: i, team: def.team, name: def.name,
      x: spawn[0], z: spawn[1], homeX: spawn[0], homeZ: spawn[1],
      feetY: 0, vy: 0, grounded: true, radius: 0.46, height: 1.75,
      yaw: def.team === 'blue' ? 0 : Math.PI, hp: 100, maxHp: 100, alive: true,
      parts: model, root: holder, normalParts: model, zombieParts: zombieModel, hpBar: bar, hpFill: fill,
      phase: rand(0, 6.28), animPhase: rand(0, 6.28), moveAmt: 0, recoil: 0, flinch: 0, shootingT: 0,
      path: null, pathIdx: 0, goalIdx: -1, nextGoalAt: 0,
      target: null, targetSince: 0, targetDist: 99, nextThinkAt: 0,
      nextBurstAt: 0, burstLeft: 0, nextShotAt: 0,
      strafeDir: choice([-1, 1]), nextStrafeAt: 0,
      invulnUntil: 0, respawnAt: 0, deathT: 0, deathAnim: false,
      stuckCount: 0, lastX: spawn[0], lastZ: spawn[1], lastCheckT: 0,
      aggressive: Math.random() < 0.55, baseSpeed, speed: baseSpeed, flashT: 0,
      moving: false,
    };
    resetFunBot(bot, 0);
    holder.position.set(bot.x, 0, bot.z);
    holder.rotation.y = bot.yaw;
    return bot;
  });
}

function resetBotsForMenu() {
  for (const bot of bots) {
    if (bot.reinforcement) { bot.alive = false; bot.root.visible = false; bot.hpBar.visible = false; continue; }
    bot.alive = true; bot.hp = bot.maxHp; bot.deathAnim = false; bot.deathT = 0;
    bot.x = bot.homeX; bot.z = bot.homeZ; bot.feetY = 0; bot.vy = 0; bot.grounded = true;
    bot.yaw = bot.team === 'blue' ? 0 : Math.PI;
    bot.path = null; bot.target = null; bot.moveAmt = 0; bot.recoil = 0; bot.flinch = 0; bot.shootingT = 0; bot.flashT = 0;
    bot.root.visible = true; bot.root.scale.setScalar(1);
    bot.root.position.set(bot.x, 0, bot.z);
    bot.root.rotation.set(0, bot.yaw, 0);
    bot.hpBar.visible = false;
    bot.bioZombie = false; bot.bioDash = null; bot.clawSwingAt = 0; bot.pounceAt = 0;
    if (bot.normalParts) bot.normalParts.root.visible = true;
    if (bot.zombieParts) bot.zombieParts.root.visible = false;
    bot.parts = bot.normalParts;
    if (bot.bioAura) bot.bioAura.sp.visible = false;
    bot.hpFill.material.color.set(bot.team === 'red' ? 0xff6b7a : 0x58c8ff);
  }
}

function resetBotsForMatch(now) {
  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    if (bot.reinforcement) { bot.alive = false; bot.root.visible = false; bot.hpBar.visible = false; continue; }
    bot.alive = true; bot.hp = bot.maxHp; bot.deathAnim = false; bot.deathT = 0;
    bot.x = bot.homeX; bot.z = bot.homeZ; bot.feetY = 0; bot.vy = 0; bot.grounded = true;
    bot.yaw = bot.team === 'blue' ? 0 : Math.PI;
    bot.root.visible = true; bot.root.scale.setScalar(1);
    bot.root.position.set(bot.x, 0, bot.z);
    bot.root.rotation.set(0, bot.yaw, 0);
    bot.hpBar.visible = false;
    bot.path = null; bot.pathIdx = 0; bot.goalIdx = -1; bot.nextGoalAt = 0;
    bot.target = null; bot.targetSince = 0; bot.targetDist = 99; bot.nextThinkAt = 0.25 + i * 0.06;
    bot.nextBurstAt = now + rand(0.5, 1.1); bot.burstLeft = 0; bot.nextShotAt = 0;
    bot.strafeDir = choice([-1, 1]); bot.nextStrafeAt = 0;
    bot.invulnUntil = now + 1.0; bot.respawnAt = 0;
    bot.stuckCount = 0; bot.lastX = bot.x; bot.lastZ = bot.z; bot.lastCheckT = now;
    bot.moveAmt = 0; bot.recoil = 0; bot.flinch = 0; bot.shootingT = 0; bot.flashT = 0;
    bot.aggressive = Math.random() < 0.55;
    bot.baseSpeed = rand(3.25, 3.95);
    bot.speed = bot.baseSpeed;
    bot.bioOrigSpeed = undefined;
    bot.bioZombie = false; bot.bioDash = null; bot.clawSwingAt = 0; bot.pounceAt = 0; bot.bioAttackCount = 0;
    bot.stunUntil = 0; bot.kbVx = 0; bot.kbVz = 0; bot.shield = 0;
  }
  applyBotDifficulty();
}

function applyBotDifficulty() {
  const d = botDiff();
  for (const b of bots) {
    b.diffHp = Math.round(100 * d.hp);
    b.maxHp = G.mode === 'bio' ? (b.bioZombie ? CFG.bioZombieHp : b.diffHp) : b.diffHp;
    b.hp = b.maxHp;
    const base = b.baseSpeed !== undefined ? b.baseSpeed : rand(3.25, 3.95);
    b.speed = base * (G.mode === 'bio' && b.bioZombie ? CFG.bioZombieSpeedMul : 1) * d.speed;
    b.hpFill.scale.x = 1;
  }
}

function pickGoal(bot, now) {
  const start = NAV.nearest(bot.x, bot.z);
  if (start < 0) { bot.path = null; bot.nextGoalAt = now + 1; return; }
  if (G.mode === 'bio') {
    if (bot.bioZombie) {
      // 僵尸：朝最近的人类寻路（目标在高台时先到坡道口）
      let tx = null, tz = null, ty = 0;
      if (bot.target) { tx = bot.target.x; tz = bot.target.z; ty = targetFeetY(bot.target); }
      if (tx === null) {
        let bd = Infinity;
        if (player.alive && !player.bioZombie) { bd = Math.hypot(player.x - bot.x, player.z - bot.z); tx = player.x; tz = player.z; ty = player.feetY; }
        for (const b of bots) {
          if (!b.alive || b.bioZombie || b.reinforcement || b === bot) continue;
          const d = Math.hypot(b.x - bot.x, b.z - bot.z);
          if (d < bd) { bd = d; tx = b.x; tz = b.z; ty = b.feetY; }
        }
      }
      if (tx === null) { bot.path = null; bot.nextGoalAt = now + 0.8; return; }
      const wp = zombieWaypoint(bot, tx, tz, ty);
      const goal = NAV.nearest(wp.x, wp.z);
      const raw = goal >= 0 ? NAV.findPath(start, goal) : null;
      if (raw && raw.length) { bot.path = smoothPath(raw, bot.x, bot.z); bot.pathIdx = 0; bot.goalIdx = goal; }
      else bot.path = null;
      bot.nextGoalAt = now + rand(0.8, 1.4);
      return;
    }
    // 生化人类：向蓝方半场靠拢，并优先远离最近的僵尸
    let dangerX = null, dangerZ = null, dd = Infinity;
    for (const b of bots) {
      if (!b.alive || !b.bioZombie) continue;
      const d = Math.hypot(b.x - bot.x, b.z - bot.z);
      if (d < dd) { dd = d; dangerX = b.x; dangerZ = b.z; }
    }
    if (player.alive && player.bioZombie) {
      const d = Math.hypot(player.x - bot.x, player.z - bot.z);
      if (d < dd) { dd = d; dangerX = player.x; dangerZ = player.z; }
    }
    let goal = -1, bestScore = -Infinity;
    const zone = curMap().bioZone || { zMin: 6, zMax: 31, zMid: 20 };
    for (let t = 0; t < 34; t++) {
      const nd = choice(NAV.nodes);
      if (nd.z < zone.zMin || nd.z > zone.zMax) continue;
      let score = -Math.abs(nd.z - zone.zMid) * 0.04 + Math.random() * 2.2;
      if (dangerX !== null) score += Math.min(14, Math.hypot(nd.x - dangerX, nd.z - dangerZ) * 0.38);
      if (score > bestScore) { bestScore = score; goal = nd.idx; }
    }
    if (goal < 0) goal = choice(NAV.nodes).idx;
    const raw = NAV.findPath(start, goal);
    if (raw && raw.length) { bot.path = smoothPath(raw, bot.x, bot.z); bot.pathIdx = 0; bot.goalIdx = goal; }
    else bot.path = null;
    bot.nextGoalAt = now + rand(2.4, 4.2);
    return;
  }
  if (G.mode === 'milk') {
    // 奶瓶争夺：全员往中央奶瓶圈靠拢，进圈后守住点位
    const distToMilk = Math.hypot(bot.x - MILK.x, bot.z - MILK.z);
    if (distToMilk < MILK.radius * 0.85) {
      bot.path = null; bot.nextGoalAt = now + rand(1.5, 2.6);
      return;
    }
    const goal = NAV.nearest(MILK.x, MILK.z);
    const raw = goal >= 0 ? NAV.findPath(start, goal) : null;
    if (raw && raw.length) { bot.path = smoothPath(raw, bot.x, bot.z); bot.pathIdx = 0; bot.goalIdx = goal; }
    else bot.path = null;
    bot.nextGoalAt = now + rand(2, 3.6);
    return;
  }
  const deep = bot.aggressive && Math.random() < (bot.balanceBoost ? 0.75 : 0.42);
  const zs = (curMap().halfZ || 38) / 38;
  let zMin, zMax;
  if (bot.team === 'red') { zMin = (deep ? 9 : -4) * zs; zMax = (deep ? 25 : 9) * zs; }
  else { zMin = (deep ? -25 : -9) * zs; zMax = (deep ? -9 : 4) * zs; }
  let goal = -1;
  for (let t = 0; t < 36; t++) {
    const nd = choice(NAV.nodes);
    if (nd.z >= zMin && nd.z <= zMax && nd.idx !== start) { goal = nd.idx; break; }
  }
  if (goal < 0) goal = choice(NAV.nodes).idx;
  const raw = NAV.findPath(start, goal);
  if (raw && raw.length) {
    bot.path = smoothPath(raw, bot.x, bot.z);
    bot.pathIdx = 0; bot.goalIdx = goal;
  } else {
    bot.path = null;
  }
  bot.nextGoalAt = now + rand(7, 12);
}

function botThink(bot, now) {
  bot.nextThinkAt = now + rand(0.17, 0.24) * botDiff().think;
  // 找目标
  const eyeX = bot.x, eyeY = bot.feetY + 1.42, eyeZ = bot.z;
  let best = null, bestScore = Infinity, bestDist = 0;
  const consider = (kind, ref, tx, ty, tz) => {
    const dx = tx - eyeX, dy = ty - eyeY, dz = tz - eyeZ;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > 34) return;
    const inv = 1 / d;
    const wt = raycastWorld(eyeX, eyeY, eyeZ, dx * inv, dy * inv, dz * inv, d);
    if (wt < d - 0.25) return;
    let score = d + (kind === 'player' ? 2.5 : 0);
    if (bot.target && ((bot.target.kind === 'player' && kind === 'player') || bot.target.ref === ref)) score -= 3;
    if (score < bestScore) { bestScore = score; best = { kind, ref, x: tx, z: tz }; bestDist = d; }
  };
  if (G.mode === 'bio') {
    // 生化感染：按阵营（人类 / 僵尸）选择目标
    if (bot.bioZombie) {
      if (player.alive && !player.bioZombie) consider('player', player, player.x, player.feetY + 1.1, player.z);
      for (const b of bots) if (b.alive && !b.bioZombie && b !== bot && !b.reinforcement) consider('bot', b, b.x, b.feetY + 1.05, b.z);
    } else {
      for (const b of bots) if (b.alive && b.bioZombie) consider('bot', b, b.x, b.feetY + 1.05, b.z);
      if (player.alive && player.bioZombie) consider('player', player, player.x, player.feetY + 1.1, player.z);
    }
  } else if (bot.team === 'red') {
    if (player.alive) consider('player', player, player.x, player.feetY + 1.1, player.z);
    for (const b of bots) if (b.team === 'blue' && b.alive) consider('bot', b, b.x, b.feetY + 1.05, b.z);
  } else {
    for (const b of bots) if (b.team === 'red' && b.alive) consider('bot', b, b.x, b.feetY + 1.05, b.z);
  }
  if (best) {
    const same = bot.target && ((bot.target.kind === 'player' && best.kind === 'player') || bot.target.ref === best.ref);
    if (!same) bot.targetSince = now;
    bot.target = best; bot.targetDist = bestDist;
  } else {
    bot.target = null;
  }
  // 僵尸：缓存“到追击路径点是否被掩体挡住”，决定直扑还是沿寻路绕行
  if (G.mode === 'bio' && bot.bioZombie) {
    if (bot.target) {
      const wp = zombieWaypoint(bot, bot.target.x, bot.target.z, targetFeetY(bot.target));
      const dx = wp.x - bot.x, dz = wp.z - bot.z, dl = Math.hypot(dx, dz);
      bot.chaseBlocked = dl > 0.35 && raycastWorld(bot.x, bot.feetY + 0.8, bot.z, dx / dl, 0, dz / dl, dl) < dl - 0.45;
    } else bot.chaseBlocked = false;
  }
  // 路径规划
  const inCombat = bot.target && bot.targetDist < 14;
  if (G.mode === 'bio') {
    if (bot.bioZombie) {
      if (!bot.path && now >= (bot.nextGoalAt || 0)) pickGoal(bot, now);
      else if (now >= bot.nextGoalAt && (!inCombat || bot.chaseBlocked)) pickGoal(bot, now);
    } else if (!bot.path || now >= bot.nextGoalAt) {
      pickGoal(bot, now);
    }
  } else if ((!bot.path || now >= bot.nextGoalAt) && (!inCombat || !bot.path)) {
    if (now >= bot.nextGoalAt || !bot.path) pickGoal(bot, now);
  }
}

function botAct(bot, dt, now) {
  const target = bot.target;
  const hasTarget = !!target;
  const dashing = !!bot.bioDash;
  // 僵尸用实时距离判定攻击，避免思考间隔内距离缓存过期导致“贴身却不攻击”
  const dist = (G.mode === 'bio' && bot.bioZombie && target)
    ? Math.hypot(target.x - bot.x, target.z - bot.z)
    : (bot.targetDist || 99);
  const stunned = now < (bot.stunUntil || 0);
  let desiredYaw = bot.yaw;
  let vx = 0, vz = 0;
  bot.moving = false;

  if (hasTarget) {
    desiredYaw = yawFromDir(target.x - bot.x, target.z - bot.z);
    if (!stunned && !dashing && now - bot.targetSince >= 0.38) {
      if (bot.bioZombie) {
        if (!tryBioPounceAI(bot, target, now)) bioZombieMelee(bot, target, now);
      } else {
        if (bot.burstLeft <= 0 && now >= bot.nextBurstAt) {
          bot.burstLeft = 3; bot.nextShotAt = now + 0.04;
          bot.nextBurstAt = now + rand(1.25, 1.95) * botDiff().fire;
        }
        if (bot.burstLeft > 0 && now >= bot.nextShotAt) {
          bot.burstLeft--;
          bot.nextShotAt = now + 0.13 * botDiff().fire;
          botShoot(bot, target, now);
        }
      }
    }
  }

  if (dashing) {
    // 扑击突进中：位移由 updateBioPounces 平滑推进
    bot.moving = true;
  } else if (G.mode === 'bio' && bot.bioZombie) {
    // 僵尸追击：直线可视就直扑，被掩体挡住或卡住就沿寻路绕行
    const sp = bot.speed * (now < (bot.spicyUntil || 0) ? 1.28 : 1);
    let followed = false;
    if (hasTarget) {
      const wp = zombieWaypoint(bot, target.x, target.z, targetFeetY(target));
      const dx = wp.x - bot.x, dz = wp.z - bot.z;
      const d = Math.hypot(dx, dz);
      const followPath = bot.chaseBlocked || (bot.stuckCount > 0 && bot.path && bot.pathIdx < bot.path.length);
      if (followPath && bot.path && bot.pathIdx < bot.path.length) {
        const nd = NAV.nodes[bot.path[bot.pathIdx]];
        const ndx = nd.x - bot.x, ndz = nd.z - bot.z, ndd = Math.hypot(ndx, ndz);
        if (ndd < 0.7) {
          bot.pathIdx++;
          if (bot.pathIdx >= bot.path.length) { bot.path = null; bot.nextGoalAt = 0; }
        } else {
          vx = ndx / ndd * sp; vz = ndz / ndd * sp;
          bot.moving = true; followed = true;
        }
      } else if (followPath && now >= (bot.nextPathAt || 0)) {
        bot.nextPathAt = now + 0.35;
        pickGoal(bot, now);
      }
      if (!followed && d > 0.35) {
        vx = dx / d * sp; vz = dz / d * sp;
        bot.moving = true;
      }
    } else if (bot.path && bot.pathIdx < bot.path.length) {
      const nd = NAV.nodes[bot.path[bot.pathIdx]];
      const dx = nd.x - bot.x, dz = nd.z - bot.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.62) {
        bot.pathIdx++;
        if (bot.pathIdx >= bot.path.length) { bot.path = null; bot.nextGoalAt = now + rand(0.15, 0.8); }
      } else {
        vx = dx / d * sp; vz = dz / d * sp;
        bot.moving = true; desiredYaw = yawFromDir(dx, dz);
      }
    }
  } else if (hasTarget && dist <= 19) {
    // 近距离横向走位
    if (now >= bot.nextStrafeAt) { bot.strafeDir = choice([-1, 1]); bot.nextStrafeAt = now + rand(0.9, 1.9); }
    const rx = Math.cos(bot.yaw), rz = -Math.sin(bot.yaw);
    vx = rx * bot.strafeDir * 1.55; vz = rz * bot.strafeDir * 1.55;
    bot.moving = true;
    // 生化人类：僵尸逼近时边打边后撤
    if (G.mode === 'bio' && !bot.bioZombie) {
      const bx = target.x - bot.x, bz = target.z - bot.z;
      const bd = Math.hypot(bx, bz) || 1;
      if (bd < 6.5) {
        const k = clamp((6.5 - bd) / 3.2, 0, 1);
        vx += -bx / bd * 4.0 * k; vz += -bz / bd * 4.0 * k;
      }
    }
  } else if (bot.path && bot.pathIdx < bot.path.length) {
    const nd = NAV.nodes[bot.path[bot.pathIdx]];
    const dx = nd.x - bot.x, dz = nd.z - bot.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.62) {
      bot.pathIdx++;
      if (bot.pathIdx >= bot.path.length) { bot.path = null; bot.nextGoalAt = now + rand(0.15, 0.8); }
    } else {
      const sp = (hasTarget ? bot.speed * 0.85 : bot.speed) * (now < (bot.spicyUntil || 0) ? 1.28 : 1);
      vx = dx / d * sp; vz = dz / d * sp;
      bot.moving = true;
      if (!hasTarget) desiredYaw = yawFromDir(dx, dz);
    }
  }

  // 彼此避让 + 不挡玩家
  for (const other of bots) {
    if (other === bot || !other.alive) continue;
    const dx = bot.x - other.x, dz = bot.z - other.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.32 && d2 > 1e-4) {
      const d = Math.sqrt(d2);
      const push = (1.15 - d) * 3.4;
      vx += dx / d * push; vz += dz / d * push;
    }
  }
  if (player.alive) {
    const dx = bot.x - player.x, dz = bot.z - player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.44 && d2 > 1e-4) {
      const d = Math.sqrt(d2);
      const push = (1.2 - d) * 4.2;
      vx += dx / d * push; vz += dz / d * push;
    }
  }

  // 泡泡冲击的击退（逐渐衰减）
  if (bot.kbVx || bot.kbVz) {
    vx += bot.kbVx || 0; vz += bot.kbVz || 0;
    bot.kbVx = damp(bot.kbVx || 0, 0, 7, dt);
    bot.kbVz = damp(bot.kbVz || 0, 0, 7, dt);
    if (Math.abs(bot.kbVx) < 0.04) bot.kbVx = 0;
    if (Math.abs(bot.kbVz) < 0.04) bot.kbVz = 0;
  }
  if (stunned) { vx *= 0.25; vz *= 0.25; }

  if (dashing) {
    // 扑击突进期间位移完全交给 updateBioPounces，避免被避让/击退打乱轨迹
    bot.moveAmt = damp(bot.moveAmt, 1, 12, dt);
    bot.yaw = dampAngle(bot.yaw, desiredYaw, 14, dt);
    bot.root.position.set(bot.x, bot.feetY, bot.z);
    bot.root.rotation.y = bot.yaw;
    bot.lastX = bot.x; bot.lastZ = bot.z; bot.lastCheckT = now;
    return;
  }

  const prevX = bot.x, prevZ = bot.z;
  updateEntityPhysics(bot, vx * dt, vz * dt, dt);
  const actualSpeed = Math.hypot(bot.x - prevX, bot.z - prevZ) / Math.max(dt, 1e-4);
  const wantSpeed = Math.hypot(vx, vz);
  bot.moveAmt = damp(bot.moveAmt, (wantSpeed > 0.4 && actualSpeed > 0.25) ? clamp(actualSpeed / 3.5, 0.3, 1) : 0, 10, dt);
  bot.yaw = dampAngle(bot.yaw, desiredYaw, 10, dt);
  bot.root.position.set(bot.x, bot.feetY, bot.z);
  bot.root.rotation.y = bot.yaw;

  // 卡住检测
  if (now >= bot.lastCheckT + 0.8) {
    const movedD = Math.hypot(bot.x - bot.lastX, bot.z - bot.lastZ);
    if (wantSpeed > 0.6 && movedD < 0.24) {
      bot.stuckCount++;
      bot.path = null; bot.nextGoalAt = 0; bot.strafeDir *= -1;
    } else bot.stuckCount = 0;
    bot.lastX = bot.x; bot.lastZ = bot.z; bot.lastCheckT = now;
  }
}

function botShoot(bot, target, now) {
  const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
  const rx0 = Math.cos(bot.yaw), rz0 = -Math.sin(bot.yaw);
  const mx = bot.x + fx * 0.92 + rx0 * 0.3, my = bot.feetY + 1.02, mz = bot.z + fz * 0.92 + rz0 * 0.3;
  const isPlayer = target.kind === 'player';
  const ty = isPlayer ? player.feetY + 1.12 : target.ref.feetY + 0.95;
  let dx = target.x - mx, dy = ty - my, dz = target.z - mz;
  let len = Math.hypot(dx, dy, dz);
  if (len < 0.05) return;
  dx /= len; dy /= len; dz /= len;
  const spread = ((isPlayer ? 0.052 : 0.046) + (bot.moveAmt > 0.3 ? 0.018 : 0)) * botDiff().spread;
  const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * spread;
  // 目标方向的正交基
  const hl = Math.hypot(dx, dz) || 1;
  const rX = -dz / hl, rZ = dx / hl;
  const uX = -rZ * dy, uY = rZ * dx - rX * dz, uZ = rX * dy;
  const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
  let ddx = dx + rX * ca + uX * sa, ddy = dy + uY * sa, ddz = dz + rZ * ca + uZ * sa;
  const il = 1 / Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
  ddx *= il; ddy *= il; ddz *= il;
  const worldT = raycastWorld(mx, my, mz, ddx, ddy, ddz, 70);
  let propDamage = null;
  if (worldT < 55) {
    const pr = raycastProps(mx, my, mz, ddx, ddy, ddz, worldT + 0.02);
    if (pr.prop && pr.t <= worldT + 0.02 && pr.t > 0.4) propDamage = pr.prop;
  }
  let hit = false, hitT = 0, headHit = false;
  if (isPlayer) {
    const t = raySphere(mx, my, mz, ddx, ddy, ddz, player.x, player.feetY + 1.12, player.z, 0.52);
    if (t >= 0 && t < worldT - 0.05) { hit = true; hitT = t; }
  } else {
    const b = target.ref;
    if (b.alive) {
      const th = raySphere(mx, my, mz, ddx, ddy, ddz, b.x, b.feetY + 1.4, b.z, 0.4);
      const tb = raySphere(mx, my, mz, ddx, ddy, ddz, b.x, b.feetY + 0.84, b.z, 0.5);
      let t = -1;
      if (th >= 0 && (tb < 0 || th <= tb + 0.02)) { t = th; headHit = true; }
      else if (tb >= 0) { t = tb; headHit = false; }
      if (t >= 0 && t < worldT - 0.05) { hit = true; hitT = t; }
    }
  }
  const endT = hit ? hitT : Math.min(worldT, 55);
  const start = new T.Vector3(mx, my, mz);
  const end = new T.Vector3(mx + ddx * endT, my + ddy * endT, mz + ddz * endT);
  const botRainbow = now < (bot.rainbowUntil || 0);
  const sideRed = G.mode === 'bio' ? bot.bioZombie : bot.team === 'red';
  Effects.tracer(start, end, botRainbow ? choice(RAINBOW_COLORS) : (sideRed ? '#ff8a5c' : '#6fd8ff'), botRainbow ? 0.035 : 0.021, 0.065);
  Effects.muzzle(start, sideRed ? '#ffb066' : '#9fe8ff', 0.5);
  bot.recoil = 1; bot.shootingT = 0.25; bot.flashT = 0.08;
  const distToPlayer = Math.hypot(player.x - bot.x, player.z - bot.z);
  Audio.enemyShoot(distToPlayer);
  const dmgMul = botDiff().dmg;
  if (hit) {
    if (isPlayer) applyPlayerDamage(rand(6.5, 8.5) * dmgMul, bot, end);
    else {
      const b = target.ref;
      if (b.alive) {
        // 生化模式：人类 bot 对高血量僵尸伤害更高，保证人类有反击能力
        const bioMul = G.mode === 'bio' && b.bioZombie ? 2.2 : 1;
        damageBot(b, rand(9, 12) * dmgMul * bioMul * (botRainbow ? 1.3 : 1), bot, headHit, end, new T.Vector3(ddx, ddy, ddz), '水枪');
      }
    }
  } else if (propDamage) {
    damageProp(propDamage, rand(8, 12) * dmgMul * (botRainbow ? 1.3 : 1), bot, now, end);
  } else if (worldT < 55) {
    Effects.worldImpact(end, sideRed ? '#ffcf9a' : '#bfeaff');
  }
}

function respawnBot(bot, now) {
  const isBioZ = G.mode === 'bio' && bot.bioZombie;
  const list = isBioZ ? CFG.redSpawns : (bot.team === 'blue' ? CFG.blueSpawns : CFG.redSpawns);
  let idx = randInt(0, list.length - 1);
  if (!isBioZ && bot.team === 'blue' && idx === 0 && Math.random() < 0.65) idx = randInt(1, list.length - 1);
  const sp = list[idx];
  bot.x = sp[0]; bot.z = sp[1]; bot.feetY = 0; bot.vy = 0; bot.grounded = true;
  bot.yaw = isBioZ ? Math.PI : (bot.team === 'blue' ? 0 : Math.PI);
  bot.hp = bot.maxHp; bot.alive = true; bot.invulnUntil = now + 1.2;
  bot.deathAnim = false; bot.deathT = 0;
  bot.root.visible = true; bot.root.scale.setScalar(1);
  bot.root.rotation.set(0, bot.yaw, 0);
  bot.root.position.set(bot.x, 0, bot.z);
  bot.hpBar.visible = false;
  bot.path = null; bot.pathIdx = 0; bot.target = null; bot.burstLeft = 0; bot.moveAmt = 0;
  bot.nextThinkAt = now + 0.18; bot.nextGoalAt = 0; bot.nextBurstAt = now + rand(0.4, 0.9);
  bot.recoil = 0; bot.flinch = 0; bot.flashT = 0; bot.shootingT = 0;
  bot.lastX = bot.x; bot.lastZ = bot.z; bot.lastCheckT = now; bot.stuckCount = 0;
  bot.bioDash = null; bot.clawSwingAt = 0; bot.stunUntil = 0; bot.kbVx = 0; bot.kbVz = 0;
  if (isBioZ) {
    bot.pounceAt = now + rand(1.2, 2.2);
    bot.nextShotAt = now + 0.5;
    if (bot.zombieParts) {
      bot.zombieParts.root.visible = true; bot.zombieParts.root.scale.setScalar(1);
      bot.normalParts.root.visible = false; bot.parts = bot.zombieParts;
    }
    if (bot.bioAura) bot.bioAura.sp.visible = true;
    bot.hpFill.material.color.set(0x9df58a);
  }
  resetFunBot(bot, now);
  if (Math.random() < 0.5) botSay(bot, choice(CHAT_LINES.spawn), now);
  Effects.spawnStar(new T.Vector3(bot.x, 1.0, bot.z), isBioZ ? '#9df58a' : (bot.team === 'blue' ? '#8fd4ff' : '#ff9aa5'), 0.4, 1.7, 0.26, 4);
}

function updateBotBar(bot, now) {
  const show = bot.alive && (bot.team === 'red' || bot.bioZombie || bot.hp < bot.maxHp - 0.5);
  bot.hpBar.visible = show;
  if (show) {
    bot.hpBar.position.set(bot.x, bot.feetY + 2.14, bot.z);
    bot.hpBar.quaternion.copy(camera.quaternion);
    bot.hpFill.scale.x = clamp(bot.hp / bot.maxHp, 0.001, 1);
  }
}

function updateBots(dt, now) {
  for (const bot of bots) {
    if (G.state !== 'playing') return;
    if (!bot.alive) {
      if (bot.deathAnim) {
        bot.deathT += dt;
        const t = Math.min(1, bot.deathT / 0.42);
        bot.root.rotation.x = t * 2.0;
        bot.root.rotation.z = Math.sin(t * Math.PI) * 0.45;
        bot.root.position.y = bot.feetY + Math.sin(t * Math.PI) * 0.85;
        bot.root.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.22);
        if (t >= 1) {
          bot.deathAnim = false; bot.root.visible = false;
          const poofCol = G.mode === 'bio' && bot.bioZombie ? '#9df58a' : (bot.team === 'red' ? '#ff6b6b' : '#5fc8ff');
          Effects.deathPoof(new T.Vector3(bot.x, bot.feetY, bot.z), poofCol);
        }
      }
      if (now >= bot.respawnAt && bot.respawnAt > 0) respawnBot(bot, now);
      continue;
    }
    bot.recoil = Math.max(0, bot.recoil - dt * 9);
    bot.flinch = Math.max(0, bot.flinch - dt * 6);
    bot.shootingT = Math.max(0, bot.shootingT - dt);
    bot.flashT = Math.max(0, bot.flashT - dt);
    if (now >= bot.nextThinkAt) botThink(bot, now);
    botAct(bot, dt, now);
    if (now >= (bot.nextChatAt || 1e9)) {
      bot.nextChatAt = now + rand(7, 14);
      if (bot.target || Math.random() < 0.5) {
        const chatSide = G.mode === 'bio' ? (bot.bioZombie ? 'red' : 'blue') : bot.team;
        botSay(bot, choice(CHAT_LINES[chatSide === 'red' ? 'red' : 'blue']), now, 2.3);
      }
    }
    animateNailong(bot, dt, G.animTime);
    updateBotBar(bot, now);
  }
}

/* ============================================================
   HUD 更新
   ============================================================ */
function updateHUD(dt, now) {
  const p = player;
  DOM.scoreBlue.textContent = G.scores.blue;
  DOM.scoreRed.textContent = G.scores.red;
  // 顶部倒计时：生化模式与生化倒计时保持一致（等待阶段固定显示 02:00）
  const tLeft = Math.max(0, Math.ceil(G.mode === 'bio' ? bio.timeLeft : G.timeLeft));
  const mm = Math.floor(tLeft / 60), ss = tLeft % 60;
  DOM.timer.textContent = String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  DOM.timer.classList.toggle('low', tLeft <= 30);

  // 生命（僵尸玩家血量上限更高，按比例显示）
  const hp = Math.max(0, Math.ceil(p.hp));
  const hpRatio = clamp(p.hp / Math.max(1, p.maxHp), 0, 1);
  DOM.hpNum.textContent = hp;
  DOM.hpFill.style.width = (hpRatio * 100) + '%';
  DOM.hpCard.classList.toggle('mid', hpRatio <= 0.6 && hpRatio > 0.3);
  DOM.hpCard.classList.toggle('low', hpRatio <= 0.3);
  DOM.invulnTag.classList.toggle('hidden', !(p.alive && now < p.invulnUntil));

  // 武器（生化感染后为金刚狼爪）
  const idx = p.weaponIdx, w = WEAPONS[idx], mag = p.mags[idx];
  const clawMode = G.mode === 'bio' && p.bioZombie;
  DOM.ammoMag.textContent = (clawMode || w.melee) ? '∞' : mag;
  DOM.ammoMax.textContent = (clawMode || w.melee) ? '' : '/ ' + w.magSize;
  DOM.ammoMag.classList.toggle('low', !clawMode && !w.melee && mag <= Math.max(3, Math.floor(w.magSize * 0.2)));
  [DOM.slot0, DOM.slot1, DOM.slot2, DOM.slot3].forEach((el, i) => el && el.classList.toggle('active', idx === i));
  DOM.weaponName.textContent = clawMode ? '金刚狼爪' : w.name;
  if (p.reloading) {
    const rp = clamp((now - p.reloadStart) / (p.reloadEnd - p.reloadStart), 0, 1);
    DOM.reloadBar.classList.add('on'); DOM.reloadText.classList.add('on');
    DOM.reloadFill.style.width = Math.round(rp * 100) + '%';
    DOM.reloadIndicator.classList.add('on');
    DOM.reloadRing.style.setProperty('--p', Math.round(rp * 100) + '%');
  } else {
    DOM.reloadBar.classList.remove('on'); DOM.reloadText.classList.remove('on');
    DOM.reloadIndicator.classList.remove('on');
  }
  DOM.ammoHint.classList.toggle('on', p.alive && !clawMode && !w.melee && mag <= 0 && !p.reloading && !p.switching);

  // 准星
  DOM.crosshair.style.opacity = p.alive ? '1' : '0';
  DOM.crosshair.classList.toggle('ads', p.adsT > 0.72);
  DOM.crosshair.classList.toggle('reloading', p.reloading || p.switching);
  DOM.crosshair.classList.toggle('shotgun', w.id === 'shotgun');
  DOM.crosshair.classList.toggle('enemy', p.aimOnEnemy && !p.reloading && !p.switching && p.alive);
  DOM.crosshair.classList.toggle('gold', p.alive && now < p.berserkUntil);
  let gap;
  if (w.id === 'shotgun') gap = 15 + (p.speedCur > 1.5 ? 4 : 0);
  else gap = 6 + p.weaponKick * 5 + (p.speedCur > 1.5 ? 3 : 0) + (p.grounded ? 0 : 4);
  DOM.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');

  // 受击效果
  let vig = clamp(p.hurtFlash, 0, 1) * 0.82;
  if (p.alive && p.hp <= 32) vig = Math.max(vig, 0.22 + 0.1 * Math.sin(G.animTime * 7));
  if (!p.alive) vig = Math.max(vig, 0.34);
  DOM.vignette.style.opacity = vig.toFixed(2);
  DOM.damageDir.style.opacity = (p.dirFlash > 0.02 ? Math.min(1, p.dirFlash * 1.7) : 0).toFixed(2);
  DOM.damageDir.style.transform = 'rotate(' + p.hurtAngle.toFixed(3) + 'rad)';

  // 阵亡等待
  if (!p.alive) DOM.rsCount.textContent = Math.max(0, Math.ceil(p.respawnAt - now));
  else DOM.respawn.classList.add('hidden');

  updateFunHUD(now);
  drawMinimap();
}

/* ============================================================
   比赛流程
   ============================================================ */
function resetPlayerForMatch(now) {
  const p = player;
  const sp = CFG.blueSpawns[0];
  p.x = sp[0]; p.z = sp[1]; p.feetY = 0; p.vy = 0; p.grounded = true; p.vx = 0; p.vz = 0;
  p.yaw = 0; p.pitch = 0; p.maxHp = 100; p.hp = p.maxHp; p.alive = true; p.bioZombie = false; p.shield = 0;
  p.invulnUntil = now + 1.2; p.respawnAt = 0; p.lastDamageTime = -99; p.deathT = 0; p.killerName = '';
  p.recoilPitch = 0; p.recoilYaw = 0; p.camShake = 0; p.bobPhase = 0; p.bobAmt = 0; p.speedCur = 0;
  p.sprinting = false; p.aiming = false; p.adsT = 0; p.fovCur = CFG.baseFov;
  p.weaponIdx = 0; for (let i = 0; i < WEAPONS.length; i++) p.mags[i] = WEAPONS[i].magSize;
  p.reloading = false; p.switching = false; p.switchSwapped = false; p.nextFireAt = 0;
  p.weaponKick = 0; p.flashT = 0; p.swayX = 0; p.swayY = 0; p.hurtFlash = 0; p.dirFlash = 0; p.hurtAngle = 0; p.landDip = 0;
  p.knifeSwingStart = -99; p.knifeSwingHit = true; p.knifeSwingDir = 1;
  p.stepPhase = 0; p.aimOnEnemy = false; p.aliveTime = 0;
  p.stats = { kills: 0, deaths: 0, headshots: 0, shots: 0, hits: 0, damage: 0 };
}

function initMatch() {
  G.clock = 0; G.timeLeft = CFG.matchTime;
  G.scores.blue = 0; G.scores.red = 0;
  G.streak.count = 0; G.streak.last = -99;
  G.justStarted = true;
  resetPlayerForMatch(0);
  resetBotsForMatch(0);
  resetFunForMatch(0);
  resetDestructibles();
  resetBalance(0);
  setGameMode(G.mode, 0);
  applyBotDifficulty();
  G.fun = { speechCount: 0, pickups: 0, rolls: 0, bubbles: 0, airdrops: 0, stars: 0, barrels: 0, crates: 0, grenades: 0 };
  Effects.reset();
  clearCombatUI();
  updateWeaponHUD();
  // 立即应用一次相机与 HUD，避免第一帧闪烁
  updateCamera(0, 0);
  updateViewmodel(0, 0);
  updateHUD(0, 0);
}

function enterPlaying() {
  G.state = 'playing';
  resetInputState();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  DOM.start.classList.add('hidden');
  DOM.pause.classList.add('hidden');
  DOM.end.classList.add('hidden');
  DOM.hud.classList.remove('hidden');
  Audio.setMusic('on');
  if (G.justStarted) {
    G.justStarted = false;
    Audio.matchStart();
    showBanner(
      G.mode === 'milk' ? '奶瓶争夺战！' : (G.mode === 'bio' ? '生化感染！' : '战斗开始！'),
      G.mode === 'milk' ? '冲进中央奶瓶圈，占领 3 次获胜' : (G.mode === 'bio' ? '8 名玩家开局，3 秒后随机一人变异成生化奶龙！' : '先达到 25 次淘汰的队伍获胜'),
      'yellow', 2.1);
  }
  // 重新渲染一帧
  G.lastResume = performance.now();
}

function enterPause() {
  if (G.state !== 'playing') return;
  G.state = 'paused';
  resetInputState();
  DOM.pause.classList.remove('hidden');
  Audio.setMusic('low');
  if (document.pointerLockElement === canvasEl) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
}

function endMatch(reason) {
  if (G.state === 'ended') return;
  G.state = 'ended';
  G.pending = null;
  resetInputState();
  hideAllSpeech();
  DOM.respawn.classList.add('hidden');
  DOM.pause.classList.add('hidden');
  const b = G.scores.blue, r = G.scores.red;
  const bioZombiesWin = bio.infections >= CFG.bioInfectTarget;
  const bioHumanWin = !bioZombiesWin;
  const win = G.mode === 'bio' ? (player.bioZombie ? bioZombiesWin : bioHumanWin) : b > r;
  const draw = G.mode !== 'bio' && b === r;
  DOM.endTitle.textContent = draw ? '平局！' : (win ? '胜利！' : '惜败…');
  DOM.endTitle.className = draw ? 'draw' : (win ? '' : 'lose');
  const shortName = curMap().shortName || '运输船';
  DOM.endSub.textContent = G.mode === 'bio'
    ? (player.bioZombie
      ? (win ? '全员变异成功，生化奶龙占领了' + shortName + '！' : '人类守住了阵地，下次再感染他们！')
      : (win ? '你活到了最后，人类奶龙守住了' + shortName + '！' : '人类全灭，生化奶龙占领了' + shortName + '！'))
    : (G.mode === 'milk'
      ? (draw ? '奶瓶打成平手，再来一局！' : (win ? '蓝队成功守住了奶瓶！' : '红队抢走了奶瓶，下次赢回来！'))
      : (draw ? '势均力敌，再来一局分个高下！' : (win ? '蓝队奶龙们大获全胜！' : '红队奶龙略胜一筹，下次赢回来！')));
  DOM.endScoreBlue.textContent = b;
  DOM.endScoreRed.textContent = r;
  const st = player.stats;
  DOM.statKills.textContent = st.kills;
  DOM.statDeaths.textContent = st.deaths;
  DOM.statHeadshots.textContent = st.headshots;
  DOM.statAccuracy.textContent = (st.shots > 0 ? Math.round(st.hits / st.shots * 100) : 0) + '%';
  DOM.end.classList.remove('hidden');
  Audio.setMusic('low');
  if (draw) Audio.matchStart(); else if (win) Audio.victory(); else Audio.defeat();
  if (document.pointerLockElement === canvasEl) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
}

function returnToMenu() {
  G.state = 'menu';
  G.pending = null;
  resetInputState();
  DOM.pause.classList.add('hidden');
  DOM.end.classList.add('hidden');
  DOM.hud.classList.add('hidden');
  DOM.start.classList.remove('hidden');
  clearCombatUI();
  Effects.reset();
  resetFunForMenu();
  hideDestructiblesForMenu();
  hideObjectiveForMenu();
  hideBioForMenu();
  resetBotsForMenu();
  Audio.setMusic('low');
  if (document.pointerLockElement === canvasEl) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
}

/* ============================================================
   菜单与结算状态更新
   ============================================================ */
function updateMenu(dt) {
  const t = G.animTime;
  const a = 0.72 + Math.sin(t * 0.055) * 0.46;
  const mc = curMap().menuCam || { rx: 31, rz: 37, y: 13.5, lookY: 2.2, lookZ: -2.5 };
  camera.position.set(Math.sin(a) * mc.rx, mc.y + Math.sin(t * 0.21) * 1.3, Math.cos(a) * mc.rz);
  camera.lookAt(0, mc.lookY, mc.lookZ);
  camera.fov = 55;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  for (const bot of bots) {
    bot.moveAmt = 0; bot.recoil = 0; bot.flinch = 0; bot.shootingT = 0;
    animateNailong(bot, dt, G.animTime);
  }
  updateAmbient(G.animTime, dt);
}

function updateEnded(dt) {
  updateAmbient(G.animTime, dt);
  for (const bot of bots) {
    if (bot.alive) {
      bot.moveAmt = damp(bot.moveAmt, 0, 6, dt);
      bot.recoil = Math.max(0, bot.recoil - dt * 9);
      animateNailong(bot, dt, G.animTime);
      updateBotBar(bot, G.clock);
    }
  }
  Effects.update(dt);
}

/* ============================================================
   主循环与渲染
   ============================================================ */
function updatePlaying(dt) {
  if (G.mode === 'bio') {
    // 生化模式由 updateBio 管理倒计时（等待变异 3 秒不扣时），顶部计时同步
    G.timeLeft = bio.timeLeft;
  } else {
    if (G.timeLeft <= 0) { G.timeLeft = 0; endMatch('time'); return; }
    G.timeLeft -= dt;
  }
  const now = G.clock;
  updatePlayer(dt, now);
  updateCamera(dt, now);
  if (G.state === 'playing' && player.alive) {
    updatePlayerFiring(now);
    player.aimOnEnemy = checkAimOnEnemy();
  } else {
    player.aimOnEnemy = false;
  }
  if (G.state === 'playing') { updateBots(dt, now); updatePickups(dt, now); updateGrenades(dt, now); updateSpeech(now); updateDestructibles(dt, now); updateObjective(dt, now); updateBio(dt, now); updateBalance(dt, now); }
  else hideAllSpeech();
  if (G.state !== 'playing') {
    Effects.update(dt);
    updateAmbient(G.animTime, dt);
    updateHUD(dt, now);
    return;
  }
  updateViewmodel(dt, now);
  Effects.update(dt);
  updateAmbient(G.animTime, dt);
  updateHUD(dt, now);
}

function render() {
  renderer.clear();
  renderer.render(scene, camera);
  if (G.state === 'playing') {
    renderer.clearDepth();
    renderer.render(weaponScene, weaponCamera);
  }
}

let lastFrameT = 0;
let perfAcc = 0, perfFrames = 0, perfLowered = false;
function frame(ms) {
  requestAnimationFrame(frame);
  const t = ms / 1000;
  const rawDt = t - lastFrameT;
  let dt = rawDt;
  lastFrameT = t;
  if (!(dt > 0)) dt = 0.001;
  if (dt > 0.05) dt = 0.05;
  // 帧率偏低时自动降低渲染分辨率与阴影精度（保证弱显卡也能流畅游玩）
  if (G.state === 'playing' && !G.debugFreeze && !perfLowered && rawDt > 0.02 && rawDt < 0.2) {
    perfAcc += rawDt; perfFrames++;
    if (perfAcc > 2.6) {
      if (perfAcc / perfFrames > 0.027) { perfLowered = true; lowerRenderQuality(); }
      perfAcc = 0; perfFrames = 0;
    }
  }
  if (G.state !== 'paused') G.animTime += dt;
  if (G.state === 'playing') {
    if (!G.debugFreeze) { G.clock += dt; updatePlaying(dt); }
  } else if (G.state === 'menu') {
    updateMenu(dt);
  } else if (G.state === 'ended') {
    updateEnded(dt);
  }
  Audio.update();
  animateObjective(dt, G.clock);
  animateBio(dt, G.clock);
  render();
}

/* ============================================================
   按钮与灵敏度
   ============================================================ */
function botDiff() { return DIFFICULTY[G.difficulty] || DIFFICULTY.normal; }
function setDifficulty(d, save) {
  if (!DIFFICULTY[d]) return;
  G.difficulty = d;
  document.querySelectorAll('[data-diff-group]').forEach(g => {
    g.querySelectorAll('.diff-btn').forEach(b => b.classList.toggle('active', b.dataset.diff === d));
  });
  if (save) { try { localStorage.setItem('nailong_fps_diff', d); } catch (e) { /* ignore */ } }
}
function setSensitivity(v, save) {
  G.sensitivity = clamp(Number(v) || 1, 0.3, 2.5);
  DOM.sensStart.value = G.sensitivity; DOM.sensPause.value = G.sensitivity;
  DOM.sensStartVal.textContent = G.sensitivity.toFixed(2);
  DOM.sensPauseVal.textContent = G.sensitivity.toFixed(2);
  if (save) { try { localStorage.setItem('nailong_fps_sens', String(G.sensitivity)); } catch (e) { /* ignore */ } }
}
function bindUI() {
  try {
    const sv = localStorage.getItem('nailong_fps_sens');
    setSensitivity(sv !== null ? sv : 1.0, false);
    const dv = localStorage.getItem('nailong_fps_diff');
    setDifficulty(DIFFICULTY[dv] ? dv : 'normal', false);
  } catch (e) { setSensitivity(1.0, false); setDifficulty('normal', false); }
  DOM.sensStart.addEventListener('input', (e) => setSensitivity(e.target.value, true));
  DOM.sensPause.addEventListener('input', (e) => setSensitivity(e.target.value, true));
  document.querySelectorAll('[data-diff-group]').forEach(g => {
    g.querySelectorAll('.diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        Audio.unlock(); Audio.click(); setDifficulty(btn.dataset.diff, true);
        if (G.state === 'playing') { applyBotDifficulty(); toast('人机强度已切换为「' + botDiff().name + '」，已立即生效'); }
      });
    });
  });

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Audio.unlock(); Audio.click();
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b === btn));
      setGameMode(btn.dataset.mode, 0);
    });
  });

  document.querySelectorAll('.map-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Audio.unlock(); Audio.click();
      if (G.state !== 'menu') return;
      const key = btn.dataset.map;
      if (key === currentMapKey) return;
      switchMap(key);
      try { localStorage.setItem('nailong_fps_map', key); } catch (e) { /* ignore */ }
    });
  });

  DOM.btnStart.addEventListener('click', () => {
    Audio.unlock(); Audio.click();
    requestLock('start');
  });
  DOM.btnResume.addEventListener('click', () => { Audio.click(); requestLock('resume'); });
  DOM.btnRestartPause.addEventListener('click', () => { Audio.click(); requestLock('restart'); });
  DOM.btnMenuPause.addEventListener('click', () => { Audio.click(); returnToMenu(); });
  DOM.btnAgain.addEventListener('click', () => { Audio.click(); requestLock('restart'); });
  DOM.btnMenuEnd.addEventListener('click', () => { Audio.click(); returnToMenu(); });

  // 防止按钮保留焦点导致空格误触
  document.querySelectorAll('button').forEach(b => b.addEventListener('mouseup', () => { b.blur(); }));
}

/* ============================================================
   地图选择与切换
   ============================================================ */
function assignSpawnsToBots() {
  const bs = CFG.blueSpawns, rs = CFG.redSpawns;
  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    let sp;
    if (bot.reinforcement) sp = rs[Math.min(1 + (bot.id - 100), rs.length - 1)];
    else if (bot.team === 'blue') sp = bs[Math.min(i + 1, bs.length - 1)];
    else sp = rs[Math.min(i - 3, rs.length - 1)];
    if (!sp) sp = bot.team === 'blue' ? bs[0] : rs[0];
    bot.homeX = sp[0]; bot.homeZ = sp[1];
  }
}

function updateMapUI() {
  document.querySelectorAll('.map-btn').forEach(b => b.classList.toggle('active', b.dataset.map === currentMapKey));
  const sub = document.querySelector('.mm-head .mm-sub');
  if (sub) sub.textContent = curMap().shortName;
  const ribbon = document.querySelector('.logo-sub .ribbon');
  if (ribbon) ribbon.textContent = curMap().name + '大作战';
}

/* 仅在主菜单中切换地图：重建场景地图并同步所有依赖地图坐标的系统 */
function switchMap(key) {
  if (!MAPS[key] || G.state !== 'menu') return currentMapKey;
  setMap(key);
  placeMilkForMap();
  resetObjective(0);
  rebuildPickupsForMap();
  clearDestructibles();
  initDestructibles();
  assignSpawnsToBots();
  resetBotsForMenu();
  bio.attackQueue.length = 0;
  if (G.mode === 'bio') resetBio(0);
  hideBioForMenu();
  resetPlayerForMatch(0);
  resetFunForMenu();
  hideDestructiblesForMenu();
  hideObjectiveForMenu();
  initMinimap();
  updateMapUI();
  return currentMapKey;
}

/* ============================================================
   启动
   ============================================================ */
function showFatal(err) {
  console.error(err);
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:999;background:#101a3a;color:#fff;display:flex;align-items:center;justify-content:center;flex-direction:column;font-family:"Microsoft YaHei",sans-serif;padding:30px;text-align:center;line-height:1.8;';
  const h = document.createElement('h2'); h.textContent = '游戏启动失败'; h.style.fontSize = '28px'; h.style.margin = '0 0 8px';
  const p = document.createElement('p'); p.textContent = '请使用支持 WebGL 的现代浏览器（Chrome / Edge / Firefox）打开本文件。';
  const pre = document.createElement('pre'); pre.textContent = String(err && err.message ? err.message : err); pre.style.cssText = 'max-width:80vw;white-space:pre-wrap;color:#ffb3b3;font-size:13px;';
  d.appendChild(h); d.appendChild(p); d.appendChild(pre);
  document.body.appendChild(d);
}

function boot() {
  try {
    initWorld();
    Effects.init();
    initViewmodels();
    createBots();
    bots.push(...createReinforcementBots());
    initFunSystems();
    initDestructibles();
    buildMilkObjective();
    setGameMode('tdm', 0);
    initMinimap();
    try {
      const mk = localStorage.getItem('nailong_fps_map');
      if (mk && MAPS[mk] && mk !== currentMapKey) switchMap(mk);
    } catch (e) { /* ignore */ }
    updateMapUI();
  } catch (err) {
    showFatal(err);
    return;
  }
  bindUI();
  bindInput();
  window.addEventListener('resize', onWindowResize);
  DOM.start.classList.remove('hidden');
  DOM.hud.classList.add('hidden');
  lastFrameT = performance.now() / 1000;
  requestAnimationFrame(frame);
}

/* 调试 / 自动化测试接口（不影响正常游玩） */
window.__game = {
  get state() { return G.state; },
  G, get player() { return player; }, get bots() { return bots; }, WEAPONS, CFG,
  get camera() { return camera; }, get scene() { return scene; }, get renderer() { return renderer; },
  get NAV() { return NAV; }, solids, supports, MAPDATA, Effects,
  sampleSupport(x, z) { return sampleSupport(x, z); },
  get weapons() { return WEAPONS; },
  get viewmodels() { return VIEWMODELS; },
  get fun() { return G.fun; }, get pickups() { return pickups; }, get starDrops() { return starDrops; }, get airdrop() { return airdrop; },
  roll() { tryRoll(G.clock); },
  bubble() { tryBubbleBlast(G.clock); },
  get grenades() { return grenades; },
  grenadeCd() { return Math.max(0, player.bubbleCdUntil - G.clock); },
  give(type) { applyPickupToPlayer(type, G.clock); G.fun.pickups++; },
  streak(n) { onPlayerStreak(G.clock, n); },
  dropAirdrop() { triggerAirdrop(G.clock); G.fun.airdrops++; },
  say(text) {
    let best = null, bd = Infinity;
    for (const b of bots) {
      if (!b.alive || b.team !== 'red') continue;
      const d = Math.hypot(b.x - player.x, b.z - player.z);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) botSay(best, text || '我是奶龙！', G.clock);
    return !!best;
  },
  killBot(idx) { const b = bots[idx]; if (b && b.alive) killBot(b, 'player', false, new T.Vector3(b.x, b.feetY + 1.0, b.z), new T.Vector3(0, 0, -1), '测试泡泡枪'); return !!b && !b.alive; },
  get mode() { return G.mode; },
  setMode(m) { setGameMode(m, G.clock); return G.mode; },
  get map() {
    const m = curMap();
    return {
      key: currentMapKey, name: m.name, shortName: m.shortName,
      halfX: CFG.deckHalfX, halfZ: CFG.deckHalfZ,
      blueSpawns: CFG.blueSpawns, redSpawns: CFG.redSpawns,
      milk: { x: MILK.x, z: MILK.z }, nodes: NAV.nodes.length,
      platforms: MAPDATA.platforms.length, ramps: MAPDATA.ramps.length,
      containers: MAPDATA.containers.length, crates: MAPDATA.crates.length, barrels: MAPDATA.barrels.length,
      pickups: pickups.length, destructibles: destructibles.length,
    };
  },
  get maps() { return Object.keys(MAPS); },
  setMap(key) { return switchMap(key); },
  setDifficulty(d) { setDifficulty(d, true); if (G.state === 'playing') applyBotDifficulty(); return G.difficulty; },
  get difficulty() { return G.difficulty; },
  get balance() { return { active: BALANCE.active, level: BALANCE.lastLevel, reinforce: BALANCE.reinforcements, gap: G.scores.blue - G.scores.red }; },
  setBalanceGap(blue, red) { G.scores.blue = blue; G.scores.red = red; BALANCE.nextCheck = 0; updateBalance(0.016, G.clock); return this.balance; },
  get bio() {
    return {
      phase: bio.phase, waitLeft: bio.waitLeft, timeLeft: bio.timeLeft,
      zombieKills: bio.zombieKills, infections: bio.infections,
      playerZombie: player.bioZombie, initialZombie: bio.initialZombie,
      zombies: bots.filter(b => b.bioZombie && b.alive && !b.reinforcement).length,
      humans: bioHumansLeft(),
    };
  },
  bioForceStart(force) { return triggerInitialInfection(G.clock, force); },
  bioMelee() { tryBioMelee(G.clock); },
  get bioPounceCd() { return Math.max(0, bio.pounceAt - G.clock); },
  bioPounce(idx) {
    if (typeof idx === 'number' && bots[idx]) return tryBioPounceAI(bots[idx], bots[idx].target, G.clock);
    tryBioPouncePlayer(G.clock);
    return player.bioZombie;
  },
  bioClawAI(idx) {
    const b = bots[idx];
    if (!b || !b.alive) return false;
    b.nextShotAt = 0;
    return bioZombieMelee(b, { kind: 'player', x: player.x, z: player.z, feetY: 0 }, G.clock);
  },
  bioInfectBot(idx) {
    const b = bots[idx];
    if (!b || !b.alive || b.bioZombie || G.mode !== 'bio') return false;
    if (bio.phase === 'wait') bio.phase = 'run';
    return convertBotToZombie(b, G.clock, {});
  },
  infectPlayer() { infectPlayerState(G.clock); return player.bioZombie; },
  setBioTime(v) { bio.timeLeft = Math.max(0, Number(v) || 0); return bio.timeLeft; },
  bioInfect(idx) {
    const b = bots[idx];
    if (!b || !b.alive || G.mode !== 'bio' || b.bioZombie) return false;
    if (bio.phase === 'wait') bio.phase = 'run';
    const attacker = { bioZombie: true, team: 'red', name: '生化奶龙' };
    b.invulnUntil = 0;
    damageBot(b, 999, attacker, false, new T.Vector3(b.x, b.feetY + 1, b.z), new T.Vector3(0, 0, -1), '生化感染');
    return b.bioZombie;
  },
  get objective() { return { control: milkObj.control, blueN: milkObj.blueN, redN: milkObj.redN, owner: milkObj.owner, scores: Object.assign({}, G.scores) }; },
  setControl(v) { milkObj.control = clamp(Number(v) || 0, -100, 100); updateObjectiveHUD(); return milkObj.control; },
  award(team) { awardMilk(team, G.clock); return Object.assign({}, G.scores); },
  get props() { return destructibles; },
  hurtProp(idx, dmg, by) { const pr = destructibles[idx]; if (!pr) return false; return damageProp(pr, dmg || 999, by || 'player', G.clock); },
  explodeProp(idx) { const pr = destructibles[idx]; if (!pr || pr.kind !== 'barrel') return false; destroyBarrel(pr, G.clock, 0); return !pr.alive; },
  lookAtProp(idx) {
    const pr = destructibles[idx]; if (!pr) return false;
    const dx = pr.x - player.x, dz = pr.z - player.z, dy = (pr.y + pr.size * 0.55) - (player.feetY + CFG.eyeHeight);
    player.yaw = yawFromDir(dx, dz); player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    updateCamera(0.016, G.clock);
    return true;
  },
  fireOnce() { updateCamera(0, G.clock); tryShoot(G.clock); return player.mags[player.weaponIdx]; },
  switchWeapon(idx) { switchWeapon(idx, G.clock); return player.weaponIdx; },
  start() { Audio.unlock(); initMatch(); enterPlaying(); },
  startAt(x, z, yaw, pitch) { Audio.unlock(); initMatch(); enterPlaying(); player.x = x; player.z = z; player.yaw = yaw || 0; player.pitch = pitch || 0; updateCamera(0, G.clock); },
  pause() { enterPause(); },
  endMatch,
  returnToMenu,
  fire(on) { G.mouse.firing = on !== false; if (!on) G.mouse.semiUsed = false; },
  setAim(on) { G.mouse.aiming = !!on; },
  switchWeapon(i) { switchWeapon(i, G.clock); },
  reload() { tryReload(G.clock); },
  jump() { tryJump(); },
  teleport(x, z, yaw, pitch) { player.x = x; player.z = z; player.feetY = sampleSupport(x, z); player.yaw = yaw || 0; player.pitch = pitch || 0; player.vx = 0; player.vz = 0; },
  lookAtBot(idx) {
    const b = bots[idx]; if (!b) return;
    const dx = b.x - player.x, dz = b.z - player.z, dy = (b.feetY + 0.95) - (player.feetY + CFG.eyeHeight);
    player.yaw = yawFromDir(dx, dz);
    player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  },
  hurt(amount) { applyPlayerDamage(amount || 20, bots.find(b => b.team === 'red') || { x: 0, z: 0, name: '测试' }, camera.position.clone()); },
  lowerQuality() { lowerRenderQuality(); },
  stepTime(sec) { // 快进测试（仅逻辑，不渲染）
    const n = Math.ceil(sec / 0.033);
    for (let i = 0; i < n && G.state === 'playing'; i++) { G.clock += 0.033; G.animTime += 0.033; updatePlaying(0.033); }
    return { state: G.state, clock: G.clock, scores: Object.assign({}, G.scores), blueAlive: bots.filter(b => b.team === 'blue' && b.alive).length, redAlive: bots.filter(b => b.team === 'red' && b.alive).length };
  },
  navStats() {
    const n = NAV.nodes.length; let e = 0; for (const nd of NAV.nodes) e += nd.neighbors.length;
    return { nodes: n, edges: e / 2 };
  },
  pathTest() {
    const res = [];
    for (const [sx, sz] of CFG.blueSpawns) {
      const a = NAV.nearest(sx, sz);
      for (const [tx, tz] of CFG.redSpawns) {
        const b = NAV.nearest(tx, tz);
        const p = NAV.findPath(a, b);
        res.push({ from: [sx, sz], to: [tx, tz], len: p ? p.length : -1 });
      }
    }
    return res;
  },
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
