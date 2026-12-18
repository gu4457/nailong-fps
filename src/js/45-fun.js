/* ============================================================
   V1 · 狂欢道具版
   零食拾取 / 主动技能 / 连杀奖励 / 空投补给 / 语音气泡 / 击杀文案
   ============================================================ */
const PICKUP_DEFS = {
  milk: { name: '鲜奶', color: '#7fd4ff', fx: '#9fe4ff', respawn: 15, toast: '生命 +40' },
  spicy: { name: '辣条', color: '#ff7a45', fx: '#ff9a5c', respawn: 16, toast: '移速与射速提升 10 秒' },
  gum: { name: '泡泡糖', color: '#ff7fb0', fx: '#ff9ec4', respawn: 18, toast: '护盾 +50' },
  rainbow: { name: '彩虹豆', color: '#c59bff', fx: '#c59bff', respawn: 16, toast: '彩虹弹 10 秒' },
};
/* 拾取点由地图定义（curMap().pickupPads），切换地图时重建 */
const RAINBOW_COLORS = ['#ff5d6d', '#ffb13c', '#ffe066', '#5fd36a', '#35b7ff', '#c59bff'];
const KILL_ACTIONS = [
  '把 {v} 送回了老家', '请 {v} 喝了一杯鲜奶', '把 {v} 打成了小星星', '一发入魂，{v} 退出了群聊',
  '开着泡泡车撞飞了 {v}', '让 {v} 去找妈妈了', '把 {v} 拍在了沙滩上', '和 {v} 玩泡泡赢了',
  '给 {v} 上了一堂奶龙物理课', '把 {v} 变成了甲板装饰',
];
const KILL_FEED_WEAPONS = ['泡泡枪', '奶龙飞踢', '彩虹弹', '鲜奶炮', '辣条弹', '星星锤', '头槌'];
const CHAT_LINES = {
  blue: ['我是奶龙！', '今天也要喝鲜奶！', '不许欺负奶龙！', '看我的泡泡枪！', '冲呀，为了辣条！', '别打脸，谢谢！', '我超勇的！', '奶龙永不言败！'],
  red: ['你礼貌吗？', '来呀，单挑呀！', '辣条是我的！', '奶龙大王驾到！', '吃我一枪泡泡！', '这船怎么在晃？', '就这？就这？', '红队必胜！'],
  hurt: ['别打脸！', '好痛好痛！', '你礼貌吗？', '轻一点呀！'],
  kill: ['就这？', '下一个！', '奶龙无敌！', '拜拜了您嘞！'],
  spawn: ['我是奶龙！', '奶龙归位！', '这次一定行！', '冲呀！'],
};
const ROLL_CD = 6, ROLL_TIME = 0.34, ROLL_SPEED = 13.2;
const BUBBLE_CD = 10, BUBBLE_RANGE = 7.4, BUBBLE_COS = 0.78;
// 手榴弹
const GRENADE_CD = 10, GRENADE_FUSE = 1.8, GRENADE_RADIUS = 5.2;
const GRENADE_MAX_DMG = 95, GRENADE_SPEED = 17.5, GRENADE_LOFT = 6.6;

const pickups = [];
const starDrops = [];
const grenades = [];
let airdrop = null;
const SPEECH_SLOTS = [];
let prevRollCooling = false, prevBubCooling = false;

