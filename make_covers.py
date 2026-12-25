#!/usr/bin/env python3
"""Canvas/截图生成三尺寸封面：注入标题层 + 多彩盘面后截图。"""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
URL = "file://" + os.path.join(ROOT, "index.html") + "?lang=en&test=1"
SIZES = [(1200, 630, "cover-1200x630.png"), (800, 1200, "cover-800x1200.png"), (800, 800, "cover-800x800.png")]

SETUP = """() => {
  const L = window.__neon.logic, s = window.__neon.getState();
  // 铺一个多彩中局盘面
  const rng = L.mulberry32(42);
  for (let i = 0; i < 64; i++) s.board[i] = rng() < 0.55 ? 1 + Math.floor(rng() * 8) : 0;
  for (let x = 0; x < 8; x++) { if (x !== 5) s.board[6 * 8 + x] = 1 + (x % 8); if (x !== 5) s.board[7 * 8 + x] = 1 + ((x + 3) % 8); }
  s.score = 1280; s.streak = 3; s.fever = true;
  document.getElementById('score').textContent = '1280';
  document.getElementById('streak').textContent = '🔥×2';
  const banner = document.getElementById('banner');
  banner.querySelector('span').textContent = '🔥 FEVER!';
  banner.querySelector('span').style.color = '#ff9100';
  banner.classList.add('show');
  banner.querySelector('span').style.opacity = '1';
  banner.querySelector('span').style.transform = 'scale(1)';
  document.getElementById('btnLang').click();document.getElementById('btnLang').click();document.getElementById('score').textContent='1280';document.getElementById('streak').textContent='🔥×2';const b2=document.getElementById('banner');b2.querySelector('span').textContent='🔥 FEVER!';b2.querySelector('span').style.color='#ff9100';b2.querySelector('span').style.opacity='1';b2.querySelector('span').style.transform='scale(1)';
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for w, h, name in SIZES:
        ctx = browser.new_context(viewport={"width": w, "height": h})
        page = ctx.new_page()
        page.goto(URL)
        page.wait_for_timeout(500)
        page.evaluate(SETUP)
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(ROOT, "covers", name))
        print(name, os.path.getsize(os.path.join(ROOT, "covers", name)))
        ctx.close()
    browser.close()
