/* 地下生存堡垒 — 手绘风格画布美术（全部为代码绘制，无外部素材）
   所有绘制函数使用“格子单位”坐标：1 = 一个格子边长 */
(() => {
'use strict';
const TAU = Math.PI * 2;
function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hex(c) { return [1, 3, 5].map(k => parseInt(c.substr(k, 2), 16)); }
function mix(a, b, t) { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(',') + ')'; }
function shade(c, f) { return mix(c, f > 0 ? '#ffffff' : '#000000', Math.abs(f)); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function rad(g, x, y, r0, r1, stops) { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function line(g, pts, w, col, cap) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.lineWidth = w; g.strokeStyle = col; g.lineCap = cap || 'round'; g.lineJoin = 'round'; g.stroke(); }
function circ(g, x, y, r, col) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = col; g.fill(); }
function ell(g, x, y, rx, ry, col, rot) { g.beginPath(); g.ellipse(x, y, Math.max(rx, 1e-4), Math.max(ry, 1e-4), rot || 0, 0, TAU); g.fillStyle = col; g.fill(); }

/* ---------------- 岩层背景（缓存） ---------------- */
// 覆盖 x ∈ [-PAD, COLS+PAD], y ∈ [1, ROWS+PAD]
function rockBg(COLS, ROWS, TEX, PAD) {
  const W = COLS + PAD * 2, H = ROWS - 1 + PAD;
  const cv = document.createElement('canvas'); cv.width = Math.round(W * TEX); cv.height = Math.round(H * TEX);
  const g = cv.getContext('2d'); g.scale(TEX, TEX); g.translate(PAD, -1);
  const R = rng(7);
  const layers = [
    [1.0, '#5e4129', '#4b3320'], [2.3, '#6a4b30', '#553b25'], [3.7, '#57483d', '#463a31'],
    [5.4, '#4a4442', '#3a3533'], [7.2, '#36333a', '#29262d'],
  ];
  layers.forEach(([y0, c1, c2], k) => {
    g.beginPath(); g.moveTo(-PAD, y0 + (k ? 0.1 : 0));
    for (let x = -PAD; x <= COLS + PAD + 0.01; x += 0.25) g.lineTo(x, y0 + (k ? Math.sin(x * 1.3 + k * 2) * 0.12 + (R() - 0.5) * 0.08 : 0));
    g.lineTo(COLS + PAD, ROWS + PAD); g.lineTo(-PAD, ROWS + PAD); g.closePath();
    g.fillStyle = lin(g, 0, y0, 0, y0 + 1.6, [[0, c1], [1, c2]]); g.fill();
    if (k) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.025; g.stroke(); }
  });
  // 碎石、卵石
  for (let i = 0; i < 900; i++) {
    const x = -PAD + R() * W, y = 1 + R() * H, s = 0.015 + R() * R() * 0.07;
    const deep = (y - 1) / (ROWS - 1);
    const base = deep < 0.3 ? '#7a5a3c' : deep < 0.6 ? '#6f665d' : '#4f4b52';
    ell(g, x, y + s * 0.3, s * 1.1, s * 0.7, 'rgba(0,0,0,.35)', R());
    ell(g, x, y, s, s * 0.7, shade(base, (R() - 0.5) * 0.4), R());
    ell(g, x - s * 0.3, y - s * 0.25, s * 0.35, s * 0.2, 'rgba(255,255,255,.12)');
  }
  // 裂缝
  for (let i = 0; i < 70; i++) {
    let x = -PAD + R() * W, y = 1.2 + R() * (H - 0.2); const pts = [x, y];
    for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 0.3; y += R() * 0.15; pts.push(x, y); }
    line(g, pts, 0.012, 'rgba(0,0,0,.45)');
  }
  // 树根（表层）
  for (let i = 0; i < 26; i++) {
    let x = -PAD + R() * W, y = 1.0; const pts = [x, y];
    for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 0.18; y += 0.05 + R() * 0.12; pts.push(x, y); }
    line(g, pts, 0.02 * (0.5 + R()), 'rgba(40,24,12,.7)');
  }
  // 化石骨头
  for (let i = 0; i < 6; i++) {
    const x = -PAD + R() * W, y = 2.5 + R() * 3; g.save(); g.translate(x, y); g.rotate(R() * 3);
    g.fillStyle = 'rgba(214,200,170,.55)'; rr(g, -0.08, -0.012, 0.16, 0.024, 0.01); g.fill();
    circ(g, -0.08, -0.015, 0.018, 'rgba(214,200,170,.55)'); circ(g, -0.08, 0.015, 0.018, 'rgba(214,200,170,.55)');
    circ(g, 0.08, -0.015, 0.018, 'rgba(214,200,170,.55)'); circ(g, 0.08, 0.015, 0.018, 'rgba(214,200,170,.55)'); g.restore();
  }
  // 深层矿晶
  for (let i = 0; i < 28; i++) {
    const x = -PAD + R() * W, y = 5.3 + R() * (ROWS + PAD - 5.3), s = 0.03 + R() * 0.04;
    g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 0.8);
    g.beginPath(); g.moveTo(0, -s * 1.6); g.lineTo(s * 0.5, 0); g.lineTo(0, s * 0.5); g.lineTo(-s * 0.5, 0); g.closePath();
    g.fillStyle = R() < 0.5 ? 'rgba(90,200,220,.75)' : 'rgba(170,110,230,.7)'; g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-s * 0.12, -s * 1.1, s * 0.12, s * 0.7); g.restore();
  }
  // 深度暗化
  g.fillStyle = lin(g, 0, 1, 0, ROWS + PAD, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.55)']]);
  g.fillRect(-PAD, 1, W, H);
  return cv;
}

