
// ---------- 落子与反馈 ----------
function afterPlace(ev, trayIdx, x, y) {
  var sk = skin();
  renderBoard();
  // 落子格 pop
  var slotPieceCells = [];
  renderTray(); renderHUD();
  var sc = $('score'); sc.classList.remove('pop'); void sc.offsetWidth; sc.classList.add('pop');
  SFX.place();
  if (ev.lines > 0) {
    var intensity = ev.lines === 1 ? 0.8 : ev.lines === 2 ? 1.5 : 2.2;
    var doFx = function () {
      burst(ev.clearedCells, intensity);
      if (ev.lines >= 2) {
        banner(t(ev.lines === 2 ? 'combo2' : ev.lines === 3 ? 'combo3' : 'combo4'),
          ev.lines >= 4 ? '#ff2ea6' : '#ffd32a');
        boardEl.classList.remove('shake'); void boardEl.offsetWidth; boardEl.classList.add('shake');
        vibrate(ev.lines >= 3 ? 70 : 40);
      }
      if (ev.feverStart) { setTimeout(function () { banner(t('fever'), '#ff9100'); }, ev.lines >= 2 ? 500 : 0); SFX.fever(); confetti(); }
    };
    if (ev.lines >= 2) setTimeout(doFx, 75); else doFx(); // 多线顿帧
    SFX.clear(ev.lines, ev.streak);
    var cs = cellSize();
    floatText('+' + ev.points, (x + 0.5) * cs, y * cs, ev.fever ? '#ff9100' : '#fff');
    if (ev.coins) setTimeout(function () { floatText('+' + ev.coins, (x + 0.5) * cs, y * cs + 26, '#ffd32a'); }, 180);
    track('line_clear', { lines: ev.lines, multi: ev.lines >= 2 ? 1 : 0, streak: ev.streak, fever: ev.fever ? 1 : 0, score: state.score });
    if (ev.feverStart) track('fever', { score: state.score });
    save.stats.totalClears++; save.stats.totalLines += ev.lines;
    save.stats.maxStreak = Math.max(save.stats.maxStreak || 0, ev.streak);
    save.stats.maxMulti = Math.max(save.stats.maxMulti, ev.lines);
    if (ev.feverStart) save.stats.totalFever++;
  }
  if (state.score > save.best) save.best = state.score;
  checkDailyComplete();
  checkAchievements();
  saveProgress(); persist(); renderHUD();
  if (ev.over) onGameOver();
  else rescueCheck();
}
function rescueCheck() {
  var legal = 0;
  state.tray.forEach(function (s) { if (s) legal += L.allPlacements(state.board, s.piece).length; });
  var danger = legal > 0 && legal <= 2;
  document.querySelectorAll('.prop').forEach(function (b) { b.classList.toggle('hint', danger); });
  if (danger) toast(t('rescueHint'));
}
function doPlace(trayIdx, x, y) {
  var ev = L.place(state, trayIdx, x, y);
  if (!ev) { SFX.invalid(); vibrate(30); return false; }
  selected = -1; armedProp = null;
  afterPlace(ev, trayIdx, x, y);
  return true;
}
function onGameOver() {
  SFX.over(); vibrate(120);
  renderBoard(); renderTray();
  var nm = L.nearMiss(state);
  if (nm) {
    cellEls[nm.blockCell].classList.add('nearMiss');
    var slot = state.tray[nm.trayIdx];
    if (slot) slot.piece.cells.forEach(function (c) {
      var idx = (nm.y + c[1]) * 8 + (nm.x + c[0]);
      if (idx !== nm.blockCell) cellEls[idx].classList.add('preview');
    });
  }
  var isBest = state.score >= save.best && state.score > 0;
  var dur = Math.round((Date.now() - state.startedAt) / 1000);
  track('game_end', { mode: state.mode, score: state.score, dur_s: dur, moves: state.moves,
    lines: state.linesTotal, multi: state.multiCount, fever: state.feverCount,
    occ: Math.round(L.occupancy(state.board) * 100), cause: 'no_moves', revived: state.revived });
  if (state.mode === 'daily') {
    var td = todayStr();
    if (state.score > (save.dailyBest[td] || 0)) save.dailyBest[td] = state.score;
  }
  save.inProgress = null; persist();
  var show = function () {
    $('overImg').src = ART.icons[isBest ? 'trophy' : 'mascot'];
    $('overTitle').textContent = isBest ? t('newBest') : (nm ? t('nearMiss') : t('gameOver'));
    $('overSub').textContent = state.mode === 'daily'
      ? state.score + ' / ' + DAILY_TARGET + (save.lastDailyDone === todayStr() ? ' ' + t('doneMark') : '')
      : state.linesTotal + ' · ×' + state.multiCount + ' · ×' + state.feverCount;
    $('ovScore').textContent = state.score;
    $('ovBest').textContent = save.best;
    $('ovCoins').textContent = '+' + Math.floor(state.coinsEarned / 2) + (state.coinsEarned ? ' (' + state.coinsEarned + '÷2)' : '');
    $('btnReviveShare').style.display = shareLeft('revive') > 0 ? '' : 'none';
    $('btnDouble').style.display = state.coinsEarned > 0 && shareLeft('double') > 0 ? '' : 'none';
    $('modalOver').classList.add('open');
  };
  if (isBest) { confetti(); SFX.win(); setTimeout(show, 1300); } // 庆祝先播后出面板
  else setTimeout(show, 900);
}
function checkDailyComplete() {
  if (state.mode !== 'daily' || dailyRewardGiven || state.score < DAILY_TARGET) return;
  dailyRewardGiven = true;
  var td = todayStr();
  if (save.lastDailyDone !== td) {
    var yesterday = todayStr(new Date(Date.now() - 86400000));
    save.dailyStreak = save.lastDailyDone === yesterday ? save.dailyStreak + 1 : 1;
    save.lastDailyDone = td;
    save.stats.dailyDoneCount++;
    var reward = 50 + Math.min(save.dailyStreak, 7) * 10;
    save.coins += reward;
    banner(t('dailyDone'), '#2ed573');
    toast(t('dailyReward') + ' +' + reward + ' · ' + save.dailyStreak);
    SFX.win(); confetti();
    track('daily_complete', { date: td, score: state.score, streak: save.dailyStreak });
  }
  if (state.score > (save.dailyBest[td] || 0)) save.dailyBest[td] = state.score;
  persist();
}
function checkAchievements() {
  ACH.forEach(function (a) {
    if (save.achievements.indexOf(a.id) >= 0) return;
    var ctx = { stats: save.stats, best: save.best, dailyStreak: save.dailyStreak, ownedSkins: save.ownedSkins };
    if (a.check(ctx)) {
      save.achievements.push(a.id);
      save.coins += a.reward;
      toast(t('achUnlock') + '：' + a[lang] + ' +' + a.reward);
      SFX.coin();
      persist();
    }
  });
}

