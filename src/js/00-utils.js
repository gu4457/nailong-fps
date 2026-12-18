/* ============================================================
   基础工具 / 配置 / 音效引擎
   ============================================================ */
const T = THREE;
const $ = (id) => document.getElementById(id);

const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const rand = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function dampAngle(a, b, lambda, dt) {
  return a + angleDelta(a, b) * (1 - Math.exp(-lambda * dt));
}
function yawFromDir(dx, dz) { return Math.atan2(-dx, -dz); }

/* ---------------- 全局配置 ---------------- */
const CFG = {
  deckHalfX: 16,
  deckHalfZ: 38,
  playerRadius: 0.42,
  playerHeight: 1.75,
  eyeHeight: 1.62,
  stepHeight: 0.55,
  gravity: 17,
  walkSpeed: 4.9,
  sprintSpeed: 6.7,
  aimSpeed: 2.9,
  jumpSpeed: 5.6,
  winScore: 25,
  milkWinScore: 3,
  bioTime: 120,
  bioKillTarget: 15,
  bioInfectTarget: 7,
  bioStartDelay: 3,
  bioZombieHp: 2500,
  bioZombieSpeedMul: 1.6,
  bioZombiePlayerHp: 600,
  matchTime: 300,
  botRespawn: 3.0,
  playerRespawn: 3.0,
  baseFov: 75,
  weaponFov: 52,
  blueSpawns: [[0, 34], [-5, 34.2], [5, 34.2], [-10, 33], [10, 33]],
  redSpawns: [[0, -34], [5, -34.2], [-5, -34.2], [10, -33], [-10, -33]],
};

const WEAPONS = [
  {
    id: 'rifle', name: '泡泡突击枪', slotName: '泡泡枪', auto: true,
    damage: 24, headMul: 1.6, interval: 0.092, magSize: 30, reloadTime: 1.35,
    pellets: 1, spreadHip: 0.012, spreadAds: 0.003, spreadMove: 0.008,
    recoilPitch: 0.0082, recoilYaw: 0.0042, range: 140, falloffStart: 55, falloffEnd: 130, minDmg: 0.72,
    adsFov: 50, tracerColor: '#8ff7ff', tracerRadius: 0.022,
  },
  {
    id: 'shotgun', name: '彩虹霰弹枪', slotName: '彩虹枪', auto: false,
    damage: 13, headMul: 1.35, interval: 0.8, magSize: 6, reloadTime: 1.7,
    pellets: 9, spreadHip: 0.075, spreadAds: 0.055, spreadMove: 0.01,
    recoilPitch: 0.042, recoilYaw: 0.016, range: 60, falloffStart: 9, falloffEnd: 30, minDmg: 0.42,
    adsFov: 58, tracerColor: '#ffd23f', tracerRadius: 0.018,
  },
  {
    id: 'sniper', name: '彩虹狙击枪', slotName: '彩虹狙', auto: false, scope: true,
    damage: 95, headMul: 2.2, interval: 1.15, magSize: 5, reloadTime: 2.15,
    pellets: 1, spreadHip: 0.055, spreadAds: 0.00025, spreadMove: 0.02,
    recoilPitch: 0.09, recoilYaw: 0.014, range: 220, falloffStart: 90, falloffEnd: 210, minDmg: 0.75,
    adsFov: 24, tracerColor: '#c59bff', tracerRadius: 0.038,
  },
  {
    id: 'knife', name: '奶龙匕首', slotName: '匕首', auto: true, melee: true,
    damage: 55, headMul: 1.6, interval: 0.5, magSize: 0, reloadTime: 0,
    pellets: 1, spreadHip: 0, spreadAds: 0, spreadMove: 0,
    recoilPitch: 0, recoilYaw: 0, range: 2.9, falloffStart: 2.9, falloffEnd: 2.9, minDmg: 1,
    adsFov: 68, tracerColor: '#ff8fc0', tracerRadius: 0.02,
  },
];

/* 人机强度：伤害 / 命中散布(越小越准) / 思考反应间隔 / 移速 / 开火间隔 / 血量 */
const DIFFICULTY = {
  easy:   { name: '简单', dmg: 0.45, spread: 1.9, think: 1.6, speed: 0.82, fire: 1.5, hp: 0.8 },
  normal: { name: '普通', dmg: 1.0,  spread: 1.0, think: 1.0, speed: 1.0,  fire: 1.0, hp: 1.0 },
  hard:   { name: '困难', dmg: 1.5,  spread: 0.6, think: 0.72, speed: 1.12, fire: 0.78, hp: 1.2 },
  insane: { name: '炼狱', dmg: 2.2,  spread: 0.3, think: 0.5,  speed: 1.24, fire: 0.58, hp: 1.5 },
};

