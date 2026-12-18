/* ============================================================
   场景 / 地图（仿穿越火线“运输船”）/ 物理碰撞 / 寻路网格
   ============================================================ */
let renderer = null, scene = null, camera = null, weaponScene = null, weaponCamera = null;
let oceanMat = null;
let sunLight = null;
let hemiLight = null;
let skyMat = null;
let pixelRatioCap = 2;
const ambientUpdaters = [];
const flags = [];
const solids = [];
const supports = [];
const MAPDATA = { containers: [], crates: [], platforms: [], ramps: [], barrels: [] };
let NAV = null;
let mapRoot = null;
let currentMapKey = 'ship';
let currentMap = null;
let envUpdaterCount = 0;
const SUN_DIR = new T.Vector3(38, 55, 26).normalize();

/* ---------------- 渲染器与场景 ---------------- */
function initRenderer() {
  if (T.ColorManagement) T.ColorManagement.legacyMode = false;
  const canvas = $('game-canvas');
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.autoClear = false;
  MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  initMaterials();

  scene = new T.Scene();
  scene.fog = new T.Fog(0xbfeeff, 110, 380);

  camera = new T.PerspectiveCamera(CFG.baseFov, window.innerWidth / window.innerHeight, 0.05, 1000);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  weaponScene = new T.Scene();
  weaponCamera = new T.PerspectiveCamera(CFG.weaponFov, window.innerWidth / window.innerHeight, 0.01, 20);
}

function initLights() {
  const hemi = new T.HemisphereLight(0xd9f4ff, 0xffd7a8, 0.92);
  hemiLight = hemi;
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff1d0, 1.28);
  sunLight = sun;
  sun.position.copy(SUN_DIR).multiplyScalar(95);
  sun.target.position.set(0, 0, 0);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -54;
  sun.shadow.camera.right = 54;
  sun.shadow.camera.top = 54;
  sun.shadow.camera.bottom = -54;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 200;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  // 武器场景灯光
  const wHemi = new T.HemisphereLight(0xdff2ff, 0x7f9fe0, 0.62);
  weaponScene.add(wHemi);
  const wDir = new T.DirectionalLight(0xfff6e6, 0.95);
  wDir.position.set(1.2, 2.0, 1.8);
  weaponScene.add(wDir);
  const wFill = new T.DirectionalLight(0xbfe4ff, 0.38);
  wFill.position.set(-2.0, 0.6, 1.0);
  weaponScene.add(wFill);
}

