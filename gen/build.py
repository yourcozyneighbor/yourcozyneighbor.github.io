#!/usr/bin/env python3
"""Build Your Cozy Neighbor Quick Shop pages from data/shop.json.

The data file holds everything that changes often: each shop's eyebrow,
headline and intro line, and every pick (label, reader-first headline,
product name, facts, buttons and links). Everything else on a page
(guides, room sections, Prime box, footer) stays in the page's HTML.

    python gen/build.py            rebuild pages + search index from the data file
    python gen/build.py --check    fail if pages are out of date or a rule is broken (CI)
    python gen/build.py --extract  rewrite data/shop.json from the current pages (one-time / recovery)

No third-party packages needed.
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "shop.json"
INDEX = ROOT / "assets" / "search-index.js"

ART = re.compile(r'(?m)^(?P<ind>[ \t]*)<article class="product"(?P<attrs>[^>]*)>(?P<body>.*?)</article>', re.S)
HERO = re.compile(r'(<section class="hero">)(.*?)(</section>)', re.S)
HERO_FIELDS = {
    "eyebrow": re.compile(r'<div class="eyebrow">(.*?)</div>', re.S),
    "h1": re.compile(r"<h1>(.*?)</h1>", re.S),
    "lede": re.compile(r'<p class="lede">(.*?)</p>', re.S),
}
BTN = re.compile(r'<a class="(?P<cls>btn[^"]*)" href="(?P<href>[^"]*)"(?P<rest>[^>]*)>(?P<text>.*?)</a>', re.S)
MORE = re.compile(r'<a class="more-link" href="(?P<href>[^"]*)">(?P<text>.*?)</a>', re.S)
DEFAULT_REL = ' rel="sponsored nofollow noopener" target="_blank"'


def pages():
    """Shop pages in a stable order, home page last."""
    out = sorted(p.parent.name for p in ROOT.glob("*/index.html") if not p.parent.name.startswith((".", "_", "gen")))
    return out + ["home"]


def page_path(slug):
    return ROOT / ("index.html" if slug == "home" else f"{slug}/index.html")


# ---------- extract: HTML -> data ----------

def parse_pick(attrs, body):
    a = dict(re.findall(r'(\w[\w-]*)="([^"]*)"', attrs))
    pick = {"id": a.get("id", "")}
    if "data-icon" in a:
        pick["icon"] = a["data-icon"]
    if "data-win" in a:
        pick["win"] = html.unescape(a["data-win"])
    if "data-asin" in a:
        pick["asin"] = a["data-asin"]
    if "data-img" in a:
        pick["img"] = html.unescape(a["data-img"])
    m = re.search(r'<span class="num">(.*?)</span>', body)
    if m:
        pick["num"] = m.group(1)
    m = re.search(r'<span class="tag( top)?">(.*?)</span>', body)
    if m:
        pick["label"] = m.group(2)
        if m.group(1):
            pick["top"] = True
    pick["name"] = re.search(r"<h3>(.*?)</h3>", body, re.S).group(1)
    facts = []
    for li in re.findall(r"<li>(.*?)</li>", body, re.S):
        lm = re.match(r"<b>(.*?)</b>\s?(.*)", li, re.S)
        facts.append([lm.group(1), lm.group(2)] if lm else ["", li])
    pick["facts"] = facts
    buttons = []
    for b in BTN.finditer(body):
        btn = {"text": b.group("text"), "href": b.group("href")}
        if b.group("cls") != "btn":
            btn["style"] = b.group("cls").replace("btn", "").strip()
        if b.group("rest") != DEFAULT_REL:
            btn["attrs"] = b.group("rest")
        buttons.append(btn)
    pick["buttons"] = buttons
    m = MORE.search(body)
    if m:
        pick["more"] = {"text": m.group("text"), "href": m.group("href")}
    pick["inline_facts"] = '<ul class="facts"><li>' in body
    if not pick["inline_facts"]:
        del pick["inline_facts"]
    return pick


def extract():
    old = json.loads(DATA.read_text()) if DATA.exists() else {}
    data = {"_about": "Edit picks and shop headlines here, then run: python gen/build.py", "shops": {}}
    for slug in pages():
        s = page_path(slug).read_text()
        shop = {}
        hm = HERO.search(s)
        if hm:
            for k, rx in HERO_FIELDS.items():
                m = rx.search(hm.group(2))
                if m:
                    shop[k] = m.group(1)
        shop["picks"] = [parse_pick(m.group("attrs"), m.group("body")) for m in ART.finditer(s)]
        prev = old.get("shops", {}).get(slug, {})
        if "search" in prev:
            shop["search"] = prev["search"]
        data["shops"][slug] = shop
    if not old:
        seed_search(data)
    DATA.parent.mkdir(exist_ok=True)
    DATA.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {DATA.relative_to(ROOT)}: {sum(len(v['picks']) for v in data['shops'].values())} picks in {len(data['shops'])} pages")


def seed_search(data):
    """Copy each shop's search card (name, category, blurb, thumbnail) from the existing index."""
    text = INDEX.read_text()
    items = json.loads(text[text.index("["): text.rindex("]") + 1])
    for it in items:
        if it["t"] == "s":
            slug = it["u"].strip("/")
            if slug in data["shops"]:
                data["shops"][slug]["search"] = {k: it[k] for k in ("n", "s", "d", "i") if k in it}


