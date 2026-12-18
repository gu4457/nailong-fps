/* ============================================================
   战斗特效：曳光弹 / 粒子 / 卡通爆炸星 / 烟雾
   ============================================================ */
const Effects = (() => {
  const tracers = [];
  const particles = [];
  const stars = [];
  const poofs = [];
  const bubbles = [];
  const rings = [];
  let inited = false;
  const Y_AXIS = new T.Vector3(0, 1, 0);
  const tmpDir = new T.Vector3();

  function init() {
    if (inited) return;
    inited = true;
    // 曳光弹
    const tGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
    tGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 44; i++) {
      const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new T.Mesh(tGeo, mat);
      mesh.visible = false; mesh.frustumCulled = false;
      scene.add(mesh);
      tracers.push({ mesh, mat, life: 0, maxLife: 0.07 });
    }
    // 彩色粒子
    const pGeo = new T.BoxGeometry(0.085, 0.085, 0.085);
    for (let i = 0; i < 110; i++) {
      const mat = new T.MeshBasicMaterial({ color: 0xffffff });
      const mesh = new T.Mesh(pGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      particles.push({ mesh, mat, vel: new T.Vector3(), spin: new T.Vector3(), life: 0, maxLife: 1, gravity: 14, baseScale: 1 });
    }
    // 卡通星爆
    for (let i = 0; i < 18; i++) {
      const mat = new T.SpriteMaterial({ map: TEX.burst, transparent: true, depthWrite: false, color: 0xffffff });
      const sp = new T.Sprite(mat);
      sp.visible = false;
      scene.add(sp);
      stars.push({ sp, mat, life: 0, maxLife: 0.2, s0: 0.3, s1: 1, spin: 2, active: false });
    }
    // 烟雾团
    for (let i = 0; i < 10; i++) {
      const mat = new T.SpriteMaterial({ map: TEX.poof, transparent: true, depthWrite: false, color: 0xffffff });
      const sp = new T.Sprite(mat);
      sp.visible = false;
      scene.add(sp);
      poofs.push({ sp, mat, life: 0, maxLife: 0.35, s0: 1, s1: 3, spin: 0.6, active: false });
    }
    // 爆炸冲击波圆环
    const rGeo = new T.RingGeometry(0.82, 1, 32);
    for (let i = 0; i < 8; i++) {
      const mat = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
      const mesh = new T.Mesh(rGeo, mat);
      mesh.rotation.x = -Math.PI / 2; mesh.visible = false;
      scene.add(mesh);
      rings.push({ mesh, mat, life: 0, maxLife: 0.45, s0: 0.2, s1: 4 });
    }
    // 泡泡（泡泡冲击技能）
    const bGeo = new T.SphereGeometry(1, 12, 9);
    for (let i = 0; i < 30; i++) {
      const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
      const mesh = new T.Mesh(bGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      bubbles.push({ mesh, mat, vel: new T.Vector3(), life: 0, maxLife: 0.4, s0: 0.1, s1: 0.2 });
    }
  }

  function reset() {
    for (const t of tracers) { t.life = 0; t.mesh.visible = false; }
    for (const p of particles) { p.life = 0; p.mesh.visible = false; }
    for (const s of stars) { s.life = 0; s.active = false; s.sp.visible = false; }
    for (const p of poofs) { p.life = 0; p.active = false; p.sp.visible = false; }
    for (const b of bubbles) { b.life = 0; b.mesh.visible = false; }
    for (const r of rings) { r.life = 0; r.mesh.visible = false; }
  }

  let tracerCursor = 0;
  function tracer(start, end, color, radius = 0.022, life = 0.07) {
    const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.05) return;
    const t = tracers[tracerCursor];
    tracerCursor = (tracerCursor + 1) % tracers.length;
    tmpDir.set(dx / len, dy / len, dz / len);
    t.mesh.position.copy(start);
    t.mesh.quaternion.setFromUnitVectors(Y_AXIS, tmpDir);
    t.mesh.scale.set(radius, len, radius);
    t.mat.color.set(color);
    t.mat.opacity = 0.95;
    t.mesh.visible = true;
    t.life = life; t.maxLife = life;
  }

  let starCursor = 0;
  function spawnStar(pos, color, s0, s1, life = 0.2, spin = 3) {
    const s = stars[starCursor];
    starCursor = (starCursor + 1) % stars.length;
    s.sp.position.copy(pos);
    s.mat.color.set(color);
    s.mat.rotation = rand(0, 6.28);
    s.mat.opacity = 1;
    s.sp.scale.set(s0, s0, 1);
    s.sp.visible = true;
    s.s0 = s0; s.s1 = s1; s.life = life; s.maxLife = life; s.spin = spin;
  }

  let poofCursor = 0;
  function spawnPoof(pos, color, s0, s1, life = 0.36) {
    const p = poofs[poofCursor];
    poofCursor = (poofCursor + 1) % poofs.length;
    p.sp.position.copy(pos);
    p.mat.color.set(color);
    p.mat.rotation = rand(-0.3, 0.3);
    p.mat.opacity = 1;
    p.sp.scale.set(s0, s0, 1);
    p.sp.visible = true;
    p.s0 = s0; p.s1 = s1; p.life = life; p.maxLife = life; p.spin = rand(-0.8, 0.8);
  }

  let particleCursor = 0;
  function spawnParticle(pos, color, vel, life, size, gravity) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % particles.length;
    p.mesh.position.copy(pos);
    p.mat.color.set(color);
    p.vel.copy(vel);
    p.life = life; p.maxLife = life; p.gravity = gravity === undefined ? 13 : gravity;
    p.baseScale = size;
    p.mesh.scale.setScalar(size);
    p.mesh.rotation.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28));
    p.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
    p.mesh.visible = true;
  }

  function burst(pos, colors, count, speed = 4, upBias = 2.5, life = 0.45, size = 1) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const h = rand(0.25, 1) * speed;
      const v = new T.Vector3(Math.cos(a) * h, rand(0.3, 1) * speed * 0.8 + upBias, Math.sin(a) * h);
      spawnParticle(pos, choice(colors), v, life * rand(0.7, 1.15), size * rand(0.65, 1.35), 14);
    }
  }

  function muzzle(pos, color = '#ffe27a', size = 0.5) {
    spawnStar(pos, color, size * 0.55, size, 0.06, rand(4, 9));
  }

  function hitSpark(pos, isHead, team) {
    const cols = isHead ? ['#ffd23f', '#fff3b0', '#ff9f2e', '#ffffff'] : ['#fff3b0', '#ffd23f', '#ff8fa3', team === 'red' ? '#ff6b6b' : '#6fd2ff'];
    spawnStar(pos, isHead ? '#ffd23f' : '#fff8d6', 0.22, isHead ? 0.85 : 0.62, isHead ? 0.2 : 0.16, rand(3, 7));
    burst(pos, cols, isHead ? 8 : 6, 3.2, 1.6, 0.4, 1);
  }

  function worldImpact(pos, color) {
    spawnStar(pos, color || '#fff8e6', 0.1, 0.34, 0.11, rand(2, 5));
    burst(pos, ['#fff8e6', '#ffd23f', '#cfd6e6'], 3, 2.2, 1.2, 0.3, 0.7);
  }

  function deathPoof(pos, teamColor) {
    const center = pos.clone(); center.y += 0.9;
    spawnPoof(center, '#fffdf2', 1.2, 3.6, 0.4);
    spawnStar(center, '#ffe066', 0.8, 3.0, 0.32, 5);
    spawnStar(center, '#ff8fa3', 0.5, 2.2, 0.4, -4);
    burst(center, ['#ffd23f', '#fff8e6', teamColor || '#ff6b6b', '#ff9f2e', '#ff8fa3'], 18, 5.5, 3.6, 0.55, 1.25);
  }

  let ringCursor = 0;
  function shockwave(pos, radius = 4, color = '#ffd166', life = 0.45) {
    const r = rings[ringCursor];
    ringCursor = (ringCursor + 1) % rings.length;
    r.mesh.position.copy(pos); r.mesh.position.y = Math.max(0.08, pos.y - 0.5);
    r.mesh.visible = true;
    r.mat.color.set(color); r.mat.opacity = 0.9;
    r.s0 = 0.3; r.s1 = radius; r.life = life; r.maxLife = life;
    r.mesh.scale.setScalar(0.3);
  }

  function explosion(pos, radius = 4.2) {
    const c = pos.clone(); c.y = Math.max(0.4, pos.y - 0.35);
    spawnStar(c, '#fff3b0', 0.5, 3.4, 0.22, 6);
    spawnStar(c, '#ff8a3c', 0.3, 2.6, 0.3, -5);
    spawnPoof(c, '#ffcf8a', 0.7, 2.8, 0.32);
    spawnPoof(c, '#ff8a5c', 0.5, 2.2, 0.4);
    spawnPoof(c, '#ffe9c4', 0.9, 3.6, 0.55);
    spawnPoof(c, '#6b7285', 0.6, 4.2, 0.75);
    burst(c, ['#ffd23f', '#ff8a3c', '#ff5d6d', '#fff3b0', '#ffffff'], 28, 7.5, 4.5, 0.6, 1.25);
    burst(c, ['#ff9f2e', '#ffd23f', '#ffffff'], 14, 11, 5.5, 0.42, 0.8);
    shockwave(c, radius, '#ffd166', 0.42);
    shockwave(c, radius * 0.72, '#ff8a5c', 0.32);
  }

  function woodBreak(pos) {
    const c = pos.clone(); c.y = Math.max(0.35, pos.y);
    spawnStar(c, '#ffe0a3', 0.25, 1.4, 0.2, 4);
    spawnPoof(c, '#d8b58a', 0.4, 1.8, 0.32);
    burst(c, ['#c98a4b', '#f3c783', '#8b5a2b', '#ffd9a0', '#a06a36'], 20, 5.2, 3.4, 0.62, 1.05);
  }

  let bubbleCursor = 0;
  function spawnBubble(pos, vel, s0, s1, color, life) {
    const b = bubbles[bubbleCursor];
    bubbleCursor = (bubbleCursor + 1) % bubbles.length;
    b.mesh.position.copy(pos);
    b.vel.copy(vel);
    b.mesh.scale.setScalar(s0);
    b.mat.color.set(color);
    b.mat.opacity = 0.62;
    b.s0 = s0; b.s1 = s1; b.life = life; b.maxLife = life;
    b.mesh.visible = true;
  }

  function bubbleBlast(origin, dir) {
    const rx = -dir.z, rz = dir.x;
    const rl = Math.hypot(rx, rz) || 1;
    const rX = rx / rl, rZ = rz / rl;
    const uX = -rZ * dir.y, uY = rZ * dir.x - rX * dir.z, uZ = rX * dir.y;
    const cols = ['#ff8fc0', '#8ff7ff', '#ffffff', '#ffe066', '#c59bff', '#7df0b0'];
    for (let i = 0; i < 18; i++) {
      const sx = rand(-0.5, 0.5), sy = rand(-0.18, 0.36);
      let dx = dir.x + rX * sx + uX * sy, dy = dir.y + uY * sy, dz = dir.z + rZ * sx + uZ * sy;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const sp = rand(7.5, 14.5);
      const s0 = rand(0.07, 0.17);
      const p = new T.Vector3(origin.x + dx * 0.5 + rX * rand(-0.3, 0.3), origin.y + dy * 0.5 + rand(-0.25, 0.25), origin.z + dz * 0.5 + rZ * rand(-0.3, 0.3));
      spawnBubble(p, new T.Vector3(dx * il * sp, dy * il * sp + rand(0.2, 1.2), dz * il * sp), s0, s0 * rand(1.7, 2.5), choice(cols), rand(0.32, 0.56));
    }
    const c = origin.clone().addScaledVector(dir, 0.8);
    spawnStar(c, '#ffd6ef', 0.35, 1.5, 0.2, 5);
    burst(c, ['#ff8fc0', '#8ff7ff', '#ffffff', '#ffe066'], 8, 3.2, 1.6, 0.4, 0.8);
  }

  function pickupPop(pos, color) {
    spawnStar(pos, color || '#ffe066', 0.3, 1.25, 0.24, 4);
    burst(pos, [color || '#ffe066', '#ffffff', '#ffe066'], 9, 3.2, 2.2, 0.45, 0.9);
  }

  function update(dt) {
    for (const t of tracers) {
      if (t.life > 0) {
        t.life -= dt;
        if (t.life <= 0) { t.mesh.visible = false; t.life = 0; }
        else {
          const k = t.life / t.maxLife;
          t.mat.opacity = 0.95 * Math.min(1, k * 2.4);
          t.mesh.scale.x = t.mesh.scale.z = Math.max(0.004, t.mesh.scale.x * (1 - dt * 3));
        }
      }
    }
    for (const p of particles) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) { p.mesh.visible = false; p.life = 0; continue; }
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.06) { p.mesh.position.y = 0.06; p.vel.y = Math.abs(p.vel.y) * 0.35; p.vel.x *= 0.7; p.vel.z *= 0.7; }
        p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt; p.mesh.rotation.z += p.spin.z * dt;
        const k = clamp(p.life / p.maxLife, 0, 1);
        p.mesh.scale.setScalar(p.baseScale * (0.35 + 0.65 * k));
      }
    }
    for (const s of stars) {
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) { s.sp.visible = false; s.life = 0; continue; }
        const k = 1 - s.life / s.maxLife;
        const sc = lerp(s.s0, s.s1, easeOutCubic(Math.min(1, k * 1.4)));
        s.sp.scale.set(sc, sc, 1);
        s.mat.rotation += s.spin * dt;
        s.mat.opacity = 1 - k * k * k;
      }
    }
    for (const p of poofs) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) { p.sp.visible = false; p.life = 0; continue; }
        const k = 1 - p.life / p.maxLife;
        const sc = lerp(p.s0, p.s1, easeOutCubic(Math.min(1, k * 1.2)));
        p.sp.scale.set(sc, sc, 1);
        p.mat.rotation += p.spin * dt;
        p.mat.opacity = (1 - k) * (1 - k);
      }
    }
    for (const r of rings) {
      if (r.life > 0) {
        r.life -= dt;
        if (r.life <= 0) { r.mesh.visible = false; r.life = 0; continue; }
        const k = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(lerp(r.s0, r.s1, easeOutCubic(k)));
        r.mat.opacity = 0.9 * (1 - k) * (1 - k);
      }
    }
    for (const b of bubbles) {
      if (b.life > 0) {
        b.life -= dt;
        if (b.life <= 0) { b.mesh.visible = false; b.life = 0; continue; }
        b.vel.multiplyScalar(1 - 1.7 * dt);
        b.vel.y += 0.7 * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        const k = 1 - b.life / b.maxLife;
        const sc = lerp(b.s0, b.s1, easeOutCubic(Math.min(1, k * 1.3)));
        b.mesh.scale.setScalar(sc);
        b.mat.opacity = 0.62 * (1 - k * k * k);
      }
    }
  }

  return { init, reset, tracer, spawnStar, spawnPoof, burst, muzzle, hitSpark, worldImpact, deathPoof, spawnBubble, bubbleBlast, pickupPop, explosion, woodBreak, update };
})();