/* ---------------- 天空与海面 ---------------- */
function buildSkyAndSea() {
  skyMat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: {
      topColor: { value: new T.Color(0x2f9bff) },
      midColor: { value: new T.Color(0x6fd2ff) },
      horizonColor: { value: new T.Color(0xc8f3ff) },
      sunColor: { value: new T.Color(0xfff0b0) },
      sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.18, h));
        col = mix(col, topColor, smoothstep(0.14, 0.62, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * (pow(s, 240.0) * 1.2 + pow(s, 14.0) * 0.22);
        col = mix(horizonColor, col, smoothstep(-0.04, 0.015, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(460, 32, 18), skyMat);
  sky.renderOrder = -10;
  scene.add(sky);

  // 卡通太阳
  const sunDisc = new T.Mesh(new T.CircleGeometry(24, 32), basicMat(0xfff6c4, { fog: false }));
  sunDisc.position.copy(SUN_DIR).multiplyScalar(430);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);
  const sunHalo = new T.Mesh(new T.RingGeometry(27, 40, 40), basicMat(0xffe680, { fog: false, transparent: true, opacity: 0.4 }));
  sunHalo.position.copy(SUN_DIR).multiplyScalar(432);
  sunHalo.lookAt(0, 0, 0);
  scene.add(sunHalo);

  // 海面
  oceanMat = new T.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      cDeep: { value: new T.Color(0x168ad2) },
      cMid: { value: new T.Color(0x24b4e6) },
      cLight: { value: new T.Color(0x5fdcf5) },
      cFoam: { value: new T.Color(0xf4fdff) },
      cHorizon: { value: new T.Color(0xc8f3ff) },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 cDeep; uniform vec3 cMid; uniform vec3 cLight; uniform vec3 cFoam; uniform vec3 cHorizon;
      varying vec3 vWorld;
      float wave(vec2 p, float t){
        return sin(p.x * 0.18 + t * 0.9) * 0.5 + sin(p.y * 0.15 - t * 0.75 + p.x * 0.05) * 0.5 + sin((p.x + p.y) * 0.09 + t * 0.5) * 0.4;
      }
      void main(){
        vec2 p = vWorld.xz; float t = uTime;
        float w = wave(p, t);
        float band = smoothstep(-0.38, 0.38, w);
        vec3 col = mix(cDeep, cMid, band);
        col = mix(col, cLight, smoothstep(0.42, 0.98, w) * 0.8);
        // 卡通波纹线
        float s1 = sin(p.x * 0.26 + p.y * 0.11 + t * 1.1 + sin(p.y * 0.2 + t * 0.4) * 1.5);
        col = mix(col, cFoam, smoothstep(0.93, 0.995, s1) * 0.5);
        float s2 = sin(p.x * 0.48 - p.y * 0.23 - t * 1.35 + sin(p.x * 0.15 - t * 0.5) * 1.2);
        col = mix(col, cFoam, smoothstep(0.965, 0.998, s2) * 0.42);
        // 船体周围浪花环
        vec2 q = (p - vec2(0.0, 3.0)) / vec2(21.2, 53.0);
        float ang = atan(q.y, q.x);
        float wob = sin(ang * 24.0 + t * 1.8) * 0.016 + sin(ang * 9.0 - t * 1.1) * 0.022;
        float d = length(q) + wob;
        float ring = smoothstep(0.03, 0.0, abs(d - 1.02));
        float ring2 = smoothstep(0.018, 0.0, abs(d - 1.065)) * 0.55;
        col = mix(col, cFoam, clamp(ring + ring2, 0.0, 0.92));
        // 远处融入地平线
        float dist = length(vWorld.xz - cameraPosition.xz);
        col = mix(col, cHorizon, smoothstep(150.0, 400.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const ocean = new T.Mesh(new T.PlaneGeometry(1000, 1000, 1, 1), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -2.55;
  scene.add(ocean);
  ambientUpdaters.push((t) => { oceanMat.uniforms.uTime.value = t; });

  // 云朵（InstancedMesh，一次绘制）
  const cloudGeo = new T.SphereGeometry(1, 12, 9);
  const cloudMat = toonMat(0xffffff);
  const cloudDefs = [
    [-110, 46, -150, 8.5], [60, 52, -180, 9.5], [150, 40, -60, 7.5], [-170, 42, 10, 8],
    [125, 48, 95, 8.5], [-75, 55, 145, 9], [5, 64, -95, 6.5], [-150, 58, -80, 7.5], [180, 56, 35, 8],
  ];
  const puffs = [[0, 0, 0, 5.5], [4.4, -0.7, 0.4, 4.3], [-4.6, -0.9, 0, 4.0], [2.2, 1.9, 0.2, 3.7], [-2.3, 1.5, 0.3, 3.3]];
  const cloudInst = new T.InstancedMesh(cloudGeo, cloudMat, cloudDefs.length * puffs.length);
  cloudInst.frustumCulled = false;
  scene.add(cloudInst);
  const cloudObjs = cloudDefs.map(([x, y, z, s]) => ({ x, y, z, s: s / 8, sp: rand(0.5, 1.2) }));
  const cloudDummy = new T.Object3D();
  const updateClouds = (dt) => {
    for (let ci = 0; ci < cloudObjs.length; ci++) {
      const c = cloudObjs[ci];
      c.x += c.sp * dt;
      if (c.x > 230) c.x = -230;
      for (let pi = 0; pi < puffs.length; pi++) {
        const p = puffs[pi];
        cloudDummy.position.set(c.x + p[0] * c.s, c.y + p[1] * c.s, c.z + p[2] * c.s);
        cloudDummy.scale.set(p[3] * c.s, p[3] * 0.7 * c.s, p[3] * c.s);
        cloudDummy.updateMatrix();
        cloudInst.setMatrixAt(ci * puffs.length + pi, cloudDummy.matrix);
      }
    }
    cloudInst.instanceMatrix.needsUpdate = true;
  };
  updateClouds(0);
  ambientUpdaters.push((t, dt) => updateClouds(dt));

  // 远处小岛
  const islandMat = toonMat(0x58c874), islandMat2 = toonMat(0x46b565), sandMat = toonMat(0xffe0a0);
  const islandDefs = [[-205, -125, 34, 17], [215, -75, 28, 14], [-140, 185, 30, 15], [160, 175, 24, 11]];
  for (const [x, z, r, h] of islandDefs) {
    const grp = new T.Group();
    const sand = new T.Mesh(new T.CylinderGeometry(r * 1.15, r * 1.3, 2.2, 12), sandMat);
    sand.position.y = 0; grp.add(sand);
    const hill = new T.Mesh(new T.ConeGeometry(r, h, 8), islandMat);
    hill.position.y = h / 2 + 0.8; hill.rotation.y = rand(0, 3); grp.add(hill);
    const hill2 = new T.Mesh(new T.ConeGeometry(r * 0.55, h * 0.75, 7), islandMat2);
    hill2.position.set(r * 0.42, h * 0.35 + 0.8, -r * 0.15); grp.add(hill2);
    grp.position.set(x, -2.4, z);
    scene.add(grp);
  }

  // 海鸥
  const gullMat = toonMat(0xffffff);
  const gullBeak = toonMat(0xffb02e);
  for (let i = 0; i < 6; i++) {
    const g = new T.Group();
    const body = new T.Mesh(new T.SphereGeometry(1, 8, 6), gullMat);
    body.scale.set(0.16, 0.14, 0.42); g.add(body);
    const wl = new T.Mesh(new T.BoxGeometry(1.1, 0.04, 0.34), gullMat); wl.position.x = -0.56; g.add(wl);
    const wr = new T.Mesh(new T.BoxGeometry(1.1, 0.04, 0.34), gullMat); wr.position.x = 0.56; g.add(wr);
    const cx = rand(-12, 12), cz = rand(-18, 14), radius = rand(16, 34), height = rand(16, 27);
    const speed = rand(0.18, 0.32), ph = rand(0, 6.28);
    scene.add(g);
    ambientUpdaters.push((t) => {
      const a = ph + t * speed;
      g.position.set(cx + Math.cos(a) * radius, height + Math.sin(t * 0.7 + ph) * 1.6, cz + Math.sin(a) * radius);
      g.rotation.y = -a;
      const flap = Math.sin(t * 8 + ph) * 0.55;
      wl.rotation.z = -flap; wr.rotation.z = flap;
    });
  }

  // 海面上的大黄鸭
  const ducks = [];
  for (const [x, y, z, sc, rot] of [[33, -2.4, 15, 2.0, -1.15], [-35, -2.45, -17, 1.6, 1.25], [22, -2.45, -34, 1.25, -0.7]]) {
    const d = makeRubberDuck();
    d.position.set(x, y, z); d.scale.setScalar(sc); d.rotation.y = rot;
    scene.add(d);
    ducks.push({ grp: d, baseY: y, ph: rand(0, 6.28) });
  }
  ambientUpdaters.push((t) => {
    for (const d of ducks) {
      d.grp.position.y = d.baseY + Math.sin(t * 1.1 + d.ph) * 0.22;
      d.grp.rotation.z = Math.sin(t * 0.8 + d.ph) * 0.05;
      d.grp.rotation.x = Math.sin(t * 0.65 + d.ph * 1.3) * 0.035;
    }
  });
}

function makeRubberDuck() {
  const g = new T.Group();
  const yellow = toonMat(0xffd23f);
  const orange = toonMat(0xff8c2e);
  const body = new T.Mesh(new T.SphereGeometry(1, 18, 14), yellow);
  body.scale.set(1.45, 0.95, 1.9); body.position.y = 0.4; body.castShadow = false; addOutline(body, 1.035); g.add(body);
  const tail = new T.Mesh(new T.ConeGeometry(0.55, 1.1, 10), yellow);
  tail.position.set(0, 1.0, 1.7); tail.rotation.x = 0.85; addOutline(tail, 1.06); g.add(tail);
  const head = new T.Mesh(new T.SphereGeometry(0.92, 18, 14), yellow);
  head.position.set(0, 1.55, -1.05); addOutline(head, 1.04); g.add(head);
  const beak = new T.Mesh(new T.SphereGeometry(1, 14, 10), orange);
  beak.scale.set(0.62, 0.22, 0.52); beak.position.set(0, 1.42, -1.95); addOutline(beak, 1.06); g.add(beak);
  for (const sx of [-1, 1]) {
    const eye = new T.Mesh(new T.SphereGeometry(0.12, 10, 8), basicMat(0x1c2340));
    eye.position.set(sx * 0.46, 1.82, -1.68); g.add(eye);
    const wing = new T.Mesh(new T.SphereGeometry(1, 12, 8), yellow);
    wing.scale.set(0.3, 0.55, 0.95); wing.position.set(sx * 1.25, 0.5, 0.15); wing.rotation.z = sx * -0.25; addOutline(wing, 1.05); g.add(wing);
  }
  return g;
}

/* ============================================================
   船体 / 甲板 / 栏杆 / 船桥
   ============================================================ */
function addSolid(minX, maxX, minY, maxY, minZ, maxZ) {
  const s = { minX, maxX, minY, maxY, minZ, maxZ, dead: false };
  solids.push(s);
  return s;
}

function shipShape() {
  const s = new T.Shape();
  s.moveTo(-18.6, -46); s.lineTo(18.6, -46); s.lineTo(18.6, 30);
  s.quadraticCurveTo(18.2, 44, 0, 55);
  s.quadraticCurveTo(-18.2, 44, -18.6, 30);
  s.closePath();
  return s;
}
function addHullLayer(color, topY, depth) {
  const geo = new T.ExtrudeGeometry(shipShape(), { depth, bevelEnabled: false, curveSegments: 16 });
  geo.rotateX(Math.PI / 2);
  const m = new T.Mesh(geo, toonMat(color));
  m.position.y = topY;
  scene.add(m);
  return m;
}

function buildShip() {
  // 船体三层配色
  addHullLayer(0xfff1d6, -0.08, 0.64);
  addHullLayer(0xff5a5f, -0.72, 0.72);
  addHullLayer(0x2457b5, -1.44, 4.7);

  // 主甲板（木板）
  const deckTop = toonTexMat(TEX.makeDeck(8, 19));
  const deckSide = toonMat(0xc9954f);
  const deck = new T.Mesh(new T.BoxGeometry(32, 0.28, 76), [deckSide, deckSide, deckTop, deckSide, deckSide, deckSide]);
  deck.position.set(0, -0.14, 0);
  deck.receiveShadow = true;
  scene.add(deck);

  // 边界不可见碰撞墙
  addSolid(-18.5, -16, -2, 9, -40, 40);
  addSolid(16, 18.5, -2, 9, -40, 40);
  addSolid(-18.5, 18.5, -2, 9, -40, -38);
  addSolid(-18.5, 18.5, -2, 9, 38, 40);

  buildRailings();
  buildCentralCabin();
  buildPlatforms();
  buildBridgeAndBow();
  buildSpawnDecals(33.35, -33.35, 8.2);
}

function buildRailings() {
  const cream = toonMat(0xfff1d6), coral = toonMat(0xff5a5f), teal = toonMat(0x23b5c9);
  // 舷墙底座
  const baseMats = cream;
  const addBar = (w, h, d, x, y, z, mat) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
  };
  for (const sx of [-1, 1]) {
    addBar(0.28, 0.42, 76.3, sx * 15.96, 0.21, 0, baseMats);
    addBar(0.16, 0.13, 76.3, sx * 15.96, 1.15, 0, coral);
    addBar(0.08, 0.08, 76.3, sx * 15.96, 0.78, 0, cream);
    addBar(0.3, 0.07, 76.3, sx * 15.96, 0.42, 0, teal);
  }
  for (const sz of [-1, 1]) {
    addBar(32.2, 0.42, 0.28, 0, 0.21, sz * 37.96, baseMats);
    addBar(32.2, 0.13, 0.16, 0, 1.15, sz * 37.96, coral);
    addBar(32.2, 0.08, 0.08, 0, 0.78, sz * 37.96, cream);
    addBar(32.2, 0.07, 0.3, 0, 0.42, sz * 37.96, teal);
  }
  // 立柱 InstancedMesh
  const postGeo = new T.BoxGeometry(0.09, 0.68, 0.09);
  const posts = [];
  for (const sx of [-1, 1]) for (let z = -37; z <= 37.01; z += 2) posts.push([sx * 15.96, 0.76, z]);
  for (const sz of [-1, 1]) for (let x = -15; x <= 15.01; x += 2) posts.push([x, 0.76, sz * 37.96]);
  const inst = new T.InstancedMesh(postGeo, cream, posts.length);
  const dummy = new T.Object3D();
  posts.forEach((p, i) => { dummy.position.set(p[0], p[1], p[2]); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
  inst.instanceMatrix.needsUpdate = true;
  scene.add(inst);
}

function makePorthole(x, y, z, rotY) {
  const g = new T.Group();
  g.position.set(x, y, z); g.rotation.y = rotY;
  const outline = new T.Mesh(new T.RingGeometry(0.37, 0.43, 22), basicMat(0x1c2340));
  outline.position.z = 0.001; g.add(outline);
  const frame = new T.Mesh(new T.RingGeometry(0.27, 0.38, 22), basicMat(0xfff8e6));
  frame.position.z = 0.003; g.add(frame);
  const glass = new T.Mesh(new T.CircleGeometry(0.275, 22), basicMat(0x4fc6ff));
  glass.position.z = 0.002; g.add(glass);
  const shine = new T.Mesh(new T.CircleGeometry(0.085, 12), basicMat(0xd9f6ff));
  shine.position.set(-0.085, 0.09, 0.004); g.add(shine);
  scene.add(g);
}

function makeLifebuoy(x, y, z, rotY) {
  const g = new T.Group();
  g.position.set(x, y, z); g.rotation.y = rotY;
  const ring = new T.Mesh(new T.TorusGeometry(0.3, 0.095, 10, 20), toonMat(0xff5a4f));
  ring.castShadow = false; g.add(ring);
  for (let i = 0; i < 2; i++) {
    const seg = new T.Mesh(new T.BoxGeometry(0.12, 0.2, 0.2), basicMat(0xfff8e6));
    const a = i * Math.PI + Math.PI / 2;
    seg.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0);
    seg.rotation.z = a + Math.PI / 2;
    g.add(seg);
  }
  scene.add(g);
}

/* ---------------- 中央船舱 + 穿行通道 ---------------- */
function buildCentralCabin() {
  const HX = 4.6, HZ = 6.4, TW = 1.7, TH = 2.75, CH = 4.3;
  const cream = toonMat(0xfff1d6), teal = toonMat(0x23b5c9), coral = toonMat(0xff5a5f);
  const w = HX - TW; // 2.9
  for (const side of [-1, 1]) {
    const cx = side * (TW + w / 2);
    const box = new T.Mesh(new T.BoxGeometry(w, CH, HZ * 2), cream);
    box.position.set(cx, CH / 2, 0);
    box.castShadow = true; box.receiveShadow = true;
    addEdges(box, 40); scene.add(box);
    addSolid(cx - w / 2, cx + w / 2, 0, CH, -HZ, HZ);
    // 装饰腰带
    for (const [ty, mat, th] of [[1.2, teal, 0.22], [3.78, coral, 0.2]]) {
      const band = new T.Mesh(new T.BoxGeometry(w + 0.08, th, HZ * 2 + 0.08), mat);
      band.position.set(cx, ty, 0); scene.add(band);
    }
    // 外侧舷窗（面向两侧通道）
    for (const pz of [-4.2, 0, 4.2]) {
      makePorthole(side * (HX + 0.018), 2.58, pz, side > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    // 前后舷窗
    makePorthole(cx, 2.58, HZ + 0.018, 0);
    makePorthole(cx, 2.58, -HZ - 0.018, Math.PI);
    // 前后救生圈
    makeLifebuoy(cx, 1.78, HZ + 0.07, 0);
    makeLifebuoy(cx, 1.78, -HZ - 0.07, Math.PI);
  }

  // 通道上方横梁
  const topBox = new T.Mesh(new T.BoxGeometry(TW * 2, CH - TH, HZ * 2), cream);
  topBox.position.set(0, (TH + CH) / 2, 0);
  topBox.castShadow = true; topBox.receiveShadow = true;
  addEdges(topBox, 40); scene.add(topBox);
  addSolid(-TW, TW, TH, CH, -HZ, HZ);
  for (const sz of [-1, 1]) {
    const band = new T.Mesh(new T.BoxGeometry(TW * 2 + 0.08, 0.2, 0.1), coral);
    band.position.set(0, 3.02, sz * (HZ + 0.02)); scene.add(band);
  }

  // 招牌
  const signMat = new T.MeshBasicMaterial({ map: TEX.signNailong, transparent: true });
  for (const sz of [1, -1]) {
    const sign = new T.Mesh(new T.PlaneGeometry(2.8, 0.875), signMat);
    sign.position.set(0, 3.52, sz * (HZ + 0.025));
    if (sz < 0) sign.rotation.y = Math.PI;
    scene.add(sign);
  }

  // 通道内部
  const wallMat = toonTexMat(TEX.tunnelWall);
  for (const side of [-1, 1]) {
    const wall = new T.Mesh(new T.PlaneGeometry(HZ * 2, TH), wallMat);
    wall.position.set(side * (TW - 0.015), TH / 2, 0);
    wall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(wall);
  }
  const ceil = new T.Mesh(new T.PlaneGeometry(TW * 2, HZ * 2), basicMat(0x223650));
  ceil.position.set(0, TH - 0.015, 0); ceil.rotation.x = Math.PI / 2; scene.add(ceil);
  for (const lz of [-4.6, -1.5, 1.5, 4.6]) {
    const strip = new T.Mesh(new T.BoxGeometry(0.55, 0.07, 1.5), basicMat(0xfff1b8));
    strip.position.set(0, TH - 0.07, lz); scene.add(strip);
  }
  const tunnelLight = new T.PointLight(0xffe2a0, 0.8, 13, 2);
  tunnelLight.position.set(0, 2.25, 0);
  scene.add(tunnelLight);

  const floor = new T.Mesh(new T.PlaneGeometry(TW * 2, HZ * 2), new T.MeshBasicMaterial({ map: TEX.tunnelFloor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.016, 0); scene.add(floor);

  // 入口警示条
  const hzTex = TEX.hazard.clone(); hzTex.needsUpdate = true; hzTex.repeat.set(1.8, 1);
  const hzMat = new T.MeshBasicMaterial({ map: hzTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const sz of [-1, 1]) {
    const strip = new T.Mesh(new T.PlaneGeometry(TW * 2, 0.62), hzMat);
    strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.02, sz * (HZ + 0.34)); scene.add(strip);
  }

  // 屋顶
  const roofTrim = new T.Mesh(new T.BoxGeometry(10.0, 0.12, 13.8), cream);
  roofTrim.position.set(0, 4.36, 0); scene.add(roofTrim);
  const roof = new T.Mesh(new T.BoxGeometry(9.7, 0.26, 13.5), coral);
  roof.position.set(0, 4.55, 0); roof.castShadow = true; roof.receiveShadow = true;
  addEdges(roof, 40); scene.add(roof);
  addSolid(-4.85, 4.85, CH, 4.68, -6.75, 6.75);
  // 屋顶黄色饰条
  const roofStripe = new T.Mesh(new T.BoxGeometry(2.2, 0.06, 13.56), toonMat(0xffd23f));
  roofStripe.position.set(0, 4.56, 0); scene.add(roofStripe);

  // 屋顶雷达
  const mast = new T.Group(); mast.position.set(0, 4.68, -2.6); scene.add(mast);
  const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.2, 10), toonMat(0xfff8e6));
  pole.position.y = 1.1; addOutline(pole, 1.08); mast.add(pole);
  const base = new T.Mesh(new T.BoxGeometry(0.6, 0.22, 0.6), toonMat(0x23b5c9));
  base.position.y = 0.11; mast.add(base);
  const radar = new T.Mesh(new T.BoxGeometry(1.9, 0.18, 0.22), toonMat(0xff5a5f));
  radar.position.y = 2.35; addEdges(radar, 30); mast.add(radar);
  const radarCap = new T.Mesh(new T.SphereGeometry(0.2, 10, 8), toonMat(0xffd23f));
  radarCap.position.y = 2.52; addOutline(radarCap, 1.08); mast.add(radarCap);
  ambientUpdaters.push((t, dt) => { radar.rotation.y += dt * 1.4; });

  // 屋顶烟囱 / 通风口
  for (const [vx, vz] of [[-3.2, 3.2], [3.2, 3.2]]) {
    const vent = new T.Mesh(new T.CylinderGeometry(0.3, 0.34, 0.72, 12), toonMat(0xfff8e6));
    vent.position.set(vx, 5.02, vz); addOutline(vent, 1.06); scene.add(vent);
    const cap = new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 0.12, 12), coral);
    cap.position.set(vx, 5.42, vz); scene.add(cap);
  }
  // 可爱的龙角装饰
  for (const sx of [-1, 1]) {
    const horn = new T.Mesh(new T.ConeGeometry(0.3, 0.95, 12), toonMat(0xffd23f));
    horn.position.set(sx * 4.05, 5.02, 5.5); horn.rotation.z = sx * -0.3; horn.rotation.x = 0.25;
    addOutline(horn, 1.07); scene.add(horn);
  }
  // 屋顶旗杆
  addFlagPole(0, 4.68, 3.2, 2.9, 'yellow', 1.7, 1.05, 0.2);
}

/* ---------------- 两侧高台 + 坡道 ---------------- */
function buildPlatforms() {
  for (const side of [-1, 1]) {
    const minX = side > 0 ? 9.2 : -15.6, maxX = side > 0 ? 15.6 : -9.2;
    const cx = (minX + maxX) / 2, w = 6.4, d = 10;
    const sideM = toonMat(0x2f86d8);
    const topM = toonTexMat(TEX.makeDeck(1.6, 2.5));
    const box = new T.Mesh(new T.BoxGeometry(w, 1.6, d), [sideM, sideM, topM, sideM, sideM, sideM]);
    box.position.set(cx, 0.8, 0);
    box.castShadow = true; box.receiveShadow = true;
    addEdges(box, 40); scene.add(box);
    addSolid(minX, maxX, 0, 1.6, -5, 5);
    supports.push({ type: 'flat', top: 1.6, minX, maxX, minZ: -5, maxZ: 5 });
    MAPDATA.platforms.push({ minX, maxX, minZ: -5, maxZ: 5 });

    // 侧面贴图
    const innerX = side > 0 ? minX - 0.012 : maxX + 0.012;
    const inner = new T.Mesh(new T.PlaneGeometry(10, 1.6), toonTexMat(TEX.platformSide));
    inner.position.set(innerX, 0.8, 0); inner.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(inner);
    for (const ez of [-1, 1]) {
      const end = new T.Mesh(new T.PlaneGeometry(w, 1.6), toonTexMat(TEX.platformSide));
      end.position.set(cx, 0.8, ez * 5.012); end.rotation.y = ez > 0 ? 0 : Math.PI; scene.add(end);
    }
    // 高台外侧护栏
    const railCream = toonMat(0xfff1d6), railCoral = toonMat(0xff5a5f);
    const rx0 = side * 15.78;
    const railTop = new T.Mesh(new T.BoxGeometry(0.14, 0.12, 10.3), railCoral);
    railTop.position.set(rx0, 2.62, 0); scene.add(railTop);
    const railMid = new T.Mesh(new T.BoxGeometry(0.07, 0.07, 10.3), railCream);
    railMid.position.set(rx0, 2.16, 0); scene.add(railMid);
    for (const pz of [-5, -3, -1, 1, 3, 5]) {
      const post = new T.Mesh(new T.BoxGeometry(0.09, 1.05, 0.09), railCream);
      post.position.set(rx0, 2.1, pz); scene.add(post);
    }

    // 高台内侧警示边
    const hzTex = TEX.hazard.clone(); hzTex.needsUpdate = true; hzTex.repeat.set(1, 14);
    const hz = new T.Mesh(new T.PlaneGeometry(0.28, 10), new T.MeshBasicMaterial({ map: hzTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    hz.rotation.x = -Math.PI / 2;
    hz.position.set(side > 0 ? minX + 0.15 : maxX - 0.15, 1.615, 0);
    scene.add(hz);

    // 坡道（南、北各一条；统一由 addRampBlock 生成，视觉与碰撞高度一致）
    const rcx = side * 12.3;
    addRampBlock(rcx, 3.2, 5, 9, 1.6, 0, 0x2f86d8);
    addRampBlock(rcx, 3.2, -9, -5, 0, 1.6, 0x2f86d8);
  }
  // 高台上的木箱
  addCrate(-14.55, 3.7, 1.3, 1.6, 0);
  addCrate(-14.55, -3.7, 1.3, 1.6, 1);
  addCrate(14.55, -3.7, 1.3, 1.6, 0);
  addCrate(14.55, 3.7, 1.3, 1.6, 1);
}

/* ---------------- 旗杆 / 飘动的旗帜 ---------------- */
function addFlagPole(x, baseY, z, poleH, flagKey, fw, fh, rotY) {
  const grp = new T.Group(); grp.position.set(x, baseY, z); grp.rotation.y = rotY || 0; scene.add(grp);
  const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, poleH, 8), toonMat(0xfff8e6));
  pole.position.y = poleH / 2; pole.castShadow = true; grp.add(pole);
  const ball = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), toonMat(0xffd23f));
  ball.position.y = poleH + 0.08; addOutline(ball, 1.08); grp.add(ball);
  const geo = new T.PlaneGeometry(fw, fh, 10, 3);
  geo.translate(fw / 2, 0, 0);
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map: TEX.flags[flagKey], side: T.DoubleSide }));
  mesh.position.set(0.03, poleH - fh / 2 - 0.05, 0);
  grp.add(mesh);
  flags.push({ mesh, base: Float32Array.from(geo.attributes.position.array), w: fw, phase: rand(0, 6.28) });
  return grp;
}

/* ---------------- 船桥（北端装饰）与船头（南端装饰） ---------------- */
function buildBridgeAndBow() {
  const cream = toonMat(0xfff1d6), coral = toonMat(0xff5a5f), teal = toonMat(0x23b5c9);
  // 主船桥
  const main = new T.Mesh(new T.BoxGeometry(20, 6.6, 5.6), cream);
  main.position.set(0, 3.22, -42.8); main.castShadow = true; scene.add(main);
  addEdges(main, 40);
  const facade = new T.Mesh(new T.PlaneGeometry(20, 6.6), new T.MeshBasicMaterial({ map: TEX.bridgeFacade }));
  facade.position.set(0, 3.22, -39.985); scene.add(facade);
  // 二层驾驶室
  const upper = new T.Mesh(new T.BoxGeometry(10, 2.8, 4.0), cream);
  upper.position.set(0, 7.92, -43.4); upper.castShadow = true; scene.add(upper);
  addEdges(upper, 40);
  const topFace = new T.Mesh(new T.PlaneGeometry(10, 2.8), new T.MeshBasicMaterial({ map: TEX.bridgeTop }));
  topFace.position.set(0, 7.92, -41.385); scene.add(topFace);
  const roof = new T.Mesh(new T.BoxGeometry(10.8, 0.26, 4.6), coral);
  roof.position.set(0, 9.45, -43.4); scene.add(roof);
  // 烟囱
  const funnel = new T.Mesh(new T.CylinderGeometry(0.92, 1.05, 3.4, 16), toonMat(0xff5a5f));
  funnel.position.set(6.5, 8.22, -43.8); funnel.castShadow = true; addOutline(funnel, 1.03); scene.add(funnel);
  const fBand = new T.Mesh(new T.CylinderGeometry(0.97, 0.99, 0.6, 16), toonMat(0xfff8e6));
  fBand.position.set(6.5, 8.7, -43.8); scene.add(fBand);
  const fTop = new T.Mesh(new T.CylinderGeometry(1.0, 0.95, 0.4, 16), toonMat(0x23263c));
  fTop.position.set(6.5, 10.05, -43.8); scene.add(fTop);
  // 船桥雷达
  const mast = new T.Group(); mast.position.set(0, 9.58, -43.4); scene.add(mast);
  const mp = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.6, 8), toonMat(0xfff8e6)); mp.position.y = 1.3; mast.add(mp);
  const bar = new T.Mesh(new T.BoxGeometry(2.6, 0.2, 0.22), toonMat(0xffd23f)); bar.position.y = 2.75; mast.add(bar);
  const bar2 = new T.Mesh(new T.BoxGeometry(1.4, 0.16, 0.18), teal); bar2.position.y = 2.2; mast.add(bar2);
  ambientUpdaters.push((t, dt) => { mast.rotation.y += dt * 1.1; });
  // 船桥小旗
  addFlagPole(-8.4, 6.52, -40.6, 3.0, 'blue', 1.8, 1.1, 0.15);
  addFlagPole(8.6, 6.52, -40.6, 2.4, 'red', 1.5, 0.95, -0.1);

  // 船头旗杆 + 锚机 + 木箱
  addFlagPole(0, -0.08, 46.2, 5.4, 'teal', 2.2, 1.35, 0.1);
  const winch = new T.Group(); winch.position.set(0, -0.08, 41.4); scene.add(winch);
  const wbase = new T.Mesh(new T.BoxGeometry(2.2, 0.55, 1.4), teal); wbase.position.y = 0.28; addEdges(wbase, 30); winch.add(wbase);
  const drum = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 1.9, 14), toonMat(0xffd23f));
  drum.rotation.z = Math.PI / 2; drum.position.y = 0.78; addOutline(drum, 1.05); winch.add(drum);
  for (const sx of [-1, 1]) {
    const bollard = new T.Mesh(new T.CylinderGeometry(0.22, 0.26, 0.5, 10), coral);
    bollard.position.set(sx * 2.6, 0.17, 49.2); addOutline(bollard, 1.06); scene.add(bollard);
  }
  // 船头装饰集装箱
  addContainer(-4.9, 45.6, 5.8, 2.6, 2.7, 'green', -0.08, false, false);
  addContainer(-4.9, 45.6, 5.8, 2.6, 2.7, 'orange', 2.62, false, false);
  addContainer(5.1, 44.0, 2.6, 5.8, 2.7, 'purple', -0.08, false, false);
  addCrate(5.2, 48.6, 1.6, -0.08, 1, false, false);
  addCrate(6.8, 48.4, 1.3, -0.08, 2, false, false);
}