/* ---------------- 拾取物模型 ---------------- */
function makePickupModel(type) {
  const g = new T.Group();
  if (type === 'milk') {
    const body = new T.Mesh(new T.CylinderGeometry(0.14, 0.16, 0.38, 14), toonMat(0xfff8ec)); addOutline(body, 1.06); g.add(body);
    const cap = new T.Mesh(new T.CylinderGeometry(0.105, 0.115, 0.11, 14), toonMat(0x35b7ff)); cap.position.y = 0.24; addOutline(cap, 1.07); g.add(cap);
    const band = new T.Mesh(new T.CylinderGeometry(0.155, 0.162, 0.13, 14), toonMat(0x35b7ff)); band.position.y = -0.02; g.add(band);
    const star = new T.Mesh(new T.CircleGeometry(0.06, 5), basicMat(0xffffff)); star.position.set(0, -0.02, -0.164); star.rotation.y = Math.PI; g.add(star);
  } else if (type === 'spicy') {
    for (let i = 0; i < 3; i++) {
      const seg = new T.Mesh(new T.BoxGeometry(0.2, 0.11, 0.13), toonMat(i === 1 ? 0xff7a45 : 0xff5a36));
      seg.position.set((i - 1) * 0.16, Math.sin(i * 1.4) * 0.04, 0); seg.rotation.z = (i - 1) * 0.28; addEdges(seg, 30); g.add(seg);
    }
    const tip1 = new T.Mesh(new T.BoxGeometry(0.07, 0.11, 0.135), toonMat(0xffd23f)); tip1.position.set(-0.33, 0.09, 0); tip1.rotation.z = -0.28; g.add(tip1);
    const tip2 = new T.Mesh(new T.BoxGeometry(0.07, 0.11, 0.135), toonMat(0xffd23f)); tip2.position.set(0.33, -0.09, 0); tip2.rotation.z = 0.28; g.add(tip2);
  } else if (type === 'gum') {
    const b1 = new T.Mesh(new T.SphereGeometry(0.22, 16, 12), toonMat(0xff8fc0)); addOutline(b1, 1.07); g.add(b1);
    const hl = new T.Mesh(new T.SphereGeometry(0.05, 8, 6), basicMat(0xffffff)); hl.position.set(-0.09, 0.1, -0.16); g.add(hl);
    const b2 = new T.Mesh(new T.SphereGeometry(0.11, 12, 9), toonMat(0x8ff7ff)); b2.position.set(0.19, 0.13, 0.02); addOutline(b2, 1.08); g.add(b2);
  } else if (type === 'rainbow') {
    const bean = new T.Mesh(new T.SphereGeometry(1, 16, 12), toonTexMat(TEX.rainbowBean));
    bean.scale.set(0.19, 0.25, 0.19); bean.rotation.z = 0.35; addOutline(bean, 1.08); g.add(bean);
  }
  return g;
}

function buildStarMesh() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.22 : 0.1;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  geo.translate(0, 0, -0.035);
  const mesh = new T.Mesh(geo, toonMat(0xffd23f));
  addOutline(mesh, 1.08);
  return mesh;
}

