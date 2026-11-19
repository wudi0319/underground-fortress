/* 地下生存堡垒 — MVP  (纯原生 JS，无外部依赖) */
(() => {
'use strict';
const COLS = 7, ROWS = 9;              // 第 0 行为地表
const ENT = 3;                          // 入口格子索引 (r0,c3)
const DAY_LEN = 75;                     // 白天时长（秒，1x 速度）
const SAVE_KEY = 'ufort-save-v1', BEST_KEY = 'ufort-best-v1';
const EAT = 0.04;                       // 每人每秒消耗食物/净水
const NAMES = ['老王','小李','阿强','莉莉','大刘','小雨','铁柱','秀英','阿杰','晓梅','老陈','小芳','二虎','婷婷','大壮','阿明','小娟','老赵','春花','阿龙','小敏','国栋','月月','老孙'];

const ROOMS = {
  core:    {name:'指挥核心', icon:'🏠', col:'#465062', hp:500, cap:0, gen:3, house:4, desc:'堡垒心脏，被摧毁即失败。自带一门小炮，白天会缓慢自动修复。空闲幸存者在此守卫。'},
  power:   {name:'发电室', icon:'⚡', col:'#6e5f1c', cost:15, hp:60, cap:2, gen:3, genW:2, desc:'基础发电 3，每名工人 +2。电力不足时所有设施效率下降。'},
  farm:    {name:'种植室', icon:'🌱', col:'#2f5d2b', cost:12, hp:60, cap:2, use:1, food:0.12, desc:'每名工人每秒产出食物 0.12。耗电 1。'},
  water:   {name:'净水室', icon:'💧', col:'#24506e', cost:12, hp:60, cap:2, use:1, water:0.12, desc:'每名工人每秒产出净水 0.12。耗电 1。'},
  dorm:    {name:'宿舍', icon:'🛏️', col:'#5b3d5e', cost:20, hp:60, cap:0, house:4, desc:'人口上限 +4。有空床位时，黎明会有流浪者前来投奔。'},
  workshop:{name:'工坊', icon:'🔧', col:'#6a4428', cost:15, hp:60, cap:2, use:1, mat:0.25, desc:'每名工人每秒产出材料 0.25。耗电 1。'},
  turret:  {name:'炮塔', icon:'🔫', col:'#4f4f4f', cost:25, hp:80, cap:1, use:2, dps:10, dpsW:6, range:1.8, desc:'自动射击 1.8 格内的变异体。有人操作伤害更高。耗电 2。'},
  wall:    {name:'路障', icon:'🧱', col:'#6b5a48', cost:10, hp:160, cap:2, desc:'坚固障碍，变异体必须先拆掉它才能通过。可派人驻守反击。'},
};
const BUILD_LIST = ['power','farm','water','dorm','workshop','turret','wall'];
const MONS = {
  crawler:{name:'爬行者', hp:20, spd:0.75, dps:4, loot:2, col:'#7fbf3f', r:0.17},
  borer:  {name:'掘地虫', hp:32, spd:0.55, dps:6, loot:3, col:'#c9853a', r:0.19},
  brute:  {name:'巨躯', hp:95, spd:0.38, dps:12, loot:6, col:'#a8443c', r:0.27},
  queen:  {name:'母巢', hp:200, spd:0.3, dps:14, loot:25, col:'#8e3fb0', r:0.34},
};
const HINTS = [
  '欢迎来到地下堡垒！点击闪烁的岩层格子，花费 🔩材料 挖出新空间。',
  '点击刚挖好的空地，选择要建造的设施。建议先建 ⚡发电室 或 🔧工坊。',
  '点击房间，用「＋分配」安排空闲幸存者工作。有人干活才有产出！',
  '夜里变异体会从地表入口沿通道冲向 🏠指挥核心。在通道上建 🔫炮塔 和 🧱路障！准备好就点「入夜」。',
  '撑过了第一夜！记得修理受损房间、扩建宿舍迎接新幸存者。每晚怪物会更多更强。',
];

const idx = (r, c) => r * COLS + c;
const rc = i => [Math.floor(i / COLS), i % COLS];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

let G = null;         // 游戏状态（可存档）
let fx = { floats: [], shots: [], t: 0 };
let sel = -1;         // 选中格子
let speed = 1, paused = false;

/* ---------- 初始化 ---------- */
function newGame() {
  const grid = [];
  for (let i = 0; i < COLS * ROWS; i++) grid.push({ t: i < COLS ? 'sky' : 'rock', seed: Math.random() });
  grid[ENT] = { t: 'entrance' };
  const set = (r, c, t) => { const R = ROOMS[t]; grid[idx(r, c)] = R ? { t, hp: R.hp, max: R.hp } : { t }; };
  set(1, 3, 'empty'); set(2, 3, 'empty'); set(3, 3, 'core'); set(3, 2, 'farm'); set(3, 4, 'water');
  G = {
    v: 1, day: 1, phase: 'day', time: DAY_LEN, over: false,
    res: { food: 20, water: 20, mat: 60 },
    grid, surv: [], mons: [], wave: [], spawnT: 0, nid: 1, kills: 0, tut: 0, tutDone: false,
    namePool: NAMES.slice().sort(() => Math.random() - .5),
  };
  addSurv(idx(3, 2)); addSurv(idx(3, 4)); addSurv(null);
  sel = -1;
}
function addSurv(room) {
  const name = G.namePool.length ? G.namePool.pop() : '幸存者' + G.nid;
  const s = { id: G.nid++, name, hp: 30, max: 30, room, hue: Math.floor(rand(0, 360)) };
  G.surv.push(s); return s;
}
function save() { if (!G || G.over) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch (e) {} }
function load() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1 && s.grid && s.grid.length === COLS * ROWS) { G = s; return true; } } catch (e) {}
  return false;
}
function best() { return +(localStorage.getItem(BEST_KEY) || 0); }