/* ---------------- 出生点贴花 ---------------- */
function buildSpawnDecals(blueZ, redZ, size) {
  const sz = size || 8.2;
  for (const team of ['blue', 'red']) {
    const mat = new T.MeshBasicMaterial({ map: TEX.spawnDecals[team], transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new T.Mesh(new T.PlaneGeometry(sz, sz), mat);
    m.rotation.x = -Math.PI / 2;
    if (team === 'blue') { m.position.set(0, 0.022, blueZ); }
    else { m.position.set(0, 0.022, redZ); m.rotation.z = Math.PI; }
    scene.add(m);
  }
}

/* ============================================================
   集装箱 / 木箱 / 油桶 与地图布置
   ============================================================ */
function addContainer(cx, cz, sx, sz, h, styleKey, baseY = 0, solid = true, record = true) {
  const style = TEX.container[styleKey];
  const st = TEX.containerStyles[styleKey];
  const sideM = toonTexMat(style.side), doorM = toonTexMat(style.door), roofM = toonTexMat(style.roof);
  const mats = sx >= sz ? [doorM, doorM, roofM, roofM, sideM, sideM] : [sideM, sideM, roofM, roofM, doorM, doorM];
  const mesh = new T.Mesh(new T.BoxGeometry(sx, h, sz), mats);
  mesh.position.set(cx, baseY + h / 2, cz);
  mesh.castShadow = true; mesh.receiveShadow = true;
  addEdges(mesh, 40);
  scene.add(mesh);
  // 四角立柱（仅地图内的主集装箱添加）
  if (record) {
    const postMat = toonMat(st.dark);
    const pg = new T.BoxGeometry(0.18, h + 0.06, 0.18);
    for (const px of [-1, 1]) for (const pz of [-1, 1]) {
      const post = new T.Mesh(pg, postMat);
      post.position.set(cx + px * (sx / 2 - 0.02), baseY + h / 2, cz + pz * (sz / 2 - 0.02));
      scene.add(post);
    }
  }
  if (solid) addSolid(cx - sx / 2, cx + sx / 2, baseY, baseY + h, cz - sz / 2, cz + sz / 2);
  if (record) MAPDATA.containers.push({ x: cx, z: cz, sx, sz, h, color: st.color, baseY });
}

function addCrate(cx, cz, size, baseY = 0, variant = 0, solid = true, record = true) {
  const mat = toonTexMat(TEX.crates[((variant % TEX.crates.length) + TEX.crates.length) % TEX.crates.length]);
  const mesh = new T.Mesh(new T.BoxGeometry(size, size, size), mat);
  mesh.position.set(cx, baseY + size / 2, cz);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const edges = addEdges(mesh, 30);
  scene.add(mesh);
  let box = null;
  if (solid) box = addSolid(cx - size / 2, cx + size / 2, baseY, baseY + size, cz - size / 2, cz + size / 2);
  if (record) MAPDATA.crates.push({ x: cx, z: cz, size, baseY, mesh, box, edges, variant });
}

function addBarrel(cx, cz, styleKey, baseY = 0) {
  const st = TEX.barrelStyles[styleKey];
  const sideMat = toonTexMat(TEX.barrels[styleKey]);
  const topMat = toonMat(st.dark);
  const mesh = new T.Mesh(new T.CylinderGeometry(0.42, 0.4, 1.12, 16, 1, false), [sideMat, topMat, topMat]);
  mesh.position.set(cx, baseY + 0.56, cz);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const outline = addOutline(mesh, 1.045);
  scene.add(mesh);
  const box = addSolid(cx - 0.4, cx + 0.4, baseY, baseY + 1.12, cz - 0.4, cz + 0.4);
  MAPDATA.barrels.push({ x: cx, z: cz, baseY, color: st.color, mesh, box, outline, styleKey });
}

function buildMapProps() {
  // ---- 集装箱（南半区 + 旋转 180° 镜像到北半区）----
  addContainer(-11.4, 21.5, 2.6, 5.8, 2.7, 'red');
  addContainer(11.4, -21.5, 2.6, 5.8, 2.7, 'red');
  addContainer(8.3, 23.0, 5.8, 2.6, 2.7, 'yellow');
  addContainer(-8.3, -23.0, 5.8, 2.6, 2.7, 'yellow');
  addContainer(11.6, 13.6, 2.6, 5.8, 2.7, 'teal');
  addContainer(-11.6, -13.6, 2.6, 5.8, 2.7, 'teal');

  // ---- 木箱 ----
  // 南侧出生点右前方箱堆（三层）
  addCrate(4.8, 30.2, 1.5, 0, 0); addCrate(6.4, 30.2, 1.5, 0, 1); addCrate(5.6, 30.2, 1.5, 1.5, 2);
  addCrate(-4.8, -30.2, 1.5, 0, 0); addCrate(-6.4, -30.2, 1.5, 0, 1); addCrate(-5.6, -30.2, 1.5, 1.5, 2);
  // 左侧掩体箱（镜像到右侧）
  addCrate(-6.6, 16.5, 1.5, 0, 3); addCrate(-6.6, 18.2, 1.5, 0, 0);
  addCrate(6.6, -16.5, 1.5, 0, 3); addCrate(6.6, -18.2, 1.5, 0, 0);
  // 出生点外侧单箱
  addCrate(8.7, 31.3, 1.6, 0, 1); addCrate(-8.7, -31.3, 1.6, 0, 1);
  // 中央通道入口掩体
  addCrate(-0.9, 12.8, 1.6, 0, 2); addCrate(0.9, 12.8, 1.6, 0, 0);
  addCrate(0.9, -12.8, 1.6, 0, 2); addCrate(-0.9, -12.8, 1.6, 0, 0);
  // 中段侧道掩体
  addCrate(-8.1, 3.3, 1.4, 0, 3); addCrate(8.1, -3.3, 1.4, 0, 3);

  // ---- 油桶 ----
  addBarrel(14.2, 26.2, 'coral'); addBarrel(13.3, 26.9, 'teal');
  addBarrel(-14.2, -26.2, 'coral'); addBarrel(-13.3, -26.9, 'teal');
  addBarrel(-14.0, 28.4, 'yellow'); addBarrel(14.0, -28.4, 'yellow');

  // ---- 彩旗与气球 ----
  buildBunting();
  buildBalloons();
}

function makeBunting(p0, p1, sag, count) {
  const colors = [0xff5d6c, 0xffd23f, 0x35b7ff, 0x38e0b0, 0xff9a3c, 0x9b6bff];
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = lerp(p0[0], p1[0], t);
    const z = lerp(p0[2], p1[2], t);
    const y = lerp(p0[1], p1[1], t) - Math.sin(t * Math.PI) * sag;
    pts.push(new T.Vector3(x, y, z));
  }
  const lineGeo = new T.BufferGeometry().setFromPoints(pts);
  scene.add(new T.Line(lineGeo, new T.LineBasicMaterial({ color: 0x2a2f55 })));
  const pos = [], col = [];
  for (let i = 0; i < count; i++) {
    const t0 = (i + 0.15) / count, t1 = (i + 0.85) / count;
    const a = new T.Vector3(lerp(p0[0], p1[0], t0), lerp(p0[1], p1[1], t0) - Math.sin(t0 * Math.PI) * sag, lerp(p0[2], p1[2], t0));
    const b = new T.Vector3(lerp(p0[0], p1[0], t1), lerp(p0[1], p1[1], t1) - Math.sin(t1 * Math.PI) * sag, lerp(p0[2], p1[2], t1));
    const m = a.clone().lerp(b, 0.5); m.y -= 0.52;
    const c = new T.Color(colors[i % colors.length]);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, m.x, m.y, m.z);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  scene.add(mesh);
}

function buildBunting() {
  // 四根灯杆 + 从中央屋顶拉出的彩旗
  const poleMat = toonMat(0xfff8e6), ballMat = toonMat(0xffd23f);
  const poles = [[-15.5, -10], [-15.5, 10], [15.5, -10], [15.5, 10]];
  for (const [x, z] of poles) {
    const p = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 5.0, 8), poleMat);
    p.position.set(x, 2.5, z); p.castShadow = true; scene.add(p);
    const b = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), ballMat);
    b.position.set(x, 5.05, z); addOutline(b, 1.08); scene.add(b);
  }
  makeBunting([-4.7, 4.75, 0], [-15.5, 4.9, -10], 0.55, 16);
  makeBunting([-4.7, 4.75, 0], [-15.5, 4.9, 10], 0.55, 16);
  makeBunting([4.7, 4.75, 0], [15.5, 4.9, -10], 0.55, 16);
  makeBunting([4.7, 4.75, 0], [15.5, 4.9, 10], 0.55, 16);
}