# ---------- build: data -> HTML ----------

def render_pick(p, ind):
    i2, i4 = ind + "  ", ind + "    "
    attrs = f' id="{p["id"]}"'
    if "icon" in p:
        attrs += f' data-icon="{p["icon"]}"'
    if "asin" in p:
        attrs += f' data-asin="{p["asin"]}"'
    if "img" in p:
        attrs += f' data-img="{html.escape(p["img"], quote=True)}"'
    if "win" in p:
        attrs += f' data-win="{html.escape(p["win"], quote=True).replace("&#x27;", "&#39;")}"'
    lines = [f'<article class="product"{attrs}>']
    if "num" in p:
        lines.append(f'{i2}<span class="num">{p["num"]}</span>')
    if "label" in p:
        lines.append(f'{i2}<span class="tag{" top" if p.get("top") else ""}">{p["label"]}</span>')
    lines.append(f'{i2}<h3>{p["name"]}</h3>')
    lis = [f"<li><b>{k}</b> {v}</li>" if k else f"<li>{v}</li>" for k, v in p["facts"]]
    if p.get("inline_facts"):
        lines.append(f'{i2}<ul class="facts">{"".join(lis)}</ul>')
    else:
        lines.append(f'{i2}<ul class="facts">')
        lines += [i4 + li for li in lis]
        lines.append(f"{i2}</ul>")
    for b in p["buttons"]:
        cls = "btn" + (" " + b["style"] if b.get("style") else "")
        lines.append(f'{i2}<a class="{cls}" href="{b["href"]}"{b.get("attrs", DEFAULT_REL)}>{b["text"]}</a>')
    if "more" in p:
        lines.append(f'{i2}<a class="more-link" href="{p["more"]["href"]}">{p["more"]["text"]}</a>')
    lines.append(f"{ind}</article>")
    return ("\n").join(lines)


def build_page(slug, shop):
    path = page_path(slug)
    s = path.read_text()
    picks = iter(shop["picks"])
    found = len(ART.findall(s))
    if found != len(shop["picks"]):
        raise SystemExit(f"{slug}: page has {found} pick cards but data has {len(shop['picks'])}. "
                         "Add or remove the <article class=\"product\"> card in the page to match.")
    s = ART.sub(lambda m: m.group("ind") + render_pick(next(picks), m.group("ind")), s)

    def hero(m):
        inner = m.group(2)
        for k, rx in HERO_FIELDS.items():
            if k in shop:
                tag = {"eyebrow": ('<div class="eyebrow">', "</div>"), "h1": ("<h1>", "</h1>"), "lede": ('<p class="lede">', "</p>")}[k]
                inner = rx.sub(lambda _: tag[0] + shop[k] + tag[1], inner, count=1)
        return m.group(1) + inner + m.group(3)
    s = HERO.sub(hero, s, count=1)
    return path, s


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def build_index(data):
    items = []
    for slug, shop in data["shops"].items():
        if slug == "home" or "search" not in shop:
            continue
        sc = shop["search"]
        page = page_path(slug).read_text()
        title = text(re.search(r"<title>(.*?)</title>", page, re.S).group(1)).split(" | ")[0]
        desc = re.search(r'<meta name="description" content="([^"]*)"', page)
        names = " ".join(text(p["name"]) for p in shop["picks"])
        k = " ".join([sc["n"], sc["s"], sc.get("d", ""), title, html.unescape(desc.group(1)) if desc else "", names]).lower()
        items.append({"t": "s", "n": sc["n"], "u": f"/{slug}/", "s": sc["s"], "d": sc.get("d", ""), **({"i": sc["i"]} if "i" in sc else {}), "k": k})
    for slug, shop in data["shops"].items():
        if slug == "home" or "search" not in shop:
            continue
        sc = shop["search"]
        for p in shop["picks"]:
            best = next((v for kk, v in p["facts"] if kk.lower().startswith("best for")), p["facts"][0][1] if p["facts"] else "")
            parts = [p["name"], p.get("win", ""), sc["n"], sc["s"], p.get("label", "")] + [f"{a} {b}" for a, b in p["facts"]]
            items.append({"t": "p", "n": text(p["name"]), "u": f"/{slug}/#{p['id']}", "s": sc["n"], "d": text(best),
                          "k": text(" ".join(parts)).lower()})
    return "/* Generated by gen/build.py from data/shop.json, do not edit by hand. */\nwindow.YCN_SEARCH=" + \
        json.dumps(items, ensure_ascii=False, separators=(",", ":")) + ";\n"


