#!/usr/bin/env python3
"""Slice generated art sheets into assets/art.json (base64 webp data URIs, embedded by build.py).
Sources (style bible ART.md): assets/src/{bg-main,tiles-sheet,icons-sheet,skins-sheet}.webp
Asset reconciliation: 1 bg + 8 tiles + 16 icons/mascot + 12 skin thumbs = 37 assets.
"""
import base64, io, json, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "assets", "src")

ICON_NAMES = ["coin", "calendar", "palette", "trophy",
              "speaker", "mute", "broom", "refresh",
              "rotate", "undo", "gift", "share",
              "play", "flame", "target", "mascot"]
SKIN_IDS = ["neon", "candy", "wood", "ocean", "sunset", "forest",
            "grape", "gold", "ice", "lava", "mono", "rainbow"]


def uri(img, quality=78):
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=quality, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())


def rounded_alpha(img, radius_ratio=0.20):
    img = img.convert("RGBA")
    w, h = img.size
    mask = Image.new("L", (w * 4, h * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, w * 4 - 1, h * 4 - 1], radius=int(min(w, h) * radius_ratio) * 4, fill=255)
    img.putalpha(mask.resize((w, h), Image.LANCZOS))
    return img


def grid_cells(path, cols, rows, inset_ratio):
    im = Image.open(path).convert("RGB")
    cw, ch = im.width // cols, im.height // rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            x0, y0 = c * cw, r * ch
            ix, iy = int(cw * inset_ratio), int(ch * inset_ratio)
            cells.append(im.crop((x0 + ix, y0 + iy, x0 + cw - ix, y0 + ch - iy)))
    return cells


def main():
    art, total = {}, 0
    bg = Image.open(os.path.join(SRC, "bg-main.webp")).convert("RGB").resize((720, 1280), Image.LANCZOS)
    art["bg"], n = uri(bg, 74); total += n; print("bg", n)

    art["tiles"] = []
    for cell in grid_cells(os.path.join(SRC, "tiles-sheet.webp"), 4, 2, 0.035):
        tile = rounded_alpha(cell.resize((160, 160), Image.LANCZOS), 0.18)
        u, n = uri(tile, 82); art["tiles"].append(u); total += n
    print("tiles", len(art["tiles"]))

    art["icons"] = {}
    for name, cell in zip(ICON_NAMES, grid_cells(os.path.join(SRC, "icons-sheet.webp"), 4, 4, 0.02)):
        icon = rounded_alpha(cell.resize((128, 128), Image.LANCZOS), 0.22)
        u, n = uri(icon, 80); art["icons"][name] = u; total += n
    print("icons", len(art["icons"]))

    art["skins"] = {}
    for sid, cell in zip(SKIN_IDS, grid_cells(os.path.join(SRC, "skins-sheet.webp"), 3, 4, 0.012)):
        thumb = cell.resize((224, 224), Image.LANCZOS)
        u, n = uri(thumb, 72); art["skins"][sid] = u; total += n
    print("skins", len(art["skins"]))

    out = os.path.join(ROOT, "assets", "art.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(art, f, separators=(",", ":"))
    print("art.json", os.path.getsize(out), "bytes; raw webp total", total,
          "; assets", 1 + len(art["tiles"]) + len(art["icons"]) + len(art["skins"]))


if __name__ == "__main__":
    main()