function buildBalloons(defs) {
  const list0 = defs || [
    [-15.0, 33.0, ['#ff6fa5', '#35b7ff', '#ffd23f']],
    [15.0, 33.0, ['#38e0b0', '#ff9a3c', '#9b6bff']],
    [-15.0, -33.0, ['#ff5d6c', '#ffd23f', '#35b7ff']],
    [15.0, -33.0, ['#ffd23f', '#38e0b0', '#ff6fa5']],
    [-15.2, 9.5, ['#35b7ff', '#ff5d6c']],
    [15.2, -9.5, ['#ffd23f', '#9b6bff']],
  ];
  const geo = new T.SphereGeometry(0.42, 14, 11);
  const list = [];
  list0.forEach(([x, z, cols], di) => {
    cols.forEach((col, i) => {
      const mat = toonMat(new T.Color(col).getHex());
      const grp = new T.Group();
      const b = new T.Mesh(geo, mat);
      b.scale.set(1, 1.15, 1); addOutline(b, 1.06); grp.add(b);
      const lineGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(0, -0.55, 0), new T.Vector3((i - 1) * 0.15, -2.2, 0)]);
      grp.add(new T.Line(lineGeo, new T.LineBasicMaterial({ color: 0xfff8e6 })));
      grp.position.set(x + (i - (cols.length - 1) / 2) * 0.55, 2.75 + (i % 2) * 0.35, z);
      scene.add(grp);
      list.push({ grp, baseY: grp.position.y, ph: di * 1.3 + i * 0.9, x });
    });
  });
  ambientUpdaters.push((t) => {
    for (const b of list) {
      b.grp.position.y = b.baseY + Math.sin(t * 1.6 + b.ph) * 0.16;
      b.grp.position.x += Math.sin(t * 0.9 + b.ph) * 0.0008;
      b.grp.rotation.z = Math.sin(t * 1.3 + b.ph) * 0.08;
    }
  });
}

