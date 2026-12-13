"""Daily Amazon product check for every Quick Shop pick.

  python gen/refresh_products.py                 # check + save data/amazon.json
  python gen/refresh_products.py --fill-images   # also put Amazon photos on picks
  python gen/refresh_products.py --resolve-only  # just map links to ASINs (no API)

1. Finds each pick's ASIN: the pick's "asin" field, an /dp/ASIN link, or by
   following its short link (link.amazon, urlgeni.us, amzn.to). Results are
   cached in data/asin-map.json (ASINs may be kept; other Amazon data may not).
2. Asks the Creators API for title, photo, price and stock (10 per call).
3. Writes data/amazon.json (run-only, never committed: Amazon allows caching
   its data for 24 hours at most) and data/product-check.md.
Photo links on picks are renewed every run; Amazon allows keeping an image
link for 24 hours, so the workflow runs twice a day.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from amazon_api import AmazonAPIError, CreatorsAPI, summarize  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SHOP = ROOT / "data" / "shop.json"
ASIN_MAP = ROOT / "data" / "asin-map.json"
OUT = ROOT / "data" / "amazon.json"
PRICES = ROOT / "assets" / "prices.js"
REPORT = ROOT / "data" / "product-check.md"

ASIN_RE = re.compile(r"/(?:dp|gp/product|gp/aw/d|exec/obidos/ASIN)/([A-Z0-9]{10})(?:[/?&#]|$)", re.I)
AMAZON_HOSTS = ("link.amazon", "amazon.com", "amzn.to", "amzn.com", "urlgeni.us")
UA = "Agent/YCN-ShopCheck (+https://yourcozyneighbor.github.io/)"  # IP License s4: agents identify themselves
BAD = {"OUT_OF_STOCK": "Out of stock", "UNAVAILABLE": "Unavailable", "NO_OFFER": "No new offer on Amazon"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def is_amazon(href):
    return any(h in href for h in AMAZON_HOSTS)


def resolve(href):
    """Follow a short link hop by hop until an ASIN shows up (never loads amazon.com pages)."""
    m = ASIN_RE.search(href)
    if m:
        return m.group(1).upper()
    url = href
    for _ in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            r = OPENER.open(req, timeout=15)
            body = r.read(200_000).decode(errors="ignore")
            # Some link services redirect with a page instead of a header.
            m = ASIN_RE.search(body) or re.search(r'"asin"\s*:\s*"([A-Z0-9]{10})"', body)
            return m.group(1).upper() if m else None
        except urllib.error.HTTPError as e:
            loc = e.headers.get("Location")
            if e.code not in (301, 302, 303, 307, 308) or not loc:
                return None
            url = urllib.parse.urljoin(url, loc)
            m = ASIN_RE.search(urllib.parse.unquote(url))
            if m:
                return m.group(1).upper()
        except Exception:
            return None
    return None



def band(amount):
    """Rounded price band shown on a pick ("Under $25"), never the exact price."""
    if amount is None:
        return None
    for top in (15, 25, 35, 50, 75, 100):
        if amount < top:
            return f"Under ${top}"
    return "$100+"


RANK_MAX = 10  # only show a category rank this strong or better (keeps cards simple)


def write_prices(now, products):
    """assets/prices.js: price bands, strong category ranks and Amazon deal badges by
    ASIN, plus the time Amazon was asked. site.js hides all of it once this file is
    more than 24 hours old, so a missed run never leaves old Amazon data on the page."""
    live = {a: i for a, i in products.items() if i.get("availability") not in BAD}
    bands = {a: b for a, i in live.items() if (b := band(i.get("amount")))}
    ranks = {a: [i["rank"], i["rank_in"]] for a, i in live.items()
             if i.get("rank") and i.get("rank_in") and i["rank"] <= RANK_MAX}
    deals = {a: i["deal"] for a, i in live.items() if i.get("deal")}
    out = {"at": now, "bands": dict(sorted(bands.items())), "ranks": dict(sorted(ranks.items())),
           "deals": dict(sorted(deals.items()))}
    PRICES.write_text("/* Written by gen/refresh_products.py from the Amazon Creators API. Do not edit. */\n"
                      "window.YCN_PRICES=" + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + ";\n")
    print(f"Ranks shown: {len(ranks)} (top {RANK_MAX} in a category). Deal badges: {len(deals)}.")
    return len(bands)


def picks(data):
    for slug, shop in data["shops"].items():
        for p in shop.get("picks", []):
            if p.get("check") is False:  # Amazon lists/idea lists, not one product
                continue
            href = next((b["href"] for b in p.get("buttons", []) if is_amazon(b.get("href", ""))), None)
            if href or p.get("asin"):
                yield slug, p, href


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fill-images", action="store_true")
    ap.add_argument("--resolve-only", action="store_true")
    args = ap.parse_args()

    data = json.loads(SHOP.read_text(encoding="utf-8"))
    amap = json.loads(ASIN_MAP.read_text()) if ASIN_MAP.exists() else {}

    # 1. ASINs
    unmatched, rows = [], []
    for slug, p, href in picks(data):
        asin = p.get("asin")
        if not asin and href:
            asin = amap.get(href) or resolve(href)
            if asin:
                amap[href] = asin
        if asin:
            rows.append((slug, p, asin))
        else:
            unmatched.append((slug, p, href))
    ASIN_MAP.write_text(json.dumps(dict(sorted(amap.items())), indent=2) + "\n")
    print(f"{len(rows)} picks matched to ASINs, {len(unmatched)} not matched.")
    if args.resolve_only:
        for slug, p, href in unmatched:
            print(f"  not matched: {slug} / {p['id']}  {href}")
        return 0

    # 2. Ask Amazon
    api = CreatorsAPI()
    items, errors = api.get_items([a for _, _, a in rows])
    hidden = {m.group(0) for e in errors for m in [re.search(r"\b[A-Z0-9]{10}\b", e.get("message", ""))] if m}
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    products = {a: summarize(it) for a, it in items.items()}
    OUT.write_text(json.dumps({"fetched_at": now, "marketplace": api.marketplace,
                               "products": dict(sorted(products.items()))}, indent=2, ensure_ascii=False) + "\n")

    shown = write_prices(now, products)
    print(f"Price bands written for {shown} products.")

    # 3. Report + optional photos
    problems, filled = [], 0
    for slug, p, asin in rows:
        info = products.get(asin)
        if not info:
            if args.fill_images and "media-amazon.com" in p.get("img", ""):
                p.pop("img")  # IP License: remove content no longer on Amazon
                filled += 1
            why = ("The API can't see this product (it may still be for sale). Tap its link to confirm"
                   if asin in hidden else "Amazon didn't return this product. It may have been removed")
            problems.append((slug, p["id"], p.get("name", ""), asin, why))
            continue
        if info["availability"] in BAD:
            problems.append((slug, p["id"], p.get("name", ""), asin, BAD[info["availability"]]))
        elif args.fill_images and not info["image"] and not p.get("img"):
            print(f"  no Amazon photo returned: {slug} / {p['id']} ({asin})")
        elif args.fill_images and info["image"]:
            cur = p.get("img", "")
            if (not cur or "media-amazon.com" in cur) and cur != info["image"]:
                p["img"] = info["image"]
                filled += 1
    for slug, p, href in unmatched:
        problems.append((slug, p["id"], p.get("name", ""), "?", f"Couldn't find the ASIN from {href}. Add \"asin\" to this pick in data/shop.json"))

    if filled:
        SHOP.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    lines = [f"# Amazon product check", "", f"Checked {len(rows)} picks on {now[:10]} ({len(products)} found on Amazon).", ""]
    if problems:
        lines += ["| Shop | Pick | Product | ASIN | Problem |", "|---|---|---|---|---|"]
        lines += [f"| {s} | {i} | {n} | {a} | {why} |" for s, i, n, a, why in problems]
    else:
        lines.append("Every pick is in stock. Nothing to fix.")
    if filled:
        lines += ["", f"Updated {filled} product photos."]
    REPORT.write_text("\n".join(lines) + "\n")
    print("\n".join(lines))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write("\n".join(lines) + "\n")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"problems={len(problems)}\n")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except AmazonAPIError as e:
        print(f"::error::{e}")
        sys.exit(1)
