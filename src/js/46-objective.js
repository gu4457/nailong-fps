/* ============================================================
   V3 · 奶瓶争夺战
   中央占领点 / 控制权进度 / 占点得分 / 模式切换
   ============================================================ */
const MILK = { x: 0, z: 0, radius: 3.5, heightLimit: 1.3 };
const milkObj = {
  root: null, bottle: null, ring: null, beam: null, glow: null, base: null,
  control: 0, blueN: 0, redN: 0, owner: null, tickAt: 0, flash: 0,
};

function buildMilkObjective() {
  const root = new T.Group();
  root.position.set(MILK.x, 0, MILK.z);

  const base = new T.Mesh(new T.CylinderGeometry(0.92, 1.05, 0.3, 18), toonMat(0xffe28a));
  base.position.y = 0.15; addEdges(base, 30); root.add(base);
  const baseTop = new T.Mesh(new T.CylinderGeometry(0.76, 0.76, 0.06, 18), toonMat(0xfff8e6));
  baseTop.position.y = 0.32; root.add(baseTop);

  const bottle = new T.Group();
  const body = new T.Mesh(new T.CylinderGeometry(0.3, 0.34, 0.82, 16), toonMat(0xfffdf2));
  addOutline(body, 1.06); bottle.add(body);
  const neck = new T.Mesh(new T.CylinderGeometry(0.14, 0.22, 0.26, 14), toonMat(0xfffdf2));
  neck.position.y = 0.53; addOutline(neck, 1.07); bottle.add(neck);
  const cap = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.16, 14), toonMat(0x35b7ff));
  cap.position.y = 0.74; addOutline(cap, 1.07); bottle.add(cap);
  const band = new T.Mesh(new T.CylinderGeometry(0.345, 0.345, 0.24, 16), toonMat(0x35b7ff));
  band.position.y = -0.08; bottle.add(band);
  const star = new T.Mesh(new T.CircleGeometry(0.1, 5), basicMat(0xffffff));
  star.position.set(0, -0.08, -0.35); star.rotation.y = Math.PI; bottle.add(star);
  bottle.position.y = 1.42;
  root.add(bottle);

  const glowMat = new T.SpriteMaterial({ map: TEX.glow, color: 0xffe066, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending });
  const glow = new T.Sprite(glowMat);
  glow.scale.set(1.9, 1.9, 1); glow.position.y = 1.42; root.add(glow);

  const beamMat = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide });
  const beam = new T.Mesh(new T.CylinderGeometry(0.16, 0.5, 3.2, 14, 1, true), beamMat);
  beam.position.y = 2.4; root.add(beam);

  const ringMat = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const ring = new T.Mesh(new T.RingGeometry(MILK.radius - 0.12, MILK.radius, 44), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; root.add(ring);
  const innerMat = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const inner = new T.Mesh(new T.CircleGeometry(MILK.radius - 0.14, 44), innerMat);
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.035; root.add(inner);

  root.visible = false;
  scene.add(root);
  milkObj.root = root; milkObj.bottle = bottle; milkObj.ring = ring;
  milkObj.glow = glow; milkObj.beam = beam; milkObj.base = base;
}

/* 切换地图时同步奶瓶占领点位置 */
function placeMilkForMap() {
  const m = curMap();
  MILK.x = m.milk.x; MILK.z = m.milk.z;
  if (milkObj.root) milkObj.root.position.set(MILK.x, 0, MILK.z);
}

function setObjectiveMode(mode, now) {
  G.mode = mode === 'milk' ? 'milk' : 'tdm';
  const on = G.mode === 'milk';
  if (milkObj.root) milkObj.root.visible = on;
  DOM.objectiveBar.classList.toggle('hidden', !on);
  DOM.goalText.textContent = on ? '占领奶瓶 3 次获胜' : '先到 25 淘汰获胜';
  resetObjective(now || G.clock || 0);
}

function resetObjective(now) {
  milkObj.control = 0; milkObj.blueN = 0; milkObj.redN = 0;
  milkObj.owner = null; milkObj.tickAt = 0; milkObj.flash = 0;
  if (milkObj.ring) {
    milkObj.ring.material.color.set(0xffe066);
    milkObj.ring.material.opacity = 0.75;
  }
  if (milkObj.glow) milkObj.glow.material.color.set(0xffe066);
  if (milkObj.beam) milkObj.beam.material.color.set(0xffe066);
  updateObjectiveHUD();
}

function hideObjectiveForMenu() {
  if (milkObj.root) milkObj.root.visible = false;
  DOM.objectiveBar.classList.add('hidden');
}

function inMilkZone(e) {
  return e.alive && e.feetY < MILK.heightLimit && Math.hypot(e.x - MILK.x, e.z - MILK.z) < MILK.radius;
}