/* ============================================================
   多地图通用构件（边界 / 坡道 / 高台 / 栏杆 / 冰墙）
   ============================================================ */
function addBoundaryWalls(halfX, halfZ) {
  addSolid(-halfX - 2.5, -halfX, -2, 9, -halfZ - 2.5, halfZ + 2.5);
  addSolid(halfX, halfX + 2.5, -2, 9, -halfZ - 2.5, halfZ + 2.5);
  addSolid(-halfX - 2.5, halfX + 2.5, -2, 9, -halfZ - 2.5, -halfZ);
  addSolid(-halfX - 2.5, halfX + 2.5, -2, 9, halfZ, halfZ + 2.5);
}

/* 坡道：minZ 处高度 h0，maxZ 处高度 h1；视觉与碰撞完全一致 */
function addRampBlock(x, w, minZ, maxZ, h0, h1, color) {
  const lenZ = maxZ - minZ, rise = h1 - h0;
  const ang = Math.atan2(rise, lenZ);
  const len = Math.hypot(lenZ, rise);
  const cy = (h0 + h1) / 2, cz = (minZ + maxZ) / 2;
  const ny = Math.cos(ang), sy = Math.sin(ang);
  const topM = toonTexMat(TEX.ramp);
  const sideM = toonMat(color !== undefined ? color : 0x2f86d8);
  const ramp = new T.Mesh(new T.BoxGeometry(w, 0.16, len + 0.3), [sideM, sideM, topM, sideM, sideM, sideM]);
  ramp.position.set(x, cy - 0.08 * ny, cz + 0.08 * sy);
  ramp.rotation.x = -ang;
  ramp.castShadow = true; ramp.receiveShadow = true;
  addEdges(ramp, 40); scene.add(ramp);
  for (const cs of [-1, 1]) {
    const curb = new T.Mesh(new T.BoxGeometry(0.14, 0.2, len + 0.3), toonMat(0xff5a5f));
    curb.position.set(x + cs * (w / 2 - 0.07), cy + 0.18 * ny, cz - 0.18 * sy);
    curb.rotation.x = -ang; scene.add(curb);
  }
  supports.push({ type: 'ramp', minX: x - w / 2, maxX: x + w / 2, minZ, maxZ, h0, h1 });
  MAPDATA.ramps.push({ x, w, minZ, maxZ });
}

