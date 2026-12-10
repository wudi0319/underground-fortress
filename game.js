/* 地下生存堡垒 — 纯原生 JS，无外部依赖（美术见 art.js） */
(() => {
'use strict';
const COLS = 7, ROWS = 9;              // 第 0 行为地表
const ENT = 3;                          // 入口格子索引 (r0,c3)
const DAY_LEN = 75;
const SAVE_KEY = 'ufort-save-v1', BEST_KEY = 'ufort-best-v1';
const EAT = 0.04;
const FLOOR = 0.86, LADX = 0.86;        // 地面高度、梯子位置（格内）
const NAMES = ['老王','小李','阿强','莉莉','大刘','小雨','铁柱','秀英','阿杰','晓梅','老陈','小芳','二虎','婷婷','大壮','阿明','小娟','老赵','春花','阿龙','小敏','国栋','月月','老孙'];
const Art = window.Art;

const ROOMS = {
  core:    {name:'指挥核心', col:'#465062', hp:500, cap:0, gen:3, house:4, desc:'堡垒心脏，被摧毁即失败。自带一门小炮，白天会缓慢自动修复。没有工作的幸存者默认在这里待命。'},
  power:   {name:'发电室', cost:15, hp:60, cap:2, gen:3, genW:2, desc:'基础发电 3，每名在岗工人 +2。电力不足时所有设施效率下降。'},
  farm:    {name:'种植室', cost:12, hp:60, cap:2, use:1, food:0.12, desc:'每名在岗工人每秒产出食物 0.12。耗电 1。'},
  water:   {name:'净水室', cost:12, hp:60, cap:2, use:1, water:0.12, desc:'每名在岗工人每秒产出净水 0.12。耗电 1。'},
  dorm:    {name:'宿舍', cost:20, hp:60, cap:0, house:4, desc:'人口上限 +4。有空床位时，黎明会有流浪者前来投奔。'},
  workshop:{name:'工坊', cost:15, hp:60, cap:2, use:1, mat:0.25, desc:'每名在岗工人每秒产出材料 0.25。耗电 1。'},
  turret:  {name:'炮塔', cost:25, hp:80, cap:1, use:2, dps:10, dpsW:6, range:1.8, desc:'自动射击 1.8 格内的变异体，有人操作伤害更高。耗电 2。'},
  wall:    {name:'路障', cost:10, hp:160, cap:2, desc:'坚固障碍，变异体必须先拆掉它才能通过。可派人驻守，从后方开枪。'},
};
const BUILD_LIST = ['power','farm','water','dorm','workshop','turret','wall'];
const MONS = {
  crawler:{name:'爬行者', hp:20, spd:0.75, dps:4, loot:2, goo:'#9acd4a'},
  borer:  {name:'掘地虫', hp:32, spd:0.55, dps:6, loot:3, goo:'#d9893a'},
  brute:  {name:'巨躯', hp:95, spd:0.38, dps:12, loot:6, goo:'#c0392b'},
  queen:  {name:'母巢', hp:200, spd:0.3, dps:14, loot:25, goo:'#b05ad0'},
};
const HINTS = [
  '欢迎来到地下堡垒！拖动可移动视角，双指/滚轮缩放。点击闪烁的岩层格子，花费材料挖出新空间。',
  '点击刚挖好的空地，选择要建造的设施。建议先建 发电室 或 工坊。',
  '从人员列表选一个幸存者，再点地图上的房间。房间有空岗位时，他到达后会自动开始工作！',
  '夜里变异体会从地表入口顺着通道冲向指挥核心。在通道上建 炮塔 和 路障，也可以把人派到前线开枪！准备好就点「入夜」。',
  '撑过了第一夜！记得修理受损房间、扩建宿舍迎接新幸存者。每晚怪物会更多更强。',
];

const idx = (r, c) => r * COLS + c;
const rc = i => [Math.floor(i / COLS), i % COLS];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

let G = null;
let fx = { floats: [], parts: [], tracers: [], corpses: [], t: 0, marker: null };
let sel = -1, selSurv = null;
let speed = 1, paused = false, scoutOpen = false;

/* ---------- 初始化 / 存档 ---------- */
function newGame() {
  const grid = [];
  for (let i = 0; i < COLS * ROWS; i++) grid.push({ t: i < COLS ? 'sky' : 'rock' });
  grid[ENT] = { t: 'entrance' };
  const set = (r, c, t) => { const R = ROOMS[t]; grid[idx(r, c)] = R ? { t, hp: R.hp, max: R.hp } : { t }; };
  set(1, 3, 'empty'); set(2, 3, 'empty'); set(3, 3, 'empty');
  set(4, 3, 'core'); set(3, 2, 'farm'); set(3, 4, 'water');
  G = {
    v: 2, day: 1, phase: 'day', time: DAY_LEN, over: false,
    res: { food: 20, water: 20, mat: 60 },
    grid, surv: [], mons: [], wave: [], spawnT: 0, nid: 1, kills: 0, tut: 0, tutDone: false,
    namePool: NAMES.slice().sort(() => Math.random() - .5),
  };
  addSurv(idx(3, 2)); addSurv(idx(3, 4)); addSurv(null);
  sel = -1; selSurv = null;
}
function addSurv(room, atEntrance) {
  const name = G.namePool.length ? G.namePool.pop() : '幸存者' + G.nid;
  const home = room === null ? coreIdx() : room;
  const [r, c] = rc(atEntrance ? ENT : home);
  const s = { id: G.nid++, name, hp: 30, max: 30, room, post: null, x: c + rand(0.3, 0.7), y: r + FLOOR, wp: [], dest: null, mode: null, dir: 1, phase: 0, wt: rand(1, 3) };
  if (atEntrance) { s.x = c + 0.3; moveTo(s, home, 'home'); }
  G.surv.push(s); return s;
}
function serial() { return JSON.stringify(G); }
function save() { if (!G || G.over) return; try { localStorage.setItem(SAVE_KEY, serial()); } catch (e) {} }
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s || !s.grid || s.grid.length !== COLS * ROWS) return false;
    G = s;
    if (s.v === 1) {   // 旧版存档迁移
      const ci = coreIdx();
      G.surv.forEach(v => { const [r, c] = rc(v.room === null ? ci : v.room); Object.assign(v, { post: null, x: c + rand(0.3, 0.7), y: r + FLOOR, wp: [], dest: null, mode: null, dir: 1, phase: 0, wt: 1 }); });
      G.mons = []; G.v = 2; G.migrated = true;
    }
    G.mons.forEach(m => { if (!m.wp) m.wp = []; if (m.x == null) { const [r, c] = rc(m.path[m.i] ?? ENT); m.x = c + 0.5; m.y = r + FLOOR; } });
    return G.v === 2;
  } catch (e) { return false; }
}
function best() { return +(localStorage.getItem(BEST_KEY) || 0); }

