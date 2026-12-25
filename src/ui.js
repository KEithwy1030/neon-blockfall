// Neon Blockfall UI 层（渲染/拖拽/音效/存档/埋点/经济）
(function () {
'use strict';
var L = window.NeonLogic;
var DEFAULT_LANG = '__DEFAULT_LANG__'; // build.py 替换：试玩版 zh，CrazyGames 版 en
var $ = function (id) { return document.getElementById(id); };
var params = new URLSearchParams(location.search);
// ---------- 生图资产（make_art.py 切片内嵌，见 ART.md 风格圣经） ----------
var ART = window.__ART || { bg: '', tiles: [], icons: {}, skins: {} };
function iconImg(name, cls) { return '<img class="icimg ' + (cls || '') + '" src="' + (ART.icons[name] || '') + '" alt="">'; }
function tileUrl(color) { return ART.tiles[(color - 1) % 8] || ''; }
document.querySelectorAll('[data-icon]').forEach(function (el) { el.src = ART.icons[el.dataset.icon] || ''; });

// ---------- i18n ----------
var I18N = {
  zh: { logo:'霓虹方块', endless:'无尽', daily:'每日', best:'最高', streak:'连击', score:'分数',
    again:'再来一局', revive:'复活清3行', reviveShare:'分享复活 · 清3行', doubleCoins:'分享得双倍金币',
    skins:'皮肤', sound:'音效', vibrate:'震动', achievements:'成就', dailyTitle:'每日挑战',
    target:'达标线', signStreak:'连签', todayBest:'今日最佳', startDaily:'开始今日挑战',
    nearMiss:'就差一块！', gameOver:'无路可放', newBest:'新纪录！', dailyDone:'每日达标！',
    combo2:'双线连击 ×2!', combo3:'三线连击 ×3!', combo4:'四线爆发 ×5!', fever:'FEVER!',
    clearRow:'清一行', reroll:'换一批', rotate:'旋转', undo:'撤销',
    tapRow:'点一行清除', tapPiece:'点一块旋转', notEnough:'金币不够啦', noUndo:'没有可撤销的',
    emptyRow:'这一行是空的，不扣币', rotateSame:'这块旋转后不变，不扣币',
    shareOk:'奖励到账！', shareCancel:'分享取消，未发奖', shareCap:'今日分享奖励已领完',
    copied:'链接已复制，奖励到账！', rescueHint:'试试救援道具！', dailySub:'全球同一副牌，打到 600 分达标',
    achUnlock:'成就解锁', owned:'使用中', use:'使用', freeReroll:'分享免费换一批', locked:'未解锁',
    dailyReward:'每日达标奖励', signReward:'连签奖励', today:'今日', doneMark:'已达标' },
  en: { logo:'Neon Blockfall', endless:'Endless', daily:'Daily', best:'BEST', streak:'STREAK', score:'Score',
    again:'Play Again', revive:'Revive · clear 3 rows', reviveShare:'Share to Revive · clear 3 rows', doubleCoins:'Share for 2× Coins',
    skins:'Skins', sound:'Sound', vibrate:'Vibration', achievements:'Achievements', dailyTitle:'Daily Challenge',
    target:'Target', signStreak:'Day Streak', todayBest:'Today Best', startDaily:"Start Today's Challenge",
    nearMiss:'So close — one block away!', gameOver:'No moves left', newBest:'New Record!', dailyDone:'Daily Complete!',
    combo2:'DOUBLE ×2!', combo3:'TRIPLE ×3!', combo4:'QUAD ×5!', fever:'FEVER!',
    clearRow:'Clear Row', reroll:'New Set', rotate:'Rotate', undo:'Undo',
    tapRow:'Tap a row to clear', tapPiece:'Tap a block to rotate', notEnough:'Not enough coins', noUndo:'Nothing to undo',
    emptyRow:'That row is empty — no coins charged', rotateSame:'Rotating this block changes nothing — no charge',
    shareOk:'Reward claimed!', shareCancel:'Share cancelled — no reward', shareCap:'Daily share rewards used up',
    copied:'Link copied — reward claimed!', rescueHint:'Try a rescue tool!', dailySub:'Same deal for everyone today — reach 600',
    achUnlock:'Achievement', owned:'Equipped', use:'Equip', freeReroll:'Share for a free New Set', locked:'Locked',
    dailyReward:'Daily reward', signReward:'Streak reward', today:'Today', doneMark:'Done' }
};
var lang = params.get('lang') || null;

// ---------- 皮肤（12 套真切换：色板+背景+粒子形状） ----------
var SKINS = [
  { id:'neon',   zh:'霓虹', en:'Neon',   price:0,    shape:'square', wave:'sine', pitch:1, bg:'linear-gradient(160deg,#0b0b2a,#1b0f3a 55%,#0a2a3a)', colors:['#00e5ff','#ff2ea6','#ffe600','#00ff87','#ff6b00','#7c4dff','#00b0ff','#ff1744'], bgFilter:'none', tileFilter:'none' },
  { id:'candy',  zh:'糖果', en:'Candy',  price:120,  shape:'circle', wave:'triangle', pitch:1.25, bg:'linear-gradient(160deg,#3a0f2e,#5c1440 55%,#2e1a5c)', colors:['#ff8fab','#ffb3c6','#ffd6a5','#fdffb6','#caffbf','#9bf6ff','#a0c4ff','#ffc6ff'], bgFilter:'hue-rotate(38deg) saturate(1.15) brightness(1.18)', tileFilter:'saturate(.55) brightness(1.28)' },
  { id:'wood',   zh:'木纹', en:'Wood',   price:300,  shape:'chip', wave:'triangle', pitch:0.6,   bg:'linear-gradient(160deg,#241407,#3d2410 55%,#1c1206)', colors:['#c68b4e','#a9713a','#e0aa6e','#8a5a2b','#d9a05b','#b57e42','#96602f','#e8bc84'], bgFilter:'sepia(.85) hue-rotate(-18deg) saturate(1.1) brightness(.82)', tileFilter:'sepia(.9) saturate(.75) brightness(.92)' },
  { id:'ocean',  zh:'深海', en:'Ocean',  price:400,  shape:'drop', wave:'sine', pitch:0.8, bg:'linear-gradient(160deg,#02182b,#04304d 55%,#012a33)', colors:['#00c2ff','#0091ea','#00e5c0','#40c4ff','#18ffff','#2979ff','#64ffda','#00bfa5'], bgFilter:'hue-rotate(18deg) saturate(1.1) brightness(.92)', tileFilter:'hue-rotate(12deg) saturate(.95)' },
  { id:'sunset', zh:'落日', en:'Sunset', price:500,  shape:'diamond', wave:'sawtooth', pitch:0.9, bg:'linear-gradient(160deg,#2b0a2e,#57153c 55%,#7a2a12)', colors:['#ff9e00','#ff6d00','#ff3d68','#ffea00','#ff8a65','#f50057','#ffb300','#ff5252'], bgFilter:'hue-rotate(-52deg) saturate(1.25) brightness(1.02)', tileFilter:'hue-rotate(-38deg) saturate(1.1)' },
  { id:'forest', zh:'森林', en:'Forest', price:600,  shape:'chip', wave:'triangle', pitch:0.75,   bg:'linear-gradient(160deg,#071a0d,#12351c 55%,#0a2415)', colors:['#69f0ae','#00c853','#b2ff59','#64dd17','#aeea00','#00e676','#ccff90','#76ff03'], bgFilter:'hue-rotate(72deg) saturate(1.05) brightness(.9)', tileFilter:'hue-rotate(58deg) saturate(.9)' },
  { id:'grape',  zh:'葡萄', en:'Grape',  price:800,  shape:'circle', wave:'sine', pitch:1.12, bg:'linear-gradient(160deg,#1a0533,#32065c 55%,#1e0a45)', colors:['#b388ff','#7c4dff','#ea80fc','#d500f9','#8c9eff','#651fff','#e040fb','#536dfe'], bgFilter:'hue-rotate(42deg) saturate(1.2)', tileFilter:'hue-rotate(30deg) saturate(1.05)' },
  { id:'gold',   zh:'鎏金', en:'Gold',   price:1000, shape:'star', wave:'triangle', pitch:1.5, bg:'linear-gradient(160deg,#1c1402,#3a2a05 55%,#241a02)', colors:['#ffd700','#ffb300','#ffecb3','#ffca28','#ffe082','#f9a825','#fff176','#ff8f00'], bgFilter:'sepia(.75) hue-rotate(2deg) saturate(1.5) brightness(.95)', tileFilter:'sepia(.85) saturate(1.6) brightness(1.05)' },
  { id:'ice',    zh:'冰晶', en:'Ice',    price:1200, shape:'diamond', wave:'sine', pitch:1.8, bg:'linear-gradient(160deg,#0a1e33,#123a5c 55%,#0d2b45)', colors:['#e1f5fe','#b3e5fc','#81d4fa','#4fc3f7','#e0f7fa','#b2ebf2','#80deea','#ffffff'], bgFilter:'hue-rotate(8deg) saturate(.45) brightness(1.35)', tileFilter:'saturate(.3) brightness(1.45)' },
  { id:'lava',   zh:'熔岩', en:'Lava',   price:1500, shape:'chip', wave:'sawtooth', pitch:0.5,   bg:'linear-gradient(160deg,#1a0500,#3d0d00 55%,#260800)', colors:['#ff3d00','#ff6e40','#ff9100','#dd2c00','#ffab40','#e65100','#ff5722','#bf360c'], bgFilter:'hue-rotate(-72deg) saturate(1.5) brightness(.8)', tileFilter:'hue-rotate(-52deg) saturate(1.35) brightness(.9)' },
  { id:'mono',   zh:'极简', en:'Mono',   price:1800, shape:'square', wave:'square', pitch:0.9, bg:'linear-gradient(160deg,#101014,#1e1e26 55%,#141419)', colors:['#f5f5f5','#cfcfcf','#9e9e9e','#ffffff','#bdbdbd','#e0e0e0','#8d8d8d','#fafafa'], bgFilter:'grayscale(.92) brightness(.95)', tileFilter:'grayscale(.95) brightness(1.08)' },
  { id:'rainbow',zh:'彩虹', en:'Rainbow',price:2500, shape:'star', wave:'sine', pitch:1.33, bg:'linear-gradient(160deg,#14082e,#2a0f45 55%,#082a2e)', colors:['#ff1744','#ff9100','#ffea00','#00e676','#00b0ff','#7c4dff','#ff2ea6','#00e5c0'], bgFilter:'hue-rotate(24deg) saturate(1.45) brightness(1.08)', tileFilter:'saturate(1.35) brightness(1.06)' }
];
function skin() { return SKINS.filter(function (s) { return s.id === save.skin; })[0] || SKINS[0]; }

// ---------- 成就（20 个真判定） ----------
var ACH = [
  { id:'firstClear', ic:'target', zh:'第一次消除', en:'First Clear', reward:10, check:function (c) { return c.stats.totalClears >= 1; } },
  { id:'multi2', ic:'flame', zh:'双线连击', en:'Double Line', reward:20, check:function (c) { return c.stats.maxMulti >= 2; } },
  { id:'multi3', ic:'trophy', zh:'三线连击', en:'Triple Line', reward:40, check:function (c) { return c.stats.maxMulti >= 3; } },
  { id:'multi4', ic:'coin', zh:'四线爆发', en:'Quad Burst', reward:100, check:function (c) { return c.stats.maxMulti >= 4; } },
  { id:'fever1', ic:'flame', zh:'首次 FEVER', en:'First Fever', reward:30, check:function (c) { return c.stats.totalFever >= 1; } },
  { id:'score500', ic:'target', zh:'单局 500 分', en:'Score 500', reward:20, check:function (c) { return c.best >= 500; } },
  { id:'score1000', ic:'play', zh:'单局 1000 分', en:'Score 1000', reward:50, check:function (c) { return c.best >= 1000; } },
  { id:'score2500', ic:'trophy', zh:'单局 2500 分', en:'Score 2500', reward:120, check:function (c) { return c.best >= 2500; } },
  { id:'score5000', ic:'gift', zh:'单局 5000 分', en:'Score 5000', reward:300, check:function (c) { return c.best >= 5000; } },
  { id:'daily1', ic:'calendar', zh:'每日挑战达标', en:'Daily Complete', reward:50, check:function (c) { return c.stats.dailyDoneCount >= 1; } },
  { id:'sign3', ic:'flame', zh:'连签 3 天', en:'3-Day Streak', reward:60, check:function (c) { return c.dailyStreak >= 3; } },
  { id:'sign7', ic:'palette', zh:'连签 7 天', en:'7-Day Streak', reward:200, check:function (c) { return c.dailyStreak >= 7; } },
  { id:'revive1', ic:'gift', zh:'复活一次', en:'Revive Once', reward:20, check:function (c) { return c.stats.totalRevives >= 1; } },
  { id:'lines100', ic:'mascot', zh:'累计消除 100 线', en:'100 Lines Total', reward:80, check:function (c) { return c.stats.totalLines >= 100; } },
  { id:'skins3', ic:'palette', zh:'拥有 3 套皮肤', en:'Own 3 Skins', reward:60, check:function (c) { return c.ownedSkins.length >= 3; } },
  { id:'fever3', ic:'flame', zh:'累计 3 次 FEVER', en:'3 Fevers Total', reward:80, check:function (c) { return c.stats.totalFever >= 3; } },
  { id:'streak5', ic:'refresh', zh:'连击 5 连消', en:'5-Clear Streak', reward:90, check:function (c) { return (c.stats.maxStreak || 0) >= 5; } },
  { id:'lines300', ic:'trophy', zh:'累计消除 300 线', en:'300 Lines Total', reward:200, check:function (c) { return c.stats.totalLines >= 300; } },
  { id:'daily3', ic:'calendar', zh:'每日挑战达标 3 次', en:'Daily Complete ×3', reward:120, check:function (c) { return c.stats.dailyDoneCount >= 3; } },
  { id:'skins6', ic:'palette', zh:'拥有 6 套皮肤', en:'Own 6 Skins', reward:150, check:function (c) { return c.ownedSkins.length >= 6; } }
];

// ---------- 存档 ----------
var SAVE_KEY = 'neon-blockfall-save-v1';
function defaultSave() {
  return { coins: 100, best: 0, skin: 'neon', ownedSkins: ['neon'], achievements: [],
    sound: true, vibrate: true, lang: null, dailyStreak: 0, lastDailyDone: null,
    dailyDoneCount: 0, dailyBest: {}, shareDay: null, shareUsed: {},
    stats: { totalClears: 0, totalLines: 0, maxMulti: 0, totalFever: 0, totalRevives: 0, dailyDoneCount: 0, maxStreak: 0 },
    inProgress: null, mode: 'endless' };
}
var save = defaultSave();
try {
  var raw = localStorage.getItem(SAVE_KEY);
  if (raw) { var parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object') save = Object.assign(defaultSave(), parsed); }
} catch (e) { save = defaultSave(); }
save.stats = Object.assign(defaultSave().stats, save.stats || {});
// ?lang 只在首次（无已存偏好）生效并落盘；已有偏好时参数不覆盖，显式切换按钮才改
var langFromParam = false;
if (save.lang === 'zh' || save.lang === 'en') lang = save.lang;
else if (lang === 'zh' || lang === 'en') langFromParam = true;
else lang = DEFAULT_LANG;
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
if (langFromParam) { save.lang = lang; persist(); }
function t(k) { return (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k; }

// ---------- 埋点（照 cozy-cat-cafe telemetry.ts 模式，失败静默） ----------
var TELEMETRY_ENDPOINT = 'https://hrqlyfsvhjvggnwksbbs.supabase.co/rest/v1/site_requests';
var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
  'eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhycWx5ZnN2aGp2Z2dud2tzYmJzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MjAxMTUsImV4cCI6MjExMjQ5NjExNX0.' +
  'AEoTOytPuABEEOxeNewt5uNFExSm9HxKrExr49FlKE4';
var IS_TEST = params.get('test') === '1' || /localhost|127\.0\.0\.1/.test(location.hostname);
var TQ_CAP = 60; // 队列上限：断网久了丢最旧，不无限堆积
var tq = [];
try { tq = JSON.parse(localStorage.getItem('neon-blockfall:tq') || '[]'); } catch (e) { tq = []; }
if (!Array.isArray(tq)) tq = [];
if (tq.length > TQ_CAP) tq = tq.slice(-TQ_CAP);
var telFails = 0, telNextRetryAt = 0, telTimer = 0;
function track(type, data) {
  try {
    var payload = Object.assign({ v: '0.1.0', lang: lang, ts: Date.now() }, data || {});
    if (IS_TEST) payload.test = 1;
    tq.push({ type: type, payload: payload });
    if (tq.length > TQ_CAP) tq = tq.slice(-TQ_CAP);
    localStorage.setItem('neon-blockfall:tq', JSON.stringify(tq));
    flushTelemetry();
  } catch (e) {}
}
var flushing = false;
function flushTelemetry() {
  // 指数退避：失败后 4s→8s→…→封顶 5min，退避期内新事件只入队不发请求，杜绝重试刷屏
  if (flushing || !tq.length || !navigator.onLine) return;
  var wait = telNextRetryAt - Date.now();
  if (wait > 0) {
    if (!telTimer) telTimer = setTimeout(function () { telTimer = 0; flushTelemetry(); }, wait);
    return;
  }
  flushing = true;
  var batch = tq.slice(0, 10);
  var sends = batch.map(function (ev) {
    var ctrl = null, timer = 0;
    try { ctrl = new AbortController(); timer = setTimeout(function () { ctrl.abort(); }, 8000); } catch (e) {}
    return fetch(TELEMETRY_ENDPOINT, {
      method: 'POST', keepalive: true, signal: ctrl ? ctrl.signal : undefined,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY,
                 Authorization: 'Bearer ' + SUPABASE_ANON_KEY, Prefer: 'return=minimal' },
      body: JSON.stringify({ site: 'neon-blockfall', path: '/telemetry/' + ev.type,
        referer: JSON.stringify(ev.payload).slice(0, 500) })
    }).then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error(r.status); return ev; },
            function (err) { clearTimeout(timer); throw err; });
  });
  Promise.allSettled(sends).then(function (results) {
    var failed = 0;
    results.forEach(function (r, i) {
      if (r.status === 'fulfilled') { var ix = tq.indexOf(batch[i]); if (ix >= 0) tq.splice(ix, 1); }
      else failed++;
    });
    try { localStorage.setItem('neon-blockfall:tq', JSON.stringify(tq)); } catch (e) {}
    flushing = false;
    if (failed) {
      telFails++;
      var backoff = Math.min(300000, 4000 * Math.pow(2, telFails - 1));
      telNextRetryAt = Date.now() + backoff + Math.floor(Math.random() * 1000);
      if (!telTimer) telTimer = setTimeout(function () { telTimer = 0; flushTelemetry(); }, backoff + 1000);
    } else {
      telFails = 0; telNextRetryAt = 0;
      if (tq.length) flushTelemetry();
    }
  });
}
window.addEventListener('online', function () { telNextRetryAt = 0; flushTelemetry(); });

// ---------- 音效（WebAudio 合成，首次交互初始化） ----------
var AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, delay, slideTo) {
  if (!save.sound) return;
  var ac = audio(); if (!ac) return;
  var t0 = ac.currentTime + (delay || 0);
  var o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol || 0.16, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
var SFX = {
  place: function () { tone(180, 0.09, 'triangle', 0.22, 0, 90); },
  invalid: function () { tone(140, 0.14, 'square', 0.07); },
  clear: function (lines, streak) {
    var sk = skin(); // 音色随皮肤：波形+音高倍率真差异
    var base = 440 * (sk.pitch || 1) * Math.pow(2, Math.min(streak, 8) / 6);
    for (var i = 0; i < Math.min(lines + 2, 6); i++) tone(base * Math.pow(2, i * 2 / 12), 0.16, sk.wave || 'sine', sk.wave === 'sawtooth' || sk.wave === 'square' ? 0.07 : 0.16, i * 0.055);
  },
  fever: function () { for (var i = 0; i < 8; i++) tone(523 * Math.pow(2, i / 6), 0.2, 'sawtooth', 0.06, i * 0.06); },
  coin: function () { tone(1320, 0.1, 'sine', 0.12); tone(1760, 0.16, 'sine', 0.12, 0.07); },
  over: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.16, i * 0.17); }); },
  win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.26, 'sine', 0.16, i * 0.12); }); },
  pop: function () { tone(700, 0.07, 'sine', 0.1, 0, 980); }
};
function vibrate(ms) { if (save.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }

// ---------- 游戏运行态 ----------
var DAILY_TARGET = 600;
var PROP_COST = { clearRow: 30, reroll: 20, rotate: 10, undo: 15, revive: 50 };
var SHARE_CAPS = { revive: 3, reroll: 5, double: 3 };
var state = null;
var selected = -1;      // 点选兜底选中的 tray 下标
var armedProp = null;   // 'clearRow' | 'rotate'
var gameCoinsSettled = false;
var dailyRewardGiven = false;
var sessionStart = Date.now();

function todayStr(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function newGame(mode) {
  settleCoins(false); // 中途开新局：上一局金币减半结算
  state = L.createGame({ mode: mode, dateStr: todayStr(), dailyTarget: DAILY_TARGET,
    seed: mode === 'daily' ? L.hashSeed('neon-daily-' + todayStr()) : Math.floor(Math.random() * 1e9) });
  selected = -1; armedProp = null; gameCoinsSettled = false; dailyRewardGiven = false;
  save.mode = mode;
  track('game_start', { mode: mode });
  if (mode === 'daily') track('daily_start', { date: todayStr(), streak: save.dailyStreak });
  saveProgress(); renderAll();
}
function settleCoins(doubled) {
  if (!state || gameCoinsSettled || state.coinsEarned <= 0) { if (state) gameCoinsSettled = true; return 0; }
  var gain = doubled ? state.coinsEarned * 2 : Math.floor(state.coinsEarned / 2);
  save.coins += gain;
  gameCoinsSettled = true;
  persist();
  return gain;
}
function saveProgress() {
  if (state && !state.over) save.inProgress = L.serialize(state);
  else save.inProgress = null;
  persist();
}

// ---------- 渲染 ----------
var boardEl = $('board'), cellEls = [];
for (var i = 0; i < 64; i++) { var d = document.createElement('div'); d.className = 'cell'; d.dataset.idx = i; boardEl.appendChild(d); cellEls.push(d); }
var trayEl = $('tray'), slotEls = [];
for (var s = 0; s < 3; s++) {
  var slot = document.createElement('div'); slot.className = 'slot'; slot.dataset.idx = s;
  trayEl.appendChild(slot); slotEls.push(slot);
}
function cellSize() { return boardEl.clientWidth / 8; }
function renderBoard(preview) {
  var sk = skin();
  var bgEl = $('bg');
  bgEl.style.backgroundImage = 'url(' + ART.bg + ')';
  bgEl.style.filter = sk.bgFilter || 'none';
  boardEl.style.backgroundImage = 'linear-gradient(rgba(8,8,28,.66),rgba(8,8,28,.78)),url(' + ART.bg + ')';
  boardEl.style.filter = '';
  document.body.dataset.skin = sk.id;
  for (var i = 0; i < 64; i++) {
    var el = cellEls[i], v = state.board[i];
    el.className = 'cell' + (v ? ' filled' : '');
    el.style.backgroundColor = v ? sk.colors[(v - 1) % 8] : '';
    el.style.backgroundImage = 'url(' + tileUrl(v || 7) + ')';
    el.style.filter = v ? (sk.tileFilter || '') : 'brightness(.16) saturate(.35)';
    el.style.boxShadow = v && sk.id === 'neon' ? '0 0 9px ' + sk.colors[(v - 1) % 8] + ',inset 0 -3px 0 rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.35)' : '';
  }
  boardEl.classList.toggle('fever', !!state.fever);
  if (preview) applyPreview(preview);
}
function applyPreview(pv) {
  // pv: {piece,color,x,y,valid,rows,cols}
  var sk = skin();
  pv.piece.cells.forEach(function (c) {
    var cx = pv.x + c[0], cy = pv.y + c[1];
    if (cx < 0 || cy < 0 || cx >= 8 || cy >= 8) return;
    var el = cellEls[cy * 8 + cx];
    if (pv.valid) { el.classList.add('preview'); el.style.backgroundColor = sk.colors[(pv.color - 1) % 8]; el.style.backgroundImage = 'url(' + tileUrl(pv.color) + ')'; el.style.filter = sk.tileFilter || ''; }
    else el.classList.add('previewBad');
  });
  if (pv.valid) {
    pv.rows.forEach(function (r) { for (var x = 0; x < 8; x++) cellEls[r * 8 + x].classList.add('willClear'); });
    pv.cols.forEach(function (c) { for (var y = 0; y < 8; y++) cellEls[y * 8 + c].classList.add('willClear'); });
  }
}
function miniGrid(piece, color, unit) {
  var sk = skin();
  var g = document.createElement('div');
  g.className = 'mini';
  g.style.gridTemplateColumns = 'repeat(' + piece.pw + ',' + unit + 'px)';
  var filled = {};
  piece.cells.forEach(function (c) { filled[c[0] + ',' + c[1]] = 1; });
  for (var y = 0; y < piece.ph; y++) for (var x = 0; x < piece.pw; x++) {
    var cell = document.createElement('div');
    cell.style.width = unit + 'px'; cell.style.height = unit + 'px';
    if (filled[x + ',' + y]) {
      cell.style.backgroundColor = sk.colors[(color - 1) % 8];
      cell.style.backgroundImage = 'url(' + tileUrl(color) + ')';
      cell.style.backgroundSize = 'cover'; cell.style.filter = sk.tileFilter || '';
      if (sk.id === 'neon') cell.style.boxShadow = '0 0 8px ' + sk.colors[(color - 1) % 8];
    } else { cell.style.background = 'transparent'; cell.style.boxShadow = 'none'; cell.style.filter = ''; }
    g.appendChild(cell);
  }
  return g;
}
function renderTray() {
  var unit = Math.max(15, Math.min(26, cellSize() * 0.52));
  state.tray.forEach(function (slot, i) {
    var el = slotEls[i];
    el.innerHTML = '';
    el.className = 'slot' + (!slot ? ' empty' : '') + (selected === i ? ' selected' : '') +
      (slot && !L.anyPlacement(state.board, slot.piece) ? ' dead' : '');
    if (slot) el.appendChild(miniGrid(slot.piece, slot.color, unit));
  });
}
function renderHUD() {
  $('score').textContent = state.score;
  $('best').textContent = Math.max(save.best, state.score);
  $('coins').textContent = save.coins;
  $('streak').innerHTML = state.fever ? iconImg('flame') + '×2' : (state.streak > 0 ? iconImg('flame') + state.streak : '—');
  $('modeEndless').classList.toggle('on', state.mode === 'endless');
  $('modeDaily').classList.toggle('on', state.mode === 'daily');
  if (state.mode === 'daily') {
    var done = save.lastDailyDone === todayStr();
    $('dailyInfo').innerHTML = iconImg('target', 'sm') + ' ' + state.score + '/' + DAILY_TARGET + (done ? ' ' + t('doneMark') : '') +
      (save.dailyStreak ? ' · ' + iconImg('flame', 'sm') + save.dailyStreak : '');
  } else $('dailyInfo').textContent = '';
  $('btnDaily').innerHTML = iconImg('calendar') + (save.lastDailyDone !== todayStr() ? '<span class="dot"></span>' : '');
  renderProps();
}
var PROPS = [
  { id: 'clearRow', ic: 'broom', key: 'clearRow' },
  { id: 'reroll', ic: 'refresh', key: 'reroll' },
  { id: 'rotate', ic: 'rotate', key: 'rotate' },
  { id: 'undo', ic: 'undo', key: 'undo' }
];
function renderProps() {
  var wrap = $('props');
  wrap.innerHTML = '';
  PROPS.forEach(function (p) {
    var b = document.createElement('button');
    b.className = 'prop' + (armedProp === p.id ? ' armed' : '');
    b.id = 'prop-' + p.id;
    b.innerHTML = '<span class="ic"><img src="' + ART.icons[p.ic] + '" alt=""></span><span class="nm">' + t(p.key) + '</span><span class="cost">' + iconImg('coin') + PROP_COST[p.id] + '</span>';
    b.addEventListener('click', function () { useProp(p.id); });
    wrap.appendChild(b);
  });
  var share = document.createElement('button');
  share.className = 'prop'; share.id = 'prop-share';
  share.innerHTML = '<span class="ic"><img src="' + ART.icons.gift + '" alt=""></span><span class="nm">' + t('reroll') + '</span><span class="cost">' + iconImg('share') + '</span>';
  share.title = t('freeReroll');
  share.addEventListener('click', function () { shareReward('reroll'); });
  wrap.appendChild(share);
}
function renderAll() { renderBoard(); renderTray(); renderHUD(); applyI18n(); }
function applyI18n() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  $('logoTxt').textContent = t('logo');
  $('bestLbl').textContent = t('best');
  $('streakLbl').textContent = t('streak');
  $('btnLang').textContent = lang === 'zh' ? 'EN' : '中文';
  $('btnSound').innerHTML = iconImg(save.sound ? 'speaker' : 'mute');
  document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.dataset.i18n); });
}

