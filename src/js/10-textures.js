/* ============================================================
   程序化纹理 / 卡通材质 / 描边辅助
   ============================================================ */
let MAX_ANISO = 4;
let GRADIENT_MAP = null;
let OUTLINE_MAT = null;
let EDGE_MAT = null;
const MAT_CACHE = new Map();
const TEX = {};

const INK = '#1c2340';

function initMaterials() {
  const steps = new Uint8Array([96, 168, 232, 255]);
  GRADIENT_MAP = new T.DataTexture(steps, steps.length, 1, T.RedFormat);
  GRADIENT_MAP.minFilter = T.NearestFilter;
  GRADIENT_MAP.magFilter = T.NearestFilter;
  GRADIENT_MAP.generateMipmaps = false;
  GRADIENT_MAP.needsUpdate = true;
  OUTLINE_MAT = new T.MeshBasicMaterial({ color: 0x1a1f38, side: T.BackSide });
  EDGE_MAT = new T.LineBasicMaterial({ color: 0x1e2440, transparent: true, opacity: 0.92 });
}

function toonMat(color, opts) {
  if (!opts) {
    let m = MAT_CACHE.get(color);
    if (!m) {
      m = new T.MeshToonMaterial({ color, gradientMap: GRADIENT_MAP });
      MAT_CACHE.set(color, m);
    }
    return m;
  }
  return new T.MeshToonMaterial(Object.assign({ color, gradientMap: GRADIENT_MAP }, opts));
}
function toonTexMat(map, opts) {
  return new T.MeshToonMaterial(Object.assign({ map, color: 0xffffff, gradientMap: GRADIENT_MAP }, opts || {}));
}
function basicMat(color, opts) {
  return new T.MeshBasicMaterial(Object.assign({ color }, opts || {}));
}
function addOutline(mesh, scale = 1.06) {
  const o = new T.Mesh(mesh.geometry, OUTLINE_MAT);
  o.scale.setScalar(scale);
  o.castShadow = false;
  o.receiveShadow = false;
  o.frustumCulled = mesh.frustumCulled;
  mesh.add(o);
  return o;
}
function addEdges(mesh, threshold = 30) {
  const e = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, threshold), EDGE_MAT);
  e.castShadow = false;
  e.receiveShadow = false;
  mesh.add(e);
  return e;
}

/* ---------------- 2D 绘制辅助 ---------------- */
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
function drawStar(g, cx, cy, rOuter, rInner, points = 5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = rot + i * Math.PI / points;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}
function makeTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new T.CanvasTexture(c);
  t.encoding = T.sRGBEncoding;
  t.anisotropy = MAX_ANISO;
  if (opts.repeat) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  if (opts.wrapX) { t.wrapS = T.RepeatWrapping; }
  if (opts.wrapY) { t.wrapT = T.RepeatWrapping; }
  t.needsUpdate = true;
  return t;
}
function hexToRgba(hex, a) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(hex, f) {
  const n = parseInt(hex.replace('#', ''), 16);
  let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  r = clamp(Math.round(r * f), 0, 255); gg = clamp(Math.round(gg * f), 0, 255); b = clamp(Math.round(b * f), 0, 255);
  return `rgb(${r},${gg},${b})`;
}

/* ============================================================
   纹理生成
   ============================================================ */