/* ---------- 规则辅助 ---------- */
const isDug = c => c.t !== 'rock' && c.t !== 'sky';
const isRoom = c => !!ROOMS[c.t];
function workers(i) { return G.surv.filter(s => s.room === i); }
function capTotal() { return G.grid.reduce((a, c) => a + (ROOMS[c.t] && ROOMS[c.t].house && c.hp > 0 ? ROOMS[c.t].house : 0), 0); }
function digCost(i) { const [r] = rc(i); return 4 + r * 2; }
function canDig(i) {
  const c = G.grid[i]; if (c.t !== 'rock') return false;
  const [r, col] = rc(i);
  return [[r-1,col],[r+1,col],[r,col-1],[r,col+1]].some(([a, b]) => a >= 1 && a < ROWS && b >= 0 && b < COLS && isDug(G.grid[idx(a, b)]))
    || (r === 1 && col === 3);
}
function repairCost(c) { return c.max ? Math.ceil((c.max - c.hp) / 10) : 0; }
function powerInfo() {
  let sup = 0, dem = 0;
  G.grid.forEach((c, i) => {
    const R = ROOMS[c.t]; if (!R || c.hp <= 0) return;
    if (R.gen) sup += R.gen + (R.genW || 0) * workers(i).length;
    if (R.use) dem += R.use;
  });
  return { sup, dem, ratio: dem ? Math.min(1, sup / dem) : 1 };
}
function eff(i) { const c = G.grid[i]; if (c.hp <= 0) return 0; return c.hp < c.max * 0.5 ? 0.5 : 1; }

function bfs(from, to) {
  if (from === to) return [from];
  const prev = new Array(COLS * ROWS).fill(-1); prev[from] = from;
  const q = [from];
  while (q.length) {
    const cur = q.shift(); const [r, c] = rc(cur);
    for (const [a, b] of [[r+1,c],[r,c-1],[r,c+1],[r-1,c]]) {
      if (a < 0 || a >= ROWS || b < 0 || b >= COLS) continue;
      const n = idx(a, b); if (prev[n] !== -1 || !isDug(G.grid[n])) continue;
      prev[n] = cur; if (n === to) { const p = [n]; let k = n; while (k !== from) { k = prev[k]; p.unshift(k); } return p; }
      q.push(n);
    }
  }
  return null;
}
function coreIdx() { return G.grid.findIndex(c => c.t === 'core'); }
function repath() { for (const m of G.mons) { const from = m.path[m.i]; const p = bfs(from, m.target); if (p) { m.path = p; m.i = 0; m.t = 0; } } }

/* ---------- 玩家操作 ---------- */
const A = {
  dig(i) {
    if (G.phase !== 'day' && G.mons.length > 6) { toast('夜里太危险，变异体太多了！', 'warn'); }
    if (!canDig(i)) return false; const cost = digCost(i);
    if (G.res.mat < cost) { toast('材料不足', 'warn'); return false; }
    G.res.mat -= cost; G.grid[i] = { t: 'empty' }; repath();
    float(i, '⛏️'); if (G.tut === 0) advTut(1); return true;
  },
  build(i, t) {
    const c = G.grid[i], R = ROOMS[t]; if (!c || c.t !== 'empty' || !R || !R.cost) return false;
    if (G.res.mat < R.cost) { toast('材料不足', 'warn'); return false; }
    G.res.mat -= R.cost; G.grid[i] = { t, hp: R.hp, max: R.hp };
    float(i, R.icon); toast('建成：' + R.name, 'good'); if (G.tut === 1) advTut(2); return true;
  },
  assign(i) {
    const c = G.grid[i], R = ROOMS[c.t]; if (!R || !R.cap) return false;
    if (workers(i).length >= R.cap) { toast('岗位已满', 'warn'); return false; }
    const s = G.surv.find(s => s.room === null) || G.surv.filter(s => s.room !== null && s.room !== i)
      .sort((a, b) => workers(b.room).length - workers(a.room).length)[0];
    if (!s) { toast('没有可调派的幸存者', 'warn'); return false; }
    const from = s.room; s.room = i;
    toast(s.name + (from === null ? ' 开始在' : ' 调到了') + R.name + '工作');
    if (G.tut === 2) advTut(3); return true;
  },
  unassign(i) { const w = workers(i); if (!w.length) return false; w[w.length - 1].room = null; return true; },
  repair(i) {
    const c = G.grid[i]; if (!c.max || c.hp >= c.max) return false; const cost = repairCost(c);
    if (G.res.mat < cost) { toast('材料不足', 'warn'); return false; }
    G.res.mat -= cost; c.hp = c.max; float(i, '🔧'); return true;
  },
  repairAll() {
    let n = 0; G.grid.forEach((c, i) => { if (c.max && c.hp < c.max && G.res.mat >= repairCost(c)) { A.repair(i); n++; } });
    if (!n) toast('没有可修理的房间（或材料不足）'); return n;
  },
  demolish(i) {
    const c = G.grid[i], R = ROOMS[c.t]; if (!R || !R.cost) return false;
    G.res.mat += Math.floor(R.cost / 2); workers(i).forEach(s => s.room = null);
    G.grid[i] = { t: 'empty' }; toast('已拆除 ' + R.name + '，返还 ' + Math.floor(R.cost / 2) + ' 材料'); return true;
  },
  night() { if (G.phase === 'day' && !G.over) startNight(); },
};