function initPickups() {
  const pads = curMap().pickupPads || [];
  for (const pad of pads) {
    const def = PICKUP_DEFS[pad.type];
    const baseY = sampleSupport(pad.x, pad.z);
    const grp = new T.Group();
    const ringMat = new T.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const ring = new T.Mesh(new T.RingGeometry(0.46, 0.6, 24), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; grp.add(ring);
    const inner = new T.Mesh(new T.CircleGeometry(0.44, 24), new T.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.18, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.028; grp.add(inner);
    const model = makePickupModel(pad.type); model.position.y = 0.86; grp.add(model);
    grp.position.set(pad.x, baseY, pad.z);
    scene.add(grp);
    pickups.push({ type: pad.type, def, x: pad.x, z: pad.z, baseY, grp, model, ring, ringMat, active: false, respawnAt: 0, phase: rand(0, 6.28) });
  }
}

function clearPickups() {
  for (const pk of pickups) { if (pk.grp && pk.grp.parent) pk.grp.parent.remove(pk.grp); }
  pickups.length = 0;
}

function rebuildPickupsForMap() {
  clearPickups();
  initPickups();
}

function buildAirdropMesh() {
  const grp = new T.Group();
  const body = new T.Mesh(new T.BoxGeometry(1.15, 1.15, 1.15), toonTexMat(TEX.crates[0])); body.position.y = 0.575; addEdges(body, 30); grp.add(body);
  const s1 = new T.Mesh(new T.BoxGeometry(1.19, 1.19, 0.18), toonMat(0xffd23f)); s1.position.y = 0.575; grp.add(s1);
  const s2 = new T.Mesh(new T.BoxGeometry(0.18, 1.19, 1.19), toonMat(0xffd23f)); s2.position.y = 0.575; grp.add(s2);
  const ring = new T.Mesh(new T.RingGeometry(0.92, 1.1, 28), new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; grp.add(ring);
  const chute = new T.Group();
  const canopy = new T.Mesh(new T.SphereGeometry(1.5, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), toonMat(0xff6b7a));
  canopy.position.y = 3.65; chute.add(canopy);
  const stripe = new T.Mesh(new T.SphereGeometry(1.53, 18, 10, 0, Math.PI * 0.5, 0, Math.PI * 0.55), toonMat(0xfff1c9));
  stripe.position.y = 3.65; chute.add(stripe);
  for (const [lx, lz] of [[-1.0, -1.0], [1.0, -1.0], [-1.0, 1.0], [1.0, 1.0]]) {
    const lineGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(lx * 0.5, 1.15, lz * 0.5), new T.Vector3(lx * 0.95, 3.4, lz * 0.95)]);
    chute.add(new T.Line(lineGeo, new T.LineBasicMaterial({ color: 0xfff8e6 })));
  }
  grp.add(chute);
  grp.visible = false;
  scene.add(grp);
  return { grp, chute, ring, active: false, falling: false, x: 0, z: 0, y: 0, startAt: 0, landAt: 0, expiresAt: 0 };
}

/* ---------------- 语音气泡 ---------------- */
function initSpeechPool() {
  for (let i = 0; i < 4; i++) {
    const el = document.createElement('div');
    el.className = 'speech';
    DOM.speechLayer.appendChild(el);
    SPEECH_SLOTS.push({ el, bot: null, until: 0, active: false });
  }
}
function botSay(bot, text, now, dur = 2.1) {
  if (!bot || !bot.alive || G.state !== 'playing' || !SPEECH_SLOTS.length) return;
  let slot = SPEECH_SLOTS.find(s => s.active && s.bot === bot);
  if (!slot) slot = SPEECH_SLOTS.find(s => !s.active);
  if (!slot) {
    // 最多同时显示 3 条，替换最早结束的
    slot = SPEECH_SLOTS[0];
    for (const s of SPEECH_SLOTS) if (s.until < slot.until) slot = s;
  }
  slot.bot = bot; slot.until = now + dur; slot.active = true;
  slot.el.textContent = text;
  slot.el.className = 'speech ' + bot.team;
  bot.chat = text; bot.chatUntil = now + dur;
  G.fun.speechCount++;
}
function hideAllSpeech() {
  for (const s of SPEECH_SLOTS) { s.el.classList.remove('show'); s.active = false; s.bot = null; s.until = 0; }
}
function updateSpeech(now) {
  let visible = 0;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  for (const s of SPEECH_SLOTS) {
    if (!s.active) continue;
    const b = s.bot;
    if (!b || !b.alive || now >= s.until || visible >= 3) {
      s.el.classList.remove('show');
      if (now >= s.until || !b || !b.alive) { s.active = false; s.bot = null; }
      continue;
    }
    const hx = b.x, hy = b.feetY + 2.04, hz = b.z;
    let dx = cx - hx, dy = cy - hy, dz = cz - hz;
    const len = Math.hypot(dx, dy, dz) || 1;
    let blocked = false;
    if (len > 1.2) {
      const wt = raycastWorld(hx, hy, hz, dx / len, dy / len, dz / len, len);
      if (wt < len - 0.4) blocked = true;
    }
    const v = new T.Vector3(hx, hy, hz).project(camera);
    if (blocked || v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.06 || Math.abs(v.y) > 1.06) {
      s.el.classList.remove('show');
      continue;
    }
    s.el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth).toFixed(1) + 'px';
    s.el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight).toFixed(1) + 'px';
    s.el.classList.add('show');
    visible++;
  }
}

/* ---------------- 状态重置 ---------------- */
function resetFunPlayer(p) {
  p.shield = 0; p.berserkUntil = 0; p.rainbowUntil = 0; p.spicyUntil = 0;
  p.rolling = false; p.rollStart = 0; p.rollUntil = 0; p.rollCdUntil = 0; p.rollDirX = 0; p.rollDirZ = 0; p.rollSide = 1;
  p.bubbleCdUntil = 0; p.shieldFlash = 0;
}
function resetFunBot(b, now) {
  b.shield = 0; b.spicyUntil = 0; b.rainbowUntil = 0; b.stunUntil = 0; b.kbVx = 0; b.kbVz = 0;
  b.nextPickupAt = 0; b.nextChatAt = (now || 0) + rand(2, 7); b.chat = null; b.chatUntil = 0;
}
function resetFunForMatch(now) {
  for (const pk of pickups) { pk.active = true; pk.respawnAt = 0; pk.grp.visible = true; pk.ring.scale.setScalar(1); }
  for (const s of starDrops) scene.remove(s.grp);
  starDrops.length = 0;
  for (const g of grenades) scene.remove(g.grp);
  grenades.length = 0;
  if (airdrop) { airdrop.active = false; airdrop.falling = false; airdrop.grp.visible = false; }
  hideAllSpeech();
  prevRollCooling = false; prevBubCooling = false;
  if (DOM.buffVignette) { DOM.buffVignette.style.opacity = '0'; DOM.buffVignette.className = ''; }
  if (DOM.skillRoll) DOM.skillRoll.classList.remove('cooling', 'flash');
  if (DOM.skillBubble) DOM.skillBubble.classList.remove('cooling', 'flash');
  if (DOM.crosshair) DOM.crosshair.classList.remove('gold');
  resetFunPlayer(player);
  for (const b of bots) resetFunBot(b, now);
}
function resetFunForMenu() {
  for (const pk of pickups) { pk.active = false; pk.respawnAt = 0; pk.grp.visible = false; }
  for (const s of starDrops) scene.remove(s.grp);
  starDrops.length = 0;
  for (const g of grenades) scene.remove(g.grp);
  grenades.length = 0;
  if (airdrop) { airdrop.active = false; airdrop.falling = false; airdrop.grp.visible = false; }
  hideAllSpeech();
  if (DOM.buffVignette) { DOM.buffVignette.style.opacity = '0'; DOM.buffVignette.className = ''; }
}

