// Neon Blockfall 纯逻辑层（无 DOM，Node 机器人与浏览器共用同一份）
// 8x8 棋盘，每轮 3 块，整行整列消除，三块都放不下结束。
(function (root) {
'use strict';
var N = 8;

// ---------- RNG ----------
function hashSeed(str) {
  var h = 2166136261 >>> 0;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(seed) {
  var a = seed >>> 0;
  var f = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // 随机状态可存档：刷新恢复后发牌序列不重置、不分叉（每日同题关键）
  f.state = function () { return a >>> 0; };
  f.setState = function (v) { a = v | 0; };
  return f;
}
function rngStateOf(rng) { return rng && rng.state ? rng.state() : null; }
function setRngState(rng, v) { if (rng && rng.setState && typeof v === 'number') rng.setState(v); }

// ---------- 块型 ----------
// cells: [x,y][]；w: 基础权重；big: 难度系数（分数越高权重涨得越多）
function P(name, cells, w, big) {
  var mw = 0, mh = 0;
  cells.forEach(function (c) { mw = Math.max(mw, c[0]); mh = Math.max(mh, c[1]); });
  return { name: name, cells: cells, w: w, big: big || 0, pw: mw + 1, ph: mh + 1, size: cells.length };
}
function rect(w, h) { var c = []; for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) c.push([x, y]); return c; }
function rotCells(cells) { // 顺时针 90°
  var mh = 0; cells.forEach(function (c) { mh = Math.max(mh, c[1]); });
  return cells.map(function (c) { return [mh - c[1], c[0]]; });
}
var PIECES = [];
function addRot(name, cells, w, big) {
  var seen = {}, cur = cells;
  for (var i = 0; i < 4; i++) {
    var key = cur.map(function (c) { return c.join(','); }).sort().join(';');
    if (!seen[key]) { seen[key] = 1; PIECES.push(P(name, cur, w, big)); }
    cur = rotCells(cur);
  }
}
PIECES.push(P('dot', [[0,0]], 3, -2));
addRot('domino', [[0,0],[1,0]], 6, -1);
addRot('tri', [[0,0],[1,0],[2,0]], 7, 0);
addRot('quad', [[0,0],[1,0],[2,0],[3,0]], 5, 1);
addRot('five', [[0,0],[1,0],[2,0],[3,0],[4,0]], 2.5, 2);
PIECES.push(P('sq2', rect(2,2), 8, 0));
addRot('rect23', rect(2,3), 6, 1);
PIECES.push(P('sq3', rect(3,3), 2.5, 3));
addRot('corner3', [[0,0],[1,0],[0,1]], 7, 0);            // L 三格
addRot('L4', [[0,0],[0,1],[0,2],[1,2]], 5, 1);
addRot('L5', [[0,0],[0,1],[0,2],[1,2],[2,2]], 3, 2);
addRot('T4', [[0,0],[1,0],[2,0],[1,1]], 5, 1);
addRot('S4', [[1,0],[2,0],[0,1],[1,1]], 4, 1);
addRot('T5', [[0,0],[1,0],[2,0],[1,1],[1,2]], 2, 2);
PIECES.push(P('plus', [[1,0],[0,1],[1,1],[2,1],[1,2]], 2, 2));
addRot('P5', [[0,0],[1,0],[0,1],[1,1],[0,2]], 3, 2);
addRot('U5', [[0,0],[2,0],[0,1],[1,1],[2,1]], 2, 2);

function pieceByName(name) {
  for (var i = 0; i < PIECES.length; i++) if (PIECES[i].name === name) return PIECES[i];
  return PIECES[0];
}
function rotatePieceDef(piece) {
  var cells = rotCells(piece.cells);
  var key = cells.map(function (c) { return c.join(','); }).sort().join(';');
  for (var i = 0; i < PIECES.length; i++) {
    var k2 = PIECES[i].cells.map(function (c) { return c.join(','); }).sort().join(';');
    if (k2 === key) return PIECES[i];
  }
  return P(piece.name, cells, piece.w, piece.big);
}

function cellsKey(cells) {
  var mx = 99, my = 99;
  cells.forEach(function (c) { mx = Math.min(mx, c[0]); my = Math.min(my, c[1]); });
  return cells.map(function (c) { return (c[0] - mx) + ',' + (c[1] - my); }).sort().join(';');
}
// 旋转后形状不变（单点/方块/十字）：旋转道具对它无意义，不应扣币
function isRotationSymmetric(piece) {
  return cellsKey(rotCells(piece.cells)) === cellsKey(piece.cells);
}

// ---------- 棋盘 ----------
function emptyBoard() { return new Array(N * N).fill(0); }
function canPlace(board, piece, x, y) {
  for (var i = 0; i < piece.cells.length; i++) {
    var cx = x + piece.cells[i][0], cy = y + piece.cells[i][1];
    if (cx < 0 || cy < 0 || cx >= N || cy >= N || board[cy * N + cx]) return false;
  }
  return true;
}
function anyPlacement(board, piece) {
  for (var y = 0; y <= N - piece.ph; y++)
    for (var x = 0; x <= N - piece.pw; x++)
      if (canPlace(board, piece, x, y)) return { x: x, y: y };
  return null;
}
function allPlacements(board, piece) {
  var out = [];
  for (var y = 0; y <= N - piece.ph; y++)
    for (var x = 0; x <= N - piece.pw; x++)
      if (canPlace(board, piece, x, y)) out.push({ x: x, y: y });
  return out;
}
// 在 board 副本上放块并消除，返回 {board, rows, cols, clearedCells}
function simulatePlace(board, piece, x, y, color) {
  var b = board.slice();
  piece.cells.forEach(function (c) { b[(y + c[1]) * N + (x + c[0])] = color || 1; });
  var rows = [], cols = [], i, j, full;
  for (i = 0; i < N; i++) { full = true; for (j = 0; j < N; j++) if (!b[i * N + j]) { full = false; break; } if (full) rows.push(i); }
  for (i = 0; i < N; i++) { full = true; for (j = 0; j < N; j++) if (!b[j * N + i]) { full = false; break; } if (full) cols.push(i); }
  var cleared = [];
  rows.forEach(function (r) { for (j = 0; j < N; j++) cleared.push(r * N + j); });
  cols.forEach(function (c) { for (j = 0; j < N; j++) if (cleared.indexOf(j * N + c) < 0) cleared.push(j * N + c); });
  cleared.forEach(function (idx) { b[idx] = 0; });
  return { board: b, rows: rows, cols: cols, lines: rows.length + cols.length, clearedCells: cleared };
}
function occupancy(board) {
  var n = 0; for (var i = 0; i < board.length; i++) if (board[i]) n++;
  return n / (N * N);
}

// ---------- 计分 ----------
var MULTI = [0, 1, 2, 3, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
function clearPoints(lines, fever) {
  if (!lines) return 0;
  var base = lines * 10 + (lines - 1) * (lines - 1) * 10; // 1线10 2线30 3线70 4线130
  return base * MULTI[Math.min(lines, 16)] * (fever ? 2 : 1);
}
function clearCoins(lines) { return lines ? lines * 2 + (lines >= 2 ? (lines - 1) * 3 : 0) : 0; }

// ---------- 发牌 ----------
function difficultyLevel(score) { return Math.min(6, Math.floor(score / 900)); }
function pickPiece(rng, level) {
  var total = 0, weights = PIECES.map(function (p) {
    var w = p.w * Math.pow(1.45, p.big * level / 3);
    if (p.big < 0) w = p.w * Math.pow(0.72, level);
    total += w; return w;
  });
  var r = rng() * total;
  for (var i = 0; i < PIECES.length; i++) { r -= weights[i]; if (r <= 0) return PIECES[i]; }
  return PIECES[PIECES.length - 1];
}
// 一组三块在当前盘面上最多能消几线（贪心搜索近似，供首局保底选牌）
function bestClearPotential(board, tray, target) {
  var best = 0;
  function rec(b, idxs, lines) {
    if (lines > best) best = lines;
    if (!idxs.length || (target && best >= target)) return;
    for (var k = 0; k < idxs.length; k++) {
      var piece = tray[idxs[k]];
      var rest = idxs.filter(function (_, j) { return j !== k; });
      var pls = allPlacements(b, piece);
      // 只试能消线或贴边的位置，控制搜索量
      var tried = 0;
      for (var i = 0; i < pls.length && tried < 14; i++) {
        var sim = simulatePlace(b, piece, pls[i].x, pls[i].y, 1);
        if (sim.lines > 0 || tried < 3) { tried++; rec(sim.board, rest, lines + sim.lines); }
      }
    }
  }
  rec(board, tray.map(function (_, i) { return i; }), 0);
  return best;
}
function dealTray(state) {
  var rng = state.rng, level = difficultyLevel(state.score);
  var tray = null;
  if (state.mode === 'daily') {
    tray = [0, 1, 2].map(function () { return pickPiece(state.dealRng, level); });
  } else if (state.round < 5) {
    // 首局保底：前 5 轮从候选组里挑能打出消除（优先多线）的组合
    var want = state.round === 0 ? 2 : 1;
    var bestTray = null, bestPot = -1;
    for (var t = 0; t < 40; t++) {
      var cand = [0, 1, 2].map(function () { return pickPiece(rng, 0); });
      var pot = bestClearPotential(state.board, cand);
      if (pot > bestPot) { bestPot = pot; bestTray = cand; }
      if (pot >= want + 1) break;
    }
    tray = bestTray;
    state.lastDealPotential = bestPot;
  } else {
    // 后期保底：占用率越高，越从多组候选里挑可多线消除的组合，治后期多线稀疏/无解死局
    // （每日模式不走这里，全球同题优先；候选仍按难度权重抽，不降难度只保组合）
    var occ = occupancy(state.board);
    if (occ >= 0.5) {
      var candN = occ >= 0.65 ? 16 : 6;
      var bestTray2 = null, bestPot2 = -1;
      for (var t2 = 0; t2 < candN; t2++) {
        var cand2 = [0, 1, 2].map(function () { return pickPiece(rng, level); });
        var pot2 = bestClearPotential(state.board, cand2, 2);
        if (pot2 > bestPot2) { bestPot2 = pot2; bestTray2 = cand2; }
        if (bestPot2 >= 2) break; // 保底语义：抽到可多线组合即停，不猎取最优牌面
      }
      tray = bestTray2;
      state.lastDealPotential = bestPot2;
    } else {
      tray = [0, 1, 2].map(function () { return pickPiece(rng, level); });
    }
  }
  // 保底：至少一块可放（每日模式不改牌，全球同题优先；序列本身含小块）
  if (state.mode !== 'daily') {
    var fits = tray.some(function (p) { return anyPlacement(state.board, p); });
    if (!fits) {
      var small = PIECES.filter(function (p) { return anyPlacement(state.board, p); })
        .sort(function (a, b) { return a.size - b.size; });
      if (small.length) tray[2] = small[Math.floor(rng() * Math.min(3, small.length))];
    }
  }
  state.tray = tray.map(function (p) { return { piece: p, color: 1 + Math.floor(rng() * 8) }; });
  state.round++;
  state.roundCleared = false;
}

// 开局预铺：底两行留 3x2 缺口，第一块放进去即双线消除（镜像/旋转变体）
var OPENINGS = [
  { gapX: 5, gapY: 6, rows: [6, 7] },
  { gapX: 0, gapY: 6, rows: [6, 7] },
  { gapX: 5, gapY: 0, rows: [0, 1] },
  { gapX: 0, gapY: 0, rows: [0, 1] }
];
function applyOpening(state) {
  var op = OPENINGS[Math.floor(state.rng() * OPENINGS.length)];
  state.opening = op;
  op.rows.forEach(function (r, ri) {
    for (var x = 0; x < N; x++) {
      if (x >= op.gapX && x < op.gapX + 3) continue;
      state.board[r * N + x] = 1 + ((x + ri * 3) % 8);
    }
  });
  // 首轮固定含 3x2 矩形（缺口形状），另两块小块
  var rect32 = PIECES.filter(function (p) { return p.name === 'rect23' && p.pw === 3; })[0];
  var others = [pieceByName('sq2'), PIECES.filter(function (p) { return p.name === 'corner3'; })[0]];
  state.tray = [rect32, others[0], others[1]].map(function (p) {
    return { piece: p, color: 1 + Math.floor(state.rng() * 8) };
  });
  state.round = 1;
  state.lastDealPotential = 2;
}

// ---------- 游戏状态 ----------
function createGame(opts) {
  opts = opts || {};
  var seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9);
  var state = {
    mode: opts.mode || 'endless',
    seed: seed,
    dateStr: opts.dateStr || null,
    rng: mulberry32(seed),
    dealRng: null,
    board: emptyBoard(),
    tray: [],
    score: 0, coinsEarned: 0, round: 0, moves: 0,
    streak: 0, fever: false, feverCount: 0,
    linesTotal: 0, multiCount: 0, clearCount: 0,
    maxMulti: 0, over: false, revived: 0,
    roundCleared: false, lastDealPotential: 0,
    startedAt: Date.now(), undoSnap: null,
    dailyTarget: opts.dailyTarget || 900
  };
  if (state.mode === 'daily') {
    state.dealRng = mulberry32(hashSeed('neon-daily-' + state.dateStr));
    state.rng = mulberry32(hashSeed('neon-daily-color-' + state.dateStr));
  }
  applyOpening(state);
  return state;
}
function snapshot(state) {
  return JSON.stringify({
    board: state.board, tray: state.tray.map(function (t) { return t ? { n: t.piece.name, cells: t.piece.cells, color: t.color } : null; }),
    score: state.score, coinsEarned: state.coinsEarned, round: state.round, moves: state.moves,
    streak: state.streak, fever: state.fever, linesTotal: state.linesTotal,
    multiCount: state.multiCount, clearCount: state.clearCount, maxMulti: state.maxMulti,
    rngState: rngStateOf(state.rng), dealRngState: rngStateOf(state.dealRng)
  });
}
function restoreSnap(state, snap) {
  var s = JSON.parse(snap);
  state.board = s.board;
  state.tray = s.tray.map(function (t) { return t ? { piece: P(t.n, t.cells, 1, 0), color: t.color } : null; });
  ['score','coinsEarned','round','moves','streak','fever','linesTotal','multiCount','clearCount','maxMulti']
    .forEach(function (k) { state[k] = s[k]; });
  setRngState(state.rng, s.rngState);
  setRngState(state.dealRng, s.dealRngState);
  state.over = false;
}
// 落子。返回事件对象；非法返回 null。
function place(state, trayIdx, x, y) {
  var slot = state.tray[trayIdx];
  if (!slot || state.over || !canPlace(state.board, slot.piece, x, y)) return null;
  state.undoSnap = snapshot(state);
  var sim = simulatePlace(state.board, slot.piece, x, y, slot.color);
  state.board = sim.board;
  state.tray[trayIdx] = null;
  state.moves++;
  var ev = { lines: sim.lines, rows: sim.rows, cols: sim.cols, clearedCells: sim.clearedCells,
             points: slot.piece.size, coins: 0, feverStart: false, fever: state.fever, multi: sim.lines >= 2 };
  if (sim.lines > 0) {
    state.streak++;
    state.clearCount++;
    state.linesTotal += sim.lines;
    state.maxMulti = Math.max(state.maxMulti, sim.lines);
    if (sim.lines >= 2) state.multiCount++;
    state.roundCleared = true;
    if (state.streak >= 3 && !state.fever) { state.fever = true; state.feverCount++; ev.feverStart = true; }
    ev.fever = state.fever;
    ev.points += clearPoints(sim.lines, state.fever);
    ev.coins = clearCoins(sim.lines) * (state.fever ? 2 : 1);
  } else {
    state.streak = 0;
    state.fever = false;
  }
  state.score += ev.points;
  state.coinsEarned += ev.coins;
  ev.streak = state.streak;
  if (state.tray.every(function (t) { return !t; })) dealTray(state);
  ev.over = checkOver(state);
  ev.score = state.score;
  return ev;
}
function checkOver(state) {
  var alive = state.tray.some(function (t) { return t && anyPlacement(state.board, t.piece); });
  state.over = !alive;
  return state.over;
}
// 死时"就差一块"：某块只差 1 格就能放下的位置与挡路格
function nearMiss(state) {
  var best = null;
  state.tray.forEach(function (t, idx) {
    if (!t) return;
    for (var y = 0; y <= N - t.piece.ph; y++) for (var x = 0; x <= N - t.piece.pw; x++) {
      var blocked = [];
      t.piece.cells.forEach(function (c) {
        var cx = x + c[0], cy = y + c[1];
        if (state.board[cy * N + cx]) blocked.push(cy * N + cx);
      });
      if (blocked.length === 1 && !best) best = { trayIdx: idx, x: x, y: y, blockCell: blocked[0] };
    }
  });
  return best;
}
// ---------- 道具（逻辑部分，扣币在 UI/存档层） ----------
function propClearRow(state, row) {
  state.undoSnap = snapshot(state);
  var cleared = [];
  for (var x = 0; x < N; x++) if (state.board[row * N + x]) { cleared.push(row * N + x); state.board[row * N + x] = 0; }
  checkOver(state);
  return cleared;
}
function propReroll(state) {
  state.undoSnap = snapshot(state);
  state.round = Math.max(5, state.round); // 换一批不走首局保底
  var keepRound = state.round;
  dealTray(state);
  state.round = keepRound;
  checkOver(state);
}
function propRotate(state, trayIdx) {
  var t = state.tray[trayIdx];
  if (!t) return false;
  t.piece = rotatePieceDef(t.piece);
  checkOver(state);
  return true;
}
function propUndo(state) {
  if (!state.undoSnap) return false;
  restoreSnap(state, state.undoSnap);
  state.undoSnap = null;
  return true;
}
function revive(state) { // 复活：清最满的 3 行
  var rows = [];
  for (var r = 0; r < N; r++) {
    var n = 0; for (var x = 0; x < N; x++) if (state.board[r * N + x]) n++;
    rows.push({ r: r, n: n });
  }
  rows.sort(function (a, b) { return b.n - a.n; });
  var cleared = [];
  rows.slice(0, 3).forEach(function (o) {
    for (var x = 0; x < N; x++) if (state.board[o.r * N + x]) { cleared.push(o.r * N + x); state.board[o.r * N + x] = 0; }
  });
  state.revived++;
  state.over = false;
  if (!state.tray.some(function (t) { return t && anyPlacement(state.board, t.piece); })) propReroll(state);
  checkOver(state);
  return cleared;
}
function serialize(state) {
  return {
    mode: state.mode, seed: state.seed, dateStr: state.dateStr, board: state.board,
    tray: state.tray.map(function (t) { return t ? { n: t.piece.name, cells: t.piece.cells, color: t.color } : null; }),
    score: state.score, coinsEarned: state.coinsEarned, round: state.round, moves: state.moves,
    streak: state.streak, fever: state.fever, feverCount: state.feverCount,
    linesTotal: state.linesTotal, multiCount: state.multiCount, clearCount: state.clearCount,
    maxMulti: state.maxMulti, revived: state.revived, dailyTarget: state.dailyTarget,
    rngState: rngStateOf(state.rng), dealRngState: rngStateOf(state.dealRng)
  };
}
function deserialize(data) {
  if (!data || !Array.isArray(data.board) || data.board.length !== 64) return null;
  var state = createGame({ mode: data.mode, seed: data.seed, dateStr: data.dateStr, dailyTarget: data.dailyTarget });
  state.board = data.board.slice();
  state.tray = (data.tray || []).map(function (t) { return t ? { piece: P(t.n, t.cells, 1, 0), color: t.color } : null; });
  ['score','coinsEarned','round','moves','streak','fever','feverCount','linesTotal','multiCount','clearCount','maxMulti','revived']
    .forEach(function (k) { if (typeof data[k] === 'number' || typeof data[k] === 'boolean') state[k] = data[k]; });
  // 恢复随机状态：刷新前后发牌序列同题不分叉。旧存档无状态字段时按已发轮次快进近似。
  if (typeof data.rngState === 'number') setRngState(state.rng, data.rngState);
  else { var adv = Math.max(0, (state.round - 1) * 3); for (var ai = 0; ai < adv; ai++) state.rng(); }
  if (typeof data.dealRngState === 'number') setRngState(state.dealRng, data.dealRngState);
  else if (state.dealRng) { var adv2 = Math.max(0, (state.round - 1) * 3); for (var aj = 0; aj < adv2; aj++) state.dealRng(); }
  state.startedAt = Date.now();
  checkOver(state);
  return state;
}

var api = {
  N: N, PIECES: PIECES, hashSeed: hashSeed, mulberry32: mulberry32,
  canPlace: canPlace, anyPlacement: anyPlacement, allPlacements: allPlacements,
  simulatePlace: simulatePlace, occupancy: occupancy, clearPoints: clearPoints, clearCoins: clearCoins,
  createGame: createGame, place: place, checkOver: checkOver, nearMiss: nearMiss,
  propClearRow: propClearRow, propReroll: propReroll, propRotate: propRotate, propUndo: propUndo,
  revive: revive, serialize: serialize, deserialize: deserialize,
  bestClearPotential: bestClearPotential, difficultyLevel: difficultyLevel, rotatePieceDef: rotatePieceDef,
  isRotationSymmetric: isRotationSymmetric, dealTray: dealTray
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.NeonLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
