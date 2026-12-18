/* ============================================================
   奶龙角色模型（第一/第三人称共用的卡通造型）与第一人称武器
   ============================================================ */
const NG = {
  sphere: new T.SphereGeometry(1, 20, 14),
  capsule: new T.CapsuleGeometry(1, 1, 4, 12),
  cone: new T.ConeGeometry(1, 1, 14),
  cyl: new T.CylinderGeometry(1, 1, 1, 14),
  box: new T.BoxGeometry(1, 1, 1),
};

const NAILONG_MATS = {};
function getNailongMats() {
  if (NAILONG_MATS.body) return NAILONG_MATS;
  Object.assign(NAILONG_MATS, {
    body: toonMat(0xffb92e),
    muzzle: toonMat(0xffc94f),
    belly: toonMat(0xffe0a4),
    claw: toonMat(0x8a5a2b),
    eyeRim: toonMat(0x3b2a14),
    sclera: toonMat(0xfff4d6),
    iris: toonMat(0x3fae5a),
    pupil: toonMat(0x15151f),
    brow: toonMat(0xd98e1a),
    mouth: toonMat(0x7a4a1f),
    nostril: toonMat(0xc27a1a),
    white: toonMat(0xffffff),
    blue: toonMat(0x2f8cff),
    red: toonMat(0xff4757),
    gunMetal: toonMat(0x36446b),
    gunYellow: toonMat(0xffd23f),
    // 生化奶龙：病态黄绿身体 + 浅奶油肚皮
    zBody: toonMat(0xd8dd62),
    zBelly: toonMat(0xf2e9a8),
    zClaw: toonMat(0x8a8242),
    zMuzzle: toonMat(0xe3e58a),
    // 金刚狼金属爪
    adamantium: toonMat(0xd8e2f0),
    adamantiumEdge: toonMat(0x8fa6c8),
  });
  return NAILONG_MATS;
}