// ---------- 道具与分享 ----------
function spend(n) {
  if (save.coins < n) { toast(t('notEnough')); SFX.invalid(); return false; }
  save.coins -= n; persist(); renderHUD();
  return true;
}
function useProp(id) {
  audio();
  if (state.over) return;
  if (id === 'clearRow' || id === 'rotate') {
    armedProp = armedProp === id ? null : id;
    if (armedProp) toast(t(id === 'clearRow' ? 'tapRow' : 'tapPiece'));
    renderProps();
    return;
  }
  if (id === 'reroll') {
    if (!spend(PROP_COST.reroll)) return;
    L.propReroll(state); selected = -1;
    SFX.pop(); saveProgress(); renderAll();
    if (state.over) onGameOver();
    return;
  }
  if (id === 'undo') {
    if (!state.undoSnap) { toast(t('noUndo')); return; }
    if (!spend(PROP_COST.undo)) return;
    L.propUndo(state); selected = -1;
    SFX.pop(); saveProgress(); renderAll();
  }
}
function shareLeft(kind) {
  var td = todayStr();
  if (save.shareDay !== td) { save.shareDay = td; save.shareUsed = {}; persist(); }
  return SHARE_CAPS[kind] - (save.shareUsed[kind] || 0);
}
function shareReward(kind) {
  audio();
  if (shareLeft(kind) <= 0) { toast(t('shareCap')); return; }
  if (kind === 'revive') track('revive_click', { via: 'share', score: state.score });
  var text = lang === 'zh'
    ? '我在《霓虹方块》打了 ' + state.score + ' 分，来挑战我！'
    : 'I scored ' + state.score + ' in Neon Blockfall — beat that!';
  var url = location.origin + location.pathname;
  var grant = function (viaCopy) {
    save.shareUsed[kind] = (save.shareUsed[kind] || 0) + 1;
    persist();
    toast(viaCopy ? t('copied') : t('shareOk'));
    SFX.coin();
    if (kind === 'revive') doRevive();
    else if (kind === 'reroll') {
      L.propReroll(state); selected = -1; saveProgress(); renderAll();
      if (state.over) onGameOver();
    } else if (kind === 'double') {
      var gain = settleCoins(true);
      $('ovCoins').textContent = '+' + gain;
      $('btnDouble').style.display = 'none';
      renderHUD();
    }
  };
  if (navigator.share) {
    navigator.share({ title: 'Neon Blockfall', text: text, url: url })
      .then(function () { grant(false); })
      .catch(function () { toast(t('shareCancel')); }); // 取消不发奖
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text + ' ' + url)
      .then(function () { grant(true); })
      .catch(function () { toast(t('shareCancel')); });
  } else toast(t('shareCancel'));
}
function doRevive() {
  var cleared = L.revive(state);
  save.stats.totalRevives++;
  gameCoinsSettled = false;
  $('modalOver').classList.remove('open');
  burst(cleared, 1.6); SFX.win(); vibrate(60);
  checkAchievements();
  saveProgress(); renderAll();
}