// ---------- 粒子 ----------
var fx = $('fx'), fxCtx = fx.getContext('2d'), particles = [], fxRunning = false;
function sizeFx() {
  var r = boardEl.getBoundingClientRect();
  fx.width = r.width * devicePixelRatio; fx.height = r.height * devicePixelRatio;
  fx.style.width = r.width + 'px'; fx.style.height = r.height + 'px';
}
function burst(cellsIdx, intensity) {
  sizeFx();
  var sk = skin(), cs = fx.width / 8;
  cellsIdx.forEach(function (idx) {
    var cx = (idx % 8 + 0.5) * cs, cy = (Math.floor(idx / 8) + 0.5) * cs;
    var color = sk.colors[Math.floor(Math.random() * 8)];
    var n = Math.round((state.fever ? 7 : 4) * intensity);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random() * 2.2) * intensity * devicePixelRatio;
      particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2 * devicePixelRatio,
        life: 1, decay: 0.016 + Math.random() * 0.02, size: (3 + Math.random() * 6) * devicePixelRatio,
        color: color, shape: sk.shape, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3,
        grav: sk.shape === 'drop' ? 0.16 : sk.shape === 'circle' ? 0.035 : sk.shape === 'star' ? 0.05 : 0.09 });
    }
  });
  if (particles.length > 900) particles = particles.slice(-900);
  if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxLoop); }
}
function fxLoop() {
  fxCtx.clearRect(0, 0, fx.width, fx.height);
  particles = particles.filter(function (p) { return p.life > 0; });
  particles.forEach(function (p) {
    p.x += p.vx; p.y += p.vy; p.vy += (p.grav || 0.09) * devicePixelRatio; p.life -= p.decay; p.rot += p.vr;
    fxCtx.globalAlpha = Math.max(0, p.life);
    fxCtx.fillStyle = p.color;
    if (p.shape === 'circle') { fxCtx.beginPath(); fxCtx.arc(p.x, p.y, p.size / 2, 0, 6.29); fxCtx.fill(); }
    else if (p.shape === 'star' || p.shape === 'diamond' || p.shape === 'drop') {
      fxCtx.save(); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.shape === 'drop' ? 0 : p.rot);
      fxCtx.beginPath();
      if (p.shape === 'diamond') {
        fxCtx.moveTo(0, -p.size * 0.8); fxCtx.lineTo(p.size * 0.55, 0); fxCtx.lineTo(0, p.size * 0.8); fxCtx.lineTo(-p.size * 0.55, 0);
      } else if (p.shape === 'drop') {
        fxCtx.moveTo(0, -p.size * 0.9);
        fxCtx.quadraticCurveTo(p.size * 0.6, p.size * 0.1, 0, p.size * 0.55);
        fxCtx.quadraticCurveTo(-p.size * 0.6, p.size * 0.1, 0, -p.size * 0.9);
      } else {
        for (var si = 0; si < 10; si++) {
          var sr = si % 2 ? p.size * 0.38 : p.size * 0.85, sa = si * Math.PI / 5 - Math.PI / 2;
          if (si === 0) fxCtx.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
          else fxCtx.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
        }
      }
      fxCtx.closePath(); fxCtx.fill(); fxCtx.restore();
    }
    else {
      fxCtx.save(); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.shape === 'chip' ? p.rot : 0);
      var w = p.shape === 'chip' ? p.size * 1.7 : p.size, h = p.shape === 'chip' ? p.size * 0.45 : p.size;
      fxCtx.fillRect(-w / 2, -h / 2, w, h); fxCtx.restore();
    }
  });
  fxCtx.globalAlpha = 1;
  if (particles.length) requestAnimationFrame(fxLoop);
  else { fxRunning = false; fxCtx.clearRect(0, 0, fx.width, fx.height); }
}
function confetti() {
  var all = [];
  for (var i = 0; i < 64; i += 2) all.push(i);
  burst(all, 1.6);
  setTimeout(function () { burst(all, 1.3); }, 260);
}
function banner(text, color) {
  var b = $('banner');
  b.querySelector('span').textContent = text;
  b.querySelector('span').style.color = color || '#ffd32a';
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function floatText(text, x, y, color) {
  var el = document.createElement('div');
  el.className = 'floatTxt'; el.textContent = text; el.style.color = color || '#fff';
  el.style.left = x + 'px'; el.style.top = y + 'px';
  $('boardWrap').appendChild(el);
  setTimeout(function () { el.remove(); }, 950);
}
var toastTimer = 0;
function toast(msg) {
  var el = $('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
}