/* ---------------- 拾取与效果 ---------------- */
function applyPickupToPlayer(type, now) {
  const p = player;
  if (type === 'milk') p.hp = Math.min(p.maxHp, p.hp + 40);
  else if (type === 'spicy') p.spicyUntil = now + 10;
  else if (type === 'gum') p.shield = Math.min(p.maxShield || 60, p.shield + 50);
  else if (type === 'rainbow') p.rainbowUntil = now + 10;
}
function applyPickupToBot(bot, type, now) {
  if (type === 'milk') bot.hp = Math.min(bot.maxHp, bot.hp + 40);
  else if (type === 'spicy') bot.spicyUntil = now + 10;
  else if (type === 'gum') bot.shield = Math.min(60, (bot.shield || 0) + 40);
  else if (type === 'rainbow') bot.rainbowUntil = now + 10;
}
function collectPickup(pk, who, now) {
  pk.active = false; pk.grp.visible = false;
  pk.respawnAt = now + pk.def.respawn;
  Effects.pickupPop(new T.Vector3(pk.x, pk.baseY + 0.9, pk.z), pk.def.fx);
  if (who === 'player') {
    applyPickupToPlayer(pk.type, now);
    Audio.pickup(pk.type);
    toast('获得「' + pk.def.name + '」：' + pk.def.toast);
  } else {
    applyPickupToBot(who, pk.type, now);
    who.nextPickupAt = now + 6;
  }
}

function spawnStarDrop(x, z, baseY, now) {
  if (starDrops.length >= 10) { const old = starDrops.shift(); scene.remove(old.grp); }
  const grp = new T.Group();
  const star = buildStarMesh();
  grp.add(star);
  grp.position.set(x, baseY + 0.72, z);
  scene.add(grp);
  starDrops.push({ grp, star, x, z, baseY, phase: rand(0, 6.28), expiresAt: now + 10 });
}

function findAirdropSpot() {
  const p = player;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const mapSpots = curMap().airdropSpots || [[0, 0]];
  const cands = [
    [p.x + fx * 6.5, p.z + fz * 6.5], [p.x - fx * 5.5, p.z - fz * 5.5],
    ...mapSpots,
  ];
  for (const [x, z] of cands) {
    if (Math.abs(x) > CFG.deckHalfX - 1.5 || Math.abs(z) > CFG.deckHalfZ - 2.5) continue;
    if (sampleSupport(x, z) > 0.05) continue;
    if (blockedAt(x, z, 0, 0.78, 1.8)) continue;
    return { x, z };
  }
  return { x: 0, z: 0 };
}

function triggerAirdrop(now) {
  if (!airdrop || airdrop.active) return;
  const spot = findAirdropSpot();
  airdrop.active = true; airdrop.falling = true;
  airdrop.x = spot.x; airdrop.z = spot.z; airdrop.y = 14;
  airdrop.startAt = now; airdrop.landAt = now + 1.7; airdrop.expiresAt = now + 1.7 + 28;
  airdrop.grp.visible = true; airdrop.chute.visible = true; airdrop.chute.rotation.z = 0;
  airdrop.grp.position.set(spot.x, 14, spot.z); airdrop.grp.rotation.y = 0;
  Audio.airdrop();
}