// ---------- 拖拽 + 点选 ----------
var drag = null;
function boardPosFromClient(cx, cy) {
  var r = boardEl.getBoundingClientRect();
  return { fx: (cx - r.left) / (r.width / 8), fy: (cy - r.top) / (r.height / 8), rect: r };
}
function dragAnchor(piece, cx, cy) {
  // 块中心对准手指上方 1.2 格（不被手指挡住）
  var p = boardPosFromClient(cx, cy);
  return { x: Math.round(p.fx - piece.pw / 2), y: Math.round(p.fy - piece.ph / 2 - 1.1) };
}
function previewFor(trayIdx, x, y) {
  var slot = state.tray[trayIdx];
  if (!slot) return null;
  var valid = L.canPlace(state.board, slot.piece, x, y);
  var rows = [], cols = [];
  if (valid) {
    var sim = L.simulatePlace(state.board, slot.piece, x, y, slot.color);
    rows = sim.rows; cols = sim.cols;
  }
  return { piece: slot.piece, color: slot.color, x: x, y: y, valid: valid, rows: rows, cols: cols };
}
slotEls.forEach(function (el, idx) {
  el.addEventListener('pointerdown', function (e) {
    audio();
    if (state.over) return;
    if (armedProp === 'rotate') {
      if (!state.tray[idx]) return;
      if (L.isRotationSymmetric(state.tray[idx].piece)) { toast(t('rotateSame')); SFX.pop(); return; }
      if (!spend(PROP_COST.rotate)) { armedProp = null; renderProps(); return; }
      L.propRotate(state, idx);
      armedProp = null; SFX.pop(); saveProgress(); renderAll();
      return;
    }
    if (!state.tray[idx]) return;
    e.preventDefault();
    var slot = state.tray[idx];
    drag = { idx: idx, startX: e.clientX, startY: e.clientY, moved: false, anchor: null };
    var ghost = $('ghost');
    ghost.innerHTML = '';
    ghost.appendChild(miniGrid(slot.piece, slot.color, cellSize() - 3));
    ghost.style.display = 'block';
    moveGhost(e.clientX, e.clientY, slot.piece);
    el.setPointerCapture && e.pointerId != null && el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', function (e) {
    if (!drag || drag.idx !== idx) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8) drag.moved = true;
    var slot = state.tray[idx];
    if (!slot) return;
    moveGhost(e.clientX, e.clientY, slot.piece);
    drag.anchor = dragAnchor(slot.piece, e.clientX, e.clientY);
    renderBoard(previewFor(idx, drag.anchor.x, drag.anchor.y));
  });
  function endDrag(e) {
    if (!drag || drag.idx !== idx) return;
    var d = drag; drag = null;
    $('ghost').style.display = 'none';
    if (!d.moved) { // 点选兜底：选中/取消
      selected = selected === idx ? -1 : idx;
      SFX.pop(); renderTray(); renderBoard();
      return;
    }
    if (d.anchor && doPlace(idx, d.anchor.x, d.anchor.y)) return;
    SFX.invalid(); vibrate(25);
    renderBoard(); renderTray();
  }
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
});
function moveGhost(cx, cy, piece) {
  var ghost = $('ghost'), cs = cellSize();
  ghost.style.left = (cx - piece.pw * cs / 2) + 'px';
  ghost.style.top = (cy - piece.ph * cs / 2 - cs * 1.1) + 'px';
}
boardEl.addEventListener('pointerdown', function (e) {
  audio();
  if (state.over) return;
  var p = boardPosFromClient(e.clientX, e.clientY);
  var bx = Math.floor(p.fx), by = Math.floor(p.fy);
  if (bx < 0 || by < 0 || bx >= 8 || by >= 8) return;
  if (armedProp === 'clearRow') {
    var rowHas = false;
    for (var rx = 0; rx < 8; rx++) if (state.board[by * 8 + rx]) rowHas = true;
    if (!rowHas) { toast(t('emptyRow')); SFX.pop(); return; }
    if (!spend(PROP_COST.clearRow)) { armedProp = null; renderProps(); return; }
    var cleared = L.propClearRow(state, by);
    armedProp = null;
    burst(cleared, 1.2); SFX.clear(1, 0); vibrate(40);
    saveProgress(); renderAll();
    return;
  }
  if (selected >= 0 && state.tray[selected]) {
    var piece = state.tray[selected].piece;
    var x = bx - Math.floor(piece.pw / 2), y = by - Math.floor(piece.ph / 2);
    // 尝试附近锚点，点哪放哪附近能放的位置
    var tries = [[x, y], [bx, by], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [bx - piece.pw + 1, by - piece.ph + 1]];
    for (var i = 0; i < tries.length; i++) {
      if (L.canPlace(state.board, piece, tries[i][0], tries[i][1])) { doPlace(selected, tries[i][0], tries[i][1]); return; }
    }
    SFX.invalid(); vibrate(25);
  }
});

