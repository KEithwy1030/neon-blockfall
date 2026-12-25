#!/usr/bin/env node
// 修复轮验收：390x844 中英无横溢/按钮>=44/Esc/道具不误扣/lang不覆盖/每日刷新同题/埋点断网有界/全按钮真点
// 用法: NODE_PATH=<playwright node_modules> node qa_fix_round.js
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = __dirname;
const URL = 'file://' + path.join(ROOT, 'index.html');
const CG = 'file://' + path.join(ROOT, 'crazygames-single/index.html');
const errors = [];
let checks = 0;
function ok(cond, msg) { checks++; if (!cond) throw new Error('FAIL: ' + msg); console.log('ok -', msg); }
function watch(page, tag) {
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(tag + ': ' + m.text()); });
  page.on('pageerror', e => errors.push(tag + ': ' + e.message));
}
async function overflowInfo(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('header *, #modebar *, #props *')];
    const bad = els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5); })
      .map(e => e.id || e.className);
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, bad };
  });
}
async function smallButtons(page) {
  return page.evaluate(() => [...document.querySelectorAll('button')]
    .filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && b.offsetParent !== null; })
    .filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
    .map(b => (b.id || b.className) + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height)));
}
// 贪心计划一步并用点选真点放置
async function tapPlaceBest(page) {
  const plan = await page.evaluate(() => {
    const L = window.__neon.logic, s = window.__neon.getState();
    let best = null;
    s.tray.forEach((t, i) => { if (!t) return;
      L.allPlacements(s.board, t.piece).forEach(p => {
        const sim = L.simulatePlace(s.board, t.piece, p.x, p.y, t.color);
        const sc = sim.lines * 100 + t.piece.size;
        if (!best || sc > best.sc) best = { i, x: p.x, y: p.y, pw: t.piece.pw, ph: t.piece.ph, sc };
      }); });
    return best;
  });
  if (!plan) return false;
  await page.locator('.slot').nth(plan.i).click();
  await page.waitForTimeout(120);
  const box = await page.locator('#board').boundingBox();
  const cs = box.width / 8;
  await page.mouse.click(box.x + (plan.x + Math.floor(plan.pw / 2) + 0.5) * cs,
                         box.y + (plan.y + Math.floor(plan.ph / 2) + 0.5) * cs);
  await page.waitForTimeout(250);
  return true;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const mk = async (preset) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage(); watch(page, 'main');
    if (preset) await page.addInitScript(p => {
      if (!localStorage.getItem('neon-blockfall-save-v1'))
        localStorage.setItem('neon-blockfall-save-v1', JSON.stringify(p));
    }, preset);
    return { ctx, page };
  };
  const baseSave = { coins: 1000, best: 0, skin: 'neon', ownedSkins: ['neon'], achievements: [],
    sound: true, vibrate: true, lang: 'en', dailyStreak: 0, lastDailyDone: null, dailyDoneCount: 0,
    dailyBest: {}, shareDay: null, shareUsed: {},
    stats: { totalClears: 0, totalLines: 0, maxMulti: 0, totalFever: 0, totalRevives: 0, dailyDoneCount: 0, maxStreak: 0 },
    inProgress: null, mode: 'endless' };

  // ===== 英文 390：无横溢、按钮>=44、Esc、道具不误扣 =====
  {
    const { ctx, page } = await mk(baseSave);
    await page.goto(URL + '?test=1'); await page.waitForTimeout(600);
    let st = await page.evaluate(() => window.__gameState());
    ok(st.lang === 'en' && st.achTotal === 20 && st.unlockTotal === 36, `en init ach=${st.achTotal} unlock=${st.unlockTotal}`);
    let ov = await overflowInfo(page);
    ok(ov.sw <= ov.iw && ov.bad.length === 0, `en 390 no overflow sw=${ov.sw} bad=${ov.bad}`);
    let small = await smallButtons(page);
    ok(small.length === 0, 'en buttons>=44 ' + JSON.stringify(small));
    await page.screenshot({ path: path.join(ROOT, 'shots/fix-01-en-390.png') });

    // Esc 关弹窗（皮肤/成就/每日）+ 开关真点
    await page.click('#btnSkin'); await page.waitForTimeout(300);
    small = await smallButtons(page);
    ok(small.length === 0, 'skin modal buttons>=44 ' + JSON.stringify(small));
    const candyTxt = await page.locator(".skincard[data-skin='candy']").innerText();
    ok(candyTxt.includes('120'), 'candy price 120: ' + candyTxt.replace(/\n/g, ' '));
    await page.click('#swSound'); await page.click('#swSound');
    await page.click('#swVibrate'); await page.click('#swVibrate');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => !document.querySelector('#modalSkin.open')), 'Esc closes skin modal');
    await page.click('#btnAch'); await page.waitForTimeout(300);
    const achRows = await page.locator('.achrow').count();
    ok(achRows === 20, 'achievements rendered 20, got ' + achRows);
    await page.screenshot({ path: path.join(ROOT, 'shots/fix-02-ach20.png') });
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => !document.querySelector('#modalAch.open')), 'Esc closes ach modal');
    await page.click('#btnDaily'); await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => !document.querySelector('#modalDaily.open')), 'Esc closes daily modal');
    await page.click('#btnSound'); await page.click('#btnSound');

    // 清空行不扣币（找空行真点），清有块行扣30
    st = await page.evaluate(() => window.__gameState());
    const rows = await page.evaluate(() => {
      const b = window.__gameState().board, out = { empty: -1, filled: -1 };
      for (let r = 0; r < 8; r++) { const n = b.slice(r * 8, r * 8 + 8).filter(v => v).length;
        if (n === 0 && out.empty < 0) out.empty = r; if (n > 0 && out.filled < 0) out.filled = r; }
      return out;
    });
    const box = await page.locator('#board').boundingBox(); const cs = box.width / 8;
    await page.click('#prop-clearRow'); await page.waitForTimeout(150);
    await page.mouse.click(box.x + 4 * cs, box.y + (rows.empty + 0.5) * cs); await page.waitForTimeout(250);
    let st2 = await page.evaluate(() => window.__gameState());
    ok(st2.coins === st.coins, `clear empty row no charge ${st.coins}->${st2.coins}`);
    await page.mouse.click(box.x + 4 * cs, box.y + (rows.filled + 0.5) * cs); await page.waitForTimeout(250);
    st2 = await page.evaluate(() => window.__gameState());
    ok(st2.coins === st.coins - 30, `clear filled row -30 ${st.coins}->${st2.coins}`);

    // 旋转对称块（开局 sq2 在 idx1）不扣币；旋转 rect23 扣10
    await page.evaluate(() => window.__neon.newGame('endless')); await page.waitForTimeout(300);
    st = await page.evaluate(() => window.__gameState());
    ok(st.tray[1].name === 'sq2', 'opening tray[1]=sq2');
    await page.click('#prop-rotate'); await page.waitForTimeout(150);
    await page.locator('.slot').nth(1).click(); await page.waitForTimeout(250);
    st2 = await page.evaluate(() => window.__gameState());
    ok(st2.coins === st.coins, `rotate symmetric no charge ${st.coins}->${st2.coins}`);
    await page.locator('.slot').nth(0).click(); await page.waitForTimeout(250);
    st2 = await page.evaluate(() => window.__gameState());
    ok(st2.coins === st.coins - 10, `rotate rect23 -10 ${st.coins}->${st2.coins}`);

    // 其余道具/按钮真点：换一批、撤销、分享换一批、模式切换
    await tapPlaceBest(page);
    st = await page.evaluate(() => window.__gameState());
    await page.click('#prop-undo'); await page.waitForTimeout(250);
    st2 = await page.evaluate(() => window.__gameState());
    ok(st2.coins === st.coins - 15 && st2.moves === st.moves - 1, `undo -15 moves ${st.moves}->${st2.moves}`);
    await page.click('#prop-reroll'); await page.waitForTimeout(250);
    await page.click('#prop-share'); await page.waitForTimeout(600);
    await page.click('#modeDaily'); await page.waitForTimeout(300);
    await page.click('#btnStartDaily'); await page.waitForTimeout(400);
    st = await page.evaluate(() => window.__gameState());
    ok(st.mode === 'daily', 'daily started via buttons');
    ov = await overflowInfo(page);
    ok(ov.sw <= ov.iw && ov.bad.length === 0, `en daily 390 no overflow sw=${ov.sw} bad=${ov.bad}`);
    await page.screenshot({ path: path.join(ROOT, 'shots/fix-03-en-daily.png') });

    // 每日刷新同题对账：打几步 -> 记录 -> 刷新 -> 全等；再预测下一副牌并真打出来比对
    for (let i = 0; i < 5; i++) await tapPlaceBest(page);
    const before = await page.evaluate(() => window.__gameState());
    const predicted = await page.evaluate(() => {
      const L = window.__neon.logic;
      const clone = L.deserialize(JSON.parse(JSON.stringify(window.__gameState().serialized)));
      const startRound = clone.round; let guard = 0;
      while (clone.round === startRound && !clone.over && guard++ < 6) {
        let best = null;
        clone.tray.forEach((t, i) => { if (!t) return;
          L.allPlacements(clone.board, t.piece).forEach(p => {
            const sim = L.simulatePlace(clone.board, t.piece, p.x, p.y, t.color);
            const sc = sim.lines * 100 + t.piece.size;
            if (!best || sc > best.sc) best = { i, x: p.x, y: p.y, sc }; }); });
        if (!best) break;
        L.place(clone, best.i, best.x, best.y);
      }
      return { round: clone.round, tray: clone.tray.map(t => t ? t.piece.name + ':' + t.color : null) };
    });
    await page.reload(); await page.waitForTimeout(600);
    const after = await page.evaluate(() => window.__gameState());
    ok(after.mode === 'daily' && after.score === before.score && after.round === before.round &&
       JSON.stringify(after.board) === JSON.stringify(before.board) &&
       JSON.stringify(after.tray) === JSON.stringify(before.tray) &&
       after.serialized.rngState === before.serialized.rngState &&
       after.serialized.dealRngState === before.serialized.dealRngState,
       `daily reload identical score=${after.score} round=${after.round} rng=${after.serialized.dealRngState}`);
    let guard = 0;
    while ((await page.evaluate(() => window.__gameState())).round === before.round && guard++ < 6) {
      if (!await tapPlaceBest(page)) break;
    }
    const dealt = await page.evaluate(() => window.__gameState());
    const dealtTray = dealt.tray.map(t => t ? t.name + ':' + t.color : null);
    ok(dealt.round === predicted.round && JSON.stringify(dealtTray) === JSON.stringify(predicted.tray),
       `daily next deal matches prediction ${JSON.stringify(dealtTray)} vs ${JSON.stringify(predicted.tray)}`);

    // 结算弹窗按钮真点（人工置 over 开弹窗）：双倍/分享复活/金币复活/再来一局/Esc
    await page.click('#modeEndless'); await page.waitForTimeout(400);
    await page.evaluate(() => { document.querySelector('#modalOver').classList.add('open'); });
    await page.waitForTimeout(200);
    small = await smallButtons(page);
    ok(small.length === 0, 'over modal buttons>=44 ' + JSON.stringify(small));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => !document.querySelector('#modalOver.open')), 'Esc closes over modal');
    await page.evaluate(() => { document.querySelector('#modalOver').classList.add('open'); });
    await page.click('#btnDouble'); await page.waitForTimeout(600);
    await page.click('#btnReviveShare'); await page.waitForTimeout(600);
    const overOpen = await page.evaluate(() => !!document.querySelector('#modalOver.open'));
    if (overOpen) { await page.click('#btnReviveCoin'); await page.waitForTimeout(400); }
    ok(await page.evaluate(() => !document.querySelector('#modalOver.open')), 'revive closes over modal');
    await page.evaluate(() => { document.querySelector('#modalOver').classList.add('open'); });
    await page.click('#btnAgain'); await page.waitForTimeout(400);
    st = await page.evaluate(() => window.__gameState());
    ok(st.score === 0 && !st.over, 'play again resets');
    await ctx.close();
  }

  // ===== 中文 390 + 首局金币节奏 + 皮肤特效差异 =====
  {
    const allSkins = { ...baseSave, coins: 9999, lang: 'zh',
      ownedSkins: ['neon','candy','wood','ocean','sunset','forest','grape','gold','ice','lava','mono','rainbow'] };
    const { ctx, page } = await mk(allSkins);
    await page.goto(URL + '?test=1'); await page.waitForTimeout(600);
    let st = await page.evaluate(() => window.__gameState());
    ok(st.lang === 'zh', 'zh init');
    const ov = await overflowInfo(page);
    ok(ov.sw <= ov.iw && ov.bad.length === 0, `zh 390 no overflow sw=${ov.sw}`);
    const small = await smallButtons(page);
    ok(small.length === 0, 'zh buttons>=44 ' + JSON.stringify(small));
    await page.screenshot({ path: path.join(ROOT, 'shots/fix-04-zh-390.png') });
    // 逐套皮肤真点切换，收集粒子形状/音色
    await page.click('#btnSkin'); await page.waitForTimeout(300);
    const fx = {};
    for (const id of allSkins.ownedSkins) {
      await page.locator(`.skincard[data-skin='${id}']`).click(); await page.waitForTimeout(150);
      const s2 = await page.evaluate(() => window.__gameState());
      fx[id] = s2.skinFx + '/' + s2.skinWave;
    }
    const shapes = new Set(Object.values(fx).map(v => v.split('/')[0]));
    const waves = new Set(Object.values(fx).map(v => v.split('/')[1]));
    console.log('skin fx:', JSON.stringify(fx));
    ok(shapes.size >= 3 && waves.size >= 3, `skin fx shapes=${[...shapes]} waves=${[...waves]}`);
    await page.locator("[data-close='modalSkin']").click(); await page.waitForTimeout(200);
    // 切英文按钮真点 + 横溢复查
    await page.click('#btnLang'); await page.waitForTimeout(300);
    st = await page.evaluate(() => window.__gameState());
    const ov2 = await overflowInfo(page);
    ok(st.lang === 'en' && ov2.sw <= ov2.iw && ov2.bad.length === 0, 'zh->en switch no overflow');
    await ctx.close();
  }
  {
    // 新玩家默认 100 金币：第一块双线消除后成就到账 >=120，第一局内可买糖果
    const { ctx, page } = await mk(null);
    await page.goto(URL + '?test=1'); await page.waitForTimeout(600);
    let st = await page.evaluate(() => window.__gameState());
    ok(st.coins === 100 && st.lang === 'zh', `fresh player coins=${st.coins} lang=${st.lang}`);
    await tapPlaceBest(page);
    st = await page.evaluate(() => window.__gameState());
    ok(st.linesTotal >= 2 && st.coins >= 120, `after first multi-clear coins=${st.coins} (>=120 candy, game 1)`);
    await page.click('#btnSkin'); await page.waitForTimeout(300);
    await page.locator(".skincard[data-skin='candy']").click(); await page.waitForTimeout(300);
    st = await page.evaluate(() => window.__gameState());
    ok(st.skin === 'candy', 'bought candy in first game, coins left ' + st.coins);
    await ctx.close();
  }

  // ===== ?lang 不覆盖已存偏好 =====
  {
    const { ctx, page } = await mk(null);
    await page.goto(URL + '?lang=en&test=1'); await page.waitForTimeout(500);
    let st = await page.evaluate(() => window.__gameState());
    ok(st.lang === 'en', 'first visit ?lang=en applies');
    await page.goto(URL + '?lang=zh&test=1'); await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__gameState());
    ok(st.lang === 'en', '?lang=zh does not override saved en');
    await page.click('#btnLang'); await page.waitForTimeout(300);
    st = await page.evaluate(() => window.__gameState());
    ok(st.lang === 'zh', 'explicit switch to zh');
    await page.goto(URL + '?lang=en&test=1'); await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__gameState());
    ok(st.lang === 'zh', '?lang=en does not override saved zh');
    await ctx.close();
  }

  // ===== 埋点断网：失败请求有界 + 队列上限 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage(); watch(page, 'telemetry');
    let telReqs = 0;
    await page.route('**supabase.co/**', route => { telReqs++; route.abort(); });
    await page.goto(URL + '?test=1'); await page.waitForTimeout(800);
    const afterLoad = telReqs;
    // 狂触发事件：连开 40 局（game_start）+ 真打几步（line_clear）
    await page.evaluate(() => { for (let i = 0; i < 40; i++) window.__neon.newGame('endless'); });
    for (let i = 0; i < 3; i++) await tapPlaceBest(page);
    await page.waitForTimeout(700);
    let st = await page.evaluate(() => window.__gameState());
    console.log(`telemetry during backoff reqs=${telReqs} queue=${st.telemetry.queue} fails=${st.telemetry.fails} retryIn=${st.telemetry.retryInMs}`);
    ok(telReqs <= 12, `telemetry requests bounded during backoff (${telReqs} <= 12, was 927 storm)`);
    ok(st.telemetry.queue <= 60 && st.telemetry.fails >= 1 && st.telemetry.retryInMs > 0,
       `queue capped + backoff active q=${st.telemetry.queue} retryIn=${st.telemetry.retryInMs}`);
    await page.waitForTimeout(6500); // 等退避到期触发一轮重试，仍应有界（单批<=10）
    st = await page.evaluate(() => window.__gameState());
    console.log(`telemetry after retry window reqs=${telReqs} queue=${st.telemetry.queue} fails=${st.telemetry.fails} retryIn=${st.telemetry.retryInMs}`);
    ok(telReqs <= 22 && st.telemetry.fails >= 2 && st.telemetry.retryInMs > 3000,
       `one bounded retry then longer backoff reqs=${telReqs} fails=${st.telemetry.fails} retryIn=${st.telemetry.retryInMs}`);
    await ctx.close();
  }

  // ===== CrazyGames 单文件默认英文 =====
  {
    const { ctx, page } = await mk(null);
    await page.goto(CG + '?test=1'); await page.waitForTimeout(600);
    const st = await page.evaluate(() => window.__gameState());
    const ov = await overflowInfo(page);
    ok(st.lang === 'en' && ov.sw <= ov.iw && ov.bad.length === 0, `crazygames default en, no overflow sw=${ov.sw}`);
    await page.screenshot({ path: path.join(ROOT, 'shots/fix-05-crazygames-en.png') });
    await ctx.close();
  }

  await browser.close();
  console.log('console/page errors:', JSON.stringify(errors));
  ok(errors.length === 0, 'zero errors');
  console.log(`QA FIX ROUND PASS (${checks} checks)`);
})().catch(e => { console.error(e.message); process.exit(1); });