function collectAirdrop(now) {
  if (!airdrop || !airdrop.active) return;
  airdrop.active = false; airdrop.falling = false; airdrop.grp.visible = false;
  const p = player;
  p.hp = Math.min(p.maxHp, p.hp + 50);
  p.shield = Math.min(p.maxShield || 60, p.shield + 60);
  p.rainbowUntil = now + 12; p.spicyUntil = now + 10;
  for (let i = 0; i < WEAPONS.length; i++) p.mags[i] = WEAPONS[i].magSize;
  for (const b of bots) if (b.team === 'blue' && b.alive) b.hp = Math.min(b.maxHp, b.hp + 40);
  Effects.pickupPop(new T.Vector3(airdrop.x, 1.0, airdrop.z), '#ffe066');
  Effects.spawnStar(new T.Vector3(airdrop.x, 1.5, airdrop.z), '#ffd23f', 0.8, 3.2, 0.36, 4);
  Audio.pickup('airdrop');
  toast('空投补给到手：生命 +50 · 护盾 +60 · 彩虹弹 12 秒');
  showBanner('空投到手！', '火力全开，继续冲！', 'yellow', 1.5);
}

function updateAirdrop(dt, now) {
  if (!airdrop || !airdrop.active) return;
  const p = player;
  if (airdrop.falling) {
    const k = clamp((now - airdrop.startAt) / (airdrop.landAt - airdrop.startAt), 0, 1);
    const s = k * k * (3 - 2 * k);
    airdrop.y = lerp(14, 0, s);
    airdrop.grp.position.set(airdrop.x, airdrop.y, airdrop.z);
    airdrop.grp.rotation.y += dt * 0.5;
    airdrop.chute.rotation.z = Math.sin(now * 3.2) * 0.08;
    if (k >= 1) {
      airdrop.falling = false; airdrop.chute.visible = false; airdrop.grp.rotation.y = 0;
      Effects.spawnPoof(new T.Vector3(airdrop.x, 0.45, airdrop.z), '#fff3c4', 1.2, 3.4, 0.36);
      Effects.pickupPop(new T.Vector3(airdrop.x, 1.0, airdrop.z), '#ffe066');
      Audio.land();
    }
    return;
  }
  airdrop.ring.material.opacity = 0.62 + Math.sin(G.animTime * 5.5) * 0.26;
  if (p.alive && Math.hypot(p.x - airdrop.x, p.z - airdrop.z) < 1.5 && p.feetY < 1.0) collectAirdrop(now);
  if (now >= airdrop.expiresAt) { airdrop.active = false; airdrop.grp.visible = false; }
}

function updatePickups(dt, now) {
  const p = player;
  for (const pk of pickups) {
    if (pk.active) {
      pk.model.position.y = 0.86 + Math.sin(G.animTime * 2.4 + pk.phase) * 0.11;
      pk.model.rotation.y += dt * 1.8;
      pk.ring.scale.setScalar(1 + Math.sin(G.animTime * 3.2 + pk.phase) * 0.06);
      if (p.alive && Math.hypot(p.x - pk.x, p.z - pk.z) < 1.1 && Math.abs(p.feetY - pk.baseY) < 1.25) {
        collectPickup(pk, 'player', now);
      } else if (pk.baseY < 0.2) {
        for (const b of bots) {
          if (!b.alive || b.feetY > 0.5 || now < (b.nextPickupAt || 0)) continue;
          if (Math.hypot(b.x - pk.x, b.z - pk.z) < 0.95) { collectPickup(pk, b, now); break; }
        }
      }
    } else if (pk.respawnAt > 0 && now >= pk.respawnAt) {
      pk.active = true; pk.grp.visible = true; pk.ring.scale.setScalar(1);
      if (p.alive && Math.hypot(p.x - pk.x, p.z - pk.z) < 16) {
        Effects.spawnStar(new T.Vector3(pk.x, pk.baseY + 0.9, pk.z), pk.def.fx, 0.2, 0.95, 0.25, 3);
      }
    }
  }
  // 击杀掉落的小星星
  for (let i = starDrops.length - 1; i >= 0; i--) {
    const s = starDrops[i];
    s.grp.position.y = s.baseY + 0.72 + Math.sin(G.animTime * 3 + s.phase) * 0.1;
    s.star.rotation.y += dt * 2.8;
    if (now >= s.expiresAt) { scene.remove(s.grp); starDrops.splice(i, 1); continue; }
    if (p.alive && Math.hypot(p.x - s.x, p.z - s.z) < 1.15 && Math.abs(p.feetY - s.baseY) < 1.3) {
      p.hp = Math.min(p.maxHp, p.hp + 12);
      const wi = p.weaponIdx;
      p.mags[wi] = Math.min(WEAPONS[wi].magSize, p.mags[wi] + Math.max(3, Math.round(WEAPONS[wi].magSize * 0.2)));
      Effects.pickupPop(new T.Vector3(s.x, s.baseY + 0.85, s.z), '#ffe066');
      Audio.pickup('star');
      toast('拾取小星星：生命 +12 · 弹药补充');
      scene.remove(s.grp); starDrops.splice(i, 1);
    }
  }
  updateAirdrop(dt, now);
}