/* ---------- 规则辅助 ---------- */
const isDug = c => c && c.t !== 'rock' && c.t !== 'sky';
const isRoom = c => !!(c && ROOMS[c.t]);
function cellAt(x, y) { const c = Math.floor(x), r = Math.floor(y); if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1; return idx(r, c); }
function sCell(s) { return cellAt(s.x, s.y); }
function workers(i) { return G.surv.filter(s => s.room === i); }
function present(i) { return G.surv.filter(s => s.room === i && sCell(s) === i); }
function inCell(i) { return G.surv.filter(s => sCell(s) === i); }
function capTotal() { return G.grid.reduce((a, c) => a + (ROOMS[c.t] && ROOMS[c.t].house && c.hp > 0 ? ROOMS[c.t].house : 0), 0); }
function digCost(i) { const [r] = rc(i); return 4 + r * 2; }
function canDig(i) {
  const c = G.grid[i]; if (!c || c.t !== 'rock') return false;
  const [r, col] = rc(i);
  return [[r-1,col],[r+1,col],[r,col-1],[r,col+1]].some(([a, b]) => a >= 1 && a < ROWS && b >= 0 && b < COLS && isDug(G.grid[idx(a, b)]));
}
function repairCost(c) { return c.max ? Math.ceil((c.max - c.hp) / 10) : 0; }
function powerInfo() {
  let sup = 0, dem = 0;
  G.grid.forEach((c, i) => {
    const R = ROOMS[c.t]; if (!R || c.hp <= 0) return;
    if (R.gen) sup += R.gen + (R.genW || 0) * present(i).length;
    if (R.use) dem += R.use;
  });
  return { sup, dem, ratio: dem ? Math.min(1, sup / dem) : 1 };
}
function eff(i) { const c = G.grid[i]; if (c.hp <= 0) return 0; return c.hp < c.max * 0.5 ? 0.5 : 1; }
function bfs(from, to) {
  if (from < 0 || to < 0) return null;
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
// 两个相邻格子之间的行走路点：横向走到格子中心，纵向沿梯子爬
function segPoints(a, b) {
  const [ra, ca] = rc(a), [rb, cb] = rc(b);
  if (ra === rb) return [{ x: cb + 0.5, y: rb + FLOOR }];
  return [{ x: ca + LADX, y: ra + FLOOR }, { x: cb + LADX, y: rb + FLOOR }];
}
function repath() { for (const m of G.mons) { if (m.entering) continue; const p = bfs(m.path[m.i], m.target); if (p) { m.path = p; m.i = 0; } } }

/* ---------- 幸存者移动 ---------- */
function moveTo(s, dest, mode) {
  const from = sCell(s); const p = bfs(from, dest); if (!p) return false;
  const wp = []; const [r0] = rc(from);
  if (Math.abs(s.y - (r0 + FLOOR)) > 0.02) wp.push({ x: s.x, y: r0 + FLOOR });
  for (let k = 0; k < p.length - 1; k++) wp.push(...segPoints(p[k], p[k + 1]));
  const [rd, cd] = rc(dest);
  wp.push({ x: cd + rand(0.22, 0.68), y: rd + FLOOR });
  s.wp = wp; s.dest = dest; s.mode = mode; return true;
}
function homeCell(s) {
  if (s.room !== null && isDug(G.grid[s.room])) return s.room;
  if (s.post !== null && isDug(G.grid[s.post])) return s.post;
  return coreIdx();
}
function order(s, cell, mode) {
  if (!isDug(G.grid[cell])) return false;
  if (!moveTo(s, cell, mode)) return false;
  if (mode === 'tap' || mode === 'pad') {
    s.prevRoom = s.room;
    s.room = null;
    s.post = null;
  }
  if (mode === 'tap') fx.marker = { cell, t: 0 };
  return true;
}
function arrive(s) {
  const i = s.dest, mode = s.mode; s.dest = null; s.mode = null;
  if (mode !== 'tap' && mode !== 'pad') return;
  const c = G.grid[i], R = ROOMS[c.t];
  if (R && R.cap && workers(i).length < R.cap) {
    s.room = i; s.post = null;
    if (mode === 'tap' || s.prevRoom !== i) toast(`${s.name} 开始在${R.name}工作`, 'good');
    if (G.tut === 2) advTut(3);
  } else {
    s.room = null; s.post = i;
    if (mode === 'tap') toast(R && R.cap ? `${R.name}岗位已满，${s.name} 在此待命` : `${s.name} 在${R ? R.name : (c.t === 'entrance' ? '入口' : '通道')}待命`);
  }
}
function stepSurv(s, dt) {
  s.climb = false; s.moving = false;
  if (s.flash > 0) s.flash -= dt; if (s.aim > 0) s.aim -= dt; if (s.muzzle > 0) s.muzzle -= dt;
  if (s.wp.length) {
    const w = s.wp[0], dx = w.x - s.x, dy = w.y - s.y, d = Math.hypot(dx, dy);
    const vert = Math.abs(dy) > Math.abs(dx);
    const sp = (vert ? 0.8 : 1.15) * (s.hp < s.max * 0.35 ? 0.7 : 1) * (s.mode ? 1 : 0.45) * dt;
    if (d <= sp) { s.x = w.x; s.y = w.y; s.wp.shift(); } else { s.x += dx / d * sp; s.y += dy / d * sp; }
    s.climb = vert && d > 0.01; s.moving = true; if (Math.abs(dx) > 0.002 && !vert) s.dir = dx > 0 ? 1 : -1;
    s.phase += dt * (vert ? 8 : 10);
    if (!s.wp.length && s.dest !== null) arrive(s);
  } else {
    const home = homeCell(s), cur = sCell(s);
    if (cur !== home) moveTo(s, home, 'home');
    else if ((s.wt -= dt) <= 0) {
      s.wt = rand(2.5, 6); const [r, c] = rc(cur);
      s.wp = [{ x: c + rand(0.18, 0.7), y: r + FLOOR }];
    }
  }
  // 射击
  if (!s.climb) {
    let tgt = null, bd = 1.45;
    for (const m of G.mons) { if (m.hp <= 0 || m.entering) continue; const dy = Math.abs(m.y - s.y); if (dy > 0.55) continue; const d = Math.hypot(m.x - s.x, dy); if (d < bd) { bd = d; tgt = m; } }
    if (tgt) {
      tgt.hp -= 5 * dt; tgt.flash = 0.12; s.aim = 0.4; if (!s.moving) s.dir = tgt.x > s.x ? 1 : -1;
      s.cool = (s.cool || 0) - dt;
      if (s.cool <= 0) { s.cool = 0.35; s.muzzle = 0.07; fx.tracers.push({ x1: s.x + s.dir * 0.2, y1: s.y - 0.32, x2: tgt.x, y2: tgt.y - 0.12, t: 0.08, col: '255,230,140' }); burst(tgt.x, tgt.y - 0.1, MONS[tgt.type].goo, 2, 0.6); }
    }
  }
}

/* ---------- 玩家操作 ---------- */
const A = {
  dig(i) {
    if (!canDig(i)) return false; const cost = digCost(i);
    if (G.res.mat < cost) { toast('材料不足', 'warn'); return false; }
    G.res.mat -= cost; G.grid[i] = { t: 'empty' }; repath();
    const [r, c] = rc(i); for (let k = 0; k < 18; k++) fx.parts.push({ x: c + rand(0.1, 0.9), y: r + rand(0.2, 0.9), vx: rand(-0.6, 0.6), vy: rand(-1, 0), life: rand(0.5, 1.1), max: 1.1, col: pick(['#7a5a3c', '#5e4129', '#8a6a4a']), size: rand(0.012, 0.03), grav: 2 });
    for (let k = 0; k < 10; k++) fx.parts.push({ x: c + rand(0.2, 0.8), y: r + rand(0.3, 0.9), vx: rand(-0.2, 0.2), vy: rand(-0.3, -0.05), life: rand(0.8, 1.6), max: 1.6, col: 'rgba(180,150,110,.5)', size: rand(0.04, 0.09), kind: 'dust' });
    if (G.tut === 0) advTut(1); return true;
  },
  build(i, t) {
    const c = G.grid[i], R = ROOMS[t]; if (!c || c.t !== 'empty' || !R || !R.cost) return false;
    if (G.res.mat < R.cost) { toast('材料不足', 'warn'); return false; }
    G.res.mat -= R.cost; G.grid[i] = { t, hp: R.hp, max: R.hp };
    const [r, c2] = rc(i); for (let k = 0; k < 14; k++) fx.parts.push({ x: c2 + rand(0.1, 0.9), y: r + 0.85, vx: rand(-0.3, 0.3), vy: rand(-0.4, -0.1), life: rand(0.6, 1.2), max: 1.2, col: 'rgba(200,190,170,.45)', size: rand(0.04, 0.08), kind: 'dust' });
    toast('建成：' + R.name, 'good'); if (G.tut === 1) advTut(2); return true;
  },
  assign(i) {
    const c = G.grid[i], R = ROOMS[c.t]; if (!R || !R.cap) return false;
    if (workers(i).length >= R.cap) { toast('岗位已满', 'warn'); return false; }
    const idle = G.surv.filter(s => s.room === null);
    const [ri, ci] = rc(i);
    const dist = s => Math.abs(s.x - ci - 0.5) + Math.abs(s.y - ri) * 1.5;
    const s = idle.sort((a, b) => dist(a) - dist(b))[0] || G.surv.filter(s => s.room !== i).sort((a, b) => workers(b.room).length - workers(a.room).length)[0];
    if (!s) { toast('没有可调派的幸存者', 'warn'); return false; }
    const from = s.room; s.room = i; s.post = null; moveTo(s, i, 'assign');
    toast(`${s.name} ${from === null ? '前往' : '调往'}${R.name}工作`);
    if (G.tut === 2) advTut(3); return true;
  },
  unassign(i) { const w = workers(i); if (!w.length) return false; const s = w[w.length - 1]; s.room = null; s.post = null; moveTo(s, coreIdx(), 'home'); toast(`${s.name} 回到核心待命`); return true; },
  repair(i) {
    const c = G.grid[i]; if (!c.max || c.hp >= c.max) return false; const cost = repairCost(c);
    if (G.res.mat < cost) { toast('材料不足', 'warn'); return false; }
    G.res.mat -= cost; const was = c.hp; c.hp = c.max; if (was <= 0) repath();
    const [r, col] = rc(i); for (let k = 0; k < 10; k++) spark(col + rand(0.2, 0.8), r + rand(0.3, 0.8));
    return true;
  },
  repairAll() {
    let n = 0; G.grid.forEach((c, i) => { if (c.max && c.hp < c.max && G.res.mat >= repairCost(c)) { A.repair(i); n++; } });
    if (!n) toast('没有可修理的房间（或材料不足）'); return n;
  },
  demolish(i) {
    const c = G.grid[i], R = ROOMS[c.t]; if (!R || !R.cost) return false;
    G.res.mat += Math.floor(R.cost / 2); workers(i).forEach(s => { s.room = null; });
    G.surv.forEach(s => { if (s.post === i) s.post = null; });
    G.grid[i] = { t: 'empty' }; toast('已拆除 ' + R.name + '，返还 ' + Math.floor(R.cost / 2) + ' 材料'); return true;
  },
  night() { if (G.phase === 'day' && !G.over) startNight(); },
};

/* ---------- 昼夜与波次 ---------- */
const regularWaveSize = day => 2 + Math.round(day * 1.6);
const hasQueen = day => day % 5 === 0;
function waveFor(day) {
  const list = []; const n = regularWaveSize(day);
  for (let k = 0; k < n; k++) {
    const r = Math.random(); let t = 'crawler';
    if (day >= 4 && r < 0.06 + day * 0.02) t = 'brute';
    else if (day >= 2 && r < 0.45) t = 'borer';
    list.push(t);
  }
  if (hasQueen(day)) list.push('queen');
  return list;
}
function startNight() {
  G.phase = 'night'; G.wave = waveFor(G.day); G.spawnT = 2;
  toast(`第 ${G.day} 夜：${G.wave.length} 只变异体来袭！`, 'warn');
  if (G.wave.includes('queen')) setTimeout(() => toast('巨型「母巢」出现了！集中火力！', 'warn'), 1200);
  if (G.tut === 3) advTut(4);
  save();
}
function dawn() {
  G.day++; G.phase = 'day'; G.time = DAY_LEN;
  G.surv.forEach(s => s.hp = Math.min(s.max, s.hp + 10));
  toast(`☀ 第 ${G.day} 天 —— 熬过了一夜！`, 'good');
  const cap = capTotal();
  if (G.surv.length < cap && (G.surv.length < 3 || Math.random() < 0.7)) {
    const s = addSurv(null, true); setTimeout(() => toast(`流浪者「${s.name}」从入口爬了下来，加入了堡垒！`, 'good'), 900);
  } else if (G.surv.length >= cap) setTimeout(() => toast('有流浪者路过，但宿舍满了…建个宿舍吧'), 900);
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
  const left = Math.random() < 0.5;
  G.mons.push({ id: G.nid++, type, hp: M.hp * k, max: M.hp * k, dps: M.dps * (1 + 0.06 * (G.day - 1)), spd: M.spd * rand(0.9, 1.1), path, i: 0, target, at: -1,
    x: left ? -0.6 : COLS + 0.6, y: FLOOR, wp: [{ x: 3.5, y: FLOOR }], entering: true, dir: left ? 1 : -1, wob: rand(0, 6) });
}
function gameOver(reason) {
  if (G.over) return; G.over = true;
  const days = G.day - 1; localStorage.setItem(BEST_KEY, Math.max(best(), days));
  localStorage.removeItem(SAVE_KEY);
  modal(`<h2>堡垒陷落</h2><p style="text-align:center">${reason}</p>
    <p style="text-align:center;margin-top:8px">坚持了 <b style="font-size:22px;color:#f2c14e">${days}</b> 天 · 击杀变异体 ${G.kills} 只<br>最佳纪录：${best()} 天</p>
    <div class="row"><button class="abtn green" data-m="restart">重新开始</button></div>`);
}

/* ---------- 模拟 ---------- */
function step(dt) {
  if (G.over) return;
  const P = powerInfo(); G.pw = P;
  let food = 0, water = 0, mat = 0;
  G.grid.forEach((c, i) => {
    const R = ROOMS[c.t]; if (!R || !R.cap) return;
    const w = present(i).length, e = eff(i) * (R.use ? P.ratio : 1);
    if (R.food) food += R.food * w * e;
    if (R.water) water += R.water * w * e;
    if (R.mat) mat += R.mat * w * e;
  });
  if (G.phase === 'day') { mat += 0.08; const cc = G.grid[coreIdx()]; if (cc && cc.hp > 0) cc.hp = Math.min(cc.max, cc.hp + 1.5 * dt); }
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
  for (const s of G.surv) stepSurv(s, dt);
  stepMons(dt, P);
  for (const s of G.surv.slice()) if (s.hp <= 0) {
    G.surv.splice(G.surv.indexOf(s), 1); toast(`${s.name} 牺牲了…`, 'warn'); if (G.namePool) G.namePool.unshift(s.name);
    burst(s.x, s.y - 0.2, '#a01818', 14, 1); if (selSurv === s.id) selSurv = null;
  }
  const ci = coreIdx();
  if (ci < 0 || G.grid[ci].hp <= 0) gameOver('指挥核心被变异体摧毁了。');
  else if (!G.surv.length) gameOver('所有幸存者都牺牲了。');
}
function hurtCell(i, d) {
  const c = G.grid[i]; if (!c || !c.max || c.hp <= 0) return;
  const was = c.hp; c.hp = Math.max(0, c.hp - d); c.hit = 0.25;
  if (was > 0 && c.hp <= 0 && c.t !== 'core') { toast(`${ROOMS[c.t].name} 被摧毁了！白天花材料修理。`, 'warn'); repath(); const [r, col] = rc(i); burst(col + 0.5, r + 0.6, '#6b645c', 20, 1.4); }
}
function hurtSurvIn(i, d) {
  if (i < 0 || i === coreIdx()) return false;
  const w = inCell(i); if (!w.length) return false;
  const s = pick(w); s.hp -= d; s.flash = 0.15; return true;
}
function moveAlong(m, sp) {
  const w = m.wp[0], dx = w.x - m.x, dy = w.y - m.y, d = Math.hypot(dx, dy);
  if (Math.abs(dx) > 0.002) m.dir = dx > 0 ? 1 : -1;
  m.moving = true;
  if (d <= sp) { m.x = w.x; m.y = w.y; m.wp.shift(); } else { m.x += dx / d * sp; m.y += dy / d * sp; }
}
function stepMons(dt, P) {
  const ci = coreIdx();
  for (const m of G.mons) {
    m.moving = false; m.blocked = false; if (m.flash > 0) m.flash -= dt;
    if (!m.path) { m.path = bfs(ENT, ci) || [ENT]; m.i = 0; }
    m.at = cellAt(m.x, m.y);
    let slow = 1;
    if (m.at >= 0 && m.at !== ci && !m.entering) {
      if (inCell(m.at).length) { slow = 0.45; hurtSurvIn(m.at, m.dps * dt * 0.7); }
      else if (isRoom(G.grid[m.at]) && G.grid[m.at].t !== 'wall') hurtCell(m.at, m.dps * dt * 0.35);
    }
    if (m.wp.length) {
      moveAlong(m, m.spd * slow * dt);
      if (!m.wp.length && m.entering) { m.entering = false; burst(3.5, FLOOR - 0.05, 'rgba(150,130,100,.6)', 8, 0.5); }
      continue;
    }
    if (m.i >= m.path.length - 1) {
      const cur = m.path[m.i]; const c = G.grid[cur];
      if (!hurtSurvIn(cur, m.dps * dt * 0.5)) hurtCell(cur, m.dps * dt); else hurtCell(cur, m.dps * dt * 0.5);
      m.attack = (m.attack || 0) + dt;
      if (cur !== ci && (!c.max || c.hp <= 0)) { m.target = ci; const p = bfs(cur, ci); if (p) { m.path = p; m.i = 0; } }
      continue;
    }
    const nx = m.path[m.i + 1], nc = G.grid[nx];
    if (nc.t === 'wall' && nc.hp > 0) {
      m.blocked = true; m.attack = (m.attack || 0) + dt;
      const [ra, ca] = rc(m.path[m.i]), [rb, cb] = rc(nx);
      const tx = ra === rb ? (cb > ca ? ca + 0.82 : ca + 0.18) : ca + LADX - 0.15;
      if (Math.abs(tx - m.x) > 0.02) { m.wp = [{ x: tx, y: ra + FLOOR }]; moveAlong(m, m.spd * dt); m.wp = []; }
      else { m.dir = ra === rb ? (cb > ca ? 1 : -1) : 1; if (!hurtSurvIn(nx, m.dps * dt * 0.4)) hurtCell(nx, m.dps * dt); else hurtCell(nx, m.dps * dt * 0.6); if (Math.random() < dt * 4) burst(ra === rb ? (cb > ca ? cb + 0.05 : ca - 0.05) : ca + 0.5, ra + 0.7, '#8b7a52', 2, 0.5); }
      continue;
    }
    m.wp = segPoints(m.path[m.i], nx); m.i++;
    moveAlong(m, m.spd * slow * dt);
  }
  // 炮塔 + 核心炮
  G.grid.forEach((c, i) => {
    const R = ROOMS[c.t]; if (!R) return; if (c.fire > 0) c.fire -= dt;
    if (c.hp <= 0) return;
    let dps = 0, range = 0, px, py; const [r, col] = rc(i);
    if (c.t === 'turret') { dps = (R.dps + R.dpsW * present(i).length) * P.ratio * eff(i); range = R.range; px = col + 0.33; py = r + 0.52; }
    else if (c.t === 'core') { dps = 10; range = 1.5; px = col + 0.69; py = r + 0.3; }
    if (!dps) return;
    let tgt = null, bd = 1e9;
    for (const m of G.mons) { if (m.hp <= 0) continue; const d = Math.hypot(m.x - px, m.y - 0.12 - py); if (d <= range && d < bd) { bd = d; tgt = m; } }
    if (tgt) {
      tgt.hp -= dps * dt; tgt.flash = 0.1; const ang = Math.atan2(tgt.y - 0.12 - py, tgt.x - px);
      c.ang = c.ang == null ? ang : c.ang + (ang - c.ang) * Math.min(1, dt * 12);
      c.cd = (c.cd || 0) - dt;
      if (c.cd <= 0) {
        c.cd = c.t === 'core' ? 0.3 : 0.16; c.fire = 0.06;
        const mx = px + Math.cos(c.ang) * 0.3, my = py + Math.sin(c.ang) * 0.3;
        fx.tracers.push({ x1: c.t === 'core' ? px : mx, y1: c.t === 'core' ? py : my, x2: tgt.x, y2: tgt.y - 0.12, t: 0.07, col: c.t === 'core' ? '120,240,255' : '255,220,120' });
        burst(tgt.x, tgt.y - 0.12, MONS[tgt.type].goo, 2, 0.7);
        if (c.t === 'turret') fx.parts.push({ x: px, y: py, vx: rand(-0.4, 0.4), vy: rand(-1, -0.5), life: 0.6, max: 0.6, col: '#e2b52b', size: 0.012, grav: 4 });
      }
    }
  });
  for (const m of G.mons.slice()) if (m.hp <= 0) {
    G.mons.splice(G.mons.indexOf(m), 1); G.kills++;
    const loot = MONS[m.type].loot; G.res.mat += loot;
    fx.floats.push({ x: m.x, y: m.y - 0.3, s: '+' + loot + ' 材料', t: 1.2 });
    burst(m.x, m.y - 0.1, MONS[m.type].goo, m.type === 'queen' ? 40 : 18, 1.4);
    fx.corpses.push({ type: m.type, x: m.x, y: m.y, dir: m.dir, wob: m.wob, t: 1.6 });
  }
}
function burst(x, y, col, n, sp) { for (let k = 0; k < n; k++) fx.parts.push({ x, y, vx: rand(-1, 1) * sp, vy: rand(-1.4, 0.2) * sp, life: rand(0.4, 0.9), max: 0.9, col, size: rand(0.012, 0.03), grav: 3 }); }
function spark(x, y) { fx.parts.push({ x, y, vx: rand(-1.2, 1.2), vy: rand(-1.5, -0.3), life: rand(0.2, 0.5), max: 0.5, col: '#ffd36a', size: 0.008, grav: 4, kind: 'spark' }); }

/* ---------- 相机 ---------- */
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let V = { w: 1, h: 1, dpr: 1 }, cam = { x: 0, y: -1, z: 90 }, zMin = 30, zMax = 240, camInit = false;
const WB = { x0: -0.6, x1: COLS + 0.6, y0: -1.7, y1: ROWS + 0.35 };
function resize() {
  const st = document.getElementById('stage'); const w = st.clientWidth, h = st.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const prevCenter = camInit ? { x: cam.x + V.w / cam.z / 2, y: cam.y + V.h / cam.z / 2 } : null;
  V = { w, h, dpr };
  zMin = Math.min(w / (WB.x1 - WB.x0), h / (WB.y1 - WB.y0));
  zMax = Math.max(zMin * 2, 240);
  if (!camInit) {
    cam.z = Math.max(zMin, Math.min(w / 4.2, h / 6.2, 165));
    cam.x = 3.5 - w / cam.z / 2; cam.y = -1.0; camInit = true;
  } else if (prevCenter) { cam.z = Math.max(zMin, Math.min(zMax, cam.z)); cam.x = prevCenter.x - w / cam.z / 2; cam.y = prevCenter.y - h / cam.z / 2; }
  clampCam();
}
function clampCam() {
  cam.z = Math.max(zMin, Math.min(zMax, cam.z));
  const vw = V.w / cam.z, vh = V.h / cam.z;
  if (vw >= WB.x1 - WB.x0) cam.x = (WB.x0 + WB.x1) / 2 - vw / 2; else cam.x = Math.max(WB.x0, Math.min(WB.x1 - vw, cam.x));
  if (vh >= WB.y1 - WB.y0) cam.y = (WB.y0 + WB.y1) / 2 - vh / 2; else cam.y = Math.max(WB.y0, Math.min(WB.y1 - vh, cam.y));
}
function zoomAt(sx, sy, f) { const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z; cam.z = Math.max(zMin, Math.min(zMax, cam.z * f)); cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z; clampCam(); }
function centerOn(x, y) { cam.x = x - V.w / cam.z / 2; cam.y = y - V.h / cam.z / 2; clampCam(); }
const W2S = (x, y) => [(x - cam.x) * cam.z, (y - cam.y) * cam.z];

function drawScoutRoute(t) {
  const path = bfs(ENT, coreIdx());
  if (!path) return;
  const points = path.map(i => {
    const [r, c] = rc(i);
    return [c + 0.5, r + 0.49];
  });
  ctx.save();
  Art.line(ctx, points.flat(), 0.10, 'rgba(45,16,8,.9)');
  ctx.setLineDash([0.13, 0.09]);
  ctx.lineDashOffset = -t * 0.5;
  Art.line(ctx, points.flat(), 0.045, '#ff9e65');
  ctx.setLineDash([]);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i], [px, py] = points[i - 1];
    ctx.save();
    ctx.translate((px + x) / 2, (py + y) / 2);
    ctx.rotate(Math.atan2(y - py, x - px));
    Art.line(ctx, [-0.08, -0.09, 0.03, 0, -0.08, 0.09], 0.035, '#ffd3ae');
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- 渲染 ---------- */
let bgCache = null; const PAD = 3, TEX = 128;
let thumbs = {}, portraits = {};
function nbOf(i) { const [r, c] = rc(i); const d = (a, b) => a >= 0 && a < ROWS && b >= 0 && b < COLS && isDug(G.grid[idx(a, b)]); return { u: r > 1 && d(r - 1, c), d: d(r + 1, c), l: d(r, c - 1), r: d(r, c + 1) }; }
function draw() {
  if (!G) return;
  const { w, h, dpr } = V, z = cam.z, t = fx.t;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const night = G.phase === 'night';
  const dusk = !night && G.time < 15 ? 1 - G.time / 15 : 0;
  // 天空（屏幕坐标）
  const groundY = (1 - cam.y) * z;
  if (groundY > 0) {
    const top = (WB.y0 - cam.y) * z;
    const sky = ctx.createLinearGradient(0, top, 0, groundY);
    if (night) { sky.addColorStop(0, '#04050d'); sky.addColorStop(1, '#1d1a3c'); }
    else { sky.addColorStop(0, Art.mix('#5fa8e0', '#2a1d48', dusk)); sky.addColorStop(0.7, Art.mix('#cfe4ee', '#c8583a', dusk)); sky.addColorStop(1, Art.mix('#f2d9a0', '#e8873c', dusk)); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, groundY);
    if (night) {
      for (let k = 0; k < 70; k++) { const sx = ((k * 137.7) % 1000) / 1000 * w, sy = top + ((k * 71.3) % 100) / 100 * (groundY - top) * 0.75; ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 0.8 + k)); ctx.fillStyle = '#fff'; ctx.fillRect(sx, sy, 1.6, 1.6); }
      ctx.globalAlpha = 1;
      const [mx, my] = W2S(5.6, -1.0); ctx.fillStyle = 'rgba(230,230,200,.15)'; ctx.beginPath(); ctx.arc(mx, my, z * 0.45, 0, 7); ctx.fill();
      ctx.fillStyle = '#ecebd2'; ctx.beginPath(); ctx.arc(mx, my, z * 0.22, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.arc(mx - z * 0.06, my - z * 0.05, z * 0.05, 0, 7); ctx.arc(mx + z * 0.07, my + z * 0.06, z * 0.035, 0, 7); ctx.fill();
    } else {
      const [sx, sy] = W2S(1.2, -1.1 + dusk * 1.2); const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, z * 0.8); g.addColorStop(0, 'rgba(255,250,210,.9)'); g.addColorStop(0.25, 'rgba(255,230,150,.5)'); g.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = g; ctx.fillRect(sx - z, sy - z, z * 2, z * 2); ctx.fillStyle = Art.mix('#fff6c8', '#ff9a4a', dusk); ctx.beginPath(); ctx.arc(sx, sy, z * 0.2, 0, 7); ctx.fill();
    }
  }
  // 世界坐标
  ctx.setTransform(dpr * z, 0, 0, dpr * z, -cam.x * z * dpr, -cam.y * z * dpr);
  Art.surface(ctx, COLS, t, { dusk, night });
  if (!bgCache) bgCache = Art.rockBg(COLS, ROWS, TEX, PAD);
  ctx.drawImage(bgCache, -PAD, 1, COLS + PAD * 2, ROWS - 1 + PAD);
  const vx0 = Math.floor(cam.x) - 1, vx1 = Math.ceil(cam.x + w / z) + 1, vy0 = Math.floor(cam.y) - 1, vy1 = Math.ceil(cam.y + h / z) + 1;
  const vis = (r, c) => c >= vx0 && c <= vx1 && r >= vy0 && r <= vy1;
  const pw = G.pw || powerInfo();
  const threat = G.mons.length;
  // 入口
  ctx.save(); ctx.translate(3, 0); Art.entrance(ctx, t, { night });
  Art.line(ctx, [0.8, FLOOR - 0.02, 0.8, 1], 0.016, '#9a8f7e', 'butt'); Art.line(ctx, [0.92, FLOOR - 0.02, 0.92, 1], 0.016, '#9a8f7e', 'butt');
  ctx.restore();
  // 房间
  for (let i = COLS; i < COLS * ROWS; i++) {
    const c = G.grid[i]; const [r, col] = rc(i); if (!vis(r, col) || !isDug(c)) continue;
    const R = ROOMS[c.t];
    const destroyed = R && c.hp <= 0;
    const lit = !destroyed && (!R || !R.use || pw.ratio >= 1 || (pw.ratio > 0.6 && Math.sin(t * 13 + i) > -0.6));
    ctx.save(); ctx.translate(col, r);
    ctx.beginPath(); ctx.rect(0, 0, 1, 1); ctx.clip();
    Art.cell(ctx, { type: c.t, nb: nbOf(i), lit: c.t === 'empty' ? true : lit, destroyed, hpFrac: c.max ? c.hp / c.max : 1, hit: c.hit, workers: present(i).length, ang: c.ang, fire: c.fire, seed: i + 1, threat }, t);
    ctx.restore();
    // 边框
    ctx.strokeStyle = 'rgba(15,10,6,.9)'; ctx.lineWidth = 0.035; const nb = nbOf(i);
    ctx.beginPath();
    if (!nb.l) { ctx.moveTo(col, r); ctx.lineTo(col, r + 1); }
    if (!nb.r) { ctx.moveTo(col + 1, r); ctx.lineTo(col + 1, r + 1); }
    if (!nb.u && r > 1) { ctx.moveTo(col, r); ctx.lineTo(col + 1, r); }
    if (!nb.d) { ctx.moveTo(col, r + 1); ctx.lineTo(col + 1, r + 1); }
    ctx.stroke();
    // 环境粒子
    if (!paused && R && !destroyed && lit) {
      if (c.t === 'power' && Math.random() < 0.02 * (1 + present(i).length)) spark(col + 0.5, r + 0.45 + Math.random() * 0.3);
      if (c.t === 'workshop' && present(i).length && Math.random() < 0.25) spark(col + 0.66, r + 0.52);
    }
    if (!paused && destroyed && Math.random() < 0.05) fx.parts.push({ x: col + rand(0.2, 0.8), y: r + 0.75, vx: rand(-0.05, 0.05), vy: rand(-0.3, -0.15), life: 2, max: 2, col: 'rgba(70,65,60,.5)', size: rand(0.05, 0.1), kind: 'dust' });
  }
  // 可挖岩层提示
  if (G.phase === 'day') {
    for (let i = COLS; i < COLS * ROWS; i++) {
      if (!canDig(i)) continue; const [r, col] = rc(i); if (!vis(r, col)) continue;
      const a = G.tut === 0 ? 0.5 + 0.4 * Math.sin(t * 5) : 0.35 + 0.1 * Math.sin(t * 2 + i);
      ctx.setLineDash([0.06, 0.05]); ctx.strokeStyle = `rgba(255,211,78,${a})`; ctx.lineWidth = 0.022;
      Art.rr(ctx, col + 0.08, r + 0.08, 0.84, 0.84, 0.06); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.translate(col + 0.5, r + 0.5); ctx.globalAlpha = a + 0.2; ctx.rotate(-0.5);
      Art.line(ctx, [0, -0.12, 0, 0.14], 0.03, '#c8a46a'); ctx.fillStyle = '#d8d8d8'; ctx.beginPath(); ctx.moveTo(-0.13, -0.08); ctx.quadraticCurveTo(0, -0.18, 0.13, -0.08); ctx.lineTo(0, -0.13); ctx.closePath(); ctx.fill();
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  if (scoutOpen) drawScoutRoute(t);
  // 选中格子
  if (sel >= 0) { const [r, c] = rc(sel); ctx.strokeStyle = '#ffd34e'; ctx.lineWidth = 0.035; ctx.shadowColor = '#ffd34e'; ctx.shadowBlur = 10; ctx.strokeRect(c + 0.03, r + 0.03, 0.94, 0.94); ctx.shadowBlur = 0; }
  // 路径标记
  const ss = selSurv != null ? G.surv.find(s => s.id === selSurv)
    : G.surv.find(s => s.mode === 'tap' && s.dest === sel);
  if (ss && ss.wp.length && ss.mode !== null) {
    ctx.setLineDash([0.05, 0.05]); ctx.lineDashOffset = -t * 0.3; Art.line(ctx, [ss.x, ss.y - 0.02, ...ss.wp.flatMap(p => [p.x, p.y - 0.02])], 0.025, 'rgba(255,211,78,.85)'); ctx.setLineDash([]);
    const L = ss.wp[ss.wp.length - 1]; const pr = 0.08 + 0.03 * Math.sin(t * 6);
    ctx.strokeStyle = '#ffd34e'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.ellipse(L.x, L.y, pr * 1.6, pr * 0.5, 0, 0, 7); ctx.stroke();
    Art.line(ctx, [L.x, L.y, L.x, L.y - 0.2], 0.012, '#ffd34e'); ctx.fillStyle = '#ffd34e'; ctx.beginPath(); ctx.moveTo(L.x, L.y - 0.2); ctx.lineTo(L.x + 0.1, L.y - 0.17); ctx.lineTo(L.x, L.y - 0.13); ctx.fill();
  }
  if (fx.marker) { const [r, c] = rc(fx.marker.cell); const a = Math.max(0, 1 - fx.marker.t); ctx.strokeStyle = `rgba(255,211,78,${a})`; ctx.lineWidth = 0.03; ctx.strokeRect(c + 0.05 - fx.marker.t * 0.05, r + 0.05 - fx.marker.t * 0.05, 0.9 + fx.marker.t * 0.1, 0.9 + fx.marker.t * 0.1); }
  // 尸体
  for (const k of fx.corpses) { ctx.save(); ctx.globalAlpha = Math.min(1, k.t); ctx.translate(k.x, k.y); ctx.scale(1, 0.35 + 0.65 * Math.max(0, k.t - 1)); Art.monster(ctx, { type: k.type, dir: k.dir, wob: k.wob, flash: 0, moving: false }, 0, MONS[k.type]); ctx.restore(); }
  ctx.globalAlpha = 1;
  // 角色（按 y 排序）
  const ents = [];
  for (const m of G.mons) ents.push({ y: m.y, m });
  for (const s of G.surv) ents.push({ y: s.y + 0.001, s });
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e.m) { const m = e.m; ctx.save(); ctx.translate(m.x + (m.blocked ? Math.sin(t * 25) * 0.015 : 0), m.y); Art.monster(ctx, m, t, MONS[m.type]); ctx.restore(); }
    else { const s = e.s; ctx.save(); ctx.translate(s.x, s.y); s.look = s.look || Art.survivorLook(s.id);
      const working = !s.moving && s.room !== null && sCell(s) === s.room;
      Art.survivor(ctx, s, t, { look: s.look, dir: s.dir, phase: s.phase, moving: s.moving, climb: s.climb, aim: s.aim > 0, muzzle: s.muzzle, work: working && !(s.aim > 0), sel: s.id === selSurv, flash: s.flash, armed: G.phase === 'night' });
      ctx.restore(); }
  }
  // 弹道
  for (const tr of fx.tracers) { Art.line(ctx, [tr.x1, tr.y1, tr.x2, tr.y2], 0.018, `rgba(${tr.col},${Math.min(1, tr.t * 14)})`); }
  // 粒子
  for (const p of fx.parts) {
    const a = Math.max(0, p.life / p.max);
    if (p.kind === 'spark') { Art.line(ctx, [p.x, p.y, p.x - p.vx * 0.03, p.y - p.vy * 0.03], 0.012, p.col); continue; }
    ctx.globalAlpha = p.kind === 'dust' ? a * 0.8 : Math.min(1, a * 1.5);
    Art.circ(ctx, p.x, p.y, p.kind === 'dust' ? p.size * (1.6 - a * 0.6) : p.size, p.col);
  }
  ctx.globalAlpha = 1;
  // 夜晚色调
  if (night) { ctx.fillStyle = 'rgba(15,15,60,.16)'; ctx.fillRect(WB.x0 - 3, 1, WB.x1 - WB.x0 + 6, ROWS + 3); ctx.fillStyle = 'rgba(5,5,25,.25)'; ctx.fillRect(WB.x0 - 3, WB.y0 - 3, WB.x1 - WB.x0 + 6, 4 + 0.86 - WB.y0 + 0.2 - 1); }
  // 屏幕坐标层：文字
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (z > 55) {
    const fs = Math.max(10, Math.min(13, z * 0.11));
    ctx.font = `600 ${fs}px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif`;
    for (let i = COLS; i < COLS * ROWS; i++) {
      const c = G.grid[i], R = ROOMS[c.t]; if (!R) continue; const [r, col] = rc(i); if (!vis(r, col)) continue;
      const [sx, sy] = W2S(col + 0.05, r + 0.1); const label = R.name + (R.cap ? ` ${present(i).length}/${R.cap}` : '') + (c.hp <= 0 ? ' · 已损毁' : '');
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = c.hp <= 0 ? 'rgba(120,20,15,.85)' : 'rgba(10,8,6,.62)'; Art.rr(ctx, sx, sy, tw, fs + 6, 4); ctx.fill();
      ctx.fillStyle = '#f5e9d0'; ctx.textAlign = 'left'; ctx.fillText(label, sx + 5, sy + (fs + 6) / 2 + 0.5); ctx.textAlign = 'center';
      if (c.max && c.hp < c.max && c.hp > 0) { const f = c.hp / c.max; const [bx, by] = W2S(col + 0.1, r + 0.95); const bw = z * 0.8; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx, by, bw, 5); ctx.fillStyle = f > 0.5 ? '#6ccf55' : f > 0.25 ? '#f2c14e' : '#e2483d'; ctx.fillRect(bx, by, bw * f, 5); }
      if (R.use && c.hp > 0 && pw.ratio < 1) { const [px, py] = W2S(col + 0.88, r + 0.16); ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ff6b5b' : '#7a2a20'; ctx.font = `bold ${fs}px sans-serif`; ctx.fillText('缺电', px - 8, py); ctx.font = `600 ${fs}px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif`; }
    }
    const [ex, ey] = W2S(3.5, 0.3); ctx.fillStyle = 'rgba(10,8,6,.6)'; Art.rr(ctx, ex - 22, ey - 10, 44, 20, 5); ctx.fill(); ctx.fillStyle = '#ffd34e'; ctx.fillText('入口', ex, ey);
  }
  // 名字与血条
  const nfs = Math.max(10, Math.min(13, z * 0.11));
  ctx.font = `600 ${nfs}px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif`;
  for (const s of G.surv) {
    const [sx, sy] = W2S(s.x, s.y - 0.5);
    if (s.id === selSurv || z > 110) { const tw = ctx.measureText(s.name).width + 10; ctx.fillStyle = s.id === selSurv ? 'rgba(255,211,78,.95)' : 'rgba(10,8,6,.55)'; Art.rr(ctx, sx - tw / 2, sy - nfs - 10, tw, nfs + 5, 4); ctx.fill(); ctx.fillStyle = s.id === selSurv ? '#2a1d08' : '#f5e9d0'; ctx.fillText(s.name, sx, sy - nfs / 2 - 7); }
    if (s.hp < s.max) { const bw = Math.max(18, z * 0.22), f = s.hp / s.max; ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(sx - bw / 2, sy - 4, bw, 4); ctx.fillStyle = f > 0.5 ? '#6ccf55' : f > 0.25 ? '#f2c14e' : '#e2483d'; ctx.fillRect(sx - bw / 2, sy - 4, bw * f, 4); }
  }
  for (const m of G.mons) { const top = { crawler: 0.22, borer: 0.22, brute: 0.62, queen: 0.7 }[m.type]; const [sx, sy] = W2S(m.x, m.y - top); const bw = Math.max(18, z * (m.type === 'queen' ? 0.5 : 0.25)), f = Math.max(0, m.hp / m.max); ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(sx - bw / 2, sy - 6, bw, 4); ctx.fillStyle = '#e2483d'; ctx.fillRect(sx - bw / 2, sy - 6, bw * f, 4); }
  for (const f of fx.floats) { const [sx, sy] = W2S(f.x, f.y - (1.2 - f.t) * 0.4); ctx.globalAlpha = Math.min(1, f.t); ctx.font = `bold ${Math.max(12, z * 0.13)}px sans-serif`; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; ctx.strokeText(f.s, sx, sy); ctx.fillStyle = '#ffe9a8'; ctx.fillText(f.s, sx, sy); }
  ctx.globalAlpha = 1;
}
function tickFx(dt) {
  fx.floats.forEach(f => f.t -= dt); fx.floats = fx.floats.filter(f => f.t > 0);
  fx.tracers.forEach(s => s.t -= dt); fx.tracers = fx.tracers.filter(s => s.t > 0);
  fx.corpses.forEach(s => s.t -= dt * 0.8); fx.corpses = fx.corpses.filter(s => s.t > 0);
  for (const p of fx.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.grav) p.vy += p.grav * dt; }
  fx.parts = fx.parts.filter(p => p.life > 0); if (fx.parts.length > 500) fx.parts.splice(0, fx.parts.length - 500);
  if (fx.marker) { fx.marker.t += dt * 1.5; if (fx.marker.t > 1) fx.marker = null; }
  G.grid.forEach(c => { if (c.hit > 0) c.hit -= dt; });
}

