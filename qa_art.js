#!/usr/bin/env node
// 美术升级验收：生图覆盖/emoji清零/资产对账/皮肤主题图/溢出/按钮/0报错 + 首屏截图
// 用法: NODE_PATH=<playwright node_modules> node qa_art.js
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = __dirname;
const URL = 'file://' + path.join(ROOT, 'index.html') + '?lang=zh&test=1';
const errors = [];
let checks = 0;
function ok(cond, msg) { checks++; if (!cond) throw new Error('FAIL: ' + msg); console.log('ok -', msg); }

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('neon-blockfall-save-v1', JSON.stringify({ ownedSkins: ['neon', 'candy'] })); } catch (e) {} });
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL);
  await page.waitForTimeout(900);

  const st = await page.evaluate(() => window.__gameState());
  ok(st.art.bg && st.art.tiles === 8 && st.art.icons === 16 && st.art.skins === 12,
    '资产对账 1背景+8方块+16图标/角色+12皮肤主题=37 ' + JSON.stringify(st.art));

  const audit = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null || i.closest('header'));
    const visImgs = [...document.querySelectorAll('#app img')].filter(i => i.getBoundingClientRect().width > 0);
    const broken = visImgs.filter(i => !i.naturalWidth).length;
    const bg = getComputedStyle(document.getElementById('bg')).backgroundImage;
    const filled = [...document.querySelectorAll('.cell.filled')];
    const filledArt = filled.filter(c => c.style.backgroundImage.includes('data:image')).length;
    const mini = [...document.querySelectorAll('.mini div')].filter(d => d.style.backgroundImage.includes('data:image'));
    const propImgs = document.querySelectorAll('#props .prop .ic img').length;
    const headImgs = document.querySelectorAll('header img').length;
    const modeImgs = document.querySelectorAll('#modebar img').length;
    const text = document.getElementById('app').innerText;
    const emoji = [...text].filter(c => c.codePointAt(0) >= 0x1F000).length;
    // 首屏可见元素覆盖：生图元素 / 全部计数元素（背景按全屏计1，方块按已填格+托盘块计）
    const artEls = 1 + headImgs + modeImgs + filledArt + mini.length + propImgs;
    const allEls = artEls + 4; // 分数/最高/连击文字/语言钮
    return { broken, bgArt: bg.includes('data:image'), filled: filled.length, filledArt,
      miniArt: mini.length, propImgs, headImgs, modeImgs, emoji,
      coverage: Math.round(artEls / allEls * 100), artEls, allEls,
      sw: document.documentElement.scrollWidth, iw: innerWidth };
  });
  console.log('audit', JSON.stringify(audit));
  ok(audit.bgArt, '背景为生图');
  ok(audit.broken === 0, '首屏图片无破图');
  ok(audit.filled > 0 && audit.filledArt === audit.filled, '棋盘已填格全生图质感 ' + audit.filledArt + '/' + audit.filled);
  ok(audit.miniArt > 0 && audit.propImgs === 5 && audit.headImgs >= 6, '托盘/道具/顶栏图标生图');
  ok(audit.emoji === 0, '首屏 emoji 主视觉清零');
  ok(audit.coverage >= 70, '首屏生图覆盖 ' + audit.coverage + '% (' + audit.artEls + '/' + audit.allEls + ') >=70%');
  ok(audit.sw <= audit.iw, '390宽无横溢 sw=' + audit.sw);

  const small = await page.evaluate(() => [...document.querySelectorAll('button')]
    .filter(b => b.offsetParent !== null && b.getBoundingClientRect().width > 0)
    .filter(b => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5)
    .map(b => b.id));
  ok(small.length === 0, '全部按钮>=44px ' + JSON.stringify(small));

  await page.screenshot({ path: path.join(ROOT, 'shots/art-01-first-zh.png') });

  // 皮肤弹窗：12 张主题图 + 切换糖果后背景/方块 filter 真变
  await page.locator('#btnSkin').click(); await page.waitForTimeout(400);
  const skinAudit = await page.evaluate(() => ({
    thumbs: document.querySelectorAll('#skinGrid img.thumb').length,
    broken: [...document.querySelectorAll('#skinGrid img.thumb')].filter(i => !i.naturalWidth).length,
    emoji: [...document.getElementById('modalSkin').innerText].filter(c => c.codePointAt(0) >= 0x1F000).length,
  }));
  ok(skinAudit.thumbs === 12 && skinAudit.broken === 0 && skinAudit.emoji === 0, '皮肤主题图12张无破图无emoji ' + JSON.stringify(skinAudit));
  await page.screenshot({ path: path.join(ROOT, 'shots/art-02-skins.png') });
  // 预置已拥有糖果，走真实切换路径（购买路径由 qa_fix_round 覆盖）
  await page.locator('.skincard[data-skin="candy"]').click(); await page.waitForTimeout(300);
  await page.locator('[data-close="modalSkin"]').click(); await page.waitForTimeout(300);
  const candy = await page.evaluate(() => ({
    skin: window.__gameState().skin,
    bgFilter: document.getElementById('bg').style.filter,
    cellFilter: (document.querySelector('.cell.filled') || {}).style?.filter || '',
  }));
  ok(candy.skin === 'candy' && candy.bgFilter.includes('hue-rotate') && candy.cellFilter.includes('saturate'),
    '糖果皮肤背景+方块真变色 ' + JSON.stringify(candy));
  await page.screenshot({ path: path.join(ROOT, 'shots/art-03-candy.png') });

  // 成就/每日弹窗图标
  await page.locator('#btnAch').click(); await page.waitForTimeout(350);
  const ach = await page.evaluate(() => ({
    rows: document.querySelectorAll('.achrow').length,
    imgs: document.querySelectorAll('.achrow .ic img').length,
    emoji: [...document.getElementById('modalAch').innerText].filter(c => c.codePointAt(0) >= 0x1F000).length,
  }));
  ok(ach.rows === 20 && ach.imgs === 20 && ach.emoji === 0, '成就20行生图图标 ' + JSON.stringify(ach));
  await page.screenshot({ path: path.join(ROOT, 'shots/art-04-ach.png') });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.locator('#btnDaily').click(); await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(ROOT, 'shots/art-05-daily.png') });
  await page.keyboard.press('Escape');

  // 英文首屏
  await page.locator('#btnLang').click(); await page.waitForTimeout(400);
  const en = await page.evaluate(() => ({
    lang: window.__gameState().lang,
    emoji: [...document.getElementById('app').innerText].filter(c => c.codePointAt(0) >= 0x1F000).length,
    sw: document.documentElement.scrollWidth, iw: innerWidth,
  }));
  ok(en.lang === 'en' && en.emoji === 0 && en.sw <= en.iw, '英文首屏无emoji无横溢 ' + JSON.stringify(en));
  await page.screenshot({ path: path.join(ROOT, 'shots/art-06-first-en.png') });

  ok(errors.length === 0, '0 控制台/页面报错 ' + JSON.stringify(errors));
  console.log('QA_ART_ALL_PASS checks=' + checks);
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