/* ---------------- 主动技能 ---------------- */
function tryRoll(now) {
  const p = player;
  if (!p.alive || p.rolling || now < p.rollUntil || now < p.rollCdUntil) return;
  const k = G.keys;
  const ix = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
  const iz = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  let dx, dz;
  if (ix !== 0 || iz !== 0) {
    const l = Math.hypot(ix, iz);
    dx = (fx * iz + rx * ix) / l; dz = (fz * iz + rz * ix) / l;
  } else { dx = fx; dz = fz; }
  p.rolling = true; p.rollStart = now; p.rollUntil = now + ROLL_TIME;
  p.rollDirX = dx; p.rollDirZ = dz; p.rollCdUntil = now + ROLL_CD;
  p.rollSide = (dx * rx + dz * rz) >= 0 ? -1 : 1;
  p.reloading = false; p.adsT = 0; p.aiming = false;
  Audio.roll();
  Effects.burst(new T.Vector3(p.x, p.feetY + 0.15, p.z), ['#fff8e6', '#ffe9b8', '#d9f2ff'], 8, 2.2, 1.2, 0.36, 0.8);
}

/* ---------------- 手榴弹 ---------------- */
function makeGrenadeMesh() {
  const g = new T.Group();
  const body = new T.Mesh(new T.SphereGeometry(0.16, 14, 10), toonMat(0x6fd86a)); addOutline(body, 1.08); g.add(body);
  const stripe = new T.Mesh(new T.TorusGeometry(0.161, 0.02, 6, 16), toonMat(0x2f8cff));
  stripe.rotation.x = Math.PI / 2; g.add(stripe);
  const pin = new T.Mesh(new T.TorusGeometry(0.05, 0.014, 6, 12), toonMat(0xffd23f));
  pin.position.set(0, 0.19, 0); g.add(pin);
  const lever = new T.Mesh(new T.BoxGeometry(0.045, 0.14, 0.03), toonMat(0x9aa5c0));
  lever.position.set(0.07, 0.13, 0); lever.rotation.z = -0.3; g.add(lever);
  const blink = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: 0xff3b3b, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  blink.scale.set(0.6, 0.6, 1); blink.position.y = 0.1; g.add(blink);
  g.userData.blink = blink;
  return g;
}

function throwGrenade(now) {
  const p = player;
  if (!p.alive || p.rolling || now < p.bubbleCdUntil) return;
  p.bubbleCdUntil = now + GRENADE_CD;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const grp = makeGrenadeMesh();
  grp.position.set(p.x + fx * 0.7, p.feetY + 1.35, p.z + fz * 0.7);
  scene.add(grp);
  grenades.push({ grp, x: grp.position.x, y: grp.position.y, z: grp.position.z,
    vx: fx * GRENADE_SPEED + p.vx * 0.35, vy: GRENADE_LOFT, vz: fz * GRENADE_SPEED + p.vz * 0.35,
    fuse: GRENADE_FUSE, bounces: 0 });
  Audio.bubble();
  p.camShake = Math.min(1, p.camShake + 0.12);
  toast('手榴弹已投出！');
}