function ellipsoid(parent, mat, x, y, z, sx, sy, sz, outline = 1.06, rx = 0, ry = 0, rz = 0) {
  const m = new T.Mesh(NG.sphere, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  if (outline) addOutline(m, outline);
  parent.add(m);
  return m;
}
function capsulePart(parent, mat, x, y, z, r, len, outline = 1.07) {
  const m = new T.Mesh(NG.capsule, mat);
  m.position.set(x, y, z);
  m.scale.set(r, (len + 2 * r) / 3, r);
  m.castShadow = true;
  if (outline) addOutline(m, outline);
  parent.add(m);
  return m;
}
function boxPart(parent, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, edges = false) {
  const m = new T.Mesh(NG.box, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  if (edges) addEdges(m, 30);
  parent.add(m);
  return m;
}

/* ============================================================
   奶龙模型（参照原版：圆滚滚橙黄色身体、奶油色大肚皮、
   绿色虹膜大眼睛、小鼻孔、微笑嘴、棕色小爪子）
   ============================================================ */
function buildNailong(team) {
  const M = getNailongMats();
  const blue = team === 'blue';
  const teamMat = blue ? M.blue : M.red;

  const root = new T.Group();

  // ---------- 短腿 + 小脚爪 ----------
  function makeLeg(side) {
    const pivot = new T.Group();
    pivot.position.set(side * 0.215, 0.4, 0.02);
    capsulePart(pivot, M.body, 0, -0.14, 0, 0.145, 0.1, 1.06);
    ellipsoid(pivot, M.body, 0, -0.3, -0.06, 0.18, 0.105, 0.235, 1.06);
    for (const cx of [-0.085, 0, 0.085]) {
      ellipsoid(pivot, M.claw, cx, -0.325, -0.262, 0.042, 0.05, 0.06, 0);
    }
    root.add(pivot);
    return pivot;
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  // ---------- 圆滚滚的身体 ----------
  const upper = new T.Group();
  root.add(upper);
  ellipsoid(upper, M.body, 0, 0.8, 0, 0.51, 0.5, 0.46, 1.055);
  const lowerBody = ellipsoid(upper, M.body, 0, 0.64, -0.01, 0.47, 0.35, 0.43, 0);
  lowerBody.castShadow = false;
  // 奶油色大肚皮
  const bellyMesh = ellipsoid(upper, M.belly, 0, 0.75, -0.245, 0.39, 0.37, 0.245, 0);
  bellyMesh.castShadow = false;

  // 领巾（队伍色）
  const scarfGeo = new T.TorusGeometry(0.37, 0.06, 8, 24);
  scarfGeo.rotateX(Math.PI / 2);
  const scarf = new T.Mesh(scarfGeo, teamMat);
  scarf.position.set(0, 1.075, 0); scarf.scale.set(1, 1, 0.93);
  scarf.castShadow = false; addOutline(scarf, 1.05); upper.add(scarf);
  const scarfTail1 = boxPart(upper, teamMat, -0.09, 0.97, 0.43, 0.12, 0.3, 0.05, -0.5, 0, 0.35, false);
  const scarfTail2 = boxPart(upper, teamMat, 0.1, 0.99, 0.42, 0.11, 0.26, 0.05, -0.45, 0, -0.3, false);

  // 短尾巴
  const tail = new T.Group();
  tail.position.set(0, 0.56, 0.38);
  upper.add(tail);
  const tailMesh = new T.Mesh(NG.cone, M.body);
  tailMesh.scale.set(0.19, 0.42, 0.19);
  tailMesh.position.set(0, 0.05, 0.2);
  tailMesh.rotation.x = 1.45;
  tailMesh.castShadow = true; addOutline(tailMesh, 1.06);
  tail.add(tailMesh);

  // ---------- 大脑袋 ----------
  const head = new T.Group();
  head.position.set(0, 1.34, 0);
  upper.add(head);
  ellipsoid(head, M.body, 0, 0, 0, 0.5, 0.47, 0.46, 1.055);
  // 圆润的吻部
  ellipsoid(head, M.muzzle, 0, -0.1, -0.33, 0.37, 0.26, 0.21, 0);

  // 绿色虹膜大眼睛
  for (const sx of [-1, 1]) {
    ellipsoid(head, M.eyeRim, sx * 0.2, 0.085, -0.392, 0.142, 0.152, 0.06, 0);
    ellipsoid(head, M.iris, sx * 0.2, 0.083, -0.412, 0.118, 0.128, 0.052, 0);
    ellipsoid(head, M.pupil, sx * 0.2, 0.078, -0.432, 0.076, 0.084, 0.04, 0);
    ellipsoid(head, M.white, sx * 0.2 - 0.032, 0.112, -0.466, 0.034, 0.04, 0.024, 0);
  }
  // 红队小怒眉（蓝队保持原版无眉的呆萌感）
  if (!blue) {
    ellipsoid(head, M.brow, -0.2, 0.252, -0.36, 0.1, 0.028, 0.04, 0, 0, 0, -0.34);
    ellipsoid(head, M.brow, 0.2, 0.252, -0.36, 0.1, 0.028, 0.04, 0, 0, 0, 0.34);
  }
  // 小鼻孔
  ellipsoid(head, M.nostril, -0.055, -0.03, -0.533, 0.02, 0.014, 0.014, 0);
  ellipsoid(head, M.nostril, 0.055, -0.03, -0.533, 0.02, 0.014, 0.014, 0);
  // 微笑嘴
  const smileGeo = new T.TorusGeometry(0.105, 0.016, 6, 16, Math.PI * 0.72);
  smileGeo.rotateZ(Math.PI * 1.14);
  const smile = new T.Mesh(smileGeo, M.mouth);
  smile.position.set(0, -0.135, -0.528);
  head.add(smile);

  // 队伍色头带 + 后脑蝴蝶结
  const bandGeo = new T.TorusGeometry(0.435, 0.055, 8, 26);
  bandGeo.rotateX(Math.PI / 2);
  const band = new T.Mesh(bandGeo, teamMat);
  band.position.set(0, 0.285, 0.01); band.scale.set(1, 1.08, 0.93);
  band.castShadow = false; addOutline(band, 1.05); head.add(band);
  const knot = ellipsoid(head, teamMat, 0, 0.3, 0.4, 0.07, 0.07, 0.07, 1.08);
  knot.castShadow = false;
  boxPart(head, teamMat, -0.085, 0.22, 0.5, 0.085, 0.22, 0.035, 0.85, 0, 0.38, false);
  boxPart(head, teamMat, 0.075, 0.23, 0.5, 0.085, 0.2, 0.035, 0.8, 0, -0.32, false);

  // ---------- 小短手 ----------
  function makeArm(side) {
    const pivot = new T.Group();
    pivot.position.set(side * 0.47, 0.98, -0.02);
    capsulePart(pivot, M.body, 0, -0.17, 0, 0.112, 0.14, 1.07);
    ellipsoid(pivot, M.body, 0, -0.32, -0.02, 0.12, 0.12, 0.115, 1.07);
    boxPart(pivot, teamMat, 0, -0.255, 0, 0.235, 0.07, 0.225, 0, 0, 0, false);
    if (side < 0) ellipsoid(pivot, M.claw, 0, -0.405, -0.05, 0.075, 0.045, 0.055, 0);
    upper.add(pivot);
    return pivot;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ---------- 小水枪 ----------
  const gun = new T.Group();
  const gunBaseZ = -0.25;
  gun.position.set(0.3, 0.94, gunBaseZ);
  upper.add(gun);
  boxPart(gun, M.gunYellow, 0, 0.03, -0.16, 0.14, 0.18, 0.4, 0, 0, 0, true);
  const gBarrel = new T.Mesh(NG.cyl, M.gunMetal);
  gBarrel.scale.set(0.052, 0.34, 0.052); gBarrel.rotation.x = Math.PI / 2; gBarrel.position.set(0, 0.05, -0.49);
  gBarrel.castShadow = true; addOutline(gBarrel, 1.1); gun.add(gBarrel);
  const gTip = new T.Mesh(NG.cyl, teamMat);
  gTip.scale.set(0.068, 0.08, 0.068); gTip.rotation.x = Math.PI / 2; gTip.position.set(0, 0.05, -0.65);
  addOutline(gTip, 1.1); gun.add(gTip);

  // 初始姿态
  armL.rotation.set(0.15, 0, -0.3);
  armR.rotation.set(1.15, 0, -0.3);

  // 只让体积较大的部件投射阴影，降低阴影绘制开销
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material === OUTLINE_MAT) { o.castShadow = false; return; }
    const geo = o.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const r = geo.boundingSphere ? geo.boundingSphere.radius : 1;
    const sMax = Math.max(o.scale.x, o.scale.y, o.scale.z) * r;
    if (sMax < 0.2) o.castShadow = false;
  });

  return {
    root, upper, head, legL, legR, armL, armR, tail, gun,
    gunBaseZ, scarfTail1, scarfTail2,
  };
}

/* ============================================================
   生化奶龙模型：参照用户提供的奶龙造型
   矮胖梨形身体 / 大肚皮 / 粗壮分开的腿 / 小短手前伸 /
   小圆头+小眼睛+微笑 / 无头带围巾 / 病态黄绿色
   ============================================================ */
function buildZombieNailong() {
  const M = getNailongMats();
  const root = new T.Group();

  // 粗壮分开的短腿（外八站姿）
  function makeLeg(side) {
    const pivot = new T.Group();
    pivot.position.set(side * 0.3, 0.42, 0.02);
    capsulePart(pivot, M.zBody, side * 0.035, -0.13, 0, 0.2, 0.16, 1.055);
    const foot = ellipsoid(pivot, M.zBody, side * 0.075, -0.31, -0.09, 0.235, 0.12, 0.27, 1.055);
    foot.rotation.y = side * 0.18;
    for (const cx of [-0.1, 0, 0.1]) {
      ellipsoid(pivot, M.zClaw, side * 0.075 + cx, -0.335, -0.305, 0.048, 0.05, 0.065, 0);
    }
    root.add(pivot);
    return pivot;
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  const upper = new T.Group();
  root.add(upper);

  // 梨形大身体 / 奶油色大肚皮
  ellipsoid(upper, M.zBody, 0, 0.8, 0, 0.56, 0.57, 0.5, 1.05);
  const lower = ellipsoid(upper, M.zBody, 0, 0.58, 0, 0.5, 0.32, 0.46, 0);
  lower.castShadow = false;
  const belly = ellipsoid(upper, M.zBelly, 0, 0.68, -0.285, 0.44, 0.43, 0.25, 0);
  belly.castShadow = false;

  // 小尾巴
  const tail = new T.Group();
  tail.position.set(0, 0.62, 0.46);
  upper.add(tail);
  const tailMesh = new T.Mesh(NG.cone, M.zBody);
  tailMesh.scale.set(0.15, 0.33, 0.15);
  tailMesh.position.set(0, 0.04, 0.16);
  tailMesh.rotation.x = 1.45;
  tailMesh.castShadow = true; addOutline(tailMesh, 1.06); tail.add(tailMesh);

  // 小圆头（相对身体更小，符合参考图）
  const head = new T.Group();
  head.position.set(0, 1.42, -0.02);
  upper.add(head);
  ellipsoid(head, M.zBody, 0, 0, 0, 0.43, 0.42, 0.42, 1.055);
  ellipsoid(head, M.zMuzzle, 0, -0.09, -0.31, 0.32, 0.23, 0.19, 0);

  // 小眼睛（黑眼眶 + 绿虹膜 + 高光）
  for (const sx of [-1, 1]) {
    ellipsoid(head, M.eyeRim, sx * 0.165, 0.09, -0.355, 0.105, 0.115, 0.05, 0);
    ellipsoid(head, M.iris, sx * 0.165, 0.088, -0.374, 0.083, 0.093, 0.043, 0);
    ellipsoid(head, M.pupil, sx * 0.165, 0.084, -0.395, 0.05, 0.058, 0.03, 0);
    ellipsoid(head, M.white, sx * 0.165 - 0.026, 0.11, -0.42, 0.022, 0.027, 0.016, 0);
  }
  // 小鼻孔
  ellipsoid(head, M.nostril, -0.045, -0.035, -0.485, 0.016, 0.012, 0.012, 0);
  ellipsoid(head, M.nostril, 0.045, -0.035, -0.485, 0.016, 0.012, 0.012, 0);
  // 微笑嘴
  const smileGeo = new T.TorusGeometry(0.09, 0.014, 6, 14, Math.PI * 0.72);
  smileGeo.rotateZ(Math.PI * 1.14);
  const smile = new T.Mesh(smileGeo, M.mouth);
  smile.position.set(0, -0.13, -0.48);
  head.add(smile);

  // 小短手 + 金刚狼三根金属利爪
  function makeArm(side) {
    const pivot = new T.Group();
    pivot.position.set(side * 0.52, 0.98, -0.01);
    capsulePart(pivot, M.zBody, 0, -0.15, 0, 0.11, 0.14, 1.07);
    ellipsoid(pivot, M.zBody, 0, -0.29, -0.02, 0.115, 0.115, 0.11, 1.07);
    // 手背护甲
    ellipsoid(pivot, M.adamantiumEdge, 0, -0.3, -0.06, 0.12, 0.075, 0.085, 0);
    // 三根可伸缩金属利爪（从手背向前伸出）
    const claws = new T.Group();
    claws.position.set(0, -0.3, -0.1);
    for (let i = 0; i < 3; i++) {
      const cx = (i - 1) * 0.075;
      const blade = new T.Mesh(new T.ConeGeometry(0.03, 0.42, 8), M.adamantium);
      blade.rotation.x = -Math.PI / 2;
      blade.position.set(cx, 0, -0.2);
      blade.castShadow = true; addOutline(blade, 1.1); claws.add(blade);
      const tip = new T.Mesh(new T.ConeGeometry(0.016, 0.12, 8), M.adamantiumEdge);
      tip.rotation.x = -Math.PI / 2; tip.position.set(cx, 0, -0.46); claws.add(tip);
    }
    pivot.add(claws);
    upper.add(pivot);
    return { pivot, claws };
  }
  const armL = makeArm(-1), armR = makeArm(1);
  armL.pivot.rotation.set(0.2, 0, -0.35);
  armR.pivot.rotation.set(1.05, 0, -0.28);

  // 动画接口占位：僵尸没有枪和围巾
  const dummy = new T.Group();
  upper.add(dummy);

  // 只让大部件投射阴影
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material === OUTLINE_MAT) { o.castShadow = false; return; }
    const geo = o.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const r = geo.boundingSphere ? geo.boundingSphere.radius : 1;
    if (Math.max(o.scale.x, o.scale.y, o.scale.z) * r < 0.2) o.castShadow = false;
  });

  return {
    root, upper, head, legL, legR, tail, zombie: true,
    armL: armL.pivot, armR: armR.pivot, clawL: armL.claws, clawR: armR.claws,
    gun: dummy, gunBaseZ: 0, scarfTail1: dummy, scarfTail2: dummy,
  };
}