// ---------- 弹窗与按钮 ----------
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }
document.querySelectorAll('[data-close]').forEach(function (b) {
  b.addEventListener('click', function () { closeModal(b.dataset.close); });
});
document.querySelectorAll('.modal').forEach(function (m) {
  m.addEventListener('pointerdown', function (e) { if (e.target === m && m.id !== 'modalOver') m.classList.remove('open'); });
});
function renderSkins() {
  $('skinCoins').textContent = save.coins;
  var grid = $('skinGrid'); grid.innerHTML = '';
  SKINS.forEach(function (sk) {
    var owned = save.ownedSkins.indexOf(sk.id) >= 0;
    var card = document.createElement('div');
    card.className = 'skincard' + (save.skin === sk.id ? ' on' : '') + (owned ? '' : ' locked');
    card.dataset.skin = sk.id;
    card.innerHTML = '<img class="thumb" src="' + (ART.skins[sk.id] || '') + '" alt=""><div class="nm">' + sk[lang] + '</div>' +
      '<div class="pr">' + (save.skin === sk.id ? t('owned') : owned ? t('use') : iconImg('coin') + ' ' + sk.price) + '</div>';
    card.addEventListener('click', function () {
      if (!owned) {
        if (!spend(sk.price)) return;
        save.ownedSkins.push(sk.id);
        checkAchievements();
      }
      save.skin = sk.id; persist();
      SFX.pop(); renderSkins(); renderAll();
    });
    grid.appendChild(card);
  });
  $('swSound').classList.toggle('on', save.sound);
  $('swVibrate').classList.toggle('on', save.vibrate);
}
function renderAch() {
  $('achSub').textContent = save.achievements.length + ' / ' + ACH.length + ' · ' +
    save.ownedSkins.length + '/' + SKINS.length;
  var list = $('achList'); list.innerHTML = '';
  ACH.forEach(function (a) {
    var done = save.achievements.indexOf(a.id) >= 0;
    var row = document.createElement('div');
    row.className = 'achrow' + (done ? ' done' : '');
    row.innerHTML = '<div class="ic"><img src="' + ART.icons[done ? a.ic : 'target'] + '" alt=""' + (done ? '' : ' style="filter:grayscale(1);opacity:.45"') + '></div><div class="tx"><b>' + a[lang] +
      '</b><span>' + (done ? t('owned') : t('locked')) + '</span></div><div class="rw">' + iconImg('coin') + '+' + a.reward + '</div>';
    list.appendChild(row);
  });
}
function renderDaily() {
  var td = todayStr();
  $('dailySub').textContent = t('dailySub') + ' · ' + td;
  $('dTarget').textContent = DAILY_TARGET;
  $('dStreak').innerHTML = iconImg('flame', 'md') + ' ' + save.dailyStreak;
  $('dBest').textContent = save.dailyBest[td] || 0;
}
$('btnSkin').addEventListener('click', function () { audio(); renderSkins(); openModal('modalSkin'); });
$('btnAch').addEventListener('click', function () { audio(); renderAch(); openModal('modalAch'); });
$('btnDaily').addEventListener('click', function () { audio(); renderDaily(); openModal('modalDaily'); });
$('btnStartDaily').addEventListener('click', function () { closeModal('modalDaily'); newGame('daily'); });
$('modeEndless').addEventListener('click', function () { if (state.mode !== 'endless' || state.over) { closeModal('modalOver'); newGame('endless'); } });
$('modeDaily').addEventListener('click', function () { if (state.mode !== 'daily' || state.over) { renderDaily(); openModal('modalDaily'); } });
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var open = document.querySelectorAll('.modal.open');
  if (open.length) { open[open.length - 1].classList.remove('open'); return; }
  if (armedProp || selected >= 0) { armedProp = null; selected = -1; renderProps(); renderTray(); renderBoard(); }
});
$('btnSound').addEventListener('click', function () {
  save.sound = !save.sound; persist(); applyI18n(); if (save.sound) SFX.pop();
});
$('swSound').addEventListener('click', function () { save.sound = !save.sound; persist(); renderSkins(); applyI18n(); });
$('swVibrate').addEventListener('click', function () { save.vibrate = !save.vibrate; persist(); renderSkins(); vibrate(40); });
$('btnLang').addEventListener('click', function () {
  lang = lang === 'zh' ? 'en' : 'zh';
  save.lang = lang; persist();
  renderAll(); renderSkins(); renderAch(); renderDaily();
});
$('btnAgain').addEventListener('click', function () {
  settleCoins(false);
  closeModal('modalOver');
  newGame(state.mode);
});
$('btnReviveShare').addEventListener('click', function () { shareReward('revive'); });
$('btnDouble').addEventListener('click', function () { shareReward('double'); });
$('btnReviveCoin').addEventListener('click', function () {
  track('revive_click', { via: 'coin', score: state.score });
  if (!spend(PROP_COST.revive)) return;
  doRevive();
});
window.addEventListener('resize', function () { renderTray(); sizeFx(); });
document.addEventListener('visibilitychange', function () { if (document.hidden) { saveProgress(); flushTelemetry(); } });

