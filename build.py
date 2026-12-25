#!/usr/bin/env python3
"""Assemble single-file index.html (zh default) + crazygames-single/index.html (en default)."""
import os

ROOT = os.path.dirname(os.path.abspath(__file__))


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def build(default_lang, out_rel):
    html = read("src/template.html")
    html = html.replace("/*__LOGIC__*/", read("src/logic.js"))
    ui = read("src/ui.js") + "\n" + read("src/ui2.js")
    ui = ui.replace("'__DEFAULT_LANG__'", "'%s'" % default_lang)
    art = read("assets/art.json")
    html = html.replace("/*__ART__*/", "window.__ART=" + art + ";")
    html = html.replace("/*__UI__*/", ui)
    if default_lang != "zh":  # CrazyGames包不带自站GA4
        import re as _re
        html = _re.sub(r"<!-- Google tag.*?gtag\('config'.*?</script>\n", "", html, flags=_re.S)
    out = os.path.join(ROOT, out_rel)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(out_rel, len(html.encode("utf-8")), "bytes, default lang", default_lang)


if __name__ == "__main__":
    build("zh", "index.html")
    build("en", "crazygames-single/index.html")