/* 奶龙动画：run 0..1，bot.recoil / bot.flinch 由战斗逻辑驱动 */
function animateNailong(bot, dt, time) {
  const p = bot.parts;
  const moving = bot.moveAmt > 0.08;
  const r = clamp(bot.moveAmt, 0, 1);
  if (moving) bot.animPhase += dt * (6.2 + r * 5.2);
  const ph = bot.animPhase;
  const sw = Math.sin(ph), sw2 = Math.sin(ph * 2);
  const idle = time * 2.1 + bot.phase;
  const rec = bot.recoil || 0;
  const flinch = bot.flinch || 0;

  p.legL.rotation.x = sw * 0.85 * r;
  p.legR.rotation.x = -sw * 0.85 * r;
  p.upper.position.y = (moving ? Math.abs(sw2) * 0.055 * r : 0) + Math.sin(idle) * 0.02;
  p.upper.rotation.z = sw * 0.055 * r;
  p.upper.rotation.x = 0.085 * r + Math.sin(idle) * 0.012 - flinch * 0.3;
  p.head.rotation.z = -sw * 0.045 * r + Math.sin(idle * 0.7) * 0.035;
  p.head.rotation.x = Math.sin(idle * 0.9) * 0.02 - flinch * 0.18 + (bot.shootingT > 0 ? 0.05 : 0);
  p.tail.rotation.y = Math.sin(time * 3.6 + bot.phase) * 0.4 + sw * 0.25 * r;
  p.tail.rotation.x = Math.sin(time * 2.3 + bot.phase) * 0.1;
  if (p.zombie) {
    // 生化奶龙：金刚狼利爪 + 挥爪攻击动作
    p.legL.rotation.x = sw * 0.62 * r;
    p.legR.rotation.x = -sw * 0.62 * r;
    let swing = 0;
    if (bot.clawSwingAt > 0) {
      const ct = (time - bot.clawSwingAt) / 0.42;
      if (ct >= 0 && ct < 1) swing = Math.sin(ct * Math.PI);
      else if (ct >= 1) bot.clawSwingAt = 0;
    }
    const dir = bot.clawSwingDir || 1;
    p.armL.rotation.x = 0.2 + (moving ? sw * 0.5 * r : Math.sin(idle) * 0.06) + (dir < 0 ? swing * 1.1 : 0);
    p.armL.rotation.z = -0.35 + (dir < 0 ? swing * 0.9 : 0);
    p.armL.rotation.y = dir < 0 ? -swing * 1.0 : 0;
    p.armR.rotation.x = 1.05 + (moving ? sw * 0.3 * r : 0) + rec * 0.25 + (dir > 0 ? swing * 1.1 : 0);
    p.armR.rotation.z = -0.28 + (dir > 0 ? -swing * 0.9 : 0);
    p.armR.rotation.y = dir > 0 ? swing * 1.0 : 0;
    // 挥爪时爪子前伸更明显
    if (p.clawL) p.clawL.position.z = -0.1 - (dir < 0 ? swing * 0.16 : 0);
    if (p.clawR) p.clawR.position.z = -0.1 - (dir > 0 ? swing * 0.16 : 0);
    p.head.rotation.x += 0.06 + swing * 0.12;
  } else {
    p.armL.rotation.x = 0.15 + (moving ? sw * 0.75 * r : Math.sin(idle) * 0.07);
    p.armL.rotation.z = -0.3 - (moving ? 0.08 * r : 0);
    p.armR.rotation.x = 1.15 - rec * 0.14;
    p.armR.rotation.z = -0.3;
  }
  p.gun.position.z = p.gunBaseZ + rec * 0.07;
  p.gun.rotation.x = -rec * 0.12;
  p.scarfTail1.rotation.x = -0.5 - r * 0.35 + Math.sin(time * 7 + bot.phase) * 0.12 * r;
  p.scarfTail2.rotation.x = -0.45 - r * 0.3 + Math.sin(time * 7.6 + bot.phase + 1) * 0.12 * r;
}