/* ---------- 缩略图 ---------- */
function makeThumb(type) {
  const c = document.createElement('canvas'); c.width = c.height = 112; const g = c.getContext('2d'); g.scale(112, 112);
  Art.cell(g, { type, nb: {}, lit: true, destroyed: false, hpFrac: 1, workers: 1, seed: 3, threat: 2, ang: -0.3 }, 1.3);
  return c.toDataURL();
}
function portrait(s) {
  if (portraits[s.id]) return portraits[s.id];
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#3a2e21'; g.fillRect(0, 0, 96, 96); g.scale(96, 96); g.translate(0.5, 1.12); g.scale(2.1, 2.1);
  Art.survivor(g, s, 0, { look: Art.survivorLook(s.id), dir: 1, phase: 0, moving: false });
  return (portraits[s.id] = c.toDataURL());
}

/* ---------- UI ---------- */
const $ = id => document.getElementById(id);
function toast(msg, cls) {
  const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.textContent = msg;
  const box = $('toasts'); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 2800);
}
function showHint(k) { $('hintText').textContent = HINTS[k]; $('hint').classList.remove('hidden'); requestAnimationFrame(resize); }
function hideHint() { $('hint').classList.add('hidden'); requestAnimationFrame(resize); }
function advTut(k) { G.tut = k; if (k < 4) showHint(k); else hideHint(); }
function modal(html) { $('modalBox').innerHTML = html; $('modal').classList.remove('hidden'); paused = true; }
function closeModal() { $('modal').classList.add('hidden'); paused = false; }
const fmt = v => Math.floor(v);
function rateTxt(v) { if (Math.abs(v) < 0.005) return ''; const s = (v * 10).toFixed(1); return `<span class="rate ${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : ''}${s}</span>`; }
const ico = k => `<i class="ico">${Art.ICON[k]}</i>`;
let lastHud = '', lastPanel = '', rosterIds = null;
function renderHud() {
  const P = G.pw || powerInfo(), R = G.rate || { food: 0, water: 0, mat: 0 };
  const cap = capTotal();
  const html = `<span class="r ${P.ratio < 1 ? 'bad' : ''}" title="电力 供应/需求">${ico('power')}${P.sup}/${P.dem}</span>`
    + `<span class="r ${G.res.food < 5 ? 'bad' : ''}" title="食物">${ico('food')}${fmt(G.res.food)}${rateTxt(R.food)}</span>`
    + `<span class="r ${G.res.water < 5 ? 'bad' : ''}" title="净水">${ico('water')}${fmt(G.res.water)}${rateTxt(R.water)}</span>`
    + `<span class="r" title="材料">${ico('mat')}${fmt(G.res.mat)}</span>`
    + `<span class="r" title="人口">${ico('people')}${G.surv.length}/${cap}</span>`;
  if (html !== lastHud) { $('res').innerHTML = html; lastHud = html; }
  const di = G.phase === 'day' ? `☀ 第${G.day}天 ${Math.ceil(G.time)}s` : `☾ 第${G.day}夜 · 剩余 ${G.mons.length + G.wave.length}`;
  if ($('dayInfo').textContent !== di) $('dayInfo').textContent = di;
  $('dayInfo').className = G.phase;
  $('btnNight').classList.toggle('disabled', G.phase !== 'day');
  const sp = paused ? '❚❚ 暂停' : '▶ ' + speed + 'x'; if ($('btnSpeed').textContent !== sp) $('btnSpeed').textContent = sp;
  if (scoutOpen) {
    const queen = hasQueen(G.day);
    const info = `${G.phase === 'day' ? '今晚预计' : '本夜来袭'} ${regularWaveSize(G.day) + Number(queen)} 只${queen ? '（含母巢）' : ''} · 橙线通往核心${G.day >= 2 ? '，掘地虫可能改攻其他房间' : ''}`;
    if ($('scoutInfo').textContent !== info) $('scoutInfo').textContent = info;
  }
}
function survChips(list) {
  if (!list.length) return '<span class="chip">（无）</span>';
  return list.map(s => `<button class="chip ${s.hp < s.max * 0.6 ? 'hurt' : ''}" data-a="pickSurv" data-id="${s.id}"><img src="${portrait(s)}" alt="">${s.name} <small>❤${Math.ceil(s.hp)}</small></button>`).join('');
}
function survStatus(s) {
  const cur = sCell(s), dest = s.dest;
  const nm = i => { const c = G.grid[i]; if (!c) return '?'; return ROOMS[c.t] ? ROOMS[c.t].name : c.t === 'entrance' ? '入口' : '通道'; };
  if (s.mode && dest !== null) return `正在前往 ${nm(dest)}`;
  if (s.room !== null) return sCell(s) === s.room ? `在${nm(s.room)}工作` : `前往${nm(s.room)}工作`;
  if (s.post !== null) return `在${nm(s.post)}待命`;
  return cur === coreIdx() ? '在指挥核心待命' : '空闲';
}
function renderRoster(selected) {
  const list = $('rosterList');
  const ids = G.surv.map(s => s.id).join(',');
  if (ids !== rosterIds) {
    list.replaceChildren(...G.surv.map(s => {
      const button = document.createElement('button');
      button.className = 'chip';
      button.dataset.a = 'pickSurv';
      button.dataset.id = s.id;
      button.innerHTML = '<img alt=""><span><b></b><small></small></span>';
      button.querySelector('img').src = portrait(s);
      button.querySelector('b').textContent = s.name;
      return button;
    }));
    rosterIds = ids;
  }
  G.surv.forEach((s, i) => {
    const button = list.children[i], status = button.querySelector('small');
    const description = survStatus(s);
    if (status.textContent !== description) status.textContent = description;
    button.setAttribute('aria-pressed', String(s === selected));
    button.classList.toggle('hurt', s.hp < s.max * 0.6);
  });
  const hint = selected ? `派遣 ${selected.name}：点击房间或通道` : '选人，再点房间或通道';
  if ($('dispatchHint').textContent !== hint) $('dispatchHint').textContent = hint;
}
function renderPanel() {
  let h = '';
  const s = selSurv != null ? G.surv.find(v => v.id === selSurv) : null;
  renderRoster(s);
  if (s) {
    const f = s.hp / s.max;
    h = `<div class="phead"><img class="portrait" src="${portrait(s)}" alt=""><div><h3>${s.name}</h3><div class="sub">${survStatus(s)}${s.aim > 0 ? ' · <b style="color:#ff8a70">交火中</b>' : ''}</div>
      <div class="hpbar"><i style="width:${Math.round(f * 100)}%;background:${f > .5 ? '#6ccf55' : f > .25 ? '#f2c14e' : '#e2483d'}"></i></div></div></div>
      <div class="sub">抵达有空岗位的房间后自动上岗。也可以派到通道驻守。</div>
      <div class="ctrlrow"><div class="dpad">
        <button data-a="pad" data-d="u" class="up">▲</button><button data-a="pad" data-d="l" class="lf">◀</button><button data-a="pad" data-d="r" class="rt">▶</button><button data-a="pad" data-d="d" class="dn">▼</button>
      </div><div class="col">
        <button class="abtn" data-a="locate">◎ 定位</button>
        <button class="abtn blue" data-a="goCore">回核心待命</button>
        <button class="abtn" data-a="deselect">✕ 取消选择</button>
      </div></div>`;
  } else if (sel < 0 || !G.grid[sel] || G.grid[sel].t === 'sky') {
    h = `<h3>地下生存堡垒</h3><div class="sub">点击格子挖掘或建造。拖动地图移动视角，双指或滚轮缩放。</div>
      <div class="row"><button class="abtn blue" data-a="repairAll">全部维修</button></div>`;
  } else {
    const c = G.grid[sel], R = ROOMS[c.t], [r] = rc(sel);
    if (c.t === 'entrance') h = `<h3>地表入口</h3><div class="sub">变异体每晚从这里爬下来，新的幸存者也从这里进入。在入口下方的通道建造 路障 和 炮塔 来阻挡它们。</div>`;
    else if (c.t === 'rock') {
      const ok = canDig(sel), cost = digCost(sel);
      h = `<h3>岩层 <span class="sub" style="margin:0">深度 ${r * 10} 米</span></h3>
        <div class="sub">${ok ? '挖开后可以建造设施。越深越难挖。' : '只能挖掘与已有空间相邻的岩层。'}</div>
        <div class="row"><button class="abtn green" data-a="dig" ${ok && G.res.mat >= cost ? '' : 'disabled'}>⛏ 挖掘（材料 ${cost}）</button></div>`;
    } else if (c.t === 'empty') {
      const here = inCell(sel);
      h = `<h3>空置空间</h3><div class="sub">选择要建造的设施（变异体会穿过通道上的房间）：</div><div class="bgrid">`
        + BUILD_LIST.map(t => { const B = ROOMS[t]; return `<button class="bitem" data-a="build" data-t="${t}" ${G.res.mat >= B.cost ? '' : 'disabled'}><img src="${thumbs[t]}" alt=""><b>${B.name}</b><span class="cost">${ico('mat')}${B.cost}</span></button>`; }).join('')
        + `</div>${here.length ? `<div class="sub" style="margin-top:6px">这里的人：</div><div class="chips">${survChips(here)}</div>` : ''}`;
    } else if (R) {
      const w = workers(sel), f = c.hp / c.max;
      h = `<div class="phead"><img class="portrait" src="${thumbs[c.t]}" alt=""><div><h3>${R.name} ${c.hp <= 0 ? '<span style="color:#ff6b5b;font-size:13px">已损毁</span>' : ''}</h3>
        <div class="hpbar"><i style="width:${Math.round(f * 100)}%;background:${f > .5 ? '#6ccf55' : f > .25 ? '#f2c14e' : '#e2483d'}"></i></div>
        <div class="sub">耐久 ${Math.ceil(c.hp)}/${c.max}${R.cap ? ` · 岗位 ${w.length}/${R.cap}` : ''}</div></div></div>`;
      if (c.t === 'core') h += `<div class="sub">在核心待命的人：</div><div class="chips">${survChips(inCell(sel))}</div>`;
      else if (R.cap) h += `<div class="chips">${survChips(w)}</div>`;
      h += `<div class="row">`;
      if (R.cap) h += `<button class="abtn green" data-a="assign" ${w.length < R.cap ? '' : 'disabled'}>自动分配</button><button class="abtn" data-a="unassign" ${w.length ? '' : 'disabled'}>－撤回</button>`;
      if (c.hp < c.max) h += `<button class="abtn blue" data-a="repair" ${G.res.mat >= repairCost(c) ? '' : 'disabled'}>维修（材料 ${repairCost(c)}）</button>`;
      if (c.t === 'core') h += `<button class="abtn blue" data-a="repairAll">全部维修</button>`;
      if (R.cost) h += `<button class="abtn red" data-a="demolish">拆除</button>`;
      h += `</div><div class="bdesc">${R.desc}</div>`;
    }
  }
  if (h !== lastPanel) { $('panelBody').innerHTML = h; lastPanel = h; }
}
function padMove(d) {
  const s = G.surv.find(v => v.id === selSurv); if (!s) return;
  const base = s.mode && s.dest !== null ? s.dest : sCell(s); const [r, c] = rc(base);
  const [a, b] = { u: [r - 1, c], d: [r + 1, c], l: [r, c - 1], r: [r, c + 1] }[d];
  if (a < 0 || a >= ROWS || b < 0 || b >= COLS || !isDug(G.grid[idx(a, b)])) { toast('那边是岩层，过不去'); return; }
  order(s, idx(a, b), 'pad');
  const [sx, sy] = W2S(b + 0.5, a + 0.5); if (sx < V.w * 0.15 || sx > V.w * 0.85 || sy < V.h * 0.15 || sy > V.h * 0.85) camGoal = { x: b + 0.5, y: a + 0.5 };
}
let camGoal = null;
function selectSurv(id) { selSurv = id; sel = -1; $('panelBody').scrollTop = 0; renderPanel(); }
$('panel').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || !G || G.over) return;
  const a = b.dataset.a;
  const s = G.surv.find(v => v.id === selSurv);
  if (a === 'build') A.build(sel, b.dataset.t);
  else if (a === 'repairAll') A.repairAll();
  else if (a === 'pickSurv') selectSurv(selSurv === +b.dataset.id ? null : +b.dataset.id);
  else if (a === 'pad') padMove(b.dataset.d);
  else if (a === 'locate') { if (s) camGoal = { x: s.x, y: s.y - 0.3 }; }
  else if (a === 'goCore') { if (s) { s.room = null; s.post = null; moveTo(s, coreIdx(), 'home'); } }
  else if (a === 'deselect') { selSurv = null; }
  else A[a](sel);
  lastPanel = ''; renderPanel(); renderHud(); save();
});
// 画布：拖动 / 捏合 / 点击
const ptrs = new Map(); let gest = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const rect = cv.getBoundingClientRect();
  if (ptrs.size === 1) gest = { kind: 'one', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  else if (ptrs.size === 2) { const [p1, p2] = [...ptrs.values()]; const mx = (p1.x + p2.x) / 2 - rect.left, my = (p1.y + p2.y) / 2 - rect.top; gest = { kind: 'pinch', d0: Math.hypot(p1.x - p2.x, p1.y - p2.y), z0: cam.z, wx: cam.x + mx / cam.z, wy: cam.y + my / cam.z }; }
  camGoal = null;
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const rect = cv.getBoundingClientRect();
  if (gest && gest.kind === 'one') {
    const dx = e.clientX - gest.sx, dy = e.clientY - gest.sy;
    if (!gest.moved && Math.hypot(dx, dy) > 9) gest.moved = true;
    if (gest.moved) { cam.x = gest.cx - dx / cam.z; cam.y = gest.cy - dy / cam.z; clampCam(); }
  } else if (gest && gest.kind === 'pinch' && ptrs.size >= 2) {
    const [p1, p2] = [...ptrs.values()]; const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const mx = (p1.x + p2.x) / 2 - rect.left, my = (p1.y + p2.y) / 2 - rect.top;
    cam.z = Math.max(zMin, Math.min(zMax, gest.z0 * d / gest.d0)); cam.x = gest.wx - mx / cam.z; cam.y = gest.wy - my / cam.z; clampCam();
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
  if (gest && gest.kind === 'one' && !gest.moved && e.type === 'pointerup') { const rect = cv.getBoundingClientRect(); tap(e.clientX - rect.left, e.clientY - rect.top); }
  if (ptrs.size === 1) { const p = [...ptrs.values()][0]; gest = { kind: 'one', sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, moved: true }; }
  else if (!ptrs.size) gest = null;
}
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', e => { e.preventDefault(); const rect = cv.getBoundingClientRect(); zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0015)); camGoal = null; }, { passive: false });
function tap(sx, sy) {
  if (!G || G.over) return;
  const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z;
  const i = cellAt(wx, wy);
  const s = selSurv != null ? G.surv.find(v => v.id === selSurv) : null;
  if (s && !order(s, i, 'tap')) {
    toast(isDug(G.grid[i]) ? '没有可达的路线' : '请选择已挖通的房间或通道', 'warn');
    return;
  }
  selSurv = null;
  sel = (i < 0 || G.grid[i].t === 'sky') ? -1 : i;
  $('panelBody').scrollTop = 0;
  renderPanel();
  if (s) save();
}
$('btnNight').onclick = () => { A.night(); renderHud(); };
$('btnSpeed').onclick = () => { if (paused) paused = false; else speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; renderHud(); };
$('hintClose').onclick = hideHint;
$('btnHelp').onclick = () => helpModal();
$('btnScout').onclick = () => {
  scoutOpen = !scoutOpen;
  $('btnScout').setAttribute('aria-pressed', String(scoutOpen));
  $('scoutInfo').classList.toggle('hidden', !scoutOpen);
  renderHud();
};
$('zIn').onclick = () => zoomAt(V.w / 2, V.h / 2, 1.25);
$('zOut').onclick = () => zoomAt(V.w / 2, V.h / 2, 0.8);
$('zFit').onclick = () => { cam.z = zMin; clampCam(); };
$('modal').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) { if (e.target.id === 'modal' && !G.over) closeModal(); return; }
  const m = b.dataset.m;
  if (m === 'close') closeModal();
  else if (m === 'pause') { closeModal(); paused = true; renderHud(); }
  else if (m === 'restart') { if (G.over || confirm('确定放弃当前进度，重新开始吗？')) { localStorage.removeItem(SAVE_KEY); newGame(); closeModal(); fx = { floats: [], parts: [], tracers: [], corpses: [], t: fx.t, marker: null }; portraits = {}; rosterIds = null; advTut(0); lastPanel = ''; } }
});
document.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.key;
  if (k === ' ') { if (e.target?.tagName !== 'BUTTON') { paused = !paused; renderHud(); e.preventDefault(); } return; }
  if (k === 'n' || k === 'N') { A.night(); return; }
  if (k === 'Escape') { sel = -1; selSurv = null; lastPanel = ''; return; }
  const dirs = { w: 'u', W: 'u', ArrowUp: 'u', s: 'd', S: 'd', ArrowDown: 'd', a: 'l', A: 'l', ArrowLeft: 'l', d: 'r', D: 'r', ArrowRight: 'r' };
  if (dirs[k]) {
    e.preventDefault();
    if (selSurv != null) padMove(dirs[k]);
    else { const st = 0.6; cam.x += { l: -st, r: st }[dirs[k]] || 0; cam.y += { u: -st, d: st }[dirs[k]] || 0; clampCam(); }
  }
  if (k === '+' || k === '=') zoomAt(V.w / 2, V.h / 2, 1.2);
  if (k === '-') zoomAt(V.w / 2, V.h / 2, 0.83);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
