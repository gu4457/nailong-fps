/* ============================================================
   V2 · 爆破狂欢版
   可破坏木箱 / 连锁爆炸油桶 / 爆炸冲击 / 场景反馈
   ============================================================ */
const CRATE_HP = 76, CRATE_RESPAWN = 18;
const BARREL_HP = 36, BARREL_RESPAWN = 23;
const BLAST_RADIUS = 4.7, BLAST_DAMAGE = 86, CHAIN_RADIUS = 4.3;

const destructibles = [];
const pendingBlasts = [];

function makeCrack(mesh, size, i) {
  const cols = ['#6b4423', '#4b2f18'];
  const mat = basicMat(cols[i % 2]);
  const crack = new T.Mesh(new T.BoxGeometry(rand(0.04, 0.07), rand(0.16, 0.34), 0.02), mat);
  const face = i % 2;
  if (face === 0) {
    crack.position.set(rand(-size * 0.3, size * 0.3), rand(-size * 0.25, size * 0.25), -size / 2 - 0.012);
  } else {
    crack.position.set(size / 2 + 0.012, rand(-size * 0.25, size * 0.25), rand(-size * 0.3, size * 0.3));
    crack.rotation.y = Math.PI / 2;
  }
  crack.rotation.z = rand(-0.9, 0.9);
  crack.visible = false;
  mesh.add(crack);
  return crack;
}