/* ============================================================
   第一人称武器视图模型（独立武器场景，防止穿墙）
   ============================================================ */
const VIEWMODELS = [];

function viewLimb(parent, p1, p2, radius, mat, bandMat) {
  const a = new T.Vector3(p1[0], p1[1], p1[2]);
  const b = new T.Vector3(p2[0], p2[1], p2[2]);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const geo = new T.CylinderGeometry(radius, radius * 0.9, len, 12);
  const m = new T.Mesh(geo, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
  addOutline(m, 1.1);
  parent.add(m);
  // 手
  const hand = new T.Mesh(NG.sphere, mat);
  hand.scale.setScalar(radius * 1.32); hand.position.copy(b); addOutline(hand, 1.08); parent.add(hand);
  // 护腕
  const wPos = a.clone().lerp(b, 0.78);
  const band = new T.Mesh(new T.CylinderGeometry(radius * 1.16, radius * 1.16, len * 0.14, 12), bandMat);
  band.position.copy(wPos);
  band.quaternion.copy(m.quaternion);
  addOutline(band, 1.08);
  parent.add(band);
  return m;
}

function buildRifleView() {
  const g = new T.Group();
  const cyan = toonMat(0x2fd3ff), pink = toonMat(0xff6fa5), yellow = toonMat(0xffd23f),
    coral = toonMat(0xff5d6d), purple = toonMat(0x8b5cf6), cream = toonMat(0xfff1c9), dark = toonMat(0x2a3563);
  const armMat = toonMat(0xffd23f), armBand = toonMat(0x2f8cff);

  const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    addEdges(m, 30); g.add(m); return m;
  };
  const cyl = (r, len, mat, x, y, z) => {
    const geo = new T.CylinderGeometry(r, r, len, 16); geo.rotateX(Math.PI / 2);
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); addOutline(m, 1.1); g.add(m); return m;
  };
  // 机匣主体
  box(0.12, 0.13, 0.34, cyan, 0, 0, -0.02);
  box(0.128, 0.045, 0.24, cream, 0, 0.082, -0.05);
  box(0.05, 0.03, 0.34, yellow, 0, 0.118, -0.09);
  // 侧面装饰板
  box(0.012, 0.075, 0.16, cream, -0.063, 0.0, 0.03);
  box(0.012, 0.045, 0.12, pink, -0.063, -0.045, -0.11);
  // 枪管 + 枪口
  cyl(0.04, 0.38, yellow, 0, 0.025, -0.42);
  cyl(0.056, 0.07, cream, 0, 0.025, -0.5);
  cyl(0.062, 0.085, coral, 0, 0.025, -0.595);
  cyl(0.03, 0.05, dark, 0, 0.025, -0.65);
  // 泡泡罐
  const tank = new T.Mesh(NG.sphere, pink);
  tank.scale.set(0.062, 0.072, 0.2); tank.position.set(0, -0.052, -0.33); addOutline(tank, 1.1); g.add(tank);
  const cap = new T.Mesh(new T.CylinderGeometry(0.034, 0.034, 0.07, 12), yellow);
  cap.rotation.x = Math.PI / 2; cap.position.set(0, -0.052, -0.555); addOutline(cap, 1.12); g.add(cap);
  // 弹匣 / 握把 / 枪托
  box(0.075, 0.2, 0.1, cream, 0, -0.13, -0.02, 0.22);
  box(0.07, 0.16, 0.1, coral, 0, -0.13, 0.115, -0.3);
  box(0.085, 0.105, 0.25, purple, 0, -0.04, 0.275);
  box(0.095, 0.04, 0.16, yellow, 0, 0.025, 0.27);
  box(0.092, 0.12, 0.035, coral, 0, -0.04, 0.405);
  // 幽灵环照门 + 准星
  const ring = new T.Mesh(new T.TorusGeometry(0.03, 0.009, 8, 18), coral);
  ring.position.set(0, 0.168, 0.085); addOutline(ring, 1.12); g.add(ring);
  // 贴纸
  const star = new T.Mesh(new T.CircleGeometry(0.035, 5), basicMat(0xff5d6d));
  star.position.set(-0.0705, 0.004, 0.03); star.rotation.y = -Math.PI / 2; g.add(star);
  // 奶龙手臂
  viewLimb(g, [0.2, -0.38, 0.42], [0.018, -0.115, 0.125], 0.046, armMat, armBand);
  viewLimb(g, [-0.36, -0.4, 0.3], [-0.006, -0.075, -0.31], 0.046, armMat, armBand);

  return { group: g, muzzleLocal: new T.Vector3(0, 0.025, -0.69) };
}