function explodeGrenade(g, now) {
  const x = g.x, z = g.z, y = g.y;
  scene.remove(g.grp);
  Effects.explosion(new T.Vector3(x, Math.max(0.2, y), z), GRENADE_RADIUS);
  Audio.explode();
  G.fun.grenades++;
  const p = player;
  p.camShake = Math.min(1.5, p.camShake + Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / (GRENADE_RADIUS * 2)) * 1.1);
  for (const bot of bots) {
    if (!bot.alive) continue;
    const friendly = G.mode === 'bio' ? (player.bioZombie ? bot.bioZombie : !bot.bioZombie) : bot.team === 'blue';
    if (friendly) continue;
    const dx = bot.x - x, dz = bot.z - z;
    const dist = Math.hypot(dx, dz);
    if (dist > GRENADE_RADIUS) continue;
    const nx = dist > 1e-3 ? dx / dist : 1, nz = dist > 1e-3 ? dz / dist : 0;
    const target = new T.Vector3(bot.x, bot.feetY + 0.95, bot.z);
    const lx = target.x - x, ly = target.y - y, lz = target.z - z;
    const len = Math.hypot(lx, ly, lz) || 1;
    const wt = raycastWorld(x, y, z, lx / len, ly / len, lz / len, len);
    const blocked = wt < len - 0.5;
    const falloff = 1 - dist / GRENADE_RADIUS;
    const dmg = GRENADE_MAX_DMG * (0.42 + 0.58 * falloff) * (blocked ? 0.45 : 1);
    damageBot(bot, Math.round(dmg), 'player', false, target, new T.Vector3(nx, 0, nz), '手榴弹');
    bot.kbVx = (bot.kbVx || 0) + nx * 13 * falloff;
    bot.kbVz = (bot.kbVz || 0) + nz * 13 * falloff;
    bot.stunUntil = now + 0.5 * falloff;
    bot.burstLeft = 0; bot.flinch = 1;
  }
  if (p.alive) {
    const dp = Math.hypot(p.x - x, p.z - z);
    if (dp < GRENADE_RADIUS) {
      const falloff = 1 - dp / GRENADE_RADIUS;
      applyPlayerDamage(Math.round(GRENADE_MAX_DMG * (0.3 + 0.55 * falloff)), { name: '自己的手榴弹', team: p.team }, new T.Vector3(p.x, p.feetY + 1, p.z));
    }
  }
  for (const prop of destructibles) {
    if (!prop.alive) continue;
    if (Math.hypot(prop.x - x, prop.z - z) < GRENADE_RADIUS) {
      damageProp(prop, Math.round(GRENADE_MAX_DMG * 0.8), 'player', now, new T.Vector3(prop.x, prop.y + 0.6, prop.z));
    }
  }
}

function updateGrenades(dt, now) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    if (g.fuse <= 0) { grenades.splice(i, 1); explodeGrenade(g, now); continue; }
    g.vy -= CFG.gravity * dt;
    const stepDist = Math.max(Math.abs(g.vx), Math.abs(g.vz), Math.abs(g.vy)) * dt;
    const steps = Math.max(1, Math.ceil(stepDist / 0.18));
    for (let s = 0; s < steps; s++) {
      const sdt = dt / steps;
      const nx = g.x + g.vx * sdt, nz = g.z + g.vz * sdt;
      const hx = Math.abs(nx) > CFG.deckHalfX - 0.3 || raycastWorld(g.x, g.y, g.z, Math.sign(g.vx), 0, 0, Math.abs(nx - g.x) + 0.2) < Math.abs(nx - g.x);
      const hz = Math.abs(nz) > CFG.deckHalfZ - 0.3 || raycastWorld(g.x, g.y, g.z, 0, 0, Math.sign(g.vz), Math.abs(nz - g.z) + 0.2) < Math.abs(nz - g.z);
      if (!hx) g.x = nx; else g.vx *= -0.4;
      if (!hz) g.z = nz; else g.vz *= -0.4;
      g.y += g.vy * sdt;
      const floor = sampleSupport(g.x, g.z);
      if (g.y <= floor + 0.16) {
        g.y = floor + 0.16;
        if (g.vy < -0.8) { g.vy *= -0.36; g.vx *= 0.7; g.vz *= 0.7; g.bounces++; }
        else { g.vy = 0; g.vx *= 0.86; g.vz *= 0.86; }
      }
    }
    g.grp.position.set(g.x, g.y, g.z);
    g.grp.rotation.x += dt * 7; g.grp.rotation.z += dt * 5;
    const blink = g.grp.userData.blink;
    if (blink) blink.material.opacity = g.fuse < 0.6 ? (Math.sin(now * 26) > 0 ? 0.9 : 0.05) : (Math.sin(now * 9) > 0 ? 0.35 : 0.05);
  }
}

function tryBubbleBlast(now) { throwGrenade(now); }

/* ---------------- 连杀奖励 ---------------- */
function triggerBerserk(now) {
  const p = player;
  p.berserkUntil = Math.max(p.berserkUntil, now + 8);
  Audio.berserk();
  Effects.pickupPop(new T.Vector3(p.x - Math.sin(p.yaw) * 1.6, p.feetY + 1.1, p.z - Math.cos(p.yaw) * 1.6), '#ffd23f');
  p.camShake = Math.min(1, p.camShake + 0.3);
}