/* 成对的两侧高台 + 南北坡道（码头 / 冰堡共用） */
function buildPlatformPair(o) {
  for (const side of [-1, 1]) {
    const minX = side > 0 ? o.xInner : -o.xOuter;
    const maxX = side > 0 ? o.xOuter : -o.xInner;
    const minZ = -o.halfZ, maxZ = o.halfZ;
    const cx = (minX + maxX) / 2, w = maxX - minX, d = maxZ - minZ;
    const sideM = toonMat(o.sideColor);
    const topM = toonTexMat(TEX.makeDeck(w / 4, d / 4));
    const box = new T.Mesh(new T.BoxGeometry(w, o.h, d), [sideM, sideM, topM, sideM, sideM, sideM]);
    box.position.set(cx, o.h / 2, 0); box.castShadow = true; box.receiveShadow = true;
    addEdges(box, 40); scene.add(box);
    addSolid(minX, maxX, 0, o.h, minZ, maxZ);
    supports.push({ type: 'flat', top: o.h, minX, maxX, minZ, maxZ });
    MAPDATA.platforms.push({ minX, maxX, minZ, maxZ });
    // 内侧面贴图
    const innerX = side > 0 ? minX - 0.012 : maxX + 0.012;
    const inner = new T.Mesh(new T.PlaneGeometry(d, o.h), toonTexMat(TEX.platformSide));
    inner.position.set(innerX, o.h / 2, 0); inner.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(inner);
    // 内侧警示边
    const hzTex = TEX.hazard.clone(); hzTex.needsUpdate = true; hzTex.repeat.set(1, d / 0.7);
    const hz = new T.Mesh(new T.PlaneGeometry(0.28, d), new T.MeshBasicMaterial({ map: hzTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    hz.rotation.x = -Math.PI / 2;
    hz.position.set(side > 0 ? minX + 0.15 : maxX - 0.15, o.h + 0.015, 0);
    scene.add(hz);
    // 外侧护栏
    const railCream = toonMat(0xfff1d6), railCoral = toonMat(0xff5a5f);
    const rx0 = side * (o.xOuter - 0.22);
    for (const [ry, rw, rh, mat] of [[o.h + 1.02, 0.14, 0.12, railCoral], [o.h + 0.56, 0.07, 0.07, railCream]]) {
      const rail = new T.Mesh(new T.BoxGeometry(rw, rh, d + 0.3), mat);
      rail.position.set(rx0, ry, 0); scene.add(rail);
    }
    for (let pz = -o.halfZ; pz <= o.halfZ + 0.01; pz += 1.6) {
      const post = new T.Mesh(new T.BoxGeometry(0.09, 1.05, 0.09), railCream);
      post.position.set(rx0, o.h + 0.5, pz); scene.add(post);
    }
    // 坡道（南北各一条）
    const rx = side * o.rampX;
    addRampBlock(rx, o.rampW, maxZ, maxZ + o.rampLen, o.h, 0, o.sideColor);
    addRampBlock(rx, o.rampW, -maxZ - o.rampLen, -maxZ, 0, o.h, o.sideColor);
  }
}

function buildEdgeRailing(halfX, halfZ, c1, c2, c3) {
  const cream = toonMat(c1), coral = toonMat(c2), teal = toonMat(c3);
  const addBar = (w, h, d, x, y, z, mat) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
  };
  const ex = halfX - 0.06, ez = halfZ - 0.06;
  for (const sx of [-1, 1]) {
    addBar(0.28, 0.42, halfZ * 2 + 0.3, sx * ex, 0.21, 0, cream);
    addBar(0.16, 0.13, halfZ * 2 + 0.3, sx * ex, 1.15, 0, coral);
    addBar(0.08, 0.08, halfZ * 2 + 0.3, sx * ex, 0.78, 0, cream);
    addBar(0.3, 0.07, halfZ * 2 + 0.3, sx * ex, 0.42, 0, teal);
  }
  for (const sz of [-1, 1]) {
    addBar(halfX * 2 + 0.3, 0.42, 0.28, 0, 0.21, sz * ez, cream);
    addBar(halfX * 2 + 0.3, 0.13, 0.16, 0, 1.15, sz * ez, coral);
    addBar(halfX * 2 + 0.3, 0.08, 0.08, 0, 0.78, sz * ez, cream);
    addBar(halfX * 2 + 0.3, 0.07, 0.3, 0, 0.42, sz * ez, teal);
  }
  const postGeo = new T.BoxGeometry(0.09, 0.68, 0.09);
  const posts = [];
  for (const sx of [-1, 1]) for (let z = -(halfZ - 1); z <= halfZ - 0.99; z += 2) posts.push([sx * ex, 0.76, z]);
  for (const sz of [-1, 1]) for (let x = -(halfX - 1); x <= halfX - 0.99; x += 2) posts.push([x, 0.76, sz * ez]);
  const inst = new T.InstancedMesh(postGeo, cream, posts.length);
  const dummy = new T.Object3D();
  posts.forEach((p, i) => { dummy.position.set(p[0], p[1], p[2]); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
  inst.instanceMatrix.needsUpdate = true;
  scene.add(inst);
}

function addIceWall(minX, maxX, minZ, maxZ, h, color) {
  const w = maxX - minX, d = maxZ - minZ;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), toonMat(color));
  m.position.set(cx, h / 2, cz); m.castShadow = true; m.receiveShadow = true;
  addEdges(m, 40); scene.add(m);
  const cap = new T.Mesh(new T.BoxGeometry(w + 0.14, 0.18, d + 0.14), toonMat(0xffffff));
  cap.position.set(cx, h + 0.09, cz); scene.add(cap);
  // 顶部冰垛
  const along = w > d;
  const n = Math.max(2, Math.round((along ? w : d) / 1.3));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const mer = new T.Mesh(new T.BoxGeometry(along ? 0.55 : w + 0.1, 0.42, along ? d + 0.1 : 0.55), toonMat(0xc9eaff));
    mer.position.set(cx + (along ? t * w : 0), h + 0.38, cz + (along ? 0 : t * d));
    scene.add(mer);
  }
  addSolid(minX, maxX, 0, h, minZ, maxZ);
  return m;
}

/* ---------------- 地图 2：糖果码头 ---------------- */
function buildHarborMap() {
  const HX = 22, HZ = 24;
  addBoundaryWalls(HX, HZ);
  // 木甲板
  const deckTop = toonTexMat(TEX.makeDeck(11, 12));
  const deckSide = toonMat(0x2f86d8);
  const deck = new T.Mesh(new T.BoxGeometry(HX * 2, 0.5, HZ * 2), [deckSide, deckSide, deckTop, deckSide, deckSide, deckSide]);
  deck.position.set(0, -0.25, 0); deck.receiveShadow = true; scene.add(deck);
  // 码头基座与红白边条
  const skirt = new T.Mesh(new T.BoxGeometry(HX * 2 - 1.6, 1.8, HZ * 2 - 1.6), toonMat(0x1f5fa8));
  skirt.position.set(0, -1.4, 0); scene.add(skirt);
  const trim = new T.Mesh(new T.BoxGeometry(HX * 2 + 0.24, 0.2, HZ * 2 + 0.24), toonMat(0xff5a5f));
  trim.position.set(0, -0.13, 0); scene.add(trim);
  // 码头木桩（位于边界外侧水中）
  const pileMat = toonMat(0x8a5a2b);
  const pilePos = [];
  for (const sx of [-1, 1]) for (const pz of [-20, -12, -4, 4, 12, 20]) pilePos.push([sx * (HX + 0.45), pz]);
  for (const sz of [-1, 1]) for (const px of [-16, -8, 0, 8, 16]) pilePos.push([px, sz * (HZ + 0.45)]);
  for (const [px, pz] of pilePos) {
    const pile = new T.Mesh(new T.CylinderGeometry(0.34, 0.38, 3.2, 10), pileMat);
    pile.position.set(px, -1.5, pz); scene.add(pile);
  }
  buildEdgeRailing(HX, HZ, 0xfff1d6, 0xff5a5f, 0x23b5c9);
  // 两侧栈桥高台 + 坡道
  buildPlatformPair({ xInner: 14.4, xOuter: 20.4, halfZ: 4.5, h: 1.6, sideColor: 0x2f86d8, rampX: 17.4, rampW: 3.2, rampLen: 4 });
  // 出生点贴花
  buildSpawnDecals(20.2, -20.2, 7.4);
  // 集装箱掩体（180° 旋转对称）
  addContainer(-10.5, 9.5, 2.6, 5.8, 2.7, 'teal');
  addContainer(10.5, -9.5, 2.6, 5.8, 2.7, 'teal');
  addContainer(10.5, 9.5, 2.6, 5.8, 2.7, 'red');
  addContainer(-10.5, -9.5, 2.6, 5.8, 2.7, 'red');
  addContainer(-5.8, 15.8, 5.8, 2.6, 2.7, 'yellow');
  addContainer(5.8, -15.8, 5.8, 2.6, 2.7, 'yellow');
  addContainer(-15.8, 16.8, 2.6, 5.8, 2.7, 'green');
  addContainer(15.8, -16.8, 2.6, 5.8, 2.7, 'green');
  addContainer(15.8, 16.8, 2.6, 5.8, 2.7, 'purple');
  addContainer(-15.8, -16.8, 2.6, 5.8, 2.7, 'purple');
  // 木箱
  addCrate(4.6, 18.2, 1.5, 0, 0); addCrate(6.2, 18.2, 1.5, 0, 1); addCrate(5.4, 18.2, 1.5, 1.5, 2);
  addCrate(-4.6, -18.2, 1.5, 0, 0); addCrate(-6.2, -18.2, 1.5, 0, 1); addCrate(-5.4, -18.2, 1.5, 1.5, 2);
  addCrate(-6.8, 4.0, 1.5, 0, 3); addCrate(6.8, -4.0, 1.5, 0, 3);
  addCrate(6.8, 4.0, 1.5, 0, 0); addCrate(-6.8, -4.0, 1.5, 0, 0);
  addCrate(-13.4, 12.6, 1.5, 0, 1); addCrate(13.4, -12.6, 1.5, 0, 1);
  addCrate(13.4, 12.6, 1.5, 0, 2); addCrate(-13.4, -12.6, 1.5, 0, 2);
  addCrate(19.6, 3.4, 1.3, 1.6, 0); addCrate(19.6, -3.4, 1.3, 1.6, 1);
  addCrate(-19.6, 3.4, 1.3, 1.6, 0); addCrate(-19.6, -3.4, 1.3, 1.6, 1);
  // 油桶
  addBarrel(13.4, 16.2, 'coral'); addBarrel(12.6, 17.0, 'teal');
  addBarrel(-13.4, -16.2, 'coral'); addBarrel(-12.6, -17.0, 'teal');
  addBarrel(8.0, 10.6, 'yellow'); addBarrel(-8.0, -10.6, 'yellow');
  // 角落起重机（地标 + 小掩体）
  buildDockCrane(-20.2, 22.0, Math.PI);
  buildDockCrane(20.2, -22.0, 0);
  // 彩旗、气球、旗帜
  addFlagPole(21.5, 0, 23.5, 4.6, 'red', 1.7, 1.05, 0.35);
  addFlagPole(-21.5, 0, 23.5, 4.6, 'teal', 1.7, 1.05, 2.8);
  addFlagPole(21.5, 0, -23.5, 4.6, 'yellow', 1.7, 1.05, 0.35);
  addFlagPole(-21.5, 0, -23.5, 4.6, 'blue', 1.7, 1.05, 2.8);
  makeBunting([-21.5, 4.4, 23.5], [21.5, 4.4, 23.5], 0.9, 24);
  makeBunting([-21.5, 4.4, -23.5], [21.5, 4.4, -23.5], 0.9, 24);
  makeBunting([-21.5, 4.4, 23.5], [-21.5, 4.4, -23.5], 1.0, 26);
  makeBunting([21.5, 4.4, 23.5], [21.5, 4.4, -23.5], 1.0, 26);
  buildBalloons([
    [-18.4, 20.8, ['#ff6fa5', '#35b7ff', '#ffd23f']],
    [18.4, 20.8, ['#38e0b0', '#ff9a3c', '#9b6bff']],
    [-18.4, -20.8, ['#ff5d6c', '#ffd23f', '#35b7ff']],
    [18.4, -20.8, ['#ffd23f', '#38e0b0', '#ff6fa5']],
    [-20.4, 9.2, ['#35b7ff', '#ff5d6c']],
    [20.4, -9.2, ['#ffd23f', '#9b6bff']],
  ]);
}

function buildDockCrane(x, z, rotY) {
  const grp = new T.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY || 0; scene.add(grp);
  const base = new T.Mesh(new T.BoxGeometry(1.6, 1.0, 1.6), toonMat(0xffd23f)); base.position.y = 0.5; addEdges(base, 30); grp.add(base);
  const mast = new T.Mesh(new T.BoxGeometry(0.7, 6.2, 0.7), toonMat(0xff5a5f)); mast.position.y = 4.1; addEdges(mast, 30); grp.add(mast);
  const cab = new T.Mesh(new T.BoxGeometry(1.5, 1.2, 1.5), toonMat(0x23b5c9)); cab.position.y = 6.6; addEdges(cab, 30); grp.add(cab);
  const arm = new T.Mesh(new T.BoxGeometry(6.4, 0.42, 0.5), toonMat(0xffd23f)); arm.position.set(-2.4, 7.4, 0); addEdges(arm, 30); grp.add(arm);
  const cable = new T.Mesh(new T.BoxGeometry(0.08, 2.6, 0.08), toonMat(0x2a2f55)); cable.position.set(-5.0, 5.8, 0); grp.add(cable);
  const hookCrate = new T.Mesh(new T.BoxGeometry(0.9, 0.9, 0.9), toonTexMat(TEX.crates[1])); hookCrate.position.set(-5.0, 4.1, 0); addEdges(hookCrate, 30); grp.add(hookCrate);
  addSolid(x - 0.85, x + 0.85, 0, 1.1, z - 0.85, z + 0.85);
}

/* ---------------- 地图 3：极地冰堡 ---------------- */
function buildIceMap() {
  const HX = 20, HZ = 26;
  addBoundaryWalls(HX, HZ);
  // 冰面
  const iceTop = toonTexMat(TEX.makeIce(10, 13));
  const iceSide = toonMat(0x9fd8f5);
  const deck = new T.Mesh(new T.BoxGeometry(HX * 2, 0.5, HZ * 2), [iceSide, iceSide, iceTop, iceSide, iceSide, iceSide]);
  deck.position.set(0, -0.25, 0); deck.receiveShadow = true; scene.add(deck);
  // 冰岛底座
  const base1 = new T.Mesh(new T.BoxGeometry(HX * 2 - 2, 1.6, HZ * 2 - 2), toonMat(0x8fd2f0));
  base1.position.set(0, -1.3, 0); scene.add(base1);
  const base2 = new T.Mesh(new T.BoxGeometry(HX * 2 - 7, 2.0, HZ * 2 - 7), toonMat(0x6fbde6));
  base2.position.set(0, -3.0, 0); scene.add(base2);
  // 雪檐
  const snow = toonMat(0xf4fbff);
  for (const sx of [-1, 1]) {
    const rim = new T.Mesh(new T.BoxGeometry(0.5, 0.22, HZ * 2), snow);
    rim.position.set(sx * (HX - 0.25), 0.06, 0); scene.add(rim);
  }
  for (const sz of [-1, 1]) {
    const rim = new T.Mesh(new T.BoxGeometry(HX * 2, 0.22, 0.5), snow);
    rim.position.set(0, 0.06, sz * (HZ - 0.25)); scene.add(rim);
  }
  buildEdgeRailing(HX, HZ, 0xf4fbff, 0x7fc8ff, 0x4aa3e8);
  // 中央冰堡（南北门洞，四角塔楼）
  const wallCol = 0xa9d9f6;
  addIceWall(-5.6, -4.6, -6.6, 6.6, 3.2, wallCol);
  addIceWall(4.6, 5.6, -6.6, 6.6, 3.2, wallCol);
  addIceWall(-5.6, -1.8, -6.6, -5.6, 3.2, wallCol);
  addIceWall(1.8, 5.6, -6.6, -5.6, 3.2, wallCol);
  addIceWall(-5.6, -1.8, 5.6, 6.6, 3.2, wallCol);
  addIceWall(1.8, 5.6, 5.6, 6.6, 3.2, wallCol);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tx = sx * 5.1, tz = sz * 6.1;
    const tower = new T.Mesh(new T.CylinderGeometry(1.3, 1.5, 4.3, 12), toonMat(0x8fc8ee));
    tower.position.set(tx, 2.15, tz); tower.castShadow = true; addEdges(tower, 40); scene.add(tower);
    const roof = new T.Mesh(new T.ConeGeometry(1.78, 1.5, 12), toonMat(0x3f8fe0));
    roof.position.set(tx, 5.05, tz); roof.castShadow = true; addEdges(roof, 40); scene.add(roof);
    const cap = new T.Mesh(new T.SphereGeometry(0.24, 10, 8), toonMat(0xffd23f));
    cap.position.set(tx, 5.9, tz); addOutline(cap, 1.08); scene.add(cap);
    addSolid(tx - 1.1, tx + 1.1, 0, 4.3, tz - 1.1, tz + 1.1);
  }
  addFlagPole(-5.1, 5.9, -6.1, 2.4, 'blue', 1.4, 0.9, 0.4);
  addFlagPole(5.1, 5.9, 6.1, 2.4, 'teal', 1.4, 0.9, 3.4);
  addFlagPole(5.1, 5.9, -6.1, 2.2, 'yellow', 1.3, 0.85, 0.2);
  addFlagPole(-5.1, 5.9, 6.1, 2.2, 'red', 1.3, 0.85, 3.2);
  // 两侧冰台 + 坡道
  buildPlatformPair({ xInner: 13.6, xOuter: 18.8, halfZ: 4.8, h: 1.6, sideColor: 0x4aa3e8, rampX: 16.2, rampW: 3.0, rampLen: 4 });
  // 出生点贴花
  buildSpawnDecals(22.2, -22.2, 7.4);
  // 集装箱掩体（180° 旋转对称）
  addContainer(-10.8, 12.0, 2.6, 5.8, 2.7, 'teal');
  addContainer(10.8, -12.0, 2.6, 5.8, 2.7, 'teal');
  addContainer(10.8, 12.0, 2.6, 5.8, 2.7, 'purple');
  addContainer(-10.8, -12.0, 2.6, 5.8, 2.7, 'purple');
  addContainer(-6.2, 18.8, 5.8, 2.6, 2.7, 'yellow');
  addContainer(6.2, -18.8, 5.8, 2.6, 2.7, 'yellow');
  addContainer(-16.2, 13.8, 2.6, 5.8, 2.7, 'orange');
  addContainer(16.2, -13.8, 2.6, 5.8, 2.7, 'orange');
  // 木箱
  addCrate(5.0, 19.4, 1.5, 0, 0); addCrate(6.6, 19.4, 1.5, 0, 1); addCrate(5.8, 19.4, 1.5, 1.5, 2);
  addCrate(-5.0, -19.4, 1.5, 0, 0); addCrate(-6.6, -19.4, 1.5, 0, 1); addCrate(-5.8, -19.4, 1.5, 1.5, 2);
  addCrate(-7.8, 5.0, 1.5, 0, 3); addCrate(7.8, -5.0, 1.5, 0, 3);
  addCrate(7.8, 5.0, 1.5, 0, 0); addCrate(-7.8, -5.0, 1.5, 0, 0);
  addCrate(-13.0, 7.6, 1.5, 0, 1); addCrate(13.0, -7.6, 1.5, 0, 1);
  addCrate(13.0, 7.6, 1.5, 0, 2); addCrate(-13.0, -7.6, 1.5, 0, 2);
  addCrate(17.9, 3.3, 1.3, 1.6, 0); addCrate(17.9, -3.3, 1.3, 1.6, 1);
  addCrate(-17.9, 3.3, 1.3, 1.6, 0); addCrate(-17.9, -3.3, 1.3, 1.6, 1);
  // 油桶
  addBarrel(-13.8, 14.6, 'coral'); addBarrel(-13.0, 15.4, 'teal');
  addBarrel(13.8, -14.6, 'coral'); addBarrel(13.0, -15.4, 'teal');
  addBarrel(13.4, 12.0, 'yellow'); addBarrel(-13.4, -12.0, 'yellow');
  // 冰洋浮冰与冰晶
  for (const [fx, fz, r, h] of [[-27, 12, 4.2, 1.8], [26, -8, 3.6, 1.5], [-24, -18, 3.0, 1.2], [24, 18, 3.2, 1.3], [0, 33, 4.5, 2.0], [2, -34, 3.8, 1.6]]) {
    const floe = new T.Mesh(new T.CylinderGeometry(r, r * 1.15, h, 7), snow);
    floe.position.set(fx, -2.2 + h / 2, fz); floe.rotation.y = rand(0, 3); scene.add(floe);
    const spike = new T.Mesh(new T.ConeGeometry(r * 0.42, h * 1.6, 6), toonMat(0x9fe0ff));
    spike.position.set(fx + r * 0.2, -2.2 + h + h * 0.6, fz - r * 0.1); scene.add(spike);
  }
}