// ---------- 启动：恢复进行中局面或新开 ----------
(function init() {
  var restored = null;
  if (save.inProgress) {
    try { restored = L.deserialize(save.inProgress); } catch (e) { restored = null; }
    if (restored && restored.over) restored = null;
    if (restored && restored.mode === 'daily' && restored.dateStr !== todayStr()) restored = null;
  }
  if (restored) {
    state = restored;
    gameCoinsSettled = false;
    dailyRewardGiven = state.mode === 'daily' && state.score >= DAILY_TARGET;
    renderAll();
  } else {
    state = L.createGame({ mode: 'endless', dailyTarget: DAILY_TARGET });
    track('game_start', { mode: 'endless' });
    saveProgress(); renderAll();
  }
  track('session_start', { mode: state.mode, restored: restored ? 1 : 0 });
  sizeFx();
})();

// 验收读状态
window.__gameState = function () {
  return {
    mode: state.mode, score: state.score, best: save.best, coins: save.coins,
    coinsEarned: state.coinsEarned, round: state.round, moves: state.moves,
    streak: state.streak, fever: state.fever, over: state.over,
    linesTotal: state.linesTotal, multiCount: state.multiCount, feverCount: state.feverCount,
    occupancy: Math.round(L.occupancy(state.board) * 100) / 100,
    board: state.board.slice(),
    tray: state.tray.map(function (s) { return s ? { name: s.piece.name, cells: s.piece.cells, color: s.color } : null; }),
    skin: save.skin, ownedSkins: save.ownedSkins.slice(), achievements: save.achievements.slice(),
    dailyStreak: save.dailyStreak, lastDailyDone: save.lastDailyDone, lang: lang,
    achTotal: ACH.length, skinFx: skin().shape, skinWave: skin().wave,
    telemetry: { queue: tq.length, fails: telFails, retryInMs: Math.max(0, telNextRetryAt - Date.now()) },
    serialized: L.serialize(state),
    unlockTotal: SKINS.length + ACH.length + PROPS.length,
    art: { bg: !!ART.bg, tiles: ART.tiles.length, icons: Object.keys(ART.icons).length, skins: Object.keys(ART.skins).length }
  };
};
window.__neon = { logic: L, getState: function () { return state; }, newGame: newGame };
})();
