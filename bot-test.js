// 机器人自测：随机/贪心/认真 三打法各 200 局（Node 跑逻辑层，种子可复现）
// 用法: node bot-test.js [局数]
'use strict';
const L = require('./src/logic.js');
const N = 8;
const GAMES = parseInt(process.argv[2] || '200', 10);

function legalMoves(state) {
  const out = [];
  state.tray.forEach((t, i) => {
    if (!t) return;
    L.allPlacements(state.board, t.piece).forEach(p => out.push({ i, x: p.x, y: p.y }));
  });
  return out;
}
function movePoints(state, m) {
  const t = state.tray[m.i];
  const sim = L.simulatePlace(state.board, t.piece, m.x, m.y, t.color);
  const fever = state.fever || (sim.lines > 0 && state.streak + 1 >= 3);
  return t.piece.size + L.clearPoints(sim.lines, fever);
}

// 盘面质量：空位、近满线、大空矩形、碎空洞
function boardQuality(board) {
  let empty = 0, nearFull = 0, isolated = 0;
  const rowFill = new Array(N).fill(0), colFill = new Array(N).fill(0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (board[y * N + x]) { rowFill[y]++; colFill[x]++; }
    else {
      empty++;
      let nb = 0;
      if (x > 0 && !board[y * N + x - 1]) nb++;
      if (x < N - 1 && !board[y * N + x + 1]) nb++;
      if (y > 0 && !board[(y - 1) * N + x]) nb++;
      if (y < N - 1 && !board[(y + 1) * N + x]) nb++;
      if (nb === 0) isolated++;
    }
  }
  for (let i = 0; i < N; i++) {
    if (rowFill[i] >= 6) nearFull += (rowFill[i] - 5) * 3;
    if (colFill[i] >= 6) nearFull += (colFill[i] - 5) * 3;
  }
  // 最大空正方形（大块落点空间）
  let maxSq = 0;
  const dp = new Array(N * N).fill(0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!board[y * N + x]) {
      dp[y * N + x] = (x && y) ? Math.min(dp[y * N + x - 1], dp[(y - 1) * N + x], dp[(y - 1) * N + x - 1]) + 1 : 1;
      if (dp[y * N + x] > maxSq) maxSq = dp[y * N + x];
    }
  }
  return empty * 1.2 + nearFull + maxSq * maxSq * 2.2 - isolated * 6;
}

// 认真：对本轮剩余块做束搜索（beam），看整轮落完后的盘面+得分，执行第一步
function seriousMove(state) {
  const idxs = state.tray.map((t, i) => t ? i : -1).filter(i => i >= 0);
  let beam = [{ board: state.board, left: idxs, first: null, gain: 0, streak: state.streak, fever: state.fever }];
  while (beam.length && beam[0].left.length) {
    const next = [];
    for (const node of beam) {
      for (const i of node.left) {
        const t = state.tray[i];
        for (const p of L.allPlacements(node.board, t.piece)) {
          const sim = L.simulatePlace(node.board, t.piece, p.x, p.y, t.color);
          let streak = node.streak, fever = node.fever, gain = node.gain + t.piece.size;
          if (sim.lines > 0) {
            streak++;
            if (streak >= 3) fever = true;
            gain += L.clearPoints(sim.lines, fever);
          } else { streak = 0; fever = false; }
          next.push({
            board: sim.board, left: node.left.filter(j => j !== i),
            first: node.first || { i, x: p.x, y: p.y }, gain, streak, fever,
            value: gain + boardQuality(sim.board) + (fever ? 25 : 0) + streak * 6
          });
        }
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.value - a.value);
    // 去重（同首步只留最好几条，保持多样性）
    const perFirst = {};
    beam = [];
    for (const n of next) {
      const k = n.first.i + ',' + n.first.x + ',' + n.first.y;
      perFirst[k] = (perFirst[k] || 0) + 1;
      if (perFirst[k] <= 3) beam.push(n);
      if (beam.length >= 60) break;
    }
  }
  if (!beam.length || !beam[0].first) return null;
  beam.sort((a, b) => (b.gain + boardQuality(b.board)) - (a.gain + boardQuality(a.board)));
  return beam[0].first;
}

function playGame(strategy, seed) {
  const state = L.createGame({ seed, mode: 'endless' });
  const rng = L.mulberry32(seed * 7919 + 13);
  let firstClearMove = -1, firstMultiMove = -1, guard = 0;
  while (!state.over && guard++ < 3000) {
    const moves = legalMoves(state);
    if (!moves.length) break;
    let m;
    if (strategy === 'random') m = moves[Math.floor(rng() * moves.length)];
    else if (strategy === 'greedy') {
      let best = -1; const scored = moves.map(mv => ({ mv, p: movePoints(state, mv) }));
      scored.forEach(s => { if (s.p > best) best = s.p; });
      const top = scored.filter(s => s.p === best);
      m = top[Math.floor(rng() * top.length)].mv;
    } else m = seriousMove(state) || moves[0];
    const ev = L.place(state, m.i, m.x, m.y);
    if (!ev) break;
    if (ev.lines > 0 && firstClearMove < 0) firstClearMove = state.moves;
    if (ev.lines >= 2 && firstMultiMove < 0) firstMultiMove = state.moves;
  }
  return {
    score: state.score, moves: state.moves, multi: state.multiCount,
    fever: state.feverCount, lines: state.linesTotal,
    firstClearMove, firstMultiMove, occ: L.occupancy(state.board)
  };
}

function stats(arr) {
  const s = arr.slice().sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  return { mean: Math.round(mean), median: med, p10: s[Math.floor(s.length * 0.1)], p90: s[Math.floor(s.length * 0.9)] };
}

const results = {};
for (const strat of ['random', 'greedy', 'serious']) {
  const t0 = Date.now();
  const games = [];
  for (let g = 0; g < GAMES; g++) games.push(playGame(strat, 1000 + g));
  const sc = stats(games.map(g => g.score));
  const mv = stats(games.map(g => g.moves));
  const multiGames = games.filter(g => g.multi > 0).length / GAMES;
  const multiPerGame = games.reduce((a, g) => a + g.multi, 0) / GAMES;
  results[strat] = { sc, mv, multiGames, multiPerGame, games };
  console.log(`${strat.padEnd(8)} 分数 mean=${sc.mean} med=${sc.median} p10=${sc.p10} p90=${sc.p90} | 步数 med=${mv.median} mean=${mv.mean} | 中位时长≈${(mv.median * 2.5 / 60).toFixed(1)}min | 有多线局=${(multiGames * 100).toFixed(0)}% 多线/局=${multiPerGame.toFixed(2)} | ${(Date.now() - t0) / 1000}s`);
}
const gap = (results.serious.sc.mean / results.greedy.sc.mean - 1) * 100;
const gapMed = (results.serious.sc.median / results.greedy.sc.median - 1) * 100;
console.log(`认真 vs 贪心: mean +${gap.toFixed(0)}% / median +${gapMed.toFixed(0)}% (目标≥40%)`);
const fc = results.serious.games.map(g => g.firstClearMove).filter(v => v > 0);
const fm = results.serious.games.map(g => g.firstMultiMove).filter(v => v > 0);
console.log(`首局保底(认真): 首次消除步数 med=${stats(fc).median} max=${Math.max(...fc)} | 首次多线步数 med=${stats(fm).median} 覆盖=${(fm.length / GAMES * 100).toFixed(0)}%`);
// 每日挑战达标线参考：贪心分数分布
console.log(`每日达标线参考: 贪心 med=${results.greedy.sc.median} p10=${results.greedy.sc.p10}`);