/* ---------- 昼夜与波次 ---------- */
function waveFor(day) {
  const list = []; const n = 2 + Math.round(day * 1.6);
  for (let k = 0; k < n; k++) {
    const r = Math.random(); let t = 'crawler';
    if (day >= 4 && r < 0.06 + day * 0.02) t = 'brute';
    else if (day >= 2 && r < 0.45) t = 'borer';
    list.push(t);
  }
  if (day % 5 === 0) list.push('queen');
  return list;
}
function startNight() {
  G.phase = 'night'; G.wave = waveFor(G.day); G.spawnT = 2;
  toast(`🌙 第 ${G.day} 夜：${G.wave.length} 只变异体来袭！`, 'warn');
  if (G.wave.includes('queen')) setTimeout(() => toast('⚠️ 巨型「母巢」出现了！集中火力！', 'warn'), 1200);
  if (G.tut === 3) advTut(4);
  save();
}
function dawn() {
  G.day++; G.phase = 'day'; G.time = DAY_LEN;
  G.surv.forEach(s => s.hp = Math.min(s.max, s.hp + 10));
  toast(`☀️ 第 ${G.day} 天 —— 熬过了一夜！`, 'good');
  const cap = capTotal();
  if (G.surv.length < cap && (G.surv.length < 3 || Math.random() < 0.7)) {
    const s = addSurv(null); setTimeout(() => toast(`🚶 流浪者「${s.name}」来到入口，加入了堡垒！`, 'good'), 900);
  } else if (G.surv.length >= cap) setTimeout(() => toast('有流浪者路过，但宿舍满了…建个 🛏️宿舍吧'), 900);
  if (G.tut === 4 && !G.tutDone) { showHint(4); G.tutDone = true; setTimeout(hideHint, 9000); }
  localStorage.setItem(BEST_KEY, Math.max(best(), G.day - 1));
  save();
}
function spawn(type) {
  const M = MONS[type], k = 1 + 0.18 * (G.day - 1);
  let target = coreIdx();
  if (type === 'borer') {
    const rooms = []; G.grid.forEach((c, i) => { if (isRoom(c) && c.t !== 'core' && c.hp > 0) rooms.push(i); });
    if (rooms.length) target = pick(rooms);
  }
  const path = bfs(ENT, target) || bfs(ENT, coreIdx());
  G.mons.push({ id: G.nid++, type, hp: M.hp * k, max: M.hp * k, dps: M.dps * (1 + 0.06 * (G.day - 1)), spd: M.spd * rand(0.9, 1.1), path, i: 0, t: 0, target, at: ENT, wob: rand(0, 6) });
}
function gameOver(reason) {
  if (G.over) return; G.over = true;
  const days = G.day - 1; localStorage.setItem(BEST_KEY, Math.max(best(), days));
  localStorage.removeItem(SAVE_KEY);
  modal(`<h2>💀 堡垒陷落</h2><p style="text-align:center">${reason}</p>
    <p style="text-align:center;margin-top:8px">坚持了 <b style="font-size:22px;color:#f2c14e">${days}</b> 天 · 击杀变异体 ${G.kills} 只<br>最佳纪录：${best()} 天</p>
    <div class="row"><button class="abtn green" data-m="restart">重新开始</button></div>`);
}