const BOT_DEFS = [
  { team: 'blue', name: '奶龙布丁' },
  { team: 'blue', name: '奶龙阿呆' },
  { team: 'blue', name: '奶龙小蓝' },
  { team: 'red', name: '暴躁奶龙' },
  { team: 'red', name: '奶龙大王' },
  { team: 'red', name: '贪吃奶龙' },
  { team: 'red', name: '奶龙飞飞' },
];

/* ============================================================
   WebAudio 合成音效 + 轻快背景音乐（全部程序生成，无外部文件）
   ============================================================ */
const Audio = (() => {
  let ctx = null, master = null, sfxBus = null, musicBus = null, ambBus = null;
  let noiseBuf = null;
  let muted = false;
  let musicWanted = 'off';
  let musicNext = 0, musicStep = 0;
  let lastEnemyShotAt = 0;
  let ambStarted = false;
  let ready = false;

  const BPM = 112;
  const EIGHTH = 60 / BPM / 2;
  const CHORDS = [
    [60, 64, 67, 72, 76, 72, 67, 64],
    [59, 62, 67, 71, 74, 71, 67, 62],
    [57, 60, 64, 69, 72, 69, 64, 60],
    [57, 60, 65, 69, 72, 69, 65, 60],
  ];
  const BASS = [36, 43, 45, 41];
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function makeNoise(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function init() {
    if (ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.0; musicBus.connect(master);
      ambBus = ctx.createGain(); ambBus.gain.value = 0.0; ambBus.connect(master);
      noiseBuf = makeNoise(2.0);
      ready = true;
    } catch (e) { ctx = null; ready = false; }
  }

  function startAmbient() {
    if (!ctx || ambStarted) return;
    ambStarted = true;
    try {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.4;
      const g = ctx.createGain(); g.gain.value = 0.85;
      src.connect(lp); lp.connect(g); g.connect(ambBus); src.start();
      ambBus.gain.setTargetAtTime(0.075, ctx.currentTime, 0.6);
    } catch (e) { /* ignore */ }
  }

  function unlock() {
    if (!ready) init();
    if (!ctx) return;
    try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) { /* ignore */ }
    startAmbient();
  }

  /* ---------- 基础发声 ---------- */
  function tone(type, f0, f1, dur, vol, delay = 0, dest = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.06);
  }

  function noise(dur, vol, type, freq, q, delay = 0, f1 = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = type || 'bandpass';
    flt.frequency.setValueAtTime(freq, t0);
    if (f1) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    flt.Q.value = q === undefined ? 1 : q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(sfxBus);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
  }

  /* ---------- 对外音效 ---------- */
  const api = {
    unlock,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.02);
      return muted;
    },
    setMusic(mode) {
      musicWanted = mode;
      if (!ctx) return;
      const target = mode === 'on' ? 0.085 : (mode === 'low' ? 0.028 : 0.0);
      try { musicBus.gain.setTargetAtTime(target, ctx.currentTime, 0.25); } catch (e) { /* ignore */ }
      if (mode === 'off') { musicNext = 0; musicStep = 0; }
    },
    update() {
      if (!ctx || musicWanted === 'off' || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (musicNext < now - 0.1) musicNext = now + 0.06;
      while (musicNext < now + 0.22) {
        scheduleStep(musicStep, musicNext);
        musicStep++;
        musicNext += EIGHTH;
      }
    },
    click() { tone('triangle', 620, 880, 0.07, 0.16); },
    shoot(kind) {
      if (!ctx) return;
      if (kind === 'sniper') {
        noise(0.32, 0.62, 'lowpass', 950, 0.75, 0, 260);
        noise(0.1, 0.34, 'bandpass', 2800, 1.3);
        tone('sine', 120, 34, 0.3, 0.5);
        tone('square', 70, 30, 0.19, 0.18);
      } else if (kind === 'shotgun') {
        noise(0.26, 0.5, 'lowpass', 1300, 0.6, 0, 240);
        noise(0.1, 0.28, 'bandpass', 2400, 1.2);
        tone('sine', 150, 42, 0.24, 0.5);
        tone('square', 90, 38, 0.16, 0.16);
      } else {
        const r = rand(0.94, 1.07);
        noise(0.075, 0.3, 'bandpass', 1900 * r, 1.1, 0, 700);
        tone('square', 220 * r, 75, 0.075, 0.16);
        tone('sine', 130 * r, 55, 0.09, 0.24);
        noise(0.025, 0.14, 'highpass', 4200, 0.7);
      }
    },
    knife() {
      if (!ctx) return;
      noise(0.12, 0.2, 'bandpass', 2600, 1.2, 0.02);
      tone('triangle', 720, 220, 0.11, 0.16);
      noise(0.06, 0.1, 'highpass', 5200, 0.6, 0.04);
    },
    enemyShoot(dist) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (t - lastEnemyShotAt < 0.045) return;
      lastEnemyShotAt = t;
      const v = clamp(1.15 / (1 + dist * 0.075), 0.06, 1);
      noise(0.075, 0.24 * v, 'bandpass', 1250, 1.2, 0, 500);
      tone('square', 170, 60, 0.075, 0.1 * v);
    },
    hit(head) {
      tone('sine', head ? 1450 : 980, head ? 1750 : 1150, 0.055, 0.22);
      noise(0.025, 0.12, 'highpass', 3200, 0.8);
    },
    kill() {
      tone('triangle', 880, 880, 0.1, 0.26);
      tone('triangle', 1174.66, 1174.66, 0.12, 0.26, 0.085);
      tone('triangle', 1567.98, 1567.98, 0.2, 0.24, 0.17);
      noise(0.06, 0.1, 'highpass', 5000, 0.8, 0.02);
    },
    hurt() {
      tone('sine', 170, 58, 0.18, 0.42);
      noise(0.12, 0.22, 'lowpass', 620, 0.7);
    },
    empty() { noise(0.035, 0.16, 'highpass', 2400, 0.8); tone('square', 320, 240, 0.035, 0.06); },
    reloadStart() {
      noise(0.05, 0.18, 'bandpass', 1500, 1.5);
      tone('square', 260, 190, 0.05, 0.07, 0.02);
      tone('square', 200, 150, 0.05, 0.07, 0.26);
    },
    reloadEnd() {
      noise(0.045, 0.22, 'bandpass', 2100, 1.6);
      tone('triangle', 520, 760, 0.07, 0.15, 0.02);
      noise(0.04, 0.16, 'highpass', 3200, 0.9, 0.09);
    },
    step() {
      const r = rand(0.85, 1.15);
      noise(0.055, 0.085, 'lowpass', 320 * r, 0.6);
    },
    jump() { tone('sine', 260, 420, 0.11, 0.1); noise(0.06, 0.06, 'bandpass', 800, 0.8); },
    land() { noise(0.07, 0.12, 'lowpass', 260, 0.6); },
    spawn() {
      tone('triangle', 520, 780, 0.11, 0.18);
      tone('triangle', 780, 1040, 0.14, 0.16, 0.09);
    },
    matchStart() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => tone('triangle', n, n, 0.2, 0.2, i * 0.09));
      tone('sine', 130.81, 130.81, 0.5, 0.2);
    },
    victory() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
      const times = [0, 0.11, 0.22, 0.33, 0.5, 0.61, 0.72];
      seq.forEach((n, i) => tone('triangle', n, n, i === 6 ? 0.5 : 0.2, 0.24, times[i]));
    },
    defeat() {
      const seq = [440, 392, 349.23, 293.66];
      seq.forEach((n, i) => tone('triangle', n, n * 0.97, 0.34, 0.22, i * 0.22));
    },
    pickup(type) {
      if (!ctx) return;
      if (type === 'rainbow') {
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone('triangle', n, n, 0.14, 0.2, i * 0.055));
      } else if (type === 'milk') {
        tone('triangle', 660, 660, 0.1, 0.2); tone('triangle', 880, 880, 0.14, 0.2, 0.08);
        noise(0.06, 0.08, 'bandpass', 1800, 1.4, 0.02);
      } else if (type === 'spicy') {
        tone('square', 420, 520, 0.09, 0.12); tone('square', 520, 760, 0.13, 0.12, 0.08);
        noise(0.22, 0.14, 'highpass', 3200, 0.7, 0.02);
      } else if (type === 'gum') {
        tone('sine', 320, 760, 0.13, 0.2); tone('sine', 520, 1040, 0.15, 0.16, 0.06);
        noise(0.05, 0.12, 'bandpass', 1600, 1.6, 0.13);
      } else if (type === 'star') {
        tone('triangle', 880, 880, 0.08, 0.16); tone('triangle', 1174.66, 1174.66, 0.1, 0.14, 0.06);
      } else if (type === 'airdrop') {
        [659.25, 783.99, 1046.5, 1318.51].forEach((n, i) => tone('triangle', n, n, 0.16, 0.22, i * 0.07));
        tone('sine', 196, 392, 0.3, 0.18);
      }
    },
    roll() {
      if (!ctx) return;
      noise(0.3, 0.26, 'bandpass', 480, 0.7, 0, 1900);
      tone('sine', 170, 330, 0.24, 0.13);
    },
    bubble() {
      if (!ctx) return;
      tone('sine', 280, 820, 0.14, 0.22);
      tone('sine', 420, 1180, 0.16, 0.18, 0.05);
      tone('sine', 360, 960, 0.14, 0.16, 0.11);
      noise(0.14, 0.16, 'bandpass', 1700, 1.3, 0.09);
      tone('sine', 900, 420, 0.12, 0.12, 0.18);
    },
    berserk() {
      if (!ctx) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((n, i) => tone('triangle', n, n, 0.16, 0.22, i * 0.055));
      tone('sawtooth', 110, 220, 0.38, 0.1);
      noise(0.2, 0.12, 'bandpass', 900, 0.8, 0.0, 2600);
    },
    airdrop() {
      if (!ctx) return;
      tone('sine', 1250, 420, 0.75, 0.16);
      tone('triangle', 880, 880, 0.12, 0.22, 0.76);
      tone('triangle', 1174.66, 1174.66, 0.2, 0.22, 0.86);
      noise(0.18, 0.2, 'lowpass', 260, 0.6, 1.15);
    },
    shieldHit() {
      if (!ctx) return;
      tone('sine', 700, 1120, 0.08, 0.16);
      noise(0.05, 0.1, 'highpass', 3000, 0.8);
    },
    explode() {
      if (!ctx) return;
      noise(0.5, 0.5, 'lowpass', 900, 0.6, 0, 90);
      tone('sawtooth', 130, 38, 0.48, 0.34);
      tone('triangle', 280, 60, 0.3, 0.16, 0.02);
      noise(0.14, 0.3, 'highpass', 2600, 0.9, 0.01);
      noise(0.8, 0.12, 'lowpass', 200, 0.6, 0.16);
    },
    crateBreak() {
      if (!ctx) return;
      noise(0.22, 0.34, 'bandpass', 900, 0.8);
      noise(0.3, 0.2, 'lowpass', 420, 0.7, 0.03);
      tone('square', 220, 90, 0.12, 0.1, 0.01);
      tone('triangle', 520, 180, 0.14, 0.08, 0.05);
    },
    crateHit() {
      if (!ctx) return;
      noise(0.07, 0.16, 'bandpass', 1100, 1.2);
      tone('square', 300, 180, 0.05, 0.08);
    },
    barrelHit() {
      if (!ctx) return;
      tone('square', 520, 380, 0.06, 0.11);
      noise(0.05, 0.13, 'highpass', 2200, 0.9);
    },
    capture(team) {
      if (!ctx) return;
      const base = team === 'red' ? 392 : 523.25;
      [base, base * 1.25, base * 1.5, base * 2].forEach((n, i) => tone('triangle', n, n, 0.28, 0.2, i * 0.07));
      tone('sine', base / 2, base, 0.45, 0.16);
    },
    objectiveTick() {
      if (!ctx) return;
      tone('sine', 880, 1180, 0.07, 0.1);
    },
    claw() {
      if (!ctx) return;
      noise(0.16, 0.24, 'bandpass', 1400, 1.1);
      tone('sawtooth', 260, 90, 0.15, 0.14);
      noise(0.1, 0.12, 'highpass', 4200, 0.8, 0.05);
    },
    infect() {
      if (!ctx) return;
      tone('sawtooth', 180, 420, 0.32, 0.18);
      tone('sine', 420, 140, 0.36, 0.14, 0.05);
      noise(0.3, 0.18, 'bandpass', 700, 0.9);
    },
    pounce() {
      if (!ctx) return;
      // 低频扑击呼啸 + 落地闷响 + 利爪撕扯
      tone('sawtooth', 520, 90, 0.3, 0.2);
      noise(0.26, 0.22, 'bandpass', 900, 1.1);
      tone('sine', 110, 45, 0.24, 0.26, 0.1);
      noise(0.1, 0.12, 'highpass', 3600, 0.7, 0.09);
    },
  };

  function scheduleStep(step, t) {
    const bar = Math.floor(step / 8) % 4;
    const idx = step % 8;
    const chord = CHORDS[bar];
    // 马林巴风琶音
    marimba(midi(chord[idx]), t, 0.16, 0.085);
    // 低音
    if (idx === 0 || idx === 4) bassNote(midi(BASS[bar]), t, 0.42, 0.12);
    // 沙锤
    if (idx % 2 === 1) shaker(t, 0.03, 0.03);
    if (idx === 3 || idx === 7) shaker(t, 0.05, 0.018);
  }
  function marimba(freq, t, dur, vol) {
    try {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(freq, t);
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(freq * 2, t);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const g2 = ctx.createGain(); g2.gain.value = 0.22;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(musicBus);
      o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    } catch (e) { /* ignore */ }
  }
  function bassNote(freq, t, dur, vol) {
    try {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* ignore */ }
  }
  function shaker(t, dur, vol) {
    try {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5200;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(musicBus);
      src.start(t, Math.random()); src.stop(t + dur + 0.03);
    } catch (e) { /* ignore */ }
  }

  return api;
})();