function buildShotgunView() {
  const g = new T.Group();
  const yellow = toonMat(0xffc531), coral = toonMat(0xff5d6d), cyan = toonMat(0x2fd3ff),
    purple = toonMat(0x9b6bff), mint = toonMat(0x38e0b0), cream = toonMat(0xfff1c9), dark = toonMat(0x2a3563);
  const armMat = toonMat(0xffd23f), armBand = toonMat(0x2f8cff);

  const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    addEdges(m, 30); g.add(m); return m;
  };
  const cyl = (r, len, mat, x, y, z) => {
    const geo = new T.CylinderGeometry(r, r, len, 18); geo.rotateX(Math.PI / 2);
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); addOutline(m, 1.09); g.add(m); return m;
  };
  // 机匣
  box(0.15, 0.14, 0.34, yellow, 0, 0, -0.03);
  box(0.16, 0.05, 0.24, cream, 0, 0.086, -0.05);
  box(0.012, 0.07, 0.14, cream, -0.078, 0.0, 0.04);
  // 粗枪管 + 彩虹环
  cyl(0.066, 0.46, coral, 0, 0.045, -0.43);
  cyl(0.074, 0.05, cyan, 0, 0.045, -0.3);
  cyl(0.074, 0.05, purple, 0, 0.045, -0.42);
  cyl(0.074, 0.05, mint, 0, 0.045, -0.54);
  cyl(0.082, 0.075, yellow, 0, 0.045, -0.64);
  cyl(0.046, 0.055, dark, 0, 0.045, -0.695);
  // 泵动护木
  box(0.148, 0.11, 0.22, cyan, 0, -0.05, -0.35);
  box(0.156, 0.03, 0.17, dark, 0, -0.115, -0.35);
  // 握把 / 枪托
  box(0.075, 0.16, 0.1, coral, 0, -0.13, 0.11, -0.26);
  box(0.105, 0.12, 0.27, cream, 0, -0.025, 0.285, 0.08);
  box(0.12, 0.045, 0.22, coral, 0, 0.048, 0.285, 0.08);
  box(0.11, 0.135, 0.035, purple, 0, -0.025, 0.42, 0.08);
  // 幽灵环照门 + 准星
  const ring = new T.Mesh(new T.TorusGeometry(0.03, 0.009, 8, 18), purple);
  ring.position.set(0, 0.168, 0.085); addOutline(ring, 1.12); g.add(ring);
  // 贴纸
  const star = new T.Mesh(new T.CircleGeometry(0.038, 5), basicMat(0xff5d6d));
  star.position.set(-0.0845, 0.004, 0.04); star.rotation.y = -Math.PI / 2; g.add(star);
  // 奶龙手臂
  viewLimb(g, [0.22, -0.39, 0.44], [0.022, -0.12, 0.12], 0.048, armMat, armBand);
  viewLimb(g, [-0.38, -0.41, 0.28], [-0.006, -0.09, -0.35], 0.048, armMat, armBand);

  return { group: g, muzzleLocal: new T.Vector3(0, 0.045, -0.73) };
}