/* ---------- 模拟 ---------- */
function step(dt) {
  if (G.over) return;
  const P = powerInfo(); G.pw = P;
  let food = 0, water = 0, mat = 0;
  G.grid.forEach((c, i) => {
    const R = ROOMS[c.t]; if (!R) return;
    const w = workers(i).length, e = eff(i) * (R.use ? P.ratio : 1);
    if (R.food) food += R.food * w * e;
    if (R.water) water += R.water * w * e;
    if (R.mat) mat += R.mat * w * e;
  });
  if (G.phase === 'day') { mat += 0.08; const cc = G.grid[coreIdx()]; if (cc && cc.hp > 0) cc.hp = Math.min(cc.max, cc.hp + 1.5 * dt); }   // 拾荒 + 核心自修
  const n = G.surv.length;
  G.rate = { food: food - n * EAT, water: water - n * EAT, mat };
  G.res.food += G.rate.food * dt; G.res.water += G.rate.water * dt; G.res.mat += mat * dt;
  let starving = false;
  if (G.res.food < 0) { G.res.food = 0; starving = true; }
  if (G.res.water < 0) { G.res.water = 0; starving = true; }
  G.starving = starving;
  for (const s of G.surv) s.hp = Math.min(s.max, s.hp + (starving ? -0.25 : 0.12) * dt);

  if (G.phase === 'day') { G.time -= dt; if (G.time <= 0) startNight(); }
  else {
    if (G.wave.length) { G.spawnT -= dt; if (G.spawnT <= 0) { spawn(G.wave.shift()); G.spawnT = rand(1.2, 2.4) / Math.max(1, G.day * 0.25); } }
    else if (!G.mons.length) dawn();
  }
  stepMons(dt, P);
  // 死亡
  for (const s of G.surv.slice()) if (s.hp <= 0) {
    G.surv.splice(G.surv.indexOf(s), 1); toast(`✝️ ${s.name} 牺牲了…`, 'warn'); if (G.namePool) G.namePool.unshift(s.name);
  }
  const ci = coreIdx();
  if (ci < 0 || G.grid[ci].hp <= 0) gameOver('指挥核心被变异体摧毁了。');
  else if (!G.surv.length) gameOver('所有幸存者都牺牲了。');
}
function monPos(m) {
  const a = m.path[m.i], b = m.path[Math.min(m.i + 1, m.path.length - 1)];
  const [r1, c1] = rc(a), [r2, c2] = rc(b);
  return [c1 + (c2 - c1) * m.t + 0.5, r1 + (r2 - r1) * m.t + 0.5];
}
function hurtCell(i, d) {
  const c = G.grid[i]; if (!c.max || c.hp <= 0) return;
  const was = c.hp; c.hp = Math.max(0, c.hp - d); c.hit = 0.25;
  if (was > 0 && c.hp <= 0 && c.t !== 'core') { toast(`💥 ${ROOMS[c.t].name} 被摧毁了！白天花材料修理。`, 'warn'); repath(); }
}
function hurtSurvIn(i, d) {
  const w = i === coreIdx() ? [] : workers(i); if (!w.length) return false;
  const s = pick(w); s.hp -= d; s.hit = 0.25; return true;
}
function stepMons(dt, P) {
  const ci = coreIdx();
  for (const m of G.mons) {
    if (!m.path) { m.path = bfs(ENT, ci) || [ENT]; m.i = 0; }
    m.blocked = false;
    const last = m.i >= m.path.length - 1;
    const cur = m.path[m.i];
    if (last) {
      m.at = cur; const c = G.grid[cur];
      if (!hurtSurvIn(cur, m.dps * dt * 0.5)) hurtCell(cur, m.dps * dt); else hurtCell(cur, m.dps * dt * 0.5);
      if (cur !== ci && (!c.max || c.hp <= 0)) { m.target = ci; const p = bfs(cur, ci); if (p) { m.path = p; m.i = 0; m.t = 0; } }
      continue;
    }
    const nx = m.path[m.i + 1], nc = G.grid[nx];
    if (nc.t === 'wall' && nc.hp > 0 && m.t <= 0.42) {
      m.at = nx; m.blocked = true;
      m.t = Math.min(0.4, m.t + m.spd * dt);
      if (m.t >= 0.4) { if (!hurtSurvIn(nx, m.dps * dt * 0.4)) hurtCell(nx, m.dps * dt); else hurtCell(nx, m.dps * dt * 0.6); }
      continue;
    }
    m.at = m.t < 0.5 ? cur : nx;
    let sp = m.spd;
    const here = G.grid[m.at];
    if (m.at !== ci && workers(m.at).length) { sp *= 0.45; hurtSurvIn(m.at, m.dps * dt * 0.7); }
    else if (isRoom(here) && here.t !== 'core') hurtCell(m.at, m.dps * dt * 0.35);
    m.t += sp * dt;
    if (m.t >= 1) { m.i++; m.t = 0; }
  }
  // 防御：炮塔 + 核心炮
  G.grid.forEach((c, i) => {
    const R = ROOMS[c.t]; if (!R || c.hp <= 0) return;
    let dps = 0, range = 0;
    if (c.t === 'turret') { dps = (R.dps + R.dpsW * workers(i).length) * P.ratio * eff(i); range = R.range; }
    else if (c.t === 'core') { dps = 10; range = 1.5; }
    if (!dps) return;
    const [r, col] = rc(i), x = col + 0.5, y = r + 0.5;
    let tgt = null, bd = 1e9;
    for (const m of G.mons) { if (m.hp <= 0) continue; const [mx, my] = monPos(m); const d = Math.hypot(mx - x, my - y); if (d <= range && d < bd) { bd = d; tgt = m; } }
    if (tgt) { tgt.hp -= dps * dt; c.fire = (c.fire || 0) + dt; if (c.fire > 0.18) { c.fire = 0; const [mx, my] = monPos(tgt); fx.shots.push({ x1: x, y1: y - 0.1, x2: mx, y2: my, t: 0.12, core: c.t === 'core' }); } }
  });
  // 幸存者近战
  for (const s of G.surv) {
    const where = s.room === null ? ci : s.room;
    const m = G.mons.find(m => m.at === where && m.hp > 0);
    if (m) { m.hp -= 5 * dt * (G.grid[where].hp > 0 || where === ci ? 1 : 0.7); s.fighting = 0.3; }
  }
  for (const m of G.mons.slice()) if (m.hp <= 0) {
    G.mons.splice(G.mons.indexOf(m), 1); G.kills++;
    const loot = MONS[m.type].loot; G.res.mat += loot;
    const [x, y] = monPos(m); fx.floats.push({ x, y, s: '+' + loot + '🔩', t: 1.2 });
  }
}