function buildAllTextures() {
  /* ---- 甲板木板（可重复） ---- */
  TEX.deckCanvas = (function () {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    const cols = 8, pw = 256 / cols;
    const bases = ['#e9b96f', '#e4b065', '#eec27c', '#e6b269', '#e9b96f', '#e2ac61', '#ecc07a', '#e7b46b'];
    for (let i = 0; i < cols; i++) {
      g.fillStyle = bases[i];
      g.fillRect(i * pw, 0, pw, 256);
      // 木纹
      g.strokeStyle = 'rgba(150,95,40,0.22)'; g.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) {
        const x0 = i * pw + 5 + k * 6 + Math.random() * 2;
        g.beginPath();
        g.moveTo(x0, 0);
        g.bezierCurveTo(x0 + 2, 70, x0 - 2, 160, x0 + 1, 256);
        g.stroke();
      }
      // 高光
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.fillRect(i * pw + 2, 0, 3, 256);
      // 拼缝
      g.fillStyle = 'rgba(120,72,30,0.85)';
      g.fillRect(i * pw, 0, 2.5, 256);
      // 横向接缝
      const jy = ((i * 97) % 220) + 18;
      g.fillStyle = 'rgba(120,72,30,0.8)';
      g.fillRect(i * pw, jy, pw, 2.5);
      g.fillStyle = 'rgba(90,55,25,0.8)';
      g.beginPath(); g.arc(i * pw + 7, jy - 5, 2, 0, 7); g.arc(i * pw + pw - 7, jy + 7, 2, 0, 7); g.fill();
    }
    return c;
  })();
  TEX.makeDeck = (rx, ry) => {
    const t = new T.CanvasTexture(TEX.deckCanvas);
    t.encoding = T.sRGBEncoding; t.anisotropy = MAX_ANISO;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true;
    return t;
  };

  /* ---- 冰面（可重复） ---- */
  TEX.iceCanvas = (function () {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#dff3ff'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? 'rgba(255,255,255,0.45)' : 'rgba(160,215,245,0.34)';
      g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
    g.strokeStyle = 'rgba(110,175,220,0.55)'; g.lineWidth = 2;
    for (let k = 0; k <= 256; k += 64) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 256); g.stroke();
      g.beginPath(); g.moveTo(0, k); g.lineTo(256, k); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      const x = (i * 73 + 23) % 256, y = (i * 41 + 17) % 256;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 + (i % 3) * 6, y + 10 - (i % 2) * 16); g.lineTo(x + 34, y + 6); g.stroke();
    }
    return c;
  })();
  TEX.makeIce = (rx, ry) => {
    const t = new T.CanvasTexture(TEX.iceCanvas);
    t.encoding = T.sRGBEncoding; t.anisotropy = MAX_ANISO;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true;
    return t;
  };

  /* ---- 集装箱 ---- */
  const C_STYLES = {
    red: { color: '#ff5d5d', dark: '#c93a46', accent: '#ffd23f', label: '奶龙海运', sub: 'NAILONG SHIPPING' },
    yellow: { color: '#ffd23f', dark: '#d9a41c', accent: '#ff5d6c', label: 'SAUSAGE', sub: '香肠派对特供' },
    teal: { color: '#25c4d8', dark: '#128fa8', accent: '#ffe066', label: 'MILK CARGO', sub: '鲜奶冷链 · 奶龙专线' },
    green: { color: '#5fd36a', dark: '#2f9c49', accent: '#fff1a8', label: 'NAILONG', sub: 'HAPPY CARGO' },
    purple: { color: '#9b6bff', dark: '#6f43cf', accent: '#ffd23f', label: 'YUM YUM', sub: '美味零食专列' },
    orange: { color: '#ff9a3c', dark: '#d06d18', accent: '#fff8e6', label: '奶龙号', sub: 'NAILONG EXPRESS' },
  };
  TEX.containerStyles = C_STYLES;
  TEX.container = {};
  for (const key of Object.keys(C_STYLES)) {
    const st = C_STYLES[key];
    TEX.container[key] = {
      side: makeTex(512, 256, (g) => {
        g.fillStyle = st.color; g.fillRect(0, 0, 512, 256);
        for (let x = 10; x < 502; x += 16) {
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, 18, 5, 220);
          g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x + 7, 18, 5, 220);
        }
        // 上下框
        g.fillStyle = st.dark; g.fillRect(0, 0, 512, 18); g.fillRect(0, 238, 512, 18);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 4, 512, 4); g.fillRect(0, 242, 512, 4);
        g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, 0, 10, 256); g.fillRect(502, 0, 10, 256);
        for (let x = 22; x < 500; x += 36) {
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.beginPath(); g.arc(x, 9, 2.4, 0, 7); g.arc(x, 247, 2.4, 0, 7); g.fill();
        }
        // 标签
        g.save();
        g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 10; g.shadowOffsetY = 5;
        rr(g, 44, 48, 424, 160, 24); g.fillStyle = '#fff8e6'; g.fill();
        g.restore();
        rr(g, 44, 48, 424, 160, 24); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
        rr(g, 54, 58, 404, 140, 16); g.lineWidth = 2.5; g.strokeStyle = hexToRgba(st.color, 0.55); g.stroke();
        // 图标
        g.beginPath(); g.arc(108, 128, 38, 0, 7); g.fillStyle = st.color; g.fill();
        g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
        drawStar(g, 108, 130, 22, 10, 5); g.fillStyle = '#fff8e6'; g.fill();
        // 文字
        const lab = st.label;
        const fs = lab.length <= 4 ? 62 : (lab.length <= 6 ? 54 : 44);
        g.font = `900 ${fs}px "Microsoft YaHei","Arial Black",sans-serif`;
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.lineWidth = 8; g.strokeStyle = INK; g.lineJoin = 'round';
        g.strokeText(lab, 158, 116); g.fillStyle = INK; g.fillText(lab, 158, 116);
        g.font = '800 20px "Microsoft YaHei","Arial Black",sans-serif';
        g.fillStyle = st.dark; g.fillText(st.sub, 160, 168);
      }),
      door: makeTex(256, 256, (g) => {
        g.fillStyle = st.color; g.fillRect(0, 0, 256, 256);
        for (let x = 18; x < 238; x += 14) {
          g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x, 20, 4, 216);
          g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 6, 20, 4, 216);
        }
        g.fillStyle = st.dark; g.fillRect(0, 0, 256, 16); g.fillRect(0, 240, 256, 16); g.fillRect(0, 0, 14, 256); g.fillRect(242, 0, 14, 256);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(125, 16, 6, 224);
        // 锁杆
        for (const x of [52, 84, 172, 204]) {
          g.fillStyle = INK; g.fillRect(x - 3, 22, 12, 212);
          g.fillStyle = '#cfd6e6'; g.fillRect(x, 24, 6, 208);
          g.fillStyle = INK; g.fillRect(x - 12, 138, 30, 10);
          g.fillStyle = '#ffe066'; g.fillRect(x - 9, 140, 24, 6);
        }
        // 小标签
        rr(g, 98, 44, 60, 42, 8); g.fillStyle = '#fff8e6'; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
        drawStar(g, 128, 66, 13, 6, 5); g.fillStyle = st.color; g.fill();
        // 铰链
        for (const y of [52, 128, 204]) {
          g.fillStyle = st.dark; g.fillRect(10, y, 12, 22); g.fillRect(234, y, 12, 22);
        }
        g.font = '900 20px "Arial Black",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff8e6';
        g.fillText('NAILONG', 128, 232);
      }),
      roof: makeTex(256, 256, (g) => {
        g.fillStyle = st.color; g.fillRect(0, 0, 256, 256);
        for (let y = 10; y < 250; y += 18) {
          g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(0, y, 256, 4);
          g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, y + 7, 256, 4);
        }
        g.strokeStyle = st.dark; g.lineWidth = 16; g.strokeRect(0, 0, 256, 256);
      }),
    };
  }

  /* ---- 木箱 ---- */
  const crateLabels = ['奶龙', '鲜奶', '香肠', '加急'];
  TEX.crates = crateLabels.map((label, idx) => makeTex(256, 256, (g) => {
    g.fillStyle = '#e8b56a'; g.fillRect(0, 0, 256, 256);
    const rows = 5, ph = 256 / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = ['#eab970', '#e2ab60', '#efc17c', '#e5ae64', '#e8b56a'][r];
      g.fillRect(0, r * ph, 256, ph);
      g.fillStyle = 'rgba(110,65,25,0.75)'; g.fillRect(0, r * ph, 256, 3);
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, r * ph + 3, 256, 3);
      g.strokeStyle = 'rgba(140,90,40,0.25)'; g.lineWidth = 1.2;
      for (let k = 0; k < 2; k++) {
        g.beginPath(); g.moveTo(0, r * ph + 12 + k * 18 + Math.random() * 6);
        g.bezierCurveTo(80, r * ph + 8 + k * 18, 170, r * ph + 22 + k * 18, 256, r * ph + 12 + k * 18); g.stroke();
      }
    }
    // 斜撑
    g.save();
    g.strokeStyle = '#9c6428'; g.lineWidth = 26; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(22, 236); g.lineTo(236, 20); g.stroke();
    g.strokeStyle = '#d49a54'; g.lineWidth = 18;
    g.beginPath(); g.moveTo(22, 236); g.lineTo(236, 20); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(18, 224); g.lineTo(220, 20); g.stroke();
    g.restore();
    // 边框
    g.fillStyle = '#c98a45'; g.fillRect(0, 0, 256, 18); g.fillRect(0, 238, 256, 18); g.fillRect(0, 0, 18, 256); g.fillRect(238, 0, 18, 256);
    g.strokeStyle = 'rgba(90,52,20,0.8)'; g.lineWidth = 3; g.strokeRect(18, 18, 220, 220);
    g.fillStyle = '#6b4a2a';
    for (const [x, y] of [[9, 9], [247, 9], [9, 247], [247, 247], [9, 128], [247, 128]]) {
      g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    }
    // 印章
    g.save();
    g.translate(128, 128); g.rotate(-0.13 + idx * 0.04);
    g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fillStyle = '#fff3d6'; g.fill();
    g.lineWidth = 6; g.strokeStyle = idx % 2 ? '#d94a55' : INK; g.stroke();
    g.beginPath(); g.arc(0, 0, 45, 0, 7); g.lineWidth = 2.5; g.strokeStyle = hexToRgba(idx % 2 ? '#d94a55' : '#2f86d8', 0.7); g.stroke();
    g.font = '900 38px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = idx % 2 ? '#d94a55' : INK;
    g.fillText(label, 0, 2);
    g.restore();
  }));

  /* ---- 油桶 ---- */
  const barrelStyles = {
    coral: { color: '#ff5d6d', dark: '#c53a4a', accent: '#ffe066' },
    teal: { color: '#27c2d6', dark: '#128fa8', accent: '#fff8e6' },
    yellow: { color: '#ffd23f', dark: '#d9a41c', accent: '#ff5d6d' },
  };
  TEX.barrelStyles = barrelStyles;
  TEX.barrels = {};
  for (const key of Object.keys(barrelStyles)) {
    const st = barrelStyles[key];
    TEX.barrels[key] = makeTex(256, 256, (g) => {
      g.fillStyle = st.color; g.fillRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(40, 0, 34, 256);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(190, 0, 26, 256);
      for (const y of [44, 196]) {
        g.fillStyle = st.dark; g.fillRect(0, y, 256, 18);
        g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, y + 2, 256, 4);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y + 14, 256, 4);
      }
      g.fillStyle = st.dark; g.fillRect(0, 0, 256, 10); g.fillRect(0, 246, 256, 10);
      rr(g, 68, 88, 120, 84, 16); g.fillStyle = '#fff8e6'; g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
      g.font = '900 38px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = INK; g.fillText('奶龙', 128, 130);
    });
  }

  /* ---- 警示条纹 ---- */
  TEX.hazard = makeTex(128, 32, (g, w, h) => {
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#23263c';
    for (let x = -32; x < w + 32; x += 32) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill();
    }
  }, { repeat: [1, 1] });
  TEX.hazardMat = new T.MeshBasicMaterial({ map: TEX.hazard, transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  /* ---- 坡道 ---- */
  TEX.ramp = makeTex(128, 256, (g) => {
    g.fillStyle = '#e3b066'; g.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 42) {
      g.fillStyle = 'rgba(110,65,25,0.5)'; g.fillRect(0, y, 128, 3);
    }
    for (const y of [26, 90, 154, 218]) {
      g.fillStyle = '#2f86d8'; g.fillRect(14, y, 100, 18);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(14, y, 100, 4);
      g.fillStyle = INK; g.fillRect(14, y + 16, 100, 3);
    }
    // 向上箭头
    g.fillStyle = '#fff8e6'; g.strokeStyle = INK; g.lineWidth = 4;
    for (const y of [128, 196]) {
      g.beginPath(); g.moveTo(64, y - 22); g.lineTo(88, y + 4); g.lineTo(74, y + 4); g.lineTo(74, y + 18); g.lineTo(54, y + 18); g.lineTo(54, y + 4); g.lineTo(40, y + 4); g.closePath();
      g.fill(); g.stroke();
    }
    g.fillStyle = '#ff5d6d'; g.fillRect(0, 0, 9, 256); g.fillRect(119, 0, 9, 256);
    g.fillStyle = INK; g.fillRect(9, 0, 3, 256); g.fillRect(116, 0, 3, 256);
  });

  /* ---- 中央通道 ---- */
  TEX.tunnelFloor = makeTex(256, 512, (g) => {
    g.fillStyle = '#36445f'; g.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 64) {
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y, 256, 4);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, y + 4, 256, 3);
    }
    for (let x = 0; x < 256; x += 64) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 3, 512); }
    g.fillStyle = '#ffd23f'; g.fillRect(10, 0, 14, 512); g.fillRect(232, 0, 14, 512);
    g.fillStyle = INK; g.fillRect(24, 0, 4, 512); g.fillRect(228, 0, 4, 512);
    for (const y of [128, 300, 450]) {
      g.save(); g.translate(128, y);
      g.fillStyle = '#ffe066'; g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(0, -46); g.lineTo(42, -2); g.lineTo(16, -2); g.lineTo(16, 34); g.lineTo(-16, 34); g.lineTo(-16, -2); g.lineTo(-42, -2); g.closePath();
      g.fill(); g.stroke(); g.restore();
    }
  });
  TEX.tunnelWall = makeTex(256, 128, (g) => {
    g.fillStyle = '#267a9b'; g.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 4, 10, 6, 108);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 16, 10, 6, 108);
    }
    g.fillStyle = '#1a5875'; g.fillRect(0, 0, 256, 12); g.fillRect(0, 116, 256, 12);
    g.fillStyle = '#ffe066'; g.fillRect(0, 56, 256, 8);
    g.fillStyle = INK; g.fillRect(0, 64, 256, 3);
  }, { repeat: [4, 1] });

  /* ---- 高台侧面 ---- */
  TEX.platformSide = makeTex(512, 128, (g) => {
    g.fillStyle = '#2f86d8'; g.fillRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, 0, 512, 14);
    for (let x = 24; x < 512; x += 64) {
      g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(x, 14, 3, 98);
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.beginPath(); g.arc(x + 16, 12, 2.5, 0, 7); g.arc(x + 48, 12, 2.5, 0, 7); g.fill();
    }
    g.font = '900 44px "Arial Black","Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = INK; g.lineJoin = 'round';
    g.strokeText('CARGO DECK 01', 256, 52); g.fillStyle = '#fff8e6'; g.fillText('CARGO DECK 01', 256, 52);
    g.fillStyle = '#ffd23f'; g.fillRect(0, 102, 512, 26);
    g.fillStyle = '#23263c';
    for (let x = -40; x < 560; x += 40) {
      g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 20, 128); g.lineTo(x + 40, 102); g.lineTo(x + 20, 102); g.closePath(); g.fill();
    }
  });

  /* ---- 出生点地面贴花 ---- */
  TEX.spawnDecals = {};
  for (const team of ['blue', 'red']) {
    const col = team === 'blue' ? '#2f8cff' : '#ff4d5f';
    const name = team === 'blue' ? '蓝队' : '红队';
    TEX.spawnDecals[team] = makeTex(512, 512, (g) => {
      g.clearRect(0, 0, 512, 512);
      g.beginPath(); g.arc(256, 256, 226, 0, 7); g.fillStyle = hexToRgba(col, 0.22); g.fill();
      g.lineWidth = 22; g.strokeStyle = col; g.stroke();
      g.beginPath(); g.arc(256, 256, 196, 0, 7); g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.setLineDash([22, 16]); g.stroke(); g.setLineDash([]);
      // 朝向箭头（北）
      g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 8; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(256, 58); g.lineTo(296, 112); g.lineTo(272, 112); g.lineTo(272, 148); g.lineTo(240, 148); g.lineTo(240, 112); g.lineTo(216, 112); g.closePath(); g.fill(); g.stroke();
      g.font = '900 112px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 18; g.strokeStyle = INK; g.lineJoin = 'round';
      g.strokeText(name, 256, 258); g.fillStyle = '#fff8e6'; g.fillText(name, 256, 258);
      g.font = '900 50px "Microsoft YaHei",sans-serif'; g.lineWidth = 10;
      g.strokeText('出生点', 256, 352); g.fillStyle = '#ffe066'; g.fillText('出生点', 256, 352);
    });
  }

  /* ---- 招牌 ---- */
  TEX.signNailong = makeTex(512, 160, (g) => {
    rr(g, 8, 8, 496, 144, 30); g.fillStyle = '#ffd23f'; g.fill();
    g.lineWidth = 12; g.strokeStyle = INK; g.stroke();
    rr(g, 24, 24, 464, 112, 20); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.stroke();
    g.font = '900 92px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = INK; g.lineJoin = 'round';
    g.strokeText('奶龙号', 256, 86); g.fillStyle = '#ff5d6c'; g.fillText('奶龙号', 256, 86);
  });

  /* ---- 船桥正面 ---- */
  TEX.bridgeFacade = makeTex(1024, 384, (g) => {
    g.fillStyle = '#fff1d6'; g.fillRect(0, 0, 1024, 384);
    // 面板线
    g.strokeStyle = 'rgba(160,140,110,0.35)'; g.lineWidth = 3;
    for (let x = 0; x <= 1024; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 384); g.stroke(); }
    g.fillStyle = '#23b5c9'; g.fillRect(0, 0, 1024, 30);
    g.fillStyle = INK; g.fillRect(0, 30, 1024, 5);
    // 上排窗
    for (let i = 0; i < 8; i++) {
      const x = 54 + i * 118;
      rr(g, x, 56, 88, 86, 18); g.fillStyle = '#4fc3ff'; g.fill();
      g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
      g.save(); rr(g, x, 56, 88, 86, 18); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.beginPath(); g.moveTo(x + 8, 60); g.lineTo(x + 44, 60); g.lineTo(x + 12, 138); g.lineTo(x - 20, 138); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath(); g.moveTo(x + 56, 60); g.lineTo(x + 72, 60); g.lineTo(x + 40, 138); g.lineTo(x + 24, 138); g.closePath(); g.fill();
      g.restore();
    }
    // 大标题
    g.font = '900 78px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = INK; g.lineJoin = 'round';
    g.strokeText('奶龙号 · NAILONG', 512, 224); g.fillStyle = '#1c2340'; g.fillText('奶龙号 · NAILONG', 512, 224);
    g.font = '800 24px "Arial Black","Microsoft YaHei",sans-serif';
    g.fillStyle = '#2f86d8'; g.fillText('HAPPY CARGO SHIP  ·  SAUSAGE PARTY STYLE', 512, 274);
    // 底部条纹
    g.fillStyle = '#ff5a5f'; g.fillRect(0, 318, 1024, 44);
    g.fillStyle = '#ffd23f'; g.fillRect(0, 362, 1024, 12);
    g.fillStyle = INK; g.fillRect(0, 312, 1024, 6); g.fillRect(0, 374, 1024, 10);
    for (let i = 0; i < 4; i++) {
      g.beginPath(); g.arc(90 + i * 280, 340, 12, 0, 7); g.fillStyle = '#fff8e6'; g.fill();
      g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    }
  });
  TEX.bridgeTop = makeTex(512, 192, (g) => {
    g.fillStyle = '#fff1d6'; g.fillRect(0, 0, 512, 192);
    g.fillStyle = '#23b5c9'; g.fillRect(0, 0, 512, 18);
    for (let i = 0; i < 3; i++) {
      const x = 44 + i * 152;
      rr(g, x, 34, 110, 82, 16); g.fillStyle = '#4fc3ff'; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.38)'; g.fillRect(x + 14, 42, 18, 66);
    }
    rr(g, 140, 130, 232, 44, 14); g.fillStyle = '#ff5a5f'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
    g.font = '900 28px "Arial Black",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff8e6'; g.fillText('BRIDGE', 256, 153);
  });

  /* ---- 彩虹豆 ---- */
  TEX.rainbowBean = makeTex(128, 64, (g) => {
    const cols = ['#ff5d6d', '#ff9a3c', '#ffd23f', '#5fd36a', '#35b7ff', '#9b6bff'];
    const bw = 128 / cols.length;
    cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * bw, 0, bw + 1, 64); });
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.beginPath(); g.ellipse(38, 16, 20, 8, -0.25, 0, 7); g.fill();
  });

  /* ---- 粒子贴图 ---- */
  TEX.burst = makeTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.translate(64, 64);
    // 外圈尖刺
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? 58 : 26;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.lineWidth = 9; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#fff8d6'; g.fill();
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? 36 : 17;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fillStyle = '#ffd23f'; g.fill();
  });
  TEX.poof = makeTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    const blobs = [[40, 72, 26], [64, 56, 30], [90, 70, 26], [52, 88, 22], [80, 90, 22], [30, 86, 16], [100, 88, 15]];
    // 描边
    for (const [x, y, r] of blobs) { g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.fillStyle = INK; g.fill(); }
    // 白色主体
    for (const [x, y, r] of blobs) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fffdf2'; g.fill(); }
    // 暖色内层
    for (const [x, y, r] of [[44, 76, 14], [66, 62, 16], [86, 76, 12]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#ffe27a'; g.fill(); }
  });
  TEX.glow = makeTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,240,170,0.85)');
    gr.addColorStop(1, 'rgba(255,220,100,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });

  /* ---- 小旗 ---- */
  TEX.flags = {};
  const flagDefs = {
    blue: { bg: '#2f8cff', accent: '#ffd23f', text: '蓝队' },
    red: { bg: '#ff4d5f', accent: '#fff8e6', text: '红队' },
    yellow: { bg: '#ffd23f', accent: '#ff5d6c', text: '奶龙' },
    teal: { bg: '#25c4d8', accent: '#fff8e6', text: '奶龙号' },
  };
  for (const key of Object.keys(flagDefs)) {
    const d = flagDefs[key];
    TEX.flags[key] = makeTex(256, 160, (g) => {
      g.fillStyle = d.bg; g.fillRect(0, 0, 256, 160);
      g.fillStyle = d.accent; g.fillRect(0, 124, 256, 36);
      g.fillStyle = INK; g.fillRect(0, 118, 256, 6); g.fillRect(0, 0, 256, 8);
      g.font = '900 74px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = INK; g.lineJoin = 'round';
      g.strokeText(d.text, 128, 68); g.fillStyle = '#fff8e6'; g.fillText(d.text, 128, 68);
    });
  }
}