function buildSniperView() {
  const g = new T.Group();
  const purple = toonMat(0x9b6bff), pink = toonMat(0xff6fa5), cyan = toonMat(0x2fd3ff),
    yellow = toonMat(0xffd23f), cream = toonMat(0xfff1c9), dark = toonMat(0x2a3563), mint = toonMat(0x38e0b0);
  const armMat = toonMat(0xffd23f), armBand = toonMat(0x2f8cff);
  const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    addEdges(m, 30); g.add(m); return m;
  };
  const cyl = (r, len, mat, x, y, z) => {
    const geo = new T.CylinderGeometry(r, r, len, 16); geo.rotateX(Math.PI / 2);
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); addOutline(m, 1.1); g.add(m); return m;
  };
  // 细长机匣与超长枪管
  box(0.12, 0.13, 0.4, purple, 0, 0, 0);
  box(0.128, 0.04, 0.3, cream, 0, 0.084, -0.02);
  cyl(0.032, 0.72, mint, 0, 0.035, -0.63);
  cyl(0.045, 0.05, yellow, 0, 0.035, -0.94);
  cyl(0.052, 0.08, pink, 0, 0.035, -1.02);
  cyl(0.024, 0.06, dark, 0, 0.035, -1.08);
  // 大瞄准镜
  cyl(0.072, 0.34, dark, 0, 0.205, -0.12);
  cyl(0.078, 0.05, cyan, 0, 0.205, -0.29);
  cyl(0.078, 0.05, yellow, 0, 0.205, 0.05);
  const lens = new T.Mesh(new T.CircleGeometry(0.062, 20), basicMat(0x9ff4ff));
  lens.position.set(0, 0.205, -0.306); lens.rotation.y = Math.PI; g.add(lens);
  box(0.03, 0.07, 0.05, dark, 0, 0.135, -0.11);
  box(0.03, 0.07, 0.05, dark, 0, 0.135, 0.06);
  // 弹仓 / 握把 / 枪托
  const mag = box(0.075, 0.16, 0.11, yellow, 0, -0.12, -0.02, 0.14);
  box(0.075, 0.16, 0.11, pink, 0, -0.125, 0.14, -0.3);
  box(0.09, 0.1, 0.3, cream, 0, -0.025, 0.33, 0.06);
  box(0.1, 0.04, 0.2, purple, 0, 0.03, 0.34, 0.06);
  box(0.105, 0.12, 0.04, pink, 0, -0.02, 0.48, 0.06);
  // 奶龙手臂
  viewLimb(g, [0.2, -0.4, 0.45], [0.018, -0.12, 0.16], 0.046, armMat, armBand);
  viewLimb(g, [-0.36, -0.42, 0.34], [-0.006, -0.075, -0.42], 0.046, armMat, armBand);
  return { group: g, muzzleLocal: new T.Vector3(0, 0.035, -1.14) };
}

