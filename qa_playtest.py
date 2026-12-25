#!/usr/bin/env python3
"""Playwright 自验：真拖放第一块并消除、开每日、切皮肤、用道具、切语言，0 报错截图。"""
import json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
URL = "file://" + os.path.join(ROOT, "index.html") + "?lang=zh&test=1"
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    # 预置存档：金币够买糖果皮肤
    page.add_init_script(
        "if(!localStorage.getItem('neon-blockfall-save-v1'))localStorage.setItem('neon-blockfall-save-v1', JSON.stringify({coins:1000,best:0,skin:'neon',"
        "ownedSkins:['neon'],achievements:[],sound:true,vibrate:true,lang:'zh',dailyStreak:0,"
        "lastDailyDone:null,dailyDoneCount:0,dailyBest:{},shareDay:null,shareUsed:{},"
        "stats:{totalClears:0,totalLines:0,maxMulti:0,totalFever:0,totalRevives:0,dailyDoneCount:0},"
        "inProgress:null,mode:'endless'}))")
    page.goto(URL)
    page.wait_for_timeout(600)
    st = page.evaluate("window.__gameState()")
    print("init:", {k: st[k] for k in ("mode", "score", "coins", "lang", "unlockTotal")}, "tray:", [t["name"] if t else None for t in st["tray"]])
    page.screenshot(path=os.path.join(ROOT, "shots/01-first-screen.png"))

    # 找能多线消除的落点（首局保底：3x2 进缺口）
    plan = page.evaluate("""() => {
      const L = window.__neon.logic, s = window.__neon.getState();
      for (let i = 0; i < 3; i++) {
        const slot = s.tray[i]; if (!slot) continue;
        for (const p of L.allPlacements(s.board, slot.piece)) {
          const sim = L.simulatePlace(s.board, slot.piece, p.x, p.y, slot.color);
          if (sim.lines >= 2) return {i, x: p.x, y: p.y, lines: sim.lines, pw: slot.piece.pw, ph: slot.piece.ph};
        }
      }
      return null;
    }""")
    print("multi plan:", plan)
    assert plan, "首局无多线落点，保底失败"

    # 真拖放：从 tray 槽拖到棋盘目标（锚点=块中心上方1.1格，逆推手指位置）
    slot_box = page.locator(".slot").nth(plan["i"]).bounding_box()
    board_box = page.locator("#board").bounding_box()
    cs = board_box["width"] / 8
    tx = board_box["x"] + (plan["x"] + plan["pw"] / 2) * cs
    ty = board_box["y"] + (plan["y"] + plan["ph"] / 2 + 1.1) * cs
    sx, sy = slot_box["x"] + slot_box["width"] / 2, slot_box["y"] + slot_box["height"] / 2
    page.mouse.move(sx, sy)
    page.mouse.down()
    for k in range(1, 13):
        page.mouse.move(sx + (tx - sx) * k / 12, sy + (ty - sy) * k / 12)
        page.wait_for_timeout(30)
    page.screenshot(path=os.path.join(ROOT, "shots/02-drag-preview.png"))
    page.mouse.up()
    page.wait_for_timeout(700)
    st = page.evaluate("window.__gameState()")
    print("after drag:", {k: st[k] for k in ("score", "moves", "linesTotal", "multiCount", "coinsEarned")})
    assert st["moves"] == 1 and st["linesTotal"] >= 2, "拖放消除失败"
    page.screenshot(path=os.path.join(ROOT, "shots/03-after-clear.png"))

    # 道具：换一批
    coins_before = st["coins"]
    page.click("#prop-reroll")
    page.wait_for_timeout(300)
    st = page.evaluate("window.__gameState()")
    print("reroll coins:", coins_before, "->", st["coins"], "tray:", [t["name"] if t else None for t in st["tray"]])
    assert st["coins"] == coins_before - 20

    # 道具：旋转（武装后点一块）
    page.click("#prop-rotate")
    page.wait_for_timeout(200)
    page.locator(".slot").first.click()
    page.wait_for_timeout(300)
    st = page.evaluate("window.__gameState()")
    print("rotate coins:", st["coins"])
    assert st["coins"] == coins_before - 30

    # 皮肤：买糖果并切换
    page.click("#btnSkin")
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(ROOT, "shots/04-skins.png"))
    page.locator(".skincard[data-skin='candy']").click()
    page.wait_for_timeout(400)
    st = page.evaluate("window.__gameState()")
    print("skin:", st["skin"], "owned:", st["ownedSkins"], "coins:", st["coins"])
    assert st["skin"] == "candy" and "candy" in st["ownedSkins"]
    page.locator("[data-close='modalSkin']").click()
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(ROOT, "shots/05-candy-board.png"))

    # 成就弹窗
    page.click("#btnAch")
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(ROOT, "shots/06-achievements.png"))
    page.locator("[data-close='modalAch']").click()

    # 每日挑战
    page.click("#btnDaily")
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(ROOT, "shots/07-daily-modal.png"))
    page.click("#btnStartDaily")
    page.wait_for_timeout(500)
    st = page.evaluate("window.__gameState()")
    print("daily:", st["mode"], st["score"], [t["name"] if t else None for t in st["tray"]])
    assert st["mode"] == "daily"
    page.screenshot(path=os.path.join(ROOT, "shots/08-daily-board.png"))

    # 切语言 EN 并刷新保留
    page.click("#btnLang")
    page.wait_for_timeout(300)
    st = page.evaluate("window.__gameState()")
    print("lang after switch:", st["lang"])
    assert st["lang"] == "en"
    page.screenshot(path=os.path.join(ROOT, "shots/09-english.png"))
    page.goto("file://" + os.path.join(ROOT, "index.html") + "?test=1")
    page.wait_for_timeout(600)
    st = page.evaluate("window.__gameState()")
    print("lang after reload:", st["lang"], "mode:", st["mode"], "skin:", st["skin"])
    assert st["lang"] == "en" and st["skin"] == "candy"

    # 点选兜底放置
    page.evaluate("window.__neon.newGame('endless')")
    page.wait_for_timeout(400)
    plan2 = page.evaluate("""() => {
      const L = window.__neon.logic, s = window.__neon.getState();
      const slot = s.tray[1];
      const p = L.allPlacements(s.board, slot.piece)[0];
      return {x: p.x, y: p.y, pw: slot.piece.pw, ph: slot.piece.ph};
    }""")
    page.locator(".slot").nth(1).click()  # 点选
    page.wait_for_timeout(200)
    bb = page.locator("#board").bounding_box()
    cs = bb["width"] / 8
    page.mouse.click(bb["x"] + (plan2["x"] + plan2["pw"] // 2 + 0.5) * cs,
                     bb["y"] + (plan2["y"] + plan2["ph"] // 2 + 0.5) * cs)
    page.wait_for_timeout(400)
    st = page.evaluate("window.__gameState()")
    print("tap-place moves:", st["moves"])
    assert st["moves"] == 1, "点选放置失败"

    browser.close()

print("console errors:", errors)
assert not errors, errors
print("QA PASS")