/* ============================================================
   地图注册表 / 主题 / 切换
   ============================================================ */
const MAP_THEMES = {
  ship: {
    fog: 0xbfeeff, fogNear: 110, fogFar: 380,
    hemiSky: 0xd9f4ff, hemiGround: 0xffd7a8, hemiInt: 0.92,
    sun: 0xfff1d0, sunInt: 1.28,
    ocean: [0x168ad2, 0x24b4e6, 0x5fdcf5, 0xf4fdff, 0xc8f3ff],
    sky: [0x2f9bff, 0x6fd2ff, 0xc8f3ff, 0xfff0b0],
  },
  harbor: {
    fog: 0xffe6c8, fogNear: 115, fogFar: 390,
    hemiSky: 0xfff1dc, hemiGround: 0xffc9a0, hemiInt: 0.94,
    sun: 0xffe6b8, sunInt: 1.32,
    ocean: [0x147ab8, 0x28b0d8, 0x7fe0ef, 0xfffaf0, 0xffe6c8],
    sky: [0x2f7fe0, 0x7cc8f5, 0xffe2b8, 0xfff0c0],
  },
  ice: {
    fog: 0xd8f1ff, fogNear: 95, fogFar: 360,
    hemiSky: 0xeaf8ff, hemiGround: 0xbcd9f0, hemiInt: 0.98,
    sun: 0xffffff, sunInt: 1.16,
    ocean: [0x1b6ea8, 0x2f9bc9, 0x8fdcf2, 0xffffff, 0xd8f1ff],
    sky: [0x3a8fe0, 0x8fd0f5, 0xe8f8ff, 0xfff6e0],
  },
};

function applyMapTheme(def) {
  const th = MAP_THEMES[def.id] || MAP_THEMES.ship;
  if (scene.fog) { scene.fog.color.setHex(th.fog); scene.fog.near = th.fogNear; scene.fog.far = th.fogFar; }
  if (hemiLight) { hemiLight.color.setHex(th.hemiSky); hemiLight.groundColor.setHex(th.hemiGround); hemiLight.intensity = th.hemiInt; }
  if (sunLight) { sunLight.color.setHex(th.sun); sunLight.intensity = th.sunInt; }
  if (oceanMat) {
    const u = oceanMat.uniforms;
    u.cDeep.value.setHex(th.ocean[0]); u.cMid.value.setHex(th.ocean[1]); u.cLight.value.setHex(th.ocean[2]);
    u.cFoam.value.setHex(th.ocean[3]); u.cHorizon.value.setHex(th.ocean[4]);
  }
  if (skyMat) {
    const u = skyMat.uniforms;
    u.topColor.value.setHex(th.sky[0]); u.midColor.value.setHex(th.sky[1]);
    u.horizonColor.value.setHex(th.sky[2]); u.sunColor.value.setHex(th.sky[3]);
  }
}

const SHIP_RAMP_ROUTES = [
  { x: 12.3, z0: 9, z1: 4.4 }, { x: 12.3, z0: -9, z1: -4.4 },
  { x: -12.3, z0: 9, z1: 4.4 }, { x: -12.3, z0: -9, z1: -4.4 },
];

const MAPS = {
  ship: {
    id: 'ship', name: '彩虹运输船', shortName: '运输船', tag: '经典船体 · 中央船舱',
    halfX: 16, halfZ: 38,
    blueSpawns: [[0, 34], [-5, 34.2], [5, 34.2], [-10, 33], [10, 33]],
    redSpawns: [[0, -34], [5, -34.2], [-5, -34.2], [10, -33], [-10, -33]],
    milk: { x: 0, z: 0 },
    bioZone: { zMin: 6, zMax: 31, zMid: 20 },
    rampRoutes: SHIP_RAMP_ROUTES,
    pickupPads: [
      { type: 'milk', x: -9.5, z: 29.5 }, { type: 'milk', x: 9.5, z: -29.5 },
      { type: 'milk', x: 14.3, z: 21.2 }, { type: 'milk', x: -14.3, z: -21.2 },
      { type: 'spicy', x: -6.9, z: 9.9 }, { type: 'spicy', x: 6.9, z: -9.9 },
      { type: 'spicy', x: 6.9, z: 18.6 }, { type: 'spicy', x: -6.9, z: -18.6 },
      { type: 'gum', x: -12.0, z: 1.5 }, { type: 'gum', x: 12.0, z: -1.5 },
      { type: 'rainbow', x: 0, z: 15.8 }, { type: 'rainbow', x: 0, z: -15.8 },
    ],
    airdropSpots: [[0, 20.5], [-6.9, 10.4], [6.9, 10.4], [0, 16.2], [0, -16.2], [0, 24], [0, -24], [-3.2, 22], [3.2, 22]],
    menuCam: { rx: 31, rz: 37, y: 13.5, lookY: 2.2, lookZ: -2.5 },
    minimapGround: '#e8b96f', platformColor: '#2f86d8',
    drawStatics(g) {
      // 中央船舱与穿行通道
      g.fillStyle = '#fff1d6'; g.strokeStyle = INK; g.lineWidth = 1.6;
      g.fillRect(mmX(-4.6), mmY(-6.4), 9.2 * MM.s, 12.8 * MM.s);
      g.strokeRect(mmX(-4.6), mmY(-6.4), 9.2 * MM.s, 12.8 * MM.s);
      g.fillStyle = '#2b4a6b';
      g.fillRect(mmX(-1.7), mmY(-6.4), 3.4 * MM.s, 12.8 * MM.s);
    },
    build() { buildShip(); buildMapProps(); },
  },
  harbor: {
    id: 'harbor', name: '糖果码头', shortName: '糖果码头', tag: '开阔货场 · 双栈桥高台',
    halfX: 22, halfZ: 24,
    blueSpawns: [[0, 20], [-5, 20.2], [5, 20.2], [-10, 19.5], [10, 19.5]],
    redSpawns: [[0, -20], [5, -20.2], [-5, -20.2], [10, -19.5], [-10, -19.5]],
    milk: { x: 0, z: 0 },
    bioZone: { zMin: 4, zMax: 18, zMid: 11 },
    rampRoutes: [
      { x: 17.4, z0: 8.5, z1: 3.9 }, { x: 17.4, z0: -8.5, z1: -3.9 },
      { x: -17.4, z0: 8.5, z1: 3.9 }, { x: -17.4, z0: -8.5, z1: -3.9 },
    ],
    pickupPads: [
      { type: 'milk', x: -8.0, z: 18.8 }, { type: 'milk', x: 8.0, z: -18.8 },
      { type: 'milk', x: 17.4, z: 0 }, { type: 'milk', x: -17.4, z: 0 },
      { type: 'spicy', x: -7.0, z: 6.2 }, { type: 'spicy', x: 7.0, z: -6.2 },
      { type: 'spicy', x: 6.5, z: 12.4 }, { type: 'spicy', x: -6.5, z: -12.4 },
      { type: 'gum', x: -12.6, z: 1.5 }, { type: 'gum', x: 12.6, z: -1.5 },
      { type: 'rainbow', x: 0, z: 11.6 }, { type: 'rainbow', x: 0, z: -11.6 },
    ],
    airdropSpots: [[0, 11.6], [0, -11.6], [-7.0, 6.2], [7.0, -6.2], [0, 13.6], [0, -13.6], [0, 0], [-8.2, 0], [8.2, 0], [-11.5, 15.2]],
    menuCam: { rx: 31, rz: 34, y: 13, lookY: 2.0, lookZ: 0 },
    minimapGround: '#e8b96f', platformColor: '#2f86d8',
    build() { buildHarborMap(); },
  },
  ice: {
    id: 'ice', name: '极地冰堡', shortName: '极地冰堡', tag: '冰雪堡垒 · 中央庭院',
    halfX: 20, halfZ: 26,
    blueSpawns: [[0, 22], [-5, 22.2], [5, 22.2], [-9.5, 21.5], [9.5, 21.5]],
    redSpawns: [[0, -22], [5, -22.2], [-5, -22.2], [10, -21.5], [-10, -21.5]],
    milk: { x: 0, z: 0 },
    bioZone: { zMin: 4, zMax: 20, zMid: 12 },
    rampRoutes: [
      { x: 16.2, z0: 8.8, z1: 4.2 }, { x: 16.2, z0: -8.8, z1: -4.2 },
      { x: -16.2, z0: 8.8, z1: 4.2 }, { x: -16.2, z0: -8.8, z1: -4.2 },
    ],
    pickupPads: [
      { type: 'milk', x: -8.8, z: 16.2 }, { type: 'milk', x: 8.8, z: -16.2 },
      { type: 'milk', x: 16.2, z: 0 }, { type: 'milk', x: -16.2, z: 0 },
      { type: 'spicy', x: -6.8, z: 8.6 }, { type: 'spicy', x: 6.8, z: -8.6 },
      { type: 'spicy', x: 6.8, z: 8.6 }, { type: 'spicy', x: -6.8, z: -8.6 },
      { type: 'gum', x: -12.0, z: 1.5 }, { type: 'gum', x: 12.0, z: -1.5 },
      { type: 'rainbow', x: 0, z: 11.2 }, { type: 'rainbow', x: 0, z: -11.2 },
    ],
    airdropSpots: [[0, 11.2], [0, -11.2], [0, 0], [-8.2, 10.5], [8.2, -10.5], [0, 9.6], [0, -9.6], [-9.6, 0], [9.6, 0], [-8.6, 14.6]],
    menuCam: { rx: 28, rz: 35, y: 13.5, lookY: 2.2, lookZ: 0 },
    minimapGround: '#cfeaff', platformColor: '#4aa3e8',
    drawStatics(g) {
      // 中央冰堡外墙与门洞
      g.fillStyle = '#eaf7ff'; g.strokeStyle = INK; g.lineWidth = 1.6;
      g.fillRect(mmX(-5.6), mmY(-6.6), 11.2 * MM.s, 13.2 * MM.s);
      g.strokeRect(mmX(-5.6), mmY(-6.6), 11.2 * MM.s, 13.2 * MM.s);
      g.fillStyle = '#bfe6ff';
      g.fillRect(mmX(-4.6), mmY(-5.6), 9.2 * MM.s, 11.2 * MM.s);
      g.fillStyle = '#4f9fe0';
      g.fillRect(mmX(-1.8), mmY(-6.6), 3.6 * MM.s, 1.0 * MM.s);
      g.fillRect(mmX(-1.8), mmY(5.6), 3.6 * MM.s, 1.0 * MM.s);
      g.fillRect(mmX(-5.6), mmY(-1.8), 1.0 * MM.s, 3.6 * MM.s);
      g.fillRect(mmX(4.6), mmY(-1.8), 1.0 * MM.s, 3.6 * MM.s);
    },
    build() { buildIceMap(); },
  },
};