# ---------- rules every pick must follow ----------

AMAZON = re.compile(r"^https://(link\.amazon/\w+|urlgeni\.us/amazon/\w+|www\.amazon\.com/.*[?&]tag=[\w-]+-20)")
TRACKING_IDS = {"conradotropaj-20", "ycnstorefront-20", "ycnblog-20", "ycnpinterest-20", "ycnshopp-20"}
AMAZON_CTAS = {"Shop Now on Amazon", "See Price on Amazon"}  # owner's choice, Dec 2026; the second is for an A/B period
SHOP_TAG = "ycnshopp-20"  # every Quick Shop Amazon link uses this ID


def lint(data):
    problems = []
    for slug, shop in data["shops"].items():
        ids = [p["id"] for p in shop["picks"]]
        dup = {i for i in ids if ids.count(i) > 1}
        if dup:
            problems.append(f"{slug}: duplicate pick ids {sorted(dup)}")
        for p in shop["picks"]:
            where = f"{slug}#{p['id']}"
            if not p.get("label"):
                problems.append(f"{where}: missing label (e.g. Top Pick, Space Saver)")
            if not p["buttons"]:
                problems.append(f"{where}: no button")
            for b in p["buttons"]:
                href, t = b["href"], text(b["text"])
                if "amazon" in href and not AMAZON.match(href):
                    problems.append(f"{where}: Amazon link without a link.amazon short link or tracking tag: {href}")
                tag = re.search(r"[?&]tag=([\w-]+)", href)
                if tag and tag.group(1) not in TRACKING_IDS:
                    problems.append(f"{where}: unknown tracking ID {tag.group(1)}")
                elif tag and tag.group(1) != SHOP_TAG and "amazon.com" in href:
                    problems.append(f"{where}: shop Amazon links use {SHOP_TAG}, not {tag.group(1)}: {href}")
                if "amazon" in href and t not in AMAZON_CTAS:
                    problems.append(f"{where}: Amazon button '{t}' should be one of {sorted(AMAZON_CTAS)}; put the benefit in win")
                if re.search(r"\b(my|mine)\b", t, re.I):
                    problems.append(f"{where}: button '{t}' should speak to the reader ('your'), not 'my'")
                if t.lower() in {"browse", "shop now", "click here", "buy now"}:
                    problems.append(f"{where}: button '{t}' is generic; say where it goes ('Shop Now on Amazon')")
    return problems


def main():
    args = sys.argv[1:]
    if "--extract" in args:
        extract()
        return
    data = json.loads(DATA.read_text())
    problems = lint(data)
    changed = []
    for slug, shop in data["shops"].items():
        path, new = build_page(slug, shop)
        if path.read_text() != new:
            changed.append(path)
            if "--check" not in args:
                path.write_text(new)
    idx = build_index(data)
    if INDEX.read_text() != idx:
        changed.append(INDEX)
        if "--check" not in args:
            INDEX.write_text(idx)
    for p in problems:
        print("RULE:", p)
    if "--check" in args:
        for p in changed:
            print("OUT OF DATE:", p.relative_to(ROOT))
        if changed or problems:
            sys.exit(1)
        print("All pages match data/shop.json and every pick follows the rules.")
    else:
        print(f"Rebuilt {len(changed)} file(s)." if changed else "Nothing to rebuild.")
        if problems:
            sys.exit(1)


if __name__ == "__main__":
    main()