/* ---------------- 地表 ---------------- */
let surfaceItems = null;
function surface(g, COLS, t, env) {
  const { dusk, night } = env;
  if (!surfaceItems) {
    const R = rng(42); surfaceItems = { far: [], near: [] };
    for (let x = -3; x < COLS + 3; x += 0.35 + R() * 0.5) surfaceItems.far.push({ x, w: 0.3 + R() * 0.5, h: 0.4 + R() * 1.0, broken: R(), win: R() });
    surfaceItems.ash = Array.from({ length: 40 }, () => ({ x: R() * (COLS + 6) - 3, y: -1.6 + R() * 2.4, s: R() }));
  }
  const farCol = night ? '#151427' : mix('#7d7480', '#3b2a3d', dusk);
  const midCol = night ? '#0f0e1c' : mix('#5a5160', '#2a1d2c', dusk);
  // 远景废墟
  surfaceItems.far.forEach((b, i) => {
    const top = 0.84 - b.h * 0.9;
    g.fillStyle = i % 2 ? farCol : midCol;
    g.beginPath(); g.moveTo(b.x, 0.85); g.lineTo(b.x, top + b.broken * 0.2);
    g.lineTo(b.x + b.w * 0.3, top); g.lineTo(b.x + b.w * 0.45, top + 0.12 * b.broken); g.lineTo(b.x + b.w * 0.7, top + 0.05);
    g.lineTo(b.x + b.w, top + 0.25 * b.broken); g.lineTo(b.x + b.w, 0.85); g.closePath(); g.fill();
    // 窗洞
    g.fillStyle = night ? (b.win > 0.8 ? 'rgba(255,190,90,.35)' : 'rgba(0,0,0,.35)') : 'rgba(0,0,0,.28)';
    for (let wy = top + 0.12; wy < 0.75; wy += 0.14) for (let wx = b.x + 0.06; wx < b.x + b.w - 0.08; wx += 0.12) if ((wx * 7 + wy * 13) % 1 > 0.35) g.fillRect(wx, wy, 0.05, 0.07);
    // 钢筋
    if (b.broken > 0.5) line(g, [b.x + b.w * 0.45, top + 0.1, b.x + b.w * 0.5, top - 0.1, b.x + b.w * 0.56, top - 0.05], 0.012, farCol);
  });
  // 近景：枯树、汽车残骸、铁丝网
  const nearCol = night ? '#0a0912' : mix('#3a2e2a', '#1b1216', dusk);
  // 枯树
  g.save(); g.translate(0.8, 0.86);
  line(g, [0, 0, 0.02, -0.35, -0.08, -0.55], 0.04, nearCol); line(g, [0.02, -0.35, 0.16, -0.5, 0.2, -0.62], 0.025, nearCol); line(g, [-0.08, -0.55, -0.16, -0.62], 0.015, nearCol); line(g, [0.16, -0.5, 0.26, -0.5], 0.012, nearCol);
  g.restore();
  // 翻倒的汽车
  g.save(); g.translate(5.4, 0.86); g.rotate(-0.08);
  g.fillStyle = night ? '#1d1a26' : mix('#6b3b2f', '#3a1f1d', dusk); rr(g, -0.36, -0.2, 0.72, 0.14, 0.04); g.fill();
  g.beginPath(); g.moveTo(-0.2, -0.2); g.lineTo(-0.12, -0.32); g.lineTo(0.14, -0.32); g.lineTo(0.22, -0.2); g.closePath(); g.fill();
  g.fillStyle = 'rgba(160,200,220,.25)'; g.fillRect(-0.1, -0.3, 0.1, 0.08); g.fillRect(0.03, -0.3, 0.1, 0.08);
  circ(g, -0.22, -0.06, 0.07, '#111'); circ(g, 0.22, -0.06, 0.07, '#111'); circ(g, -0.22, -0.06, 0.03, '#555'); circ(g, 0.22, -0.06, 0.03, '#555');
  g.restore();
  // 铁丝网围栏
  for (let x = 1.6; x < 2.9; x += 0.4) line(g, [x, 0.86, x + 0.01, 0.58], 0.018, nearCol);
  for (let k = 0; k < 3; k++) line(g, [1.6, 0.62 + k * 0.08, 2.81, 0.62 + k * 0.08 + 0.02], 0.006, nearCol);
  // 路牌
  line(g, [6.3, 0.86, 6.3, 0.5], 0.02, nearCol);
  g.save(); g.translate(6.3, 0.5); g.rotate(0.2); g.fillStyle = night ? '#25242e' : '#8a6e2a'; g.beginPath(); g.moveTo(0, -0.08); g.lineTo(0.09, 0); g.lineTo(0, 0.08); g.lineTo(-0.09, 0); g.closePath(); g.fill(); g.restore();
  // 地面
  g.fillStyle = lin(g, 0, 0.82, 0, 1.05, [[0, night ? '#2a2318' : mix('#7a5f3a', '#4a3424', dusk)], [1, night ? '#1f1a12' : '#5a4128']]);
  g.beginPath(); g.moveTo(-3, 0.86);
  for (let x = -3; x <= COLS + 3; x += 0.2) g.lineTo(x, 0.85 + Math.sin(x * 3.1) * 0.012);
  g.lineTo(COLS + 3, 1.02); g.lineTo(-3, 1.02); g.closePath(); g.fill();
  // 枯草
  for (let x = -2.9; x < COLS + 3; x += 0.13) {
    const h = 0.025 + ((x * 91) % 1) * 0.04, sw = Math.sin(t * 1.5 + x) * 0.01;
    line(g, [x, 0.86, x - 0.01 + sw, 0.86 - h], 0.008, night ? '#3a3a2a' : '#8a7a40');
    line(g, [x + 0.02, 0.86, x + 0.035 + sw, 0.86 - h * 0.8], 0.007, night ? '#2e2e22' : '#9a8648');
  }
  // 飘落的灰烬
  surfaceItems.ash.forEach(a => {
    const x = ((a.x + t * 0.05 * (0.5 + a.s)) % (COLS + 6) + COLS + 6) % (COLS + 6) - 3, y = ((a.y + t * 0.04 + 1.6) % 2.4) - 1.6;
    circ(g, x, y, 0.006 + a.s * 0.006, night ? 'rgba(200,200,255,.25)' : 'rgba(80,70,70,.35)');
  });
}
function entrance(g, t, env) {
  // 地堡入口，梯子位于 x=0.86
  g.save();
  // 沙袋
  for (let k = 0; k < 4; k++) { ell(g, 0.28 + k * 0.1, 0.84, 0.065, 0.04, k % 2 ? '#8b7a52' : '#7d6c47'); ell(g, 0.33 + k * 0.1, 0.78, 0.065, 0.04, '#857450'); }
  // 混凝土掩体
  g.fillStyle = lin(g, 0, 0.5, 0, 0.86, [[0, '#8d8a84'], [1, '#5e5b56']]);
  g.beginPath(); g.moveTo(0.6, 0.86); g.lineTo(0.62, 0.56); g.quadraticCurveTo(0.86, 0.46, 1.08, 0.56); g.lineTo(1.1, 0.86); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.012; g.stroke();
  // 门洞
  g.fillStyle = '#0d0b09'; rr(g, 0.76, 0.62, 0.2, 0.24, 0.03); g.fill();
  // 闸门（半开）
  g.fillStyle = '#6b6f73'; g.fillRect(0.76, 0.6, 0.2, 0.06);
  for (let k = 0; k < 3; k++) { g.fillStyle = k % 2 ? '#e2b52b' : '#222'; g.beginPath(); g.moveTo(0.76 + k * 0.07, 0.66); g.lineTo(0.8 + k * 0.07, 0.6); g.lineTo(0.83 + k * 0.07, 0.6); g.lineTo(0.79 + k * 0.07, 0.66); g.fill(); }
  // 警示灯
  const blink = Math.sin(t * 4) > 0;
  circ(g, 0.86, 0.5, 0.028, '#333');
  circ(g, 0.86, 0.49, 0.022, env.night ? (blink ? '#ff3b30' : '#5a1410') : (blink ? '#ffcc33' : '#6a5310'));
  if (blink) { g.fillStyle = rad(g, 0.86, 0.49, 0, 0.25, [[0, env.night ? 'rgba(255,60,40,.45)' : 'rgba(255,210,60,.3)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0.6, 0.24, 0.52, 0.52); }
  // 牌子
  g.fillStyle = '#3c5a3a'; rr(g, 0.42, 0.62, 0.17, 0.09, 0.012); g.fill(); g.strokeStyle = '#d9d2b0'; g.lineWidth = 0.006; g.stroke();
  g.restore();
}

/* ---------------- 房间外壳 ---------------- */
function shell(g, o, t) {
  const nb = o.nb;
  const wallTop = o.type === 'empty' ? '#4b3a2c' : '#5f5c57', wallBot = o.type === 'empty' ? '#33271e' : '#46433f';
  g.fillStyle = lin(g, 0, 0, 0, 1, [[0, wallTop], [1, wallBot]]); g.fillRect(0, 0, 1, 1);
  const R = rng(o.seed || 1);
  if (o.type === 'empty') {
    for (let i = 0; i < 26; i++) ell(g, R(), R() * 0.85, 0.02 + R() * 0.05, 0.015 + R() * 0.03, R() < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,220,180,.06)', R() * 3);
  } else {
    // 混凝土墙板
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.008;
    [0.34, 0.67].forEach(x => { g.beginPath(); g.moveTo(x, 0.08); g.lineTo(x, 0.88); g.stroke(); });
    g.beginPath(); g.moveTo(0, 0.48); g.lineTo(1, 0.48); g.stroke();
    for (let i = 0; i < 6; i++) ell(g, R(), 0.15 + R() * 0.6, 0.03 + R() * 0.06, 0.05 + R() * 0.1, 'rgba(40,30,20,.12)');
    for (const x of [0.05, 0.3, 0.38, 0.63, 0.71, 0.95]) for (const y of [0.12, 0.44, 0.52]) circ(g, x, y, 0.006, 'rgba(0,0,0,.3)');
  }
  // 天花板
  g.fillStyle = lin(g, 0, 0, 0, 0.08, [[0, '#2c2925'], [1, '#423e39']]); g.fillRect(0, 0, 1, 0.08);
  if (o.type !== 'empty') { g.fillStyle = '#6b6660'; g.fillRect(0, 0.075, 1, 0.012); for (let x = 0.06; x < 1; x += 0.12) circ(g, x, 0.081, 0.005, '#3a3632'); }
  else { g.fillStyle = '#6d4a2a'; g.fillRect(0, 0.06, 1, 0.045); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0.095, 1, 0.01); }
  // 地板
  g.fillStyle = o.type === 'empty' ? '#3b2c20' : '#3a3632'; g.fillRect(0, 0.88, 1, 0.12);
  if (o.type !== 'empty') { g.fillStyle = '#575049'; g.fillRect(0, 0.88, 1, 0.018); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.006; for (let x = 0.02; x < 1; x += 0.05) { g.beginPath(); g.moveTo(x, 0.9); g.lineTo(x, 1); g.stroke(); } }
  else { for (let i = 0; i < 8; i++) ell(g, R(), 0.9 + R() * 0.05, 0.02 + R() * 0.03, 0.01, 'rgba(120,90,60,.5)'); }
  // 竖井洞口
  if (nb.u) { g.fillStyle = '#100c09'; g.fillRect(0.76, 0, 0.2, 0.09); }
  if (nb.d) { g.fillStyle = '#100c09'; g.fillRect(0.76, 0.88, 0.2, 0.12); g.fillStyle = '#e2b52b'; g.fillRect(0.74, 0.88, 0.02, 0.018); g.fillRect(0.96, 0.88, 0.02, 0.018); }
  // 左右墙或门洞
  const side = (x, open) => {
    if (!open) { g.fillStyle = lin(g, x, 0, x + (x < 0.5 ? 0.06 : -0.06), 0, [[0, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(x < 0.5 ? 0 : 0.94, 0, 0.06, 1); }
    else {
      g.fillStyle = o.type === 'empty' ? '#6d4a2a' : '#4d4943';
      g.fillRect(x < 0.5 ? 0 : 0.975, 0, 0.025, 0.3);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x < 0.5 ? 0 : 0.96, 0.3, 0.04, 0.58);
    }
  };
  side(0, nb.l); side(1, nb.r);
  if (o.type === 'empty') {
    // 木支架
    for (const x of [0.06, 0.88]) { if ((x < 0.5 && nb.l) || (x > 0.5 && nb.r)) continue; g.fillStyle = lin(g, x, 0, x + 0.06, 0, [[0, '#7a5533'], [1, '#5a3c22']]); g.fillRect(x, 0.08, 0.06, 0.8); line(g, [x + 0.02, 0.15, x + 0.025, 0.8], 0.004, 'rgba(0,0,0,.25)'); }
  }
}
function ladder(g, o) {
  const nb = o.nb; if (!nb.u && !nb.d) return;
  const y0 = nb.u ? 0 : 0.55, y1 = nb.d ? 1 : 0.88;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0.8, y0, 0.14, y1 - y0);
  line(g, [0.8, y0, 0.8, y1], 0.016, '#9a8f7e', 'butt'); line(g, [0.92, y0, 0.92, y1], 0.016, '#9a8f7e', 'butt');
  for (let y = Math.ceil(y0 / 0.09) * 0.09 + 0.02; y < y1; y += 0.09) line(g, [0.8, y, 0.92, y], 0.012, '#b3a892', 'butt');
}
function lamp(g, x, lit, t, col) {
  line(g, [x, 0.08, x, 0.13], 0.008, '#222');
  g.fillStyle = '#3b3833'; g.beginPath(); g.moveTo(x - 0.06, 0.16); g.lineTo(x - 0.035, 0.12); g.lineTo(x + 0.035, 0.12); g.lineTo(x + 0.06, 0.16); g.closePath(); g.fill();
  circ(g, x, 0.165, 0.018, lit ? (col || '#fff1c0') : '#555');
  if (lit) {
    g.fillStyle = lin(g, 0, 0.16, 0, 0.9, [[0, (col ? 'rgba(255,120,240,.20)' : 'rgba(255,236,170,.22)')], [1, 'rgba(255,236,170,0)']]);
    g.beginPath(); g.moveTo(x - 0.05, 0.16); g.lineTo(x + 0.05, 0.16); g.lineTo(x + 0.38, 0.88); g.lineTo(x - 0.38, 0.88); g.closePath(); g.fill();
    g.fillStyle = rad(g, x, 0.17, 0, 0.12, [[0, 'rgba(255,240,200,.5)'], [1, 'rgba(255,240,200,0)']]); g.fillRect(x - 0.12, 0.05, 0.24, 0.24);
  }
}

/* ---------------- 各类房间 ---------------- */
function drawPower(g, o, t) {
  const on = o.lit, w = o.workers;
  // 电缆
  line(g, [0.2, 0.36, 0.18, 0.2, 0.25, 0.09], 0.016, '#1a1a1a'); line(g, [0.5, 0.36, 0.55, 0.2, 0.5, 0.09], 0.014, '#2a2020');
  // 发电机机身
  g.fillStyle = lin(g, 0.08, 0, 0.62, 0, [[0, '#5a6066'], [0.5, '#8e969c'], [1, '#4d5257']]);
  rr(g, 0.08, 0.36, 0.54, 0.46, 0.04); g.fill(); g.strokeStyle = '#2b2e31'; g.lineWidth = 0.01; g.stroke();
  // 警示条纹
  g.save(); rr(g, 0.08, 0.74, 0.54, 0.08, 0.02); g.clip();
  for (let x = 0.02; x < 0.7; x += 0.07) { g.fillStyle = '#e2b52b'; g.beginPath(); g.moveTo(x, 0.82); g.lineTo(x + 0.035, 0.74); g.lineTo(x + 0.07, 0.74); g.lineTo(x + 0.035, 0.82); g.fill(); }
  g.restore();
  g.fillStyle = '#1d1d1d'; g.fillRect(0.08, 0.74, 0.54, 0.006);
  // 风扇
  circ(g, 0.27, 0.56, 0.135, '#2a2d30'); circ(g, 0.27, 0.56, 0.12, '#15181a');
  g.save(); g.translate(0.27, 0.56); g.rotate(on ? t * (6 + w * 4) : 0.3);
  for (let k = 0; k < 5; k++) { g.rotate(TAU / 5); g.fillStyle = '#7d8790'; g.beginPath(); g.ellipse(0.055, 0, 0.055, 0.022, 0.4, 0, TAU); g.fill(); }
  g.restore(); circ(g, 0.27, 0.56, 0.025, '#c9c9c9');
  for (let k = 0; k < 4; k++) line(g, [0.155, 0.47 + k * 0.06, 0.385, 0.47 + k * 0.06], 0.004, 'rgba(0,0,0,.4)');
  // 线圈
  for (let k = 0; k < 4; k++) {
    const p = on ? 0.5 + 0.5 * Math.sin(t * 5 - k * 0.8) : 0;
    g.fillStyle = mix('#5a3a1a', '#ffb347', p); rr(g, 0.44, 0.42 + k * 0.075, 0.12, 0.05, 0.015); g.fill();
    if (p > 0.6) { g.fillStyle = 'rgba(255,170,60,.25)'; g.fillRect(0.42, 0.4 + k * 0.075, 0.16, 0.09); }
  }
  // 仪表
  circ(g, 0.17, 0.42, 0.035, '#e8e2cc'); g.strokeStyle = '#333'; g.lineWidth = 0.006; g.stroke();
  const ang = -2.4 + (on ? 1.6 + Math.sin(t * 3) * 0.2 + w * 0.4 : 0);
  line(g, [0.17, 0.42, 0.17 + Math.cos(ang) * 0.028, 0.42 + Math.sin(ang) * 0.028], 0.005, '#c0392b');
  // 电池组
  for (let k = 0; k < 2; k++) {
    const x = 0.64 + k * 0.06; g.fillStyle = '#2e3a2f'; rr(g, x, 0.5, 0.05, 0.32, 0.01); g.fill();
    const lv = on ? 0.4 + 0.3 * Math.sin(t * 0.7 + k) + w * 0.1 : 0.1;
    g.fillStyle = on ? '#58e06a' : '#7a2a20'; g.fillRect(x + 0.01, 0.8 - 0.28 * Math.min(1, lv), 0.03, 0.28 * Math.min(1, lv));
    g.fillStyle = '#999'; g.fillRect(x + 0.015, 0.48, 0.02, 0.02);
  }
  // LED
  for (let k = 0; k < 3; k++) circ(g, 0.47 + k * 0.04, 0.385, 0.01, on ? ((Math.sin(t * 6 + k * 2) > 0) ? ['#5cff6a', '#ffd34e', '#ff5a4a'][k] : '#333') : '#222');
}
function drawFarm(g, o, t) {
  const on = o.lit;
  // 生长灯
  for (const y of [0.14, 0.5]) {
    g.fillStyle = '#2a2a2a'; g.fillRect(0.06, y, 0.66, 0.025);
    g.fillStyle = on ? '#ff6ae0' : '#4a3348'; g.fillRect(0.08, y + 0.022, 0.62, 0.012);
    if (on) { g.fillStyle = lin(g, 0, y + 0.03, 0, y + 0.3, [[0, 'rgba(255,90,230,.28)'], [1, 'rgba(255,90,230,0)']]); g.fillRect(0.06, y + 0.03, 0.66, 0.27); }
  }
  // 种植槽
  const R = rng(o.seed || 3);
  for (const [y, n] of [[0.44, 5], [0.82, 5]]) {
    g.fillStyle = '#5b3d24'; rr(g, 0.06, y, 0.66, 0.06, 0.012); g.fill();
    g.fillStyle = '#2e1d12'; g.fillRect(0.08, y, 0.62, 0.02);
    g.fillStyle = '#7a5434'; g.fillRect(0.06, y + 0.045, 0.66, 0.008);
    for (let k = 0; k < n; k++) {
      const x = 0.12 + k * 0.13, h = 0.12 + R() * 0.08, sw = Math.sin(t * 1.6 + k + y * 9) * 0.012;
      line(g, [x, y, x + sw, y - h], 0.008, '#3f7a2a');
      for (let j = 0; j < 4; j++) { const ly = y - h * (0.3 + j * 0.2), side = j % 2 ? 1 : -1; ell(g, x + sw * (0.4 + j * 0.2) + side * 0.028, ly, 0.03, 0.013, j % 2 ? '#5fb83a' : '#4ea32f', side * 0.5); }
      if (R() < 0.6) circ(g, x + sw + 0.012, y - h * 0.55, 0.016, R() < 0.5 ? '#e0452f' : '#f2c14e');
    }
  }
  // 水管
  line(g, [0.74, 0.1, 0.74, 0.86], 0.014, '#5a7d8c', 'butt');
  if (on && Math.sin(t * 2.3) > 0.7) circ(g, 0.12 + ((t * 0.3) % 0.6), 0.3 + ((t * 0.8) % 0.12), 0.006, '#9fd8ff');
  if (on) { g.fillStyle = 'rgba(255,80,220,.05)'; g.fillRect(0, 0, 1, 1); }
}
function drawWater(g, o, t) {
  const on = o.lit;
  const tank = (x, w, lvl, k) => {
    g.fillStyle = lin(g, x, 0, x + w, 0, [[0, '#56636b'], [0.45, '#9aa8b0'], [1, '#48545b']]);
    rr(g, x, 0.22, w, 0.64, 0.05); g.fill(); g.strokeStyle = '#2b3236'; g.lineWidth = 0.008; g.stroke();
    ell(g, x + w / 2, 0.23, w / 2, 0.03, '#7e8b92');
    // 视窗
    const wx = x + w * 0.3, ww = w * 0.4; g.fillStyle = '#0d1a22'; rr(g, wx, 0.3, ww, 0.48, 0.02); g.fill();
    const ly = 0.78 - 0.46 * lvl;
    g.save(); rr(g, wx, 0.3, ww, 0.48, 0.02); g.clip();
    g.fillStyle = lin(g, 0, ly, 0, 0.78, [[0, '#4fc3f7'], [1, '#1565c0']]);
    g.beginPath(); g.moveTo(wx, 0.8); for (let i = 0; i <= 10; i++) g.lineTo(wx + ww * i / 10, ly + Math.sin(t * 3 + i * 0.9 + k) * 0.006); g.lineTo(wx + ww, 0.8); g.closePath(); g.fill();
    for (let b = 0; b < 3; b++) { const by = 0.78 - ((t * 0.12 + b * 0.33 + k) % 1) * (0.78 - ly); circ(g, wx + ww * (0.3 + b * 0.2), by, 0.006, 'rgba(255,255,255,.6)'); }
    g.restore();
    for (const y of [0.36, 0.56, 0.76]) line(g, [wx + ww, y, wx + ww + 0.015, y], 0.004, '#ddd');
    line(g, [x + 0.01, 0.3, x + 0.01, 0.8], 0.008, 'rgba(255,255,255,.18)');
  };
  // 管道
  line(g, [0.33, 0.3, 0.42, 0.3], 0.02, '#6f7f87', 'butt'); line(g, [0.2, 0.22, 0.2, 0.1, 0.72, 0.1, 0.72, 0.6], 0.022, '#6f7f87', 'butt');
  line(g, [0.2, 0.22, 0.2, 0.1, 0.72, 0.1, 0.72, 0.6], 0.006, 'rgba(255,255,255,.2)', 'butt');
  tank(0.06, 0.27, on ? 0.65 + 0.05 * Math.sin(t * 0.4) : 0.3, 0); tank(0.42, 0.2, on ? 0.45 + 0.05 * Math.sin(t * 0.5 + 1) : 0.2, 2);
  // 阀门
  for (const [x, y] of [[0.46, 0.1], [0.72, 0.4]]) { g.save(); g.translate(x, y); g.rotate(on ? t * 0.5 : 0); g.strokeStyle = '#c0392b'; g.lineWidth = 0.01; g.beginPath(); g.arc(0, 0, 0.03, 0, TAU); g.stroke(); line(g, [-0.03, 0, 0.03, 0], 0.008, '#c0392b'); line(g, [0, -0.03, 0, 0.03], 0.008, '#c0392b'); g.restore(); }
  // 过滤器
  g.fillStyle = '#3d4a50'; rr(g, 0.64, 0.6, 0.11, 0.26, 0.015); g.fill();
  g.fillStyle = on ? '#0f2a1a' : '#111'; g.fillRect(0.66, 0.63, 0.07, 0.05);
  if (on) { g.fillStyle = '#5cff8a'; g.fillRect(0.67, 0.645, 0.05 * (0.5 + 0.5 * Math.sin(t * 2)), 0.02); }
  // 滴水
  if (on) { const d = (t * 0.9) % 1; circ(g, 0.72, 0.62 + d * 0.24, 0.008 * (1 - d * 0.3), 'rgba(140,210,255,.85)'); }
  if (on) { g.fillStyle = 'rgba(60,160,255,.05)'; g.fillRect(0, 0, 1, 1); }
}
function drawDorm(g, o, t) {
  const R = rng(o.seed || 9);
  // 海报
  g.fillStyle = '#d8cfb4'; g.fillRect(0.5, 0.2, 0.14, 0.17); g.fillStyle = '#6aa0c8'; g.fillRect(0.51, 0.21, 0.12, 0.09);
  g.fillStyle = '#4e7a3a'; g.beginPath(); g.moveTo(0.51, 0.3); g.lineTo(0.55, 0.24); g.lineTo(0.58, 0.28); g.lineTo(0.6, 0.25); g.lineTo(0.63, 0.3); g.fill();
  circ(g, 0.6, 0.235, 0.012, '#ffe58a'); line(g, [0.52, 0.33, 0.62, 0.33], 0.005, '#555'); line(g, [0.52, 0.35, 0.59, 0.35], 0.005, '#555');
  // 双层床
  const frame = '#4a4f55';
  line(g, [0.08, 0.24, 0.08, 0.88], 0.018, frame, 'butt'); line(g, [0.46, 0.24, 0.46, 0.88], 0.018, frame, 'butt');
  for (const y of [0.46, 0.78]) {
    g.fillStyle = frame; g.fillRect(0.08, y, 0.38, 0.025);
    g.fillStyle = '#d9d4c7'; rr(g, 0.09, y - 0.05, 0.36, 0.055, 0.015); g.fill();
    circ(g, 0.13, y - 0.065, 0.001, '#000');
    g.fillStyle = '#ece6d6'; rr(g, 0.1, y - 0.085, 0.08, 0.045, 0.02); g.fill();
    const bc = ['#8e3b46', '#3b6e8e', '#5a7a3a', '#7a5a8e'][Math.floor(R() * 4)];
    g.fillStyle = bc; g.beginPath(); g.moveTo(0.17, y - 0.045); g.quadraticCurveTo(0.3, y - 0.085 - Math.sin(t * 0.8 + y * 10) * 0.004, 0.45, y - 0.05); g.lineTo(0.45, y + 0.005); g.lineTo(0.17, y + 0.005); g.closePath(); g.fill();
    line(g, [0.2, y - 0.03, 0.44, y - 0.035], 0.005, 'rgba(255,255,255,.25)');
  }
  // 床梯
  for (let y = 0.52; y < 0.76; y += 0.06) line(g, [0.46, y, 0.5, y], 0.008, frame);
  // 储物柜
  g.fillStyle = lin(g, 0.56, 0, 0.72, 0, [[0, '#5a6e5a'], [1, '#41513f']]); g.fillRect(0.56, 0.48, 0.16, 0.4);
  line(g, [0.64, 0.48, 0.64, 0.88], 0.005, 'rgba(0,0,0,.4)');
  for (let k = 0; k < 3; k++) { line(g, [0.58, 0.52 + k * 0.025, 0.62, 0.52 + k * 0.025], 0.004, 'rgba(0,0,0,.4)'); line(g, [0.66, 0.52 + k * 0.025, 0.7, 0.52 + k * 0.025], 0.004, 'rgba(0,0,0,.4)'); }
  circ(g, 0.625, 0.68, 0.006, '#ccc'); circ(g, 0.655, 0.68, 0.006, '#ccc');
  // 地毯
  ell(g, 0.62, 0.9, 0.16, 0.02, '#7a3b2e');
  // 暖光
  g.fillStyle = 'rgba(255,170,90,.06)'; g.fillRect(0, 0, 1, 1);
}
function drawWorkshop(g, o, t) {
  // 洞洞板 + 工具
  g.fillStyle = '#7a6a52'; g.fillRect(0.08, 0.18, 0.46, 0.3);
  for (let x = 0.1; x < 0.54; x += 0.04) for (let y = 0.2; y < 0.47; y += 0.04) circ(g, x, y, 0.004, 'rgba(0,0,0,.35)');
  // 锤子
  line(g, [0.14, 0.24, 0.14, 0.42], 0.014, '#8a5a2b'); g.fillStyle = '#555'; g.fillRect(0.11, 0.22, 0.07, 0.035);
  // 扳手
  line(g, [0.24, 0.24, 0.24, 0.42], 0.016, '#9aa2a8'); circ(g, 0.24, 0.235, 0.022, '#9aa2a8'); circ(g, 0.24, 0.225, 0.01, '#7a6a52');
  // 锯
  g.fillStyle = '#b8c0c6'; g.beginPath(); g.moveTo(0.31, 0.24); g.lineTo(0.43, 0.24); g.lineTo(0.43, 0.3); g.lineTo(0.31, 0.27); g.closePath(); g.fill();
  g.fillStyle = '#8a3b2a'; rr(g, 0.42, 0.22, 0.05, 0.09, 0.01); g.fill();
  // 钳子
  line(g, [0.48, 0.3, 0.5, 0.44], 0.01, '#c0392b'); line(g, [0.52, 0.3, 0.5, 0.44], 0.01, '#c0392b');
  // 工作台
  g.fillStyle = lin(g, 0, 0.6, 0, 0.66, [[0, '#9a6b3e'], [1, '#6e4a2a']]); g.fillRect(0.06, 0.6, 0.52, 0.06);
  line(g, [0.1, 0.66, 0.1, 0.88], 0.02, '#4a3020', 'butt'); line(g, [0.54, 0.66, 0.54, 0.88], 0.02, '#4a3020', 'butt'); g.fillStyle = '#4a3020'; g.fillRect(0.1, 0.78, 0.44, 0.012);
  // 台钳
  g.fillStyle = '#3d5a7a'; g.fillRect(0.4, 0.54, 0.08, 0.06); g.fillRect(0.38, 0.52, 0.03, 0.08); line(g, [0.48, 0.57, 0.53, 0.57], 0.006, '#bbb');
  // 台面零件
  g.fillStyle = '#888'; g.fillRect(0.16, 0.575, 0.06, 0.025); circ(g, 0.28, 0.585, 0.015, '#a87a3a'); circ(g, 0.32, 0.59, 0.01, '#777');
  // 砂轮
  const spin = o.workers > 0 && o.lit;
  circ(g, 0.66, 0.52, 0.06, '#3a3a3a'); g.save(); g.translate(0.66, 0.52); g.rotate(spin ? t * 20 : 0); line(g, [-0.05, 0, 0.05, 0], 0.006, '#777'); g.restore();
  g.fillStyle = '#4a4f55'; g.fillRect(0.62, 0.58, 0.08, 0.3);
  // 货架与箱子
  g.fillStyle = '#5a4a3a'; g.fillRect(0.6, 0.2, 0.14, 0.012); g.fillRect(0.6, 0.34, 0.14, 0.012);
  g.fillStyle = '#8a6a3a'; g.fillRect(0.61, 0.13, 0.06, 0.07); g.fillStyle = '#6a7a4a'; g.fillRect(0.675, 0.15, 0.05, 0.05); g.fillStyle = '#7a4a3a'; g.fillRect(0.62, 0.28, 0.1, 0.06);
  // 废料堆
  g.fillStyle = '#5d5953'; g.beginPath(); g.moveTo(0.2, 0.88); g.lineTo(0.24, 0.82); g.lineTo(0.3, 0.84); g.lineTo(0.34, 0.8); g.lineTo(0.4, 0.88); g.fill();
  line(g, [0.25, 0.83, 0.33, 0.78], 0.008, '#8a8a8a');
}
function drawTurret(g, o, t) {
  // 射击孔
  g.fillStyle = '#141210'; rr(g, 0.14, 0.24, 0.48, 0.1, 0.02); g.fill();
  for (let x = 0.18; x < 0.6; x += 0.08) line(g, [x, 0.24, x, 0.34], 0.008, '#3a3a3a', 'butt');
  // 弹药箱
  for (const [x, y] of [[0.56, 0.78], [0.62, 0.7]]) { g.fillStyle = '#4b5a33'; g.fillRect(x, y, 0.12, 0.09); g.fillStyle = '#e2b52b'; g.fillRect(x + 0.02, y + 0.035, 0.08, 0.015); }
  // 沙袋底座
  for (let k = 0; k < 4; k++) ell(g, 0.14 + k * 0.1, 0.84, 0.06, 0.04, k % 2 ? '#8b7a52' : '#7d6c47');
  for (let k = 0; k < 3; k++) ell(g, 0.19 + k * 0.1, 0.77, 0.06, 0.04, '#857450');
  // 支座
  g.fillStyle = '#3d4246'; g.fillRect(0.3, 0.56, 0.06, 0.2); g.fillStyle = '#555c62'; ell(g, 0.33, 0.56, 0.06, 0.025, '#555c62');
  // 炮身（旋转）
  g.save(); g.translate(0.33, 0.52); const a = o.ang == null ? -0.4 : o.ang; let flip = Math.cos(a) < 0 ? -1 : 1;
  g.scale(flip, 1); g.rotate(flip < 0 ? Math.PI - a : a);
  const rec = o.fire > 0 ? -0.02 : 0;
  g.fillStyle = '#2c3135'; g.fillRect(0.02 + rec, -0.022, 0.28, 0.044);
  g.fillStyle = '#454c52'; g.fillRect(0.12 + rec, -0.03, 0.06, 0.06);
  for (let x = 0.2; x < 0.3; x += 0.03) g.fillRect(x + rec, -0.026, 0.012, 0.052);
  g.fillStyle = lin(g, 0, -0.07, 0, 0.07, [[0, '#6b7378'], [1, '#3a4045']]); rr(g, -0.1, -0.07, 0.15, 0.13, 0.02); g.fill();
  g.fillStyle = '#c9a227'; for (let k = 0; k < 4; k++) g.fillRect(-0.08 + k * 0.025, 0.06, 0.015, 0.03 + (k % 2) * 0.01);
  if (o.fire > 0) {
    g.fillStyle = 'rgba(255,220,100,.95)'; g.beginPath(); g.moveTo(0.3, 0); g.lineTo(0.38, -0.05); g.lineTo(0.36, 0); g.lineTo(0.42, 0.01); g.lineTo(0.36, 0.02); g.lineTo(0.37, 0.05); g.closePath(); g.fill();
    g.fillStyle = rad(g, 0.34, 0, 0, 0.12, [[0, 'rgba(255,220,120,.6)'], [1, 'rgba(255,200,80,0)']]); g.fillRect(0.22, -0.12, 0.24, 0.24);
  }
  // 激光瞄准
  if (o.lit) { g.fillStyle = '#ff3b30'; circ(g, 0.04, -0.06, 0.008, Math.sin(t * 8) > 0 ? '#ff3b30' : '#6a1410'); }
  g.restore();
}
function drawWall(g, o, t) {
  const f = o.hpFrac;
  // 背后木板
  g.save();
  if (f > 0.25) { g.fillStyle = '#7a5a36'; g.save(); g.translate(0.45, 0.5); g.rotate(0.6); g.fillRect(-0.4, -0.03, 0.8, 0.06); g.restore(); }
  if (f > 0.5) { g.fillStyle = '#6e5030'; g.save(); g.translate(0.45, 0.5); g.rotate(-0.6); g.fillRect(-0.4, -0.03, 0.8, 0.06); g.restore(); }
  // 竖木桩
  for (let k = 0; k < 5; k++) { if (f < 0.2 * k * 0.8) continue; const x = 0.12 + k * 0.15; g.fillStyle = k % 2 ? '#6e4e2e' : '#7d5a36'; g.beginPath(); g.moveTo(x, 0.88); g.lineTo(x, 0.3 + (k % 2) * 0.05); g.lineTo(x + 0.035, 0.24 + (k % 2) * 0.05); g.lineTo(x + 0.07, 0.3 + (k % 2) * 0.05); g.lineTo(x + 0.07, 0.88); g.fill(); line(g, [x + 0.02, 0.4, x + 0.025, 0.8], 0.004, 'rgba(0,0,0,.3)'); }
  // 沙袋
  const rows = f > 0.66 ? 3 : f > 0.33 ? 2 : 1;
  for (let r = 0; r < rows; r++) for (let k = 0; k < 5 - (r % 2); k++) { const x = 0.12 + k * 0.15 + (r % 2) * 0.075, y = 0.84 - r * 0.07; ell(g, x + 0.002, y + 0.01, 0.075, 0.04, 'rgba(0,0,0,.3)'); ell(g, x, y, 0.075, 0.04, (r + k) % 2 ? '#8b7a52' : '#9a8a5e'); line(g, [x - 0.05, y - 0.005, x + 0.05, y - 0.005], 0.003, 'rgba(0,0,0,.2)'); }
  // 铁丝网
  if (f > 0.4) { g.strokeStyle = '#9a9a9a'; g.lineWidth = 0.005; for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(0.12 + k * 0.08, 0.36, 0.045, 0.05, 0, 0, TAU); g.stroke(); } }
  g.restore();
}
function drawCore(g, o, t) {
  const on = o.lit;
  // 徽记
  g.fillStyle = '#2f4a6a'; g.beginPath(); g.moveTo(0.08, 0.14); g.lineTo(0.16, 0.14); g.lineTo(0.16, 0.24); g.lineTo(0.12, 0.28); g.lineTo(0.08, 0.24); g.closePath(); g.fill();
  g.fillStyle = '#e2b52b'; g.beginPath(); g.moveTo(0.12, 0.16); g.lineTo(0.135, 0.2); g.lineTo(0.12, 0.24); g.lineTo(0.105, 0.2); g.closePath(); g.fill();
  // 大屏幕雷达
  g.fillStyle = '#20252b'; rr(g, 0.2, 0.14, 0.36, 0.3, 0.02); g.fill();
  g.fillStyle = on ? '#06210f' : '#0a0a0a'; g.fillRect(0.22, 0.16, 0.32, 0.26);
  if (on) {
    g.save(); g.beginPath(); g.rect(0.22, 0.16, 0.32, 0.26); g.clip();
    const cx = 0.38, cy = 0.29; g.strokeStyle = 'rgba(90,255,140,.35)'; g.lineWidth = 0.004;
    for (const r of [0.04, 0.08, 0.12]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
    line(g, [cx - 0.14, cy, cx + 0.14, cy], 0.003, 'rgba(90,255,140,.3)'); line(g, [cx, cy - 0.12, cx, cy + 0.12], 0.003, 'rgba(90,255,140,.3)');
    const a = t * 2; g.fillStyle = 'rgba(90,255,140,.35)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 0.14, a - 0.6, a); g.closePath(); g.fill();
    for (let k = 0; k < (o.threat || 0); k++) { const ba = k * 2.3 + 1, br = 0.03 + (k * 0.037) % 0.09; circ(g, cx + Math.cos(ba) * br, cy + Math.sin(ba) * br, 0.008, Math.sin(t * 6 + k) > 0 ? '#ff5a4a' : '#7a1a10'); }
    g.restore();
  }
  // 控制台
  g.fillStyle = lin(g, 0, 0.6, 0, 0.88, [[0, '#4d5560'], [1, '#2f353c']]);
  g.beginPath(); g.moveTo(0.1, 0.88); g.lineTo(0.1, 0.66); g.lineTo(0.16, 0.6); g.lineTo(0.6, 0.6); g.lineTo(0.62, 0.66); g.lineTo(0.62, 0.88); g.closePath(); g.fill();
  for (let k = 0; k < 9; k++) circ(g, 0.18 + k * 0.045, 0.63, 0.008, on ? (Math.sin(t * 3 + k * 1.7) > 0.2 ? ['#5cff6a', '#ffd34e', '#4fc3f7'][k % 3] : '#2a2a2a') : '#222');
  g.fillStyle = '#1b1f24'; g.fillRect(0.16, 0.68, 0.18, 0.08); g.fillStyle = on ? '#4fc3f7' : '#111';
  for (let k = 0; k < 3; k++) g.fillRect(0.17, 0.695 + k * 0.022, 0.06 + ((Math.sin(t + k) + 1) * 0.04), 0.008);
  g.fillStyle = '#c0392b'; circ(g, 0.48, 0.72, 0.022, '#7a1a10'); circ(g, 0.48, 0.715, 0.018, '#e74c3c');
  // 反应核
  g.fillStyle = '#3a3f45'; g.fillRect(0.64, 0.2, 0.1, 0.68); g.fillRect(0.62, 0.18, 0.14, 0.04); g.fillRect(0.62, 0.84, 0.14, 0.04);
  const p = on ? 0.6 + 0.4 * Math.sin(t * 2.4) : 0.1;
  g.fillStyle = lin(g, 0.65, 0, 0.73, 0, [[0, mix('#0a3a4a', '#4ff0ff', p * 0.6)], [0.5, mix('#0a3a4a', '#d8ffff', p)], [1, mix('#0a3a4a', '#4ff0ff', p * 0.6)]]);
  g.fillRect(0.655, 0.23, 0.07, 0.6);
  for (let y = 0.28; y < 0.82; y += 0.08) g.fillStyle = 'rgba(0,0,0,.4)', g.fillRect(0.65, y, 0.08, 0.012);
  if (on) { g.fillStyle = rad(g, 0.69, 0.5, 0, 0.35, [[0, `rgba(80,240,255,${0.18 * p})`], [1, 'rgba(80,240,255,0)']]); g.fillRect(0.3, 0.1, 0.7, 0.8); }
}
function drawEmpty(g, o, t) {
  // 吊灯笼
  const sw = Math.sin(t * 1.2 + (o.seed || 0)) * 0.15;
  g.save(); g.translate(0.45, 0.1); g.rotate(sw);
  line(g, [0, 0, 0, 0.12], 0.005, '#222');
  g.fillStyle = '#3b2f22'; g.fillRect(-0.025, 0.12, 0.05, 0.012);
  g.fillStyle = 'rgba(255,200,100,.9)'; rr(g, -0.02, 0.132, 0.04, 0.05, 0.01); g.fill();
  g.restore();
  const lx = 0.45 + Math.sin(sw) * 0.15;
  g.fillStyle = rad(g, lx, 0.26, 0, 0.45, [[0, 'rgba(255,190,90,.22)'], [1, 'rgba(255,190,90,0)']]); g.fillRect(0, 0, 1, 1);
  // 碎石堆、镐
  const R = rng(o.seed || 5);
  g.fillStyle = '#5b4632'; g.beginPath(); g.moveTo(0.1, 0.88); for (let k = 0; k <= 6; k++) g.lineTo(0.1 + k * 0.04, 0.88 - (k % 2 ? 0.05 : 0.025) - R() * 0.02); g.lineTo(0.36, 0.88); g.fill();
  for (let k = 0; k < 5; k++) ell(g, 0.14 + R() * 0.2, 0.86 - R() * 0.03, 0.015, 0.01, '#7a6048');
  g.save(); g.translate(0.62, 0.88); g.rotate(-0.35); line(g, [0, 0, 0, -0.3], 0.014, '#7a5533'); g.fillStyle = '#8a8f94'; g.beginPath(); g.moveTo(-0.08, -0.27); g.quadraticCurveTo(0, -0.33, 0.08, -0.27); g.lineTo(0, -0.3); g.closePath(); g.fill(); g.restore();
  // 木箱
  g.fillStyle = '#7a5a36'; g.fillRect(0.42, 0.78, 0.1, 0.1); line(g, [0.42, 0.78, 0.52, 0.88], 0.005, '#4a3020'); line(g, [0.52, 0.78, 0.42, 0.88], 0.005, '#4a3020');
}
const DRAW = { power: drawPower, farm: drawFarm, water: drawWater, dorm: drawDorm, workshop: drawWorkshop, turret: drawTurret, wall: drawWall, core: drawCore, empty: drawEmpty };

function cell(g, o, t) {
  shell(g, o, t);
  if (o.type !== 'empty' && o.type !== 'wall') lamp(g, o.type === 'farm' ? 0.86 : 0.42, o.lit, t, null);
  (DRAW[o.type] || (() => {}))(g, o, t);
  ladder(g, o);
  if (o.type === 'empty' || o.type === 'wall') { if (o.type === 'wall') lamp(g, 0.5, true, t); }
  if (!o.lit && o.type !== 'empty' && o.type !== 'wall') { g.fillStyle = `rgba(0,0,0,${o.destroyed ? 0.35 : 0.42 + (Math.random() < 0.03 ? -0.2 : 0)})`; g.fillRect(0, 0, 1, 1); }
  if (o.hpFrac < 0.6 || o.destroyed) {
    const R = rng((o.seed || 1) * 31); const n = o.destroyed ? 8 : Math.round((0.6 - o.hpFrac) * 12);
    for (let k = 0; k < n; k++) { let x = 0.1 + R() * 0.8, y = 0.1 + R() * 0.6; const pts = [x, y]; for (let j = 0; j < 4; j++) { x += (R() - 0.5) * 0.12; y += R() * 0.08; pts.push(x, y); } line(g, pts, 0.008, 'rgba(10,5,0,.7)'); }
  }
  if (o.destroyed) {
    g.fillStyle = 'rgba(25,15,8,.45)'; g.fillRect(0, 0, 1, 1);
    const R = rng((o.seed || 1) * 7);
    g.fillStyle = '#4e4842'; g.beginPath(); g.moveTo(0.04, 0.88); for (let k = 0; k <= 10; k++) g.lineTo(0.04 + k * 0.09, 0.88 - 0.04 - R() * 0.1); g.lineTo(0.96, 0.88); g.fill();
    for (let k = 0; k < 6; k++) { g.save(); g.translate(0.1 + R() * 0.8, 0.8 + R() * 0.06); g.rotate(R() * 3); g.fillStyle = R() < 0.5 ? '#6b645c' : '#3a3530'; g.fillRect(-0.04, -0.015, 0.08, 0.03); g.restore(); }
    line(g, [0.3, 0.08, 0.32, 0.25, 0.28, 0.3], 0.008, '#111');
  }
  if (o.hit > 0) { g.fillStyle = `rgba(255,40,30,${Math.min(0.45, o.hit * 1.6)})`; g.fillRect(0, 0, 1, 1); }
}

/* ---------------- 幸存者 ---------------- */
const SKIN = ['#f1c9a0', '#e0b088', '#c68e62', '#9a6a44', '#f6d5b8'];
const HAIR = ['#2a1d14', '#4a3020', '#7a5230', '#1a1a1a', '#b88a4a', '#8a8a8a'];
const SHIRT = ['#c0392b', '#2e86c1', '#27ae60', '#d68910', '#7d3c98', '#5d6d7e', '#a04000', '#117a65'];
const PANTS = ['#2c3e50', '#4a3b2a', '#3b4a3a', '#2a2a33', '#5a4a3a'];
function survivorLook(id) { const R = rng(id * 17 + 3); return { skin: SKIN[Math.floor(R() * SKIN.length)], hair: HAIR[Math.floor(R() * HAIR.length)], shirt: SHIRT[Math.floor(R() * SHIRT.length)], pants: PANTS[Math.floor(R() * PANTS.length)], style: Math.floor(R() * 6), pack: R() < 0.4, vest: R() < 0.35 }; }
// 原点为脚底，H=身高（格子单位）
function survivor(g, s, t, st) {
  const L = st.look, H = 0.42; g.save(); g.scale(H, H);
  ell(g, 0, 0.01, 0.22, 0.05, 'rgba(0,0,0,.35)');
  if (st.sel) { g.strokeStyle = `rgba(255,211,78,${0.6 + 0.4 * Math.sin(t * 6)})`; g.lineWidth = 0.05; g.beginPath(); g.ellipse(0, 0.01, 0.34, 0.09, 0, 0, TAU); g.stroke(); }
  g.scale(st.dir || 1, 1);
  const p = st.phase || 0, walk = st.moving && !st.climb ? 1 : 0;
  const flash = st.flash > 0;
  const C = c => flash ? mix(c, '#ff4030', 0.6) : c;
  if (st.climb) {
    // 攀爬：背面
    const a = Math.sin(p * 2);
    line(g, [-0.07, -0.45, -0.08, -0.22 + a * 0.08, -0.07, -0.02 + a * 0.1], 0.1, C(L.pants)); line(g, [0.07, -0.45, 0.08, -0.22 - a * 0.08, 0.07, -0.02 - a * 0.1], 0.1, C(L.pants));
    rr(g, -0.14, -0.86, 0.28, 0.44, 0.07); g.fillStyle = C(L.shirt); g.fill();
    if (L.pack) { g.fillStyle = C('#5a4a2a'); rr(g, -0.12, -0.82, 0.24, 0.28, 0.05); g.fill(); }
    line(g, [-0.12, -0.8, -0.2, -1.0 - a * 0.1], 0.08, C(L.shirt)); line(g, [0.12, -0.8, 0.2, -1.0 + a * 0.1], 0.08, C(L.shirt));
    circ(g, -0.2, -1.02 - a * 0.1, 0.045, C(L.skin)); circ(g, 0.2, -1.02 + a * 0.1, 0.045, C(L.skin));
    circ(g, 0, -0.98, 0.13, C(L.skin)); g.fillStyle = C(L.hair); g.beginPath(); g.arc(0, -0.99, 0.135, 0, TAU); g.fill();
    g.restore(); return;
  }
  const la = walk ? Math.sin(p) * 0.55 : 0, bob = walk ? Math.abs(Math.cos(p)) * 0.03 : (st.work ? Math.abs(Math.sin(t * 4)) * 0.015 : 0);
  g.translate(0, -bob);
  // 腿
  const leg = (a, col) => { const kx = Math.sin(a) * 0.2, ky = -0.24; const fx = Math.sin(a) * 0.32 - (a < 0 ? 0.04 : 0), fy = -Math.cos(a) * 0.04 + (walk ? -Math.max(0, -Math.sin(a + 0.5)) * 0.05 : 0); line(g, [0, -0.46, kx * 0.6, ky, fx, fy], 0.11, col); line(g, [fx - 0.02, fy - 0.01, fx + 0.07, fy - 0.01], 0.07, C('#1e1a16')); };
  leg(-la, C(shade(L.pants, -0.2))); 
  // 后臂
  const armA = walk ? -Math.sin(p) * 0.6 : (st.work ? Math.sin(t * 8) * 0.5 - 0.6 : 0.1);
  if (!st.aim) line(g, [0.0, -0.8, Math.sin(armA) * 0.18 - 0.02, -0.8 + Math.cos(armA) * 0.2, Math.sin(armA) * 0.3, -0.8 + Math.cos(armA) * 0.34], 0.085, C(shade(L.shirt, -0.25)));
  leg(la, C(L.pants));
  // 背包
  if (L.pack) { g.fillStyle = C('#6a5530'); rr(g, -0.22, -0.84, 0.12, 0.3, 0.04); g.fill(); g.fillStyle = C('#4a3a20'); g.fillRect(-0.22, -0.7, 0.12, 0.03); }
  // 躯干
  g.fillStyle = C(L.shirt); rr(g, -0.13, -0.88, 0.26, 0.46, 0.08); g.fill();
  if (L.vest) { g.fillStyle = C('#4b5a33'); rr(g, -0.13, -0.84, 0.26, 0.3, 0.05); g.fill(); g.fillStyle = C('#3a4628'); g.fillRect(0.02, -0.76, 0.08, 0.06); }
  g.fillStyle = C('#2a2018'); g.fillRect(-0.13, -0.5, 0.26, 0.04); g.fillStyle = '#c9a227'; g.fillRect(0.0, -0.495, 0.04, 0.03);
  // 头
  const hy = -1.0;
  line(g, [0, -0.88, 0, -0.92], 0.07, C(L.skin));
  circ(g, 0.01, hy, 0.13, C(L.skin));
  circ(g, 0.08, hy - 0.01, 0.016, '#1a1a1a'); line(g, [0.05, hy + 0.06, 0.1, hy + 0.055], 0.012, 'rgba(80,30,20,.7)');
  const hair = C(L.hair);
  g.fillStyle = hair;
  switch (L.style) {
    case 0: g.beginPath(); g.arc(0.01, hy - 0.01, 0.135, Math.PI * 0.95, Math.PI * 2.05); g.fill(); g.fillRect(-0.12, hy - 0.04, 0.06, 0.08); break;
    case 1: g.beginPath(); g.arc(0.01, hy - 0.01, 0.14, Math.PI * 0.9, Math.PI * 2.05); g.fill(); rr(g, -0.14, hy - 0.04, 0.1, 0.22, 0.04); g.fill(); break;
    case 2: g.fillStyle = C(shade(L.shirt, -0.3)); g.beginPath(); g.arc(0.01, hy - 0.03, 0.135, Math.PI, TAU); g.fill(); g.fillRect(0.0, hy - 0.04, 0.2, 0.03); break;
    case 3: g.beginPath(); g.arc(0.01, hy - 0.01, 0.135, Math.PI * 0.95, Math.PI * 2.05); g.fill(); ell(g, -0.17, hy + 0.02, 0.05, 0.09, hair, 0.3); break;
    case 4: g.fillStyle = hair; g.beginPath(); g.arc(0.03, hy + 0.06, 0.09, 0, Math.PI); g.fill(); break;
    case 5: g.fillStyle = C('#e2b52b'); g.beginPath(); g.arc(0.01, hy - 0.02, 0.145, Math.PI, TAU); g.fill(); g.fillRect(-0.15, hy - 0.03, 0.31, 0.03); circ(g, 0.1, hy - 0.08, 0.03, '#fffbe0'); break;
  }
  // 前臂（含武器）
  if (st.aim) {
    line(g, [0.02, -0.78, 0.18, -0.74, 0.3, -0.74], 0.085, C(L.shirt));
    g.fillStyle = '#222'; g.fillRect(0.2, -0.79, 0.28, 0.05); g.fillRect(0.24, -0.76, 0.05, 0.1); g.fillStyle = '#5a3a20'; g.fillRect(0.12, -0.78, 0.1, 0.06);
    circ(g, 0.3, -0.74, 0.045, C(L.skin));
    if (st.muzzle > 0) { g.fillStyle = 'rgba(255,220,100,.95)'; g.beginPath(); g.moveTo(0.48, -0.765); g.lineTo(0.62, -0.84); g.lineTo(0.58, -0.765); g.lineTo(0.64, -0.7); g.closePath(); g.fill(); }
  } else {
    const fa = walk ? Math.sin(p) * 0.6 : (st.work ? Math.sin(t * 8 + 1) * 0.6 - 0.9 : -0.1);
    const hx = Math.sin(fa) * 0.32, hy2 = -0.8 + Math.cos(fa) * 0.34;
    line(g, [0.02, -0.8, Math.sin(fa) * 0.18 + 0.02, -0.8 + Math.cos(fa) * 0.2, hx, hy2], 0.085, C(L.shirt));
    circ(g, hx, hy2, 0.045, C(L.skin));
    if (st.armed) { g.fillStyle = '#222'; g.fillRect(hx - 0.02, hy2 - 0.02, 0.16, 0.04); }
  }
  g.restore();
}

/* ---------------- 变异体 ---------------- */
function monster(g, m, t, M) {
  const fl = m.flash > 0 ? Math.min(1, m.flash * 5) : 0;
  const C = c => fl ? mix(c, '#ffffff', fl * 0.8) : c;
  const ph = t * 8 + m.wob, mv = m.moving ? 1 : 0.3;
  g.save(); g.scale(m.dir || 1, 1);
  if (m.type === 'crawler') {
    ell(g, 0, 0, 0.17, 0.03, 'rgba(0,0,0,.4)');
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      const a = Math.sin(ph * 1.5 + k * 2 + (s > 0 ? Math.PI : 0)) * 0.04 * mv, bx = -0.08 + k * 0.07;
      line(g, [bx, -0.07, bx + s * 0.02 + a, -0.12, bx + s * 0.05 + a * 1.5, 0], 0.014, C('#3d5a1e'));
    }
    ell(g, -0.03, -0.08, 0.12, 0.055, C('#6a9a2e')); ell(g, -0.08, -0.085, 0.07, 0.045, C('#5a8a26')); ell(g, 0.03, -0.09, 0.07, 0.05, C('#7fb83a'));
    for (let k = 0; k < 4; k++) { g.fillStyle = C('#c8e07a'); g.beginPath(); g.moveTo(-0.1 + k * 0.05, -0.12); g.lineTo(-0.085 + k * 0.05, -0.17); g.lineTo(-0.07 + k * 0.05, -0.12); g.fill(); }
    ell(g, 0.12, -0.075, 0.045, 0.04, C('#4f7a20'));
    line(g, [0.15, -0.06, 0.2, -0.04 + Math.sin(ph) * 0.01], 0.01, C('#d8d0a0')); line(g, [0.15, -0.09, 0.2, -0.1 - Math.sin(ph) * 0.01], 0.01, C('#d8d0a0'));
    circ(g, 0.13, -0.09, 0.012, '#fff36a'); circ(g, 0.145, -0.07, 0.01, '#fff36a'); circ(g, 0.11, -0.065, 0.008, '#fff36a');
  } else if (m.type === 'borer') {
    ell(g, 0, 0, 0.2, 0.03, 'rgba(0,0,0,.4)');
    for (let k = 4; k >= 0; k--) { const x = -0.16 + k * 0.07, y = -0.07 + Math.sin(ph * 0.8 - k) * 0.02 * mv - (k === 4 ? 0.02 : 0), r = 0.04 + k * 0.006; circ(g, x, y, r, C(k % 2 ? '#c9853a' : '#b07030')); line(g, [x - r * 0.3, y - r * 0.9, x - r * 0.3, y + r * 0.9], 0.006, 'rgba(60,30,10,.5)'); }
    const hx = 0.13, hy = -0.09 + Math.sin(ph * 0.8 - 4) * 0.02 * mv;
    circ(g, hx + 0.02, hy, 0.05, C('#8a4a20')); circ(g, hx + 0.035, hy, 0.032, '#2a0a05');
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + ph * 0.3; g.fillStyle = '#e8dcc0'; g.beginPath(); g.moveTo(hx + 0.035 + Math.cos(a) * 0.032, hy + Math.sin(a) * 0.032); g.lineTo(hx + 0.035 + Math.cos(a + 0.2) * 0.015, hy + Math.sin(a + 0.2) * 0.015); g.lineTo(hx + 0.035 + Math.cos(a + 0.4) * 0.032, hy + Math.sin(a + 0.4) * 0.032); g.fill(); }
  } else if (m.type === 'brute') {
    const s = Math.sin(ph * 0.5) * mv;
    ell(g, 0, 0, 0.22, 0.04, 'rgba(0,0,0,.4)');
    line(g, [-0.06, -0.2, -0.08 - s * 0.05, -0.1, -0.06 - s * 0.08, 0], 0.08, C('#6e2a24')); line(g, [0.06, -0.2, 0.08 + s * 0.05, -0.1, 0.06 + s * 0.08, 0], 0.08, C('#7a3028'));
    line(g, [-0.12, -0.4, -0.2 + s * 0.04, -0.25, -0.16 + s * 0.06, -0.06], 0.075, C('#7a3028'));
    ell(g, 0, -0.33, 0.17, 0.16, C('#a8443c')); ell(g, 0.03, -0.36, 0.11, 0.1, C('#b8564a'));
    for (const [x, y, r] of [[-0.08, -0.38, 0.025], [0.05, -0.26, 0.02], [-0.03, -0.22, 0.015]]) circ(g, x, y, r, C('#d88a6a'));
    for (const x of [-0.1, -0.03]) { g.fillStyle = C('#e8dcc0'); g.beginPath(); g.moveTo(x, -0.46); g.lineTo(x + 0.02, -0.56); g.lineTo(x + 0.04, -0.46); g.fill(); }
    circ(g, 0.12, -0.42, 0.06, C('#8e3a32')); circ(g, 0.15, -0.44, 0.014, '#ffde4a'); circ(g, 0.12, -0.445, 0.012, '#ffde4a'); g.fillStyle = '#2a0a05'; g.fillRect(0.12, -0.4, 0.06, 0.015);
    line(g, [0.12, -0.38, 0.22 - s * 0.04, -0.25, 0.2 - s * 0.06, -0.06], 0.085, C('#a8443c'));
    for (let k = 0; k < 3; k++) line(g, [0.2 - s * 0.06, -0.06, 0.22 - s * 0.06 + k * 0.02, -0.01], 0.012, '#e8dcc0');
  } else {
    const pul = Math.sin(t * 3) * 0.015;
    ell(g, 0, 0, 0.3, 0.05, 'rgba(0,0,0,.45)');
    for (let k = 0; k < 6; k++) { const x0 = -0.18 + k * 0.07, w = Math.sin(ph * 0.6 + k) * 0.04; g.beginPath(); g.moveTo(x0, -0.2); g.quadraticCurveTo(x0 + w, -0.1, x0 - w * 0.5, 0); g.lineWidth = 0.03; g.strokeStyle = C('#5e2a7a'); g.lineCap = 'round'; g.stroke(); }
    ell(g, 0, -0.32, 0.28 + pul, 0.2 + pul, C('#8e3fb0'));
    g.fillStyle = rad(g, 0, -0.28, 0, 0.2, [[0, `rgba(255,120,255,${0.35 + pul * 10})`], [1, 'rgba(255,120,255,0)']]); g.beginPath(); g.ellipse(0, -0.32, 0.27, 0.19, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(60,10,70,.6)'; g.lineWidth = 0.008; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(-0.2 + k * 0.1, -0.45); g.quadraticCurveTo(-0.15 + k * 0.1, -0.32, -0.2 + k * 0.1, -0.18); g.stroke(); }
    for (let k = 0; k < 5; k++) { g.fillStyle = C('#d9b8f0'); g.beginPath(); g.moveTo(-0.16 + k * 0.08, -0.48); g.lineTo(-0.14 + k * 0.08, -0.6 - (k % 2) * 0.04); g.lineTo(-0.12 + k * 0.08, -0.48); g.fill(); }
    for (const [x, y, r] of [[0.1, -0.36, 0.035], [0.18, -0.3, 0.025], [0.02, -0.4, 0.022], [0.15, -0.42, 0.02], [0.06, -0.28, 0.018]]) { circ(g, x, y, r, '#fff6b0'); circ(g, x + r * 0.2, y, r * 0.5, '#c00'); }
  }
  g.restore();
}

/* ---------------- 小图标（HUD用 SVG） ---------------- */
const ICON = {
  power: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6z" fill="#ffd34e" stroke="#7a5a10" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M3 12c0-4 4-7 9-7s9 3 9 7c0 1-1 2-2 2v5H5v-5c-1 0-2-1-2-2z" fill="#e0a456" stroke="#7a4a1a" stroke-width="1.2"/><path d="M8 9l1 2M12 8v3M16 9l-1 2" stroke="#9a5a20" stroke-width="1.2" stroke-linecap="round"/></svg>',
  water: '<svg viewBox="0 0 24 24"><path d="M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13z" fill="#4fc3f7" stroke="#0d5a8a" stroke-width="1.2"/><path d="M9 15a3 3 0 0 0 3 3" stroke="#e0f7ff" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>',
  mat: '<svg viewBox="0 0 24 24"><path d="M12 2l2 3 3.5-.7.7 3.5 3 2-2 3 .7 3.5-3.5.7-2 3-3-2-3 2-2-3-3.5-.7.7-3.5-2-3 3-2 .7-3.5L10 5z" fill="#a9b4bc" stroke="#4a545b" stroke-width="1.1" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="#4a545b"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="8" cy="7" r="3" fill="#f1c9a0"/><path d="M3 20c0-5 2-8 5-8s5 3 5 8z" fill="#c0392b"/><circle cx="16.5" cy="8" r="2.6" fill="#e0b088"/><path d="M12 20c.3-4 2-7 4.5-7S21 16 21 20z" fill="#2e86c1"/></svg>',
};

window.Art = { rockBg, surface, entrance, cell, survivor, survivorLook, monster, ICON, mix, rng, rr, circ, ell, line, lin, rad };
})();