function initDestructibles() {
  destructibles.length = 0;
  pendingBlasts.length = 0;  for (const c of MAPDATA.crates) {
    const cracks = [];
    for (let i = 0; i < 5; i++) cracks.push(makeCrack(c.mesh, c.size, i));
    destructibles.push({
      kind: 'crate', x: c.x, z: c.z, y: c.baseY, size: c.size,
      mesh: c.mesh, box: c.box, edges: c.edges, cracks,
      hp: CRATE_HP, maxHp: CRATE_HP, alive: true, respawnAt: 0, owner: null, phase: rand(0, 6.28),
    });
  }
  for (const b of MAPDATA.barrels) {
    const warnMat = new T.SpriteMaterial({ map: TEX.glow, color: 0xff4d3d, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
    const warn = new T.Sprite(warnMat);
    warn.position.set(b.x, b.baseY + 1.42, b.z);
    warn.scale.set(0.75, 0.75, 1);
    warn.visible = false;
    warn.renderOrder = 3;
    scene.add(warn);
    destructibles.push({
      kind: 'barrel', x: b.x, z: b.z, y: b.baseY, size: 1.12,
      mesh: b.mesh, box: b.box, outline: b.outline, warn, warnMat,
      hp: BARREL_HP, maxHp: BARREL_HP, alive: true, respawnAt: 0, owner: null, warnUntil: 0, phase: rand(0, 6.28),
    });
  }
}

/* 切换地图前清理旧地图的可破坏物与警示精灵 */
function clearDestructibles() {
  for (const p of destructibles) {
    if (p.warn && p.warn.parent) p.warn.parent.remove(p.warn);
  }
  destructibles.length = 0;
  pendingBlasts.length = 0;
}

function raycastProps(ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT, prop = null;
  for (const p of destructibles) {
    if (!p.alive || !p.box) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, p.box, best);
    if (t < best) { best = t; prop = p; }
  }
  return { prop, t: best, point: prop ? new T.Vector3(ox + dx * best, oy + dy * best, oz + dz * best) : null };
}

function refreshCrack(prop) {
  const k = 1 - clamp(prop.hp / prop.maxHp, 0, 1);
  const n = Math.round(k * prop.cracks.length);
  for (let i = 0; i < prop.cracks.length; i++) prop.cracks[i].visible = i < n;
}

function destroyCrate(prop, now) {
  prop.alive = false; prop.hp = 0;
  prop.respawnAt = now + CRATE_RESPAWN;
  if (prop.box) prop.box.dead = true;
  prop.mesh.visible = false;
  const c = new T.Vector3(prop.x, prop.y + prop.size * 0.55, prop.z);
  Effects.woodBreak(c);
  Audio.crateBreak();
  G.fun.crates++;
  if (Math.random() < 0.32 && G.state === 'playing') spawnStarDrop(prop.x, prop.z, prop.y, now);
}

function blastPoint(prop) {
  return new T.Vector3(prop.x, prop.y + 0.62, prop.z);
}

function explosionDamage(prop, now) {
  const ox = prop.x, oy = prop.y + 0.62, oz = prop.z;
  const owner = prop.owner || 'player';
  const factor = (x, y, z) => {
    const dx = x - ox, dy = y - oy, dz = z - oz;
    const len = Math.hypot(dx, dy, dz);
    if (len > BLAST_RADIUS) return 0;
    const wt = raycastWorld(ox, oy, oz, dx / len, dy / len, dz / len, len);
    if (wt < len - 0.4) return 0;
    return 1 - (len / BLAST_RADIUS) * 0.68;
  };
  for (const b of bots) {
    if (!b.alive) continue;
    const k = factor(b.x, b.feetY + 0.9, b.z);
    if (k <= 0) continue;
    const dx = b.x - ox, dz = b.z - oz, d = Math.hypot(dx, dz) || 1;
    b.kbVx = (b.kbVx || 0) + dx / d * 13 * k;
    b.kbVz = (b.kbVz || 0) + dz / d * 13 * k;
    b.stunUntil = Math.max(b.stunUntil || 0, now + 0.5 * k);
    const hit = new T.Vector3(b.x, b.feetY + 0.9, b.z);
    damageBot(b, Math.round(BLAST_DAMAGE * k), owner, false, hit, new T.Vector3(dx / d, 0, dz / d), '爆炸油桶');
  }
  if (player.alive) {
    const k = factor(player.x, player.feetY + 1.05, player.z);
    if (k > 0) {
      applyPlayerDamage(Math.round(BLAST_DAMAGE * 0.72 * k), { team: (owner === 'player' ? 'red' : owner.team), name: '爆炸油桶' }, new T.Vector3(player.x, player.feetY + 1.0, player.z));
    }
  }
}

function destroyBarrel(prop, now, depth) {
  if (!prop.alive) return;
  prop.alive = false; prop.hp = 0;
  prop.respawnAt = now + BARREL_RESPAWN;
  if (prop.box) prop.box.dead = true;
  prop.mesh.visible = false;
  if (prop.warn) prop.warn.visible = false;
  const c = blastPoint(prop);
  Effects.explosion(c, BLAST_RADIUS);
  Audio.explode();
  G.fun.barrels++;
  explosionDamage(prop, now);
  const dp = Math.hypot(player.x - prop.x, player.z - prop.z);
  if (player.alive && dp < BLAST_RADIUS * 1.8) {
    player.camShake = Math.min(1.5, player.camShake + (1 - dp / (BLAST_RADIUS * 1.8)) * 1.15);
  }
  if (depth < 4) {
    for (const other of destructibles) {
      if (other.kind !== 'barrel' || !other.alive || other === prop) continue;
      const d = Math.hypot(other.x - prop.x, other.z - prop.z);
      if (d < CHAIN_RADIUS) pendingBlasts.push({ prop: other, at: now + 0.09 + d * 0.045, depth: depth + 1 });
    }
  }
  if ((prop.owner === 'player') && Math.random() < 0.35) showBanner('油桶爆炸！', '连锁反应，爽！', 'yellow', 1.1);
}

function damageProp(prop, amount, attacker, now, point) {
  if (!prop || !prop.alive || G.state !== 'playing') return false;
  prop.hp -= amount;
  if (attacker) prop.owner = attacker;
  const p = point || new T.Vector3(prop.x, prop.y + 0.7, prop.z);
  if (prop.kind === 'barrel') {
    Audio.barrelHit();
    prop.warnUntil = now + 1.4;
    if (prop.warn) prop.warn.visible = true;
    Effects.hitSpark(p, false, 'red');
  } else {
    Audio.crateHit();
    refreshCrack(prop);
    Effects.worldImpact(p, '#f3c783');
  }
  if (prop.hp <= 0) {
    if (prop.kind === 'barrel') destroyBarrel(prop, now, 0);
    else destroyCrate(prop, now);
    return true;
  }
  return false;
}

function updateDestructibles(dt, now) {
  for (let i = pendingBlasts.length - 1; i >= 0; i--) {
    if (now >= pendingBlasts[i].at) {
      const b = pendingBlasts[i];
      pendingBlasts.splice(i, 1);
      destroyBarrel(b.prop, now, b.depth);
    }
  }
  for (const p of destructibles) {
    if (!p.alive) {
      if (p.respawnAt > 0 && now >= p.respawnAt) {
        p.alive = true; p.hp = p.maxHp; p.respawnAt = 0; p.owner = null;
        if (p.box) p.box.dead = false;
        p.mesh.visible = true;
        if (p.cracks) for (const c of p.cracks) c.visible = false;
        if (p.warn) { p.warn.visible = false; p.warnMat.opacity = 0; }
        if (Math.hypot(player.x - p.x, player.z - p.z) < 20) {
          const col = p.kind === 'barrel' ? '#ff9f5c' : '#f3c783';
          Effects.spawnStar(new T.Vector3(p.x, p.y + 1.0, p.z), col, 0.2, 0.95, 0.26, 3);
        }
      }
      continue;
    }
    if (p.kind === 'barrel' && p.warn && p.warn.visible) {
      if (now > p.warnUntil) { p.warn.visible = false; p.warnMat.opacity = 0; }
      else p.warnMat.opacity = 0.45 + Math.sin(G.animTime * 11 + p.phase) * 0.3;
    }
  }
}

function resetDestructibles() {
  pendingBlasts.length = 0;
  for (const p of destructibles) {
    p.alive = true; p.hp = p.maxHp; p.respawnAt = 0; p.owner = null; p.warnUntil = 0;
    if (p.box) p.box.dead = false;
    p.mesh.visible = true;
    if (p.cracks) for (const c of p.cracks) c.visible = false;
    if (p.warn) { p.warn.visible = false; p.warnMat.opacity = 0; }
  }
}

function hideDestructiblesForMenu() {
  pendingBlasts.length = 0;
  for (const p of destructibles) {
    if (p.box) p.box.dead = false;
    p.alive = false; p.hp = p.maxHp; p.respawnAt = 0;
    p.mesh.visible = false;
    if (p.warn) p.warn.visible = false;
  }
}

function drawDestructMinimap(ctx) {
  for (const p of destructibles) {
    if (!p.alive) continue;
    const x = MM.cx + p.x * MM.s, y = MM.cy + p.z * MM.s;
    if (p.kind === 'crate') {
      const w = p.size * MM.s;
      ctx.fillStyle = '#f3c783'; ctx.strokeStyle = '#7a4a1c'; ctx.lineWidth = 0.9;
      ctx.fillRect(x - w / 2, y - w / 2, w, w);
      ctx.strokeRect(x - w / 2, y - w / 2, w, w);
    } else {
      const pulse = 0.45 * MM.s + Math.sin(G.animTime * 5 + p.phase) * 0.4;
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, pulse), 0, 7);
      ctx.fillStyle = p.hp < p.maxHp ? '#ff5a36' : '#ff9f5c';
      ctx.fill();
      ctx.lineWidth = 0.9; ctx.strokeStyle = '#1c2340'; ctx.stroke();
    }
  }
  if (pendingBlasts.length) {
    for (const b of pendingBlasts) {
      const x = MM.cx + b.prop.x * MM.s, y = MM.cy + b.prop.z * MM.s;
      ctx.beginPath(); ctx.arc(x, y, 6 + Math.sin(G.animTime * 12) * 2, 0, 7);
      ctx.lineWidth = 1.4; ctx.strokeStyle = '#ff4757'; ctx.stroke();
    }
  }
}