function helpModal(first) {
  modal(`<h2>地下生存堡垒</h2>
  <p>末日之后，地表被<b>变异体</b>占领。你是地下避难所的指挥官，带领幸存者活下去！</p>
  <ul>
   <li><b>操作</b>：拖动移动视角，双指捏合/滚轮缩放。点击岩层挖掘，点击空地建造。</li>
   <li><b>指挥幸存者</b>：从人员列表选人，再点房间或通道。他会沿通道和梯子走过去，房间有空岗位就自动上岗。选中后也可以用方向键 / WASD / 屏幕方向键一格一格移动。</li>
   <li><b>电力</b>：设施需要用电，电力不足会降低所有产出和炮塔威力。</li>
   <li><b>食物 / 净水</b>：每人持续消耗，耗尽后幸存者会掉血。</li>
   <li><b>材料</b>：来自工坊、拾荒和击杀变异体，用来挖掘、建造、维修。</li>
   <li><b>夜晚</b>：点「来袭路线」查看敌人通往核心的路线。用路障拖住、炮塔消灭；幸存者会自动向附近的怪物开枪。掘地虫可能改攻其他设施。</li>
   <li>宿舍有空床位时，黎明会有新的幸存者加入。</li>
   <li><b>失败条件</b>：指挥核心被毁，或所有幸存者牺牲。看看你能坚持几天！</li>
  </ul>
  <p style="opacity:.75;font-size:12px">进度自动保存在本机浏览器。电脑上：空格 暂停，N 立即入夜，+/- 缩放。最佳纪录：${best()} 天</p>
  <div class="row"><button class="abtn green" data-m="close">${first ? '开始游戏' : '继续'}</button>${first ? '' : '<button class="abtn" data-m="pause">暂停游戏</button><button class="abtn red" data-m="restart">重新开始</button>'}</div>`);
}