function buildKnifeView() {
  const g = new T.Group();
  const blade = toonMat(0xfff1c9), edge = toonMat(0x8ff7ff), pink = toonMat(0xff6fa5),
    purple = toonMat(0x9b6bff), yellow = toonMat(0xffd23f), dark = toonMat(0x2a3563);
  const armMat = toonMat(0xffd23f), armBand = toonMat(0x2f8cff);
  // 匕首刀身（朝前的扁平锥体 + 彩虹刀刃）
  const bladeGeo = new T.ConeGeometry(0.075, 0.46, 4);
  bladeGeo.rotateX(-Math.PI / 2);
  const b = new T.Mesh(bladeGeo, blade);
  b.position.set(0, 0, -0.34); b.rotation.z = Math.PI / 4;
  addOutline(b, 1.1); g.add(b);
  const edgeGeo = new T.ConeGeometry(0.035, 0.42, 4);
  edgeGeo.rotateX(-Math.PI / 2);
  const e = new T.Mesh(edgeGeo, edge);
  e.position.set(0.018, 0.014, -0.34); e.rotation.z = Math.PI / 4;
  g.add(e);
  // 护手与握柄
  const guard = new T.Mesh(new T.BoxGeometry(0.24, 0.04, 0.07), yellow);
  guard.position.set(0, 0, -0.09); addEdges(guard, 30); g.add(guard);
  const grip = new T.Mesh(new T.CylinderGeometry(0.038, 0.045, 0.2, 12), dark);
  grip.rotation.x = Math.PI / 2; grip.position.set(0, 0, 0.03); addOutline(grip, 1.1); g.add(grip);
  const pommel = new T.Mesh(new T.SphereGeometry(0.05, 12, 8), pink);
  pommel.position.set(0, 0, 0.14); addOutline(pommel, 1.1); g.add(pommel);
  // 奶龙握刀的手臂
  viewLimb(g, [0.22, -0.42, 0.46], [0.01, -0.02, 0.05], 0.05, armMat, armBand);
  return { group: g, muzzleLocal: new T.Vector3(0, 0, -0.55), noFlash: true };
}