function onPlayerStreak(now, count) {
  if (count === 2) showBanner('双杀！', '干得漂亮，继续冲！', 'yellow', 1.3);
  else if (count === 3) { triggerBerserk(now); showBanner('三连杀！', '暴走奶龙觉醒！8 秒火力全开', 'yellow', 1.85); }
  else if (count === 4) showBanner('四连杀！', '无人能挡！再淘汰一个就有空投！', 'yellow', 1.35);
  else if (count === 5) { triggerAirdrop(now); showBanner('五连绝世！', '空投补给已送达！', 'yellow', 1.9); }
  else if (count > 5) showBanner(count + ' 连杀！', '红队奶龙已哭晕在甲板', 'yellow', 1.4);
}

/* ---------------- HUD 与 minimap ---------------- */
function flashSkill(el) {
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 430);
}
function updateFunHUD(now) {
  const p = player;
  // 护盾
  const sh = Math.max(0, Math.ceil(p.shield));
  DOM.shieldNum.textContent = '+' + sh;
  DOM.shieldNum.classList.toggle('hidden', sh <= 0);
  DOM.shieldBar.classList.toggle('on', sh > 0);
  DOM.shieldFill.style.width = clamp(p.shield / (p.maxShield || 60), 0, 1) * 100 + '%';
  // Buff 徽章
  const bOn = p.alive && now < p.berserkUntil;
  const rOn = p.alive && now < p.rainbowUntil;
  const sOn = p.alive && now < p.spicyUntil;
  DOM.buffBerserk.classList.toggle('hidden', !bOn);
  if (bOn) DOM.buffBerserk.querySelector('b').textContent = Math.ceil(p.berserkUntil - now);
  DOM.buffRainbow.classList.toggle('hidden', !rOn);
  if (rOn) DOM.buffRainbow.querySelector('b').textContent = Math.ceil(p.rainbowUntil - now);
  DOM.buffSpicy.classList.toggle('hidden', !sOn);
  if (sOn) DOM.buffSpicy.querySelector('b').textContent = Math.ceil(p.spicyUntil - now);
  if (bOn) {
    DOM.buffVignette.className = '';
    DOM.buffVignette.style.opacity = (0.5 + Math.sin(G.animTime * 9) * 0.16).toFixed(2);
  } else if (rOn) {
    DOM.buffVignette.className = 'rainbow';
    DOM.buffVignette.style.opacity = (0.42 + Math.sin(G.animTime * 5) * 0.1).toFixed(2);
  } else {
    DOM.buffVignette.style.opacity = '0';
  }
  // 技能冷却
  const rollCd = p.alive ? Math.max(0, p.rollCdUntil - now) : 0;
  const bubCd = p.alive ? Math.max(0, p.bubbleCdUntil - now) : 0;
  DOM.skillRoll.classList.toggle('cooling', rollCd > 0.01);
  if (rollCd > 0.01) DOM.cdRoll.textContent = Math.ceil(rollCd);
  const pounceCd = (G.mode === 'bio' && p.bioZombie) ? Math.max(0, bio.pounceAt - now) : 0;
  const gCd = pounceCd > 0.01 ? pounceCd : bubCd;
  DOM.skillBubble.classList.toggle('cooling', gCd > 0.01);
  if (gCd > 0.01) DOM.cdBubble.textContent = Math.ceil(gCd);
  if (prevRollCooling && rollCd <= 0.01 && p.alive) flashSkill(DOM.skillRoll);
  if (prevBubCooling && gCd <= 0.01 && p.alive) flashSkill(DOM.skillBubble);
  prevRollCooling = rollCd > 0.01; prevBubCooling = gCd > 0.01;
}

function drawFunMinimap(ctx) {
  for (const pk of pickups) {
    if (!pk.active) continue;
    const x = MM.cx + pk.x * MM.s, y = MM.cy + pk.z * MM.s;
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7);
    ctx.fillStyle = pk.def.color; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = '#1c2340'; ctx.stroke();
  }
  for (const s of starDrops) {
    ctx.beginPath(); ctx.arc(MM.cx + s.x * MM.s, MM.cy + s.z * MM.s, 1.7, 0, 7);
    ctx.fillStyle = '#ffe066'; ctx.fill();
  }
  if (airdrop && airdrop.active) {
    const x = MM.cx + airdrop.x * MM.s, y = MM.cy + airdrop.z * MM.s;
    const pulse = 5 + Math.sin(G.animTime * 6) * 1.4;
    ctx.beginPath(); ctx.arc(x, y, pulse + 2.4, 0, 7);
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffe066'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 7);
    ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.lineWidth = 1.3; ctx.strokeStyle = '#1c2340'; ctx.stroke();
  }
}

/* ---------------- 初始化 ---------------- */
function initFunSystems() {
  initPickups();
  airdrop = buildAirdropMesh();
  initSpeechPool();
}