/* ---------- 主循环 ---------- */
let last = performance.now(), hudT = 0, saveT = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now; fx.t += real;
  if (G && !paused && !G.over) {
    let dt = real * speed; while (dt > 0) { const s = Math.min(0.05, dt); step(s); dt -= s; tickFx(s); }
  }
  if (camGoal) { const cx = cam.x + V.w / cam.z / 2, cy = cam.y + V.h / cam.z / 2; const k = Math.min(1, real * 6); centerOn(cx + (camGoal.x - cx) * k, cy + (camGoal.y - cy) * k); if (Math.hypot(camGoal.x - cx, camGoal.y - cy) < 0.02) camGoal = null; }
  hudT += real; saveT += real;
  if (hudT > 0.2 && G) { hudT = 0; renderHud(); renderPanel(); }
  if (saveT > 5) { saveT = 0; save(); }
  try { draw(); } catch (err) { console.error(err); }
  requestAnimationFrame(frame);
}
window.addEventListener('resize', resize);
BUILD_LIST.concat(['core']).forEach(t => thumbs[t] = makeThumb(t));
const resumed = load();
if (!resumed) newGame();
resize(); renderHud(); renderPanel();
if (!resumed) { helpModal(true); advTut(0); }
else { toast(G.migrated ? '游戏已升级到新版画面！存档已保留。' : `欢迎回来，指挥官！第 ${G.day} ${G.phase === 'day' ? '天' : '夜'}`, 'good'); delete G.migrated; if (G.tut < 4) showHint(G.tut); }
requestAnimationFrame(frame);

// 测试/调试接口
window.Game = { get G() { return G; }, A, step, startNight, dawn, newGame, powerInfo, bfs, ROOMS, idx, order, moveTo, sCell, tap, selectSurv,
  get selSurv() { return selSurv; }, get sel() { return sel; }, set sel(v) { sel = v; lastPanel = ''; renderPanel(); }, cam, get V() { return V; }, W2S, centerOn, zoomAt };
})();