function buildClawView() {
  const g = new T.Group();
  const armMat = toonMat(0xd8dd62), metal = toonMat(0xd8e2f0), edge = toonMat(0x8fa6c8), band = toonMat(0x2f8cff);
  // 变异奶龙的手臂 + 三根金刚狼利爪
  viewLimb(g, [0.26, -0.5, 0.42], [0.05, -0.2, -0.05], 0.06, armMat, band);
  const hand = new T.Mesh(NG.sphere, metal);
  hand.scale.set(0.12, 0.08, 0.16); hand.position.set(0.05, -0.18, -0.1); addOutline(hand, 1.08); g.add(hand);
  for (let i = 0; i < 3; i++) {
    const cx = 0.05 + (i - 1) * 0.085;
    const blade = new T.Mesh(new T.ConeGeometry(0.038, 0.5, 10), metal);
    blade.rotation.x = -Math.PI / 2; blade.position.set(cx, -0.17, -0.42);
    blade.castShadow = true; addOutline(blade, 1.1); g.add(blade);
    const tip = new T.Mesh(new T.ConeGeometry(0.02, 0.16, 10), edge);
    tip.rotation.x = -Math.PI / 2; tip.position.set(cx, -0.17, -0.72); g.add(tip);
  }
  return { group: g, muzzleLocal: new T.Vector3(0.05, -0.17, -0.78), noFlash: true };
}

function initViewmodels() {
  const defs = [buildRifleView(), buildShotgunView(), buildSniperView(), buildKnifeView(), buildClawView()];
  defs.forEach((d) => {
    d.group.visible = false;
    d.group.scale.setScalar(0.85);
    const flashMat = new T.MeshBasicMaterial({ map: TEX.burst, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide });
    const flash = new T.Mesh(new T.PlaneGeometry(0.46, 0.46), flashMat);
    flash.position.copy(d.muzzleLocal); flash.position.z -= 0.04;
    flash.visible = false; flash.renderOrder = 20;
    d.group.add(flash);
    // 暴走状态下的金色光环
    const auraMat = new T.SpriteMaterial({ map: TEX.glow, color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: T.AdditiveBlending });
    const aura = new T.Sprite(auraMat);
    aura.scale.set(1.75, 1.5, 1); aura.position.set(0, -0.02, -0.3); aura.visible = false; aura.renderOrder = 4;
    d.group.add(aura);
    weaponScene.add(d.group);
    VIEWMODELS.push({ group: d.group, muzzleLocal: d.muzzleLocal, flash, flashMat, aura, auraMat, noFlash: !!d.noFlash });
  });
}