/* ---------- 渲染 ---------- */
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let L = { cs: 40, ox: 0, oy: 0, dpr: 1, w: 0, h: 0 };
function resize() {
  const st = document.getElementById('stage'); const w = st.clientWidth, h = st.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const cs = Math.floor(Math.min(w / COLS, (h - 6) / (ROWS + 0.6)));
  L = { cs, ox: Math.floor((w - cs * COLS) / 2), oy: Math.floor(h - cs * ROWS - 3), dpr, w, h };
}
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
function draw() {
  const { cs, ox, oy, dpr, w, h } = L; if (!G) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const night = G.phase === 'night';
  const dusk = !night && G.time < 15 ? 1 - G.time / 15 : 0;
  // 天空
  const sky = ctx.createLinearGradient(0, 0, 0, oy + cs);
  if (night) { sky.addColorStop(0, '#05060f'); sky.addColorStop(1, '#1b1838'); }
  else { sky.addColorStop(0, mix('#6fb4e8', '#3a2350', dusk)); sky.addColorStop(1, mix('#f6d79a', '#e0703c', dusk)); }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, oy + cs);
  if (night) { ctx.fillStyle = '#fff'; for (let k = 0; k < 40; k++) { const sx = (k * 97.3) % w, sy = (k * 53.7) % (oy + cs * 0.7); ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(fx.t + k)); ctx.fillRect(sx, sy, 1.5, 1.5); } ctx.globalAlpha = 1;
    ctx.fillStyle = '#e8e4c8'; ctx.beginPath(); ctx.arc(w * 0.82, Math.max(14, oy * 0.4), cs * 0.28, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = mix('#fff1b0', '#ff8a3c', dusk); ctx.beginPath(); ctx.arc(w * 0.18, Math.max(16, oy * 0.35 + dusk * cs * 0.5), cs * 0.3, 0, 7); ctx.fill(); }
  // 废墟剪影
  ctx.fillStyle = night ? '#0d0b16' : mix('#5a5560', '#2b1d2e', dusk);
  const gy = oy + cs * 0.82;
  [[0.02,0.5,0.9],[0.13,0.35,1.4],[0.24,0.4,0.7],[0.66,0.45,1.1],[0.78,0.3,1.6],[0.9,0.5,0.8]].forEach(([fxp, fw, fh]) => {
    const bx = ox + fxp * cs * COLS, bw = fw * cs, bh = fh * cs * 0.6; ctx.fillRect(bx, gy - bh, bw, bh);
    ctx.clearRect; });
  // 地面
  ctx.fillStyle = night ? '#2a2216' : '#6b5232'; ctx.fillRect(0, gy, w, oy + cs - gy);
  ctx.fillStyle = '#1a140e'; ctx.fillRect(0, oy + cs, w, h);
  // 格子
  for (let i = COLS; i < COLS * ROWS; i++) drawCell(i);
  drawEntrance();
  // 幸存者
  drawSurvivors();
  // 怪物
  for (const m of G.mons) drawMon(m);
  // 射击
  for (const s of fx.shots) { ctx.strokeStyle = s.core ? 'rgba(140,220,255,.9)' : 'rgba(255,230,120,.95)'; ctx.lineWidth = Math.max(1.5, cs * 0.04);
    ctx.beginPath(); ctx.moveTo(ox + s.x1 * cs, oy + s.y1 * cs); ctx.lineTo(ox + s.x2 * cs, oy + s.y2 * cs); ctx.stroke(); }
  // 夜间暗化
  if (night) { ctx.fillStyle = 'rgba(10,8,30,0.22)'; ctx.fillRect(0, oy + cs, w, h); }
  // 选中
  if (sel >= 0) { const [r, c] = rc(sel); ctx.strokeStyle = '#ffd34e'; ctx.lineWidth = 3; ctx.strokeRect(ox + c * cs + 2, oy + r * cs + 2, cs - 4, cs - 4); }
  // 飘字
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of fx.floats) { ctx.globalAlpha = Math.min(1, f.t); ctx.font = `bold ${Math.round(cs * 0.26)}px sans-serif, ${EMOJI_FONT}`; ctx.fillStyle = '#ffe9a8';
    ctx.fillText(f.s, ox + f.x * cs, oy + (f.y - (1.2 - f.t) * 0.6) * cs); }
  ctx.globalAlpha = 1;
}
function mix(a, b, t) { const p = s => [1,3,5].map(k => parseInt(s.substr(k, 2), 16)); const A_ = p(a), B = p(b); return 'rgb(' + A_.map((v, k) => Math.round(v + (B[k] - v) * t)).join(',') + ')'; }
function drawEntrance() {
  const { cs, ox, oy } = L; const x = ox + 3 * cs, y = oy;
  ctx.fillStyle = '#3b3b3b'; ctx.fillRect(x + cs * 0.15, y + cs * 0.55, cs * 0.7, cs * 0.45);
  ctx.fillStyle = '#111'; ctx.fillRect(x + cs * 0.25, y + cs * 0.65, cs * 0.5, cs * 0.35);
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2; ctx.strokeRect(x + cs * 0.15, y + cs * 0.55, cs * 0.7, cs * 0.45);
  ctx.fillStyle = '#ffd34e'; ctx.font = `bold ${Math.round(cs * 0.18)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('入口', x + cs / 2, y + cs * 0.42);
}
function drawCell(i) {
  const { cs, ox, oy } = L; const c = G.grid[i]; const [r, col] = rc(i);
  const x = ox + col * cs, y = oy + r * cs;
  if (c.t === 'rock') {
    const d = r / ROWS; ctx.fillStyle = mix('#5c4630', '#2a1f16', d); ctx.fillRect(x, y, cs, cs);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; const s = c.seed || 0.5;
    for (let k = 0; k < 5; k++) { const px = ((s * 977 * (k + 1)) % 1) * cs * 0.85, py = ((s * 613 * (k + 3)) % 1) * cs * 0.85; ctx.fillRect(x + px, y + py, cs * 0.12, cs * 0.08); }
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, cs - 1, cs - 1);
    if (G.phase === 'day' && canDig(i)) {
      const a = G.tut === 0 ? 0.45 + 0.4 * Math.sin(fx.t * 5) : 0.35;
      ctx.strokeStyle = `rgba(255,211,78,${a})`; ctx.setLineDash([4, 4]); ctx.lineWidth = 2; ctx.strokeRect(x + 4, y + 4, cs - 8, cs - 8); ctx.setLineDash([]);
      ctx.fillStyle = `rgba(255,211,78,${a})`; ctx.font = `${Math.round(cs * 0.28)}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⛏', x + cs / 2, y + cs / 2);
    }
    return;
  }
  // 已挖空间
  const R = ROOMS[c.t]; const pad = 2;
  ctx.fillStyle = '#16110c'; ctx.fillRect(x, y, cs, cs);
  let base = R ? R.col : '#3a3026';
  if (R && c.hp <= 0) base = '#2b2522';
  ctx.fillStyle = base; ctx.fillRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2);
  // 地板
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + pad, y + cs - pad - cs * 0.1, cs - pad * 2, cs * 0.1);
  // 灯光
  const lit = R && c.hp > 0 && (!R.use || (G.pw ? G.pw.ratio >= 1 : true));
  if (lit) { const g = ctx.createRadialGradient(x + cs / 2, y + cs * 0.15, 1, x + cs / 2, y + cs * 0.4, cs * 0.7); g.addColorStop(0, 'rgba(255,240,190,.35)'); g.addColorStop(1, 'rgba(255,240,190,0)'); ctx.fillStyle = g; ctx.fillRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2);
    ctx.fillStyle = '#ffeaa0'; ctx.fillRect(x + cs / 2 - cs * 0.06, y + pad, cs * 0.12, cs * 0.04); }
  if (c.t === 'empty') {
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1;
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + pad, y + k * cs / 4); ctx.lineTo(x + cs - pad, y + k * cs / 4); ctx.stroke(); }
  }
  if (R) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(cs * (c.t === 'core' ? 0.42 : 0.34))}px ${EMOJI_FONT}`;
    ctx.globalAlpha = c.hp > 0 ? 1 : 0.4;
    ctx.fillText(R.icon, x + cs / 2, y + cs * (c.t === 'wall' ? 0.5 : 0.36));
    ctx.globalAlpha = 1;
    if (c.t === 'wall' && c.hp > 0) { ctx.fillStyle = 'rgba(120,100,80,.6)'; for (let k = 0; k < 3; k++) ctx.fillRect(x + cs * (0.12 + k * 0.28), y + cs * 0.12, cs * 0.18, cs * 0.76); ctx.fillText(R.icon, x + cs / 2, y + cs * 0.5); }
    // 工位点
    if (R.cap) { const w = workers(i).length; for (let k = 0; k < R.cap; k++) { ctx.fillStyle = k < w ? '#8fe36a' : 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(x + cs - pad - 6 - k * 9, y + pad + 6, 3, 0, 7); ctx.fill(); } }
    // 血条
    if (c.max && c.hp < c.max) {
      const f = c.hp / c.max; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x + 5, y + cs - 10, cs - 10, 5);
      ctx.fillStyle = f > 0.5 ? '#6ccf55' : f > 0.25 ? '#f2c14e' : '#e2483d'; ctx.fillRect(x + 5, y + cs - 10, (cs - 10) * f, 5);
    }
    if (c.hp <= 0) { ctx.fillStyle = '#ff6b5b'; ctx.font = `bold ${Math.round(cs * 0.17)}px sans-serif`; ctx.fillText('已损毁', x + cs / 2, y + cs * 0.7); }
    else if (R.use && G.pw && G.pw.ratio < 1) { ctx.font = `${Math.round(cs * 0.2)}px ${EMOJI_FONT}`; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(fx.t * 6); ctx.fillText('🔌', x + pad + cs * 0.14, y + pad + cs * 0.14); ctx.globalAlpha = 1; }
    if (c.t === 'turret' && c.hp > 0) { ctx.strokeStyle = 'rgba(255,230,120,.12)'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(x + cs / 2, y + cs / 2, R.range * cs, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  }
  if (c.hit > 0) { ctx.fillStyle = `rgba(255,40,30,${c.hit * 1.4})`; ctx.fillRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2); }
}
function drawSurvivors() {
  const { cs, ox, oy } = L; const ci = coreIdx();
  const groups = {};
  for (const s of G.surv) { const k = s.room === null ? ci : s.room; (groups[k] = groups[k] || []).push(s); }
  for (const k in groups) {
    const [r, c] = rc(+k); const list = groups[k];
    list.forEach((s, j) => {
      const span = cs * 0.32; const ph = fx.t * 0.9 + s.id * 1.7;
      const px = ox + c * cs + cs / 2 + Math.sin(ph) * span * (list.length > 1 ? 0.8 : 1) + (j - (list.length - 1) / 2) * cs * 0.12;
      const py = oy + r * cs + cs - 4 - cs * 0.1;
      const hgt = cs * 0.4, bob = Math.abs(Math.sin(ph * 4)) * 1.5;
      ctx.fillStyle = `hsl(${s.hue},55%,${s.hit > 0 ? 75 : 50}%)`;
      ctx.fillRect(px - hgt * 0.17, py - hgt * 0.75 - bob, hgt * 0.34, hgt * 0.5);
      ctx.fillStyle = '#2a2a33'; ctx.fillRect(px - hgt * 0.15, py - hgt * 0.27 - bob, hgt * 0.12, hgt * 0.27); ctx.fillRect(px + hgt * 0.03, py - hgt * 0.27 - bob, hgt * 0.12, hgt * 0.27);
      ctx.fillStyle = s.hit > 0 ? '#ff8a7a' : '#f1c9a0'; ctx.beginPath(); ctx.arc(px, py - hgt * 0.9 - bob, hgt * 0.17, 0, 7); ctx.fill();
      if (s.fighting > 0) { ctx.fillStyle = '#ddd'; ctx.fillRect(px + hgt * 0.15, py - hgt * 0.7 - bob, hgt * 0.35, 2); }
    });
  }
}
function drawMon(m) {
  const { cs, ox, oy } = L; const M = MONS[m.type]; const [mx, my] = monPos(m);
  const rr = M.r * cs; const wob = Math.sin(fx.t * 8 + m.wob) * rr * 0.12;
  const x = ox + mx * cs + (m.blocked ? Math.sin(fx.t * 20) * 2 : 0), y = oy + my * cs + cs * 0.5 - rr - 4 - (m.i === 0 && m.t < 0.5 ? 0 : 0);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + rr, rr, rr * 0.25, 0, 0, 7); ctx.fill();
  ctx.fillStyle = M.col; ctx.beginPath(); ctx.ellipse(x, y, rr + wob, rr - wob, 0, 0, 7); ctx.fill();
  // 触角/尖刺
  ctx.strokeStyle = M.col; ctx.lineWidth = Math.max(1.5, rr * 0.18);
  for (let k = -1; k <= 1; k += 2) { ctx.beginPath(); ctx.moveTo(x + k * rr * 0.4, y - rr * 0.7); ctx.lineTo(x + k * rr * 0.75, y - rr * 1.25 + wob); ctx.stroke(); }
  ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(x - rr * 0.35, y - rr * 0.15, rr * 0.22, 0, 7); ctx.arc(x + rr * 0.35, y - rr * 0.15, rr * 0.22, 0, 7); ctx.fill();
  ctx.fillStyle = '#c00'; ctx.beginPath(); ctx.arc(x - rr * 0.35, y - rr * 0.12, rr * 0.1, 0, 7); ctx.arc(x + rr * 0.35, y - rr * 0.12, rr * 0.1, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a0a0a'; ctx.fillRect(x - rr * 0.35, y + rr * 0.3, rr * 0.7, rr * 0.14);
  const f = Math.max(0, m.hp / m.max); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - rr, y - rr * 1.5, rr * 2, 4); ctx.fillStyle = '#e2483d'; ctx.fillRect(x - rr, y - rr * 1.5, rr * 2 * f, 4);
}

/* ---------- UI ---------- */
const $ = id => document.getElementById(id);
function toast(msg, cls) {
  const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.textContent = msg;
  const box = $('toasts'); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 2800);
}
function float(i, s) { const [r, c] = rc(i); fx.floats.push({ x: c + 0.5, y: r + 0.5, s, t: 1.2 }); }
function showHint(k) { $('hintText').textContent = HINTS[k]; $('hint').classList.remove('hidden'); requestAnimationFrame(resize); }
function hideHint() { $('hint').classList.add('hidden'); requestAnimationFrame(resize); }
function advTut(k) { G.tut = k; if (k < 4) showHint(k); else hideHint(); }
function modal(html) { $('modalBox').innerHTML = html; $('modal').classList.remove('hidden'); paused = true; }
function closeModal() { $('modal').classList.add('hidden'); paused = false; }
function fmt(v) { return Math.floor(v); }
function rateTxt(v) { if (Math.abs(v) < 0.005) return ''; const s = (v * 10).toFixed(1); return `<span class="rate ${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : ''}${s}/10s</span>`; }
let lastHud = '', lastPanel = '';
function renderHud() {
  const P = G.pw || powerInfo(), R = G.rate || { food: 0, water: 0, mat: 0 };
  const cap = capTotal();
  const html = `<span class="r ${P.ratio < 1 ? 'bad' : ''}" title="电力 供应/需求">⚡${P.sup}/${P.dem}</span>`
    + `<span class="r ${G.res.food < 5 ? 'bad' : ''}">🍞${fmt(G.res.food)}${rateTxt(R.food)}</span>`
    + `<span class="r ${G.res.water < 5 ? 'bad' : ''}">💧${fmt(G.res.water)}${rateTxt(R.water)}</span>`
    + `<span class="r">🔩${fmt(G.res.mat)}</span>`
    + `<span class="r">👥${G.surv.length}/${cap}</span>`;
  if (html !== lastHud) { $('res').innerHTML = html; lastHud = html; }
  const di = G.phase === 'day' ? `☀️第${G.day}天 ${Math.ceil(G.time)}s` : `🌙第${G.day}夜 👾${G.mons.length + G.wave.length}`;
  if ($('dayInfo').textContent !== di) $('dayInfo').textContent = di;
  $('btnNight').classList.toggle('disabled', G.phase !== 'day');
  const sp = paused ? '⏸ 暂停' : '▶ ' + speed + 'x'; if ($('btnSpeed').textContent !== sp) $('btnSpeed').textContent = sp;
}
function survChips(list) {
  if (!list.length) return '<span class="chip">（无）</span>';
  return list.map(s => `<span class="chip ${s.hp < s.max * 0.6 ? 'hurt' : ''}">${s.name} ❤${Math.ceil(s.hp)}</span>`).join('');
}
function renderPanel() {
  let h = '';
  if (sel < 0 || !G.grid[sel] || G.grid[sel].t === 'sky') {
    const idle = G.surv.filter(s => s.room === null);
    h = `<h3>🏚️ 地下生存堡垒</h3><div class="sub">点击地图上的格子进行操作：挖掘岩层、建造设施、分配幸存者。白天发展，夜晚守住指挥核心！</div>
      <div class="sub">空闲幸存者（在核心守卫）：</div><div class="chips">${survChips(idle)}</div>
      <div class="sub" style="margin-top:6px">全部幸存者：</div><div class="chips">${survChips(G.surv)}</div>
      <div class="row"><button class="abtn blue" data-a="repairAll">🔧 全部维修</button></div>`;
  } else {
    const c = G.grid[sel], R = ROOMS[c.t], [r] = rc(sel);
    if (c.t === 'entrance') h = `<h3>🚪 地表入口</h3><div class="sub">变异体每晚从这里爬下来。在入口下方的通道建造 🧱路障 和 🔫炮塔 来阻挡它们。</div>`;
    else if (c.t === 'rock') {
      const ok = canDig(sel), cost = digCost(sel);
      h = `<h3>🪨 岩层 <span class="sub" style="margin:0">深度 ${r * 10} 米</span></h3>
        <div class="sub">${ok ? '挖开后可以建造设施。越深越难挖。' : '只能挖掘与已有空间相邻的岩层。'}</div>
        <div class="row"><button class="abtn green" data-a="dig" ${ok && G.res.mat >= cost ? '' : 'disabled'}>⛏️ 挖掘（🔩${cost}）</button></div>`;
    } else if (c.t === 'empty') {
      h = `<h3>⬜ 空置空间</h3><div class="sub">选择要建造的设施（变异体会穿过通道上的房间）：</div><div class="bgrid">`
        + BUILD_LIST.map(t => { const B = ROOMS[t]; return `<button class="bitem" data-a="build" data-t="${t}" ${G.res.mat >= B.cost ? '' : 'disabled'}><span class="ic">${B.icon}</span><b>${B.name}</b><span class="cost">🔩${B.cost}</span></button>`; }).join('')
        + `</div>`;
    } else if (R) {
      const w = workers(sel), f = c.hp / c.max;
      h = `<h3>${R.icon} ${R.name} ${c.hp <= 0 ? '<span style="color:#ff6b5b;font-size:13px">已损毁</span>' : ''}</h3>
        <div class="hpbar"><i style="width:${Math.round(f * 100)}%;background:${f > .5 ? '#6ccf55' : f > .25 ? '#f2c14e' : '#e2483d'}"></i></div>
        <div class="sub">耐久 ${Math.ceil(c.hp)}/${c.max}${R.cap ? ` · 岗位 ${w.length}/${R.cap}` : ''}</div>`;
      if (c.t === 'core') h += `<div class="sub">空闲幸存者在此守卫：</div><div class="chips">${survChips(G.surv.filter(s => s.room === null))}</div>`;
      else if (R.cap) h += `<div class="chips">${survChips(w)}</div>`;
      h += `<div class="row">`;
      if (R.cap) h += `<button class="abtn green" data-a="assign" ${w.length < R.cap ? '' : 'disabled'}>＋分配</button><button class="abtn" data-a="unassign" ${w.length ? '' : 'disabled'}>－撤回</button>`;
      if (c.hp < c.max) h += `<button class="abtn blue" data-a="repair" ${G.res.mat >= repairCost(c) ? '' : 'disabled'}>🔧维修（🔩${repairCost(c)}）</button>`;
      if (R.cost) h += `<button class="abtn red" data-a="demolish">拆除</button>`;
      h += `</div><div class="bdesc">${R.desc}</div>`;
    }
  }
  if (h !== lastPanel) { $('panel').innerHTML = h; lastPanel = h; }
}
$('panel').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || !G || G.over) return;
  const a = b.dataset.a;
  if (a === 'build') A.build(sel, b.dataset.t);
  else if (a === 'repairAll') A.repairAll();
  else A[a](sel);
  if (a === 'demolish') {}
  lastPanel = ''; renderPanel(); renderHud(); save();
});
// 画布点击
let down = null;
cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { down = null; return; } down = null;
  const rect = cv.getBoundingClientRect(); const x = e.clientX - rect.left - L.ox, y = e.clientY - rect.top - L.oy;
  const c = Math.floor(x / L.cs), r = Math.floor(y / L.cs);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) { sel = -1; }
  else { const i = idx(r, c); sel = (G.grid[i].t === 'sky') ? -1 : i; }
  lastPanel = ''; renderPanel();
});
$('btnNight').onclick = () => { A.night(); renderHud(); };
$('btnSpeed').onclick = () => { if (paused) paused = false; else speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; renderHud(); };
$('hintClose').onclick = hideHint;
$('btnHelp').onclick = () => helpModal();
$('modal').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) { if (e.target.id === 'modal' && !G.over) closeModal(); return; }
  const m = b.dataset.m;
  if (m === 'close') closeModal();
  else if (m === 'pause') { closeModal(); paused = true; renderHud(); }
  else if (m === 'restart') { if (G.over || confirm('确定放弃当前进度，重新开始吗？')) { localStorage.removeItem(SAVE_KEY); newGame(); closeModal(); fx.floats = []; fx.shots = []; advTut(0); lastPanel = ''; } }
});
document.addEventListener('keydown', e => {
  if (e.key === ' ') { paused = !paused; renderHud(); e.preventDefault(); }
  if (e.key === 'n' || e.key === 'N') A.night();
  if (e.key === 'Escape') { sel = -1; lastPanel = ''; }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
function helpModal(first) {
  modal(`<h2>🏚️ 地下生存堡垒</h2>
  <p>末日之后，地表被<b>变异体</b>占领。你是地下避难所的指挥官，带领幸存者活下去！</p>
  <ul>
   <li><b>☀️ 白天</b>：点击 ⛏ 岩层挖出空间，建造设施，并给房间<b>分配幸存者</b>工作。</li>
   <li><b>⚡ 电力</b>：设施需要用电，电力不足会降低所有产出和炮塔威力。</li>
   <li><b>🍞 食物 / 💧 净水</b>：每人持续消耗，耗尽后幸存者会掉血。</li>
   <li><b>🔩 材料</b>：来自工坊、拾荒和击杀变异体，用来挖掘、建造、维修。</li>
   <li><b>🌙 夜晚</b>：变异体从地表入口沿通道冲向 🏠指挥核心，路过的房间和人都会受伤。用 🧱路障 拖住、🔫炮塔 消灭它们！🟠掘地虫 会专门破坏你的设施。</li>
   <li>宿舍有空床位时，黎明会有新的幸存者加入。</li>
   <li><b>失败条件</b>：指挥核心被毁，或所有幸存者牺牲。看看你能坚持几天！</li>
  </ul>
  <p style="opacity:.75;font-size:12px">进度自动保存在本机浏览器。电脑上：空格 暂停，N 立即入夜。最佳纪录：${best()} 天</p>
  <div class="row"><button class="abtn green" data-m="close">${first ? '开始游戏' : '继续'}</button>${first ? '' : '<button class="abtn" data-m="pause">暂停游戏</button><button class="abtn red" data-m="restart">重新开始</button>'}</div>`);
}

/* ---------- 主循环 ---------- */
let last = performance.now(), hudT = 0, saveT = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now; fx.t += real;
  if (G && !paused && !G.over) {
    let dt = real * speed; while (dt > 0) { const s = Math.min(0.05, dt); step(s); dt -= s; tickFx(s); }
  }
  hudT += real; saveT += real;
  if (hudT > 0.2 && G) { hudT = 0; renderHud(); renderPanel(); }
  if (saveT > 5) { saveT = 0; save(); }
  draw();
  requestAnimationFrame(frame);
}
function tickFx(dt) {
  fx.floats.forEach(f => f.t -= dt); fx.floats = fx.floats.filter(f => f.t > 0);
  fx.shots.forEach(s => s.t -= dt); fx.shots = fx.shots.filter(s => s.t > 0);
  G.grid.forEach(c => { if (c.hit > 0) c.hit -= dt; });
  G.surv.forEach(s => { if (s.hit > 0) s.hit -= dt; if (s.fighting > 0) s.fighting -= dt; });
}
window.addEventListener('resize', resize);
const resumed = load();
if (!resumed) newGame();
resize(); renderHud(); renderPanel();
if (!resumed) { helpModal(true); advTut(0); }
else { toast(`欢迎回来，指挥官！第 ${G.day} ${G.phase === 'day' ? '天' : '夜'}`, 'good'); if (G.tut < 4) showHint(G.tut); }
requestAnimationFrame(frame);

// 测试/调试接口
window.Game = { get G() { return G; }, A, step, startNight, dawn, newGame, powerInfo, bfs, ROOMS, idx, get sel() { return sel; }, set sel(v) { sel = v; lastPanel = ''; renderPanel(); }, L: () => L };
})();
