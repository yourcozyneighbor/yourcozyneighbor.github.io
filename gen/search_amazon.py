"""Search Amazon for product ideas (runs in the "Amazon product search" action).

  python gen/search_amazon.py "renter friendly coffee bar shelf" --min 20 --max 50

Prints a table: photo, title, price, stock, ASIN and a ready tagged link
(amazon.com/dp/ASIN?tag=...). Results also go to data/search/<slug>.json.
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from amazon_api import AmazonAPIError, CreatorsAPI, summarize  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("keywords")
    ap.add_argument("--min", type=float, help="minimum price in dollars")
    ap.add_argument("--max", type=float, help="maximum price in dollars")
    ap.add_argument("--count", type=int, default=10)
    ap.add_argument("--save", action="store_true", help="save results to data/search/")
    a = ap.parse_args()

    api = CreatorsAPI()
    tag = os.environ.get("SEARCH_LINK_TAG", "").strip() or api.tag
    found = [summarize(it) for it in api.search(a.keywords, min(a.count, 10), a.min, a.max)]

    md = [f"## Amazon search: {a.keywords}", ""]
    if a.min or a.max:
        md.append(f"Price filter: {a.min or 0:g} to {a.max or 'any'}\n")
    if not found:
        md.append("No results. Try fewer or broader words.")
    else:
        md += ["| Photo | Product | Price | Stock | ASIN | Link |", "|---|---|---|---|---|---|"]
        for p in found:
            img = f'<img src="{p["image"]}" width="70">' if p["image"] else ""
            title = (p["title"] or "").replace("|", "/")[:90]
            link = f"https://www.amazon.com/dp/{p['asin']}?tag={tag}"
            md.append(f"| {img} | {title} | {p['price'] or '-'} | {p['availability'] or '-'} | {p['asin']} | {link} |")
    out = "\n".join(md) + "\n"
    print(out)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write(out)
    if a.save:
        slug = re.sub(r"[^a-z0-9]+", "-", a.keywords.lower()).strip("-")[:60]
        d = ROOT / "data" / "search"
        d.mkdir(parents=True, exist_ok=True)
        (d / f"{slug}.json").write_text(json.dumps(found, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    try:
        main()
    except AmazonAPIError as e:
        print(f"::error::{e}")
        sys.exit(1)