function updateObjective(dt, now) {
  if (G.mode !== 'milk' || G.state !== 'playing') return;
  let blue = 0, red = 0;
  if (inMilkZone(player)) blue++;
  for (const b of bots) if (inMilkZone(b)) { if (b.team === 'blue') blue++; else red++; }
  milkObj.blueN = blue; milkObj.redN = red;
  const diff = blue - red;
  if (diff > 0) milkObj.control += dt * 11 * Math.min(diff, 2) * (1 - Math.max(0, milkObj.control) / 160);
  else if (diff < 0) milkObj.control -= dt * 11 * Math.min(-diff, 2) * (1 - Math.max(0, -milkObj.control) / 160);
  else milkObj.control *= Math.max(0, 1 - dt * 0.08);
  milkObj.control = clamp(milkObj.control, -100, 100);

  if (diff !== 0 && now >= milkObj.tickAt) {
    milkObj.tickAt = now + 0.62;
    Audio.objectiveTick();
  }

  const c = milkObj.control;
  const col = c >= 0 ? new T.Color(0x35b7ff).lerp(new T.Color(0xffe066), 1 - Math.abs(c) / 100) : new T.Color(0xff5d6d).lerp(new T.Color(0xffe066), 1 - Math.abs(c) / 100);
  if (milkObj.ring) {
    milkObj.ring.material.color.copy(col);
    milkObj.ring.material.opacity = 0.58 + Math.sin(G.animTime * 4) * 0.16 + Math.abs(c) / 100 * 0.18;
    milkObj.ring.scale.setScalar(1 + Math.sin(G.animTime * 2.6) * 0.025);
  }
  if (milkObj.glow) milkObj.glow.material.color.copy(col);
  if (milkObj.beam) milkObj.beam.material.color.copy(col);

  if (c >= 100) awardMilk('blue', now);
  else if (c <= -100) awardMilk('red', now);
  updateObjectiveHUD();
}

function awardMilk(team, now) {
  const blue = team === 'blue';
  if (blue) G.scores.blue++; else G.scores.red++;
  milkObj.owner = team;
  milkObj.control = 0;
  milkObj.flash = now + 1.1;
  Audio.capture(team);
  const c = new T.Vector3(MILK.x, 1.5, MILK.z);
  Effects.explosion(c, 2.6);
  Effects.spawnStar(c, team === 'blue' ? '#7fd4ff' : '#ff8fa3', 0.5, 3.4, 0.45, 5);
  showBanner(blue ? '奶瓶被蓝队占领！' : '奶瓶被红队占领！', (blue ? '蓝队' : '红队') + '得分 · ' + G.scores[team] + ' / ' + CFG.milkWinScore, 'yellow', 1.8);
  if (G.scores[team] >= CFG.milkWinScore) endMatch('score');
}

function updateObjectiveHUD() {
  if (G.mode !== 'milk') return;
  const c = milkObj.control;
  const w = Math.abs(c) / 2;
  DOM.objFill.style.width = w.toFixed(1) + '%';
  DOM.objFill.style.left = (c >= 0 ? 50 : 50 - w).toFixed(1) + '%';
  let status;
  if (milkObj.blueN > 0 && milkObj.redN > 0) status = '⚔ 争夺中！把敌人赶出奶瓶圈';
  else if (milkObj.blueN > 0) status = '蓝队占领中 ' + Math.max(0, Math.ceil(c)) + '%';
  else if (milkObj.redN > 0) status = '红队占领中 ' + Math.max(0, Math.ceil(-c)) + '%';
  else status = '中立 · 进入中央区域占领奶瓶';
  DOM.objStatus.textContent = status;
}

function animateObjective(dt, now) {
  if (!milkObj.root || !milkObj.root.visible) return;
  milkObj.bottle.position.y = 1.42 + Math.sin(G.animTime * 2.2) * 0.09;
  milkObj.bottle.rotation.y += dt * 1.1;
  milkObj.glow.scale.setScalar(1.8 + Math.sin(G.animTime * 4) * 0.16);
  milkObj.glow.material.opacity = 0.42 + Math.sin(G.animTime * 5) * 0.14;
  milkObj.beam.rotation.y -= dt * 0.5;
  if (milkObj.flash > now) {
    milkObj.base.scale.setScalar(1 + Math.sin((milkObj.flash - now) * 14) * 0.06);
  } else milkObj.base.scale.setScalar(1);
}

function drawObjectiveMinimap(ctx) {
  if (G.mode !== 'milk') return;
  const x = MM.cx + MILK.x * MM.s, y = MM.cy + MILK.z * MM.s;
  const r = MILK.radius * MM.s;
  const c = milkObj.control;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = c > 4 ? 'rgba(53,183,255,0.22)' : (c < -4 ? 'rgba(255,93,109,0.22)' : 'rgba(255,224,102,0.16)');
  ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = c >= 0 ? '#7fd4ff' : '#ff8fa3'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7);
  ctx.fillStyle = '#ffe066'; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = '#1c2340'; ctx.stroke();
}