function curMap() { return currentMap || MAPS.ship; }

function disposeMapObject(root) {
  const protectedMats = new Set(MAT_CACHE.values());
  protectedMats.add(OUTLINE_MAT); protectedMats.add(EDGE_MAT);
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m && !protectedMats.has(m)) m.dispose();
    }
  });
}

function setMap(key) {
  const def = MAPS[key] || MAPS.ship;
  if (mapRoot) {
    scene.remove(mapRoot);
    disposeMapObject(mapRoot);
    mapRoot = null;
  }
  solids.length = 0; supports.length = 0;
  MAPDATA.containers.length = 0; MAPDATA.crates.length = 0;
  MAPDATA.platforms.length = 0; MAPDATA.ramps.length = 0; MAPDATA.barrels.length = 0;
  flags.length = 0;
  ambientUpdaters.length = envUpdaterCount;
  currentMapKey = def.id;
  currentMap = def;
  CFG.deckHalfX = def.halfX;
  CFG.deckHalfZ = def.halfZ;
  CFG.blueSpawns = def.blueSpawns;
  CFG.redSpawns = def.redSpawns;
  const before = new Set(scene.children);
  def.build();
  mapRoot = new T.Group();
  mapRoot.name = 'map-' + def.id;
  scene.add(mapRoot);
  for (const c of [...scene.children]) {
    if (c !== mapRoot && !before.has(c)) { scene.remove(c); mapRoot.add(c); }
  }
  buildNav();
  applyMapTheme(def);
}

/* ============================================================
   物理：碰撞 / 支撑高度 / 射线检测
   ============================================================ */
function sampleSupport(x, z) {
  let h = 0;
  for (const s of supports) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    let y;
    if (s.type === 'flat') y = s.top;
    else y = s.h0 + (s.h1 - s.h0) * (z - s.minZ) / (s.maxZ - s.minZ);
    if (y > h) h = y;
  }
  return h;
}

function circleAABB(x, z, r, s) {
  const cx = x < s.minX ? s.minX : (x > s.maxX ? s.maxX : x);
  const cz = z < s.minZ ? s.minZ : (z > s.maxZ ? s.maxZ : z);
  const dx = x - cx, dz = z - cz;
  return dx * dx + dz * dz < r * r;
}

function circleHitsSolids(x, z, feetY, r, h) {
  for (const s of solids) {
    if (s.dead) continue;
    if (s.maxY <= feetY + CFG.stepHeight + 1e-4) continue;
    if (s.minY >= feetY + h - 1e-4) continue;
    if (circleAABB(x, z, r, s)) return true;
  }
  return false;
}

function blockedAt(x, z, feetY, r, h) {
  if (circleHitsSolids(x, z, feetY, r, h)) return true;
  const sup = sampleSupport(x, z);
  if (sup > feetY + CFG.stepHeight + 0.001) return true;
  return false;
}

function rayAABB(ox, oy, oz, dx, dy, dz, s, maxT) {
  if (s.dead) return Infinity;
  let tmin = 0, tmax = maxT;
  if (Math.abs(dx) < 1e-8) { if (ox < s.minX || ox > s.maxX) return Infinity; }
  else {
    let t1 = (s.minX - ox) / dx, t2 = (s.maxX - ox) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dy) < 1e-8) { if (oy < s.minY || oy > s.maxY) return Infinity; }
  else {
    let t1 = (s.minY - oy) / dy, t2 = (s.maxY - oy) / dy;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dz) < 1e-8) { if (oz < s.minZ || oz > s.maxZ) return Infinity; }
  else {
    let t1 = (s.minZ - oz) / dz, t2 = (s.maxZ - oz) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin > 1e-4 ? tmin : Infinity;
}

function raycastWorld(ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT;
  for (const s of solids) {
    const t = rayAABB(ox, oy, oz, dx, dy, dz, s, best);
    if (t < best) best = t;
  }
  // 甲板/地面平面
  if (dy < -1e-5) {
    const t = -oy / dy;
    if (t > 1e-4 && t < best) {
      const hx = ox + dx * t, hz = oz + dz * t;
      if (Math.abs(hx) <= CFG.deckHalfX + 0.4 && Math.abs(hz) <= CFG.deckHalfZ + 0.4) best = t;
    }
  }
  return best;
}

function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return -1;
  const disc = b * b - c;
  if (disc < 0) return -1;
  let t = -b - Math.sqrt(disc);
  if (t < 0) t = 0;
  return t;
}

/* ============================================================
   导航网格（1.6m 间距，A* 寻路）
   ============================================================ */
function navSegmentClear(x1, z1, x2, z2, r) {
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const n = Math.max(2, Math.ceil(len / 0.3));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const px = x1 + dx * t, pz = z1 + dz * t;
    if (Math.abs(px) > CFG.deckHalfX - r - 0.02 || Math.abs(pz) > CFG.deckHalfZ - r - 0.02) return false;
    if (circleHitsSolids(px, pz, 0, r, 1.78)) return false;
    if (sampleSupport(px, pz) > 0.05) return false;
  }
  return true;
}

function buildNav() {
  const step = 1.6;
  const cols = Math.round((CFG.deckHalfX * 2 - 3.2) / step) + 1;
  const rows = Math.round((CFG.deckHalfZ * 2 - 5.6) / step) + 1;
  const x0 = -((cols - 1) * step) / 2, z0 = -((rows - 1) * step) / 2;
  const nodes = [], grid = new Map();
  for (let ix = 0; ix < cols; ix++) {
    for (let iz = 0; iz < rows; iz++) {
      const x = x0 + ix * step, z = z0 + iz * step;
      if (circleHitsSolids(x, z, 0, 0.68, 1.78)) continue;
      if (sampleSupport(x, z) > 0.05) continue;
      const idx = nodes.length;
      nodes.push({ idx, ix, iz, x, z, neighbors: [] });
      grid.set(ix + ',' + iz, idx);
    }
  }
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const n of nodes) {
    for (const [dx, dz] of dirs) {
      const j = grid.get((n.ix + dx) + ',' + (n.iz + dz));
      if (j === undefined) continue;
      const m = nodes[j];
      if (navSegmentClear(n.x, n.z, m.x, m.z, 0.56)) {
        n.neighbors.push(j); m.neighbors.push(n.idx);
      }
    }
  }
  const dist = (a, b) => Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
  NAV = {
    nodes, grid, step, cols, rows,
    nearest(x, z) {
      let best = -1, bd = Infinity;
      for (const n of nodes) {
        const d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
        if (d < bd) { bd = d; best = n.idx; }
      }
      return best;
    },
    findPath(start, goal) {
      if (start < 0 || goal < 0) return null;
      if (start === goal) return [start];
      const n = nodes.length;
      const g = new Float32Array(n).fill(Infinity);
      const f = new Float32Array(n).fill(Infinity);
      const came = new Int32Array(n).fill(-1);
      const closed = new Uint8Array(n);
      const inOpen = new Uint8Array(n);
      const open = [start];
      g[start] = 0; f[start] = dist(start, goal); inOpen[start] = 1;
      const h = (i) => Math.hypot(nodes[i].x - nodes[goal].x, nodes[i].z - nodes[goal].z);
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
        const cur = open[bi];
        open[bi] = open[open.length - 1]; open.pop(); inOpen[cur] = 0;
        if (cur === goal) {
          const path = []; let c = cur;
          while (c !== -1) { path.push(c); c = came[c]; }
          path.reverse();
          return path;
        }
        closed[cur] = 1;
        for (const nb of nodes[cur].neighbors) {
          if (closed[nb]) continue;
          const ng = g[cur] + dist(cur, nb);
          if (ng < g[nb] - 1e-4) {
            g[nb] = ng; f[nb] = ng + h(nb); came[nb] = cur;
            if (!inOpen[nb]) { open.push(nb); inOpen[nb] = 1; }
          }
        }
      }
      return null;
    },
  };
}

function smoothPath(path, startX, startZ) {
  if (!path || path.length <= 1) return path || [];
  const out = [];
  let curX = startX, curZ = startZ, i = 0;
  while (i < path.length) {
    let far = i;
    for (let j = path.length - 1; j > i; j--) {
      const nd = NAV.nodes[path[j]];
      if (navSegmentClear(curX, curZ, nd.x, nd.z, 0.56)) { far = j; break; }
    }
    const nd = NAV.nodes[path[far]];
    out.push(path[far]);
    curX = nd.x; curZ = nd.z;
    i = far + 1;
  }
  return out;
}

/* ============================================================
   世界初始化与动态装饰更新
   ============================================================ */
function initWorld() {
  initRenderer();
  initLights();
  buildAllTextures();
  buildSkyAndSea();
  envUpdaterCount = ambientUpdaters.length;
  setMap('ship');
}

function lowerRenderQuality() {
  pixelRatioCap = 1;
  onWindowResize();
  if (sunLight && sunLight.shadow.mapSize.x > 1024) {
    sunLight.shadow.mapSize.set(1024, 1024);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  }
}

function updateAmbient(time, dt) {
  for (let i = 0; i < ambientUpdaters.length; i++) ambientUpdaters[i](time, dt);
  // 旗帜飘动
  for (const f of flags) {
    const pos = f.mesh.geometry.attributes.position;
    const arr = pos.array, base = f.base, w = f.w;
    for (let i = 0; i < arr.length; i += 3) {
      const x0 = base[i];
      const k = x0 / w;
      arr[i + 2] = Math.sin(x0 * 4.2 - time * 5.2 + f.phase) * 0.16 * k + Math.sin(x0 * 8.5 - time * 7.5 + f.phase) * 0.05 * k;
      arr[i + 1] = base[i + 1] - k * k * 0.1 + Math.sin(x0 * 3.1 - time * 4.2 + f.phase) * 0.05 * k;
    }
    pos.needsUpdate = true;
  }
}

function onWindowResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  weaponCamera.aspect = w / h; weaponCamera.updateProjectionMatrix();
}
