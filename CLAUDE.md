# Your Cozy Neighbor Shop (yourcozyneighbor.github.io)

Static GitHub Pages site: affiliate Quick Shop landing pages for Pinterest traffic to the Your Cozy Neighbor blog (www.yourcozyneighbor.com). Pushing to `main` publishes within about a minute. Ask the owner before publishing a big change.

## Where things live
- `data/shop.json`: **edit this for copy and products.** Per page (`shops.<slug>`, home = `shops.home`): `eyebrow`, `h1`, `lede`, `search` (card in site search) and `picks` in page order. Each pick: `id`, `num`, `label`, `top`, `win` (reader-first headline), `name`, `facts` ([label, html] pairs; first = "Best for:"), `buttons` ([{text, href, style?}]), optional `img` (product photo URL; replaces the icon tile, only use photos you are allowed to show), home picks also `icon` and `more`.
- `gen/build.py`: writes data into the pages and rebuilds `assets/search-index.js`. `python gen/build.py --check` = CI check. `--extract` re-reads pages into the data file.
- `.github/workflows/build-shop.yml`: on push, rebuilds pages from the data file, checks rules, commits.
- `<slug>/index.html`: one page per Quick Shop. Guides, room sections (`january-reset`), Prime box and footer are edited here directly. To add or remove a pick, add or remove its `<article class="product">` card here AND in the data file (counts must match).
- `assets/site.js`: turns picks into icon tiles (icon map `ICONS` by slug and pick id, or `icon` in data), and the funnel: short disclosure, space chips, all picks when there are 6 or fewer (above 6 in total, across all lists outside room sections: top 3 + "Show more picks"; anchors to folded picks open the fold), a one-line disclosure and slim first heading on phones so the top pick's button is on the first screen, one slim Prime line after the picks, "Opens on Amazon"/"Opens on the brand's site", guide link at the bottom, one sticky button to the top pick.
- `assets/style.css`: palette `--brown #79513F`, `--amber #B85A12` (Amazon buttons only), `--bg #F4EDE2`. Labels are soft chips; Top Pick has an ember outline.
- Bump `?v=` on `style.css` / `site.js` in every page when either changes.

## Copy rules (owner's standing rules)
- The reader is the hero of their success story; products are the tool. Lead every pick with `win`: the reader's outcome (solve a problem, reach a goal, feel good), then the product name.
- Buttons speak to the reader with "your", one specific button per product ("Clear your counter", "Start your latte mornings"). Never "my", never generic ("Browse", "Shop now").
- Every pick has a label (Top Pick on the first). Keep the honest "Skip it if" fact.
- No invented prices, discounts, urgency, ratings or hands-on testing claims. Crossed-out prices only for real Amazon deals.

## Links and tracking
- Amazon links: every Quick Shop Amazon link is `https://www.amazon.com/dp/ASIN?tag=ycnshopp-20` (the shop's own tracking ID, so shop sales show up separately; `build.py --check` fails on any other tag). Use `link.amazon` short links only when made in SiteStripe with ycnshopp-20 selected. Other IDs on the same account (`conradotropaj-20` store, `ycnpinterest-20`, `ycnstorefront-20`, `ycnblog-20`) are for the blog, pins and storefront, not the shop. The owner doesn't want any more tracking IDs.
- Gevi links go through impact.com (`gevi.pxf.io`), not Amazon.
- Never drop or change an affiliate URL while editing copy.
- `assets/analytics.js` sends GA4 `amazon_click` with shop, product and placement.

## Amazon Creators API (product data)
- Secrets `AMAZON_CREDENTIAL_ID`, `AMAZON_CREDENTIAL_SECRET`; variables `AMAZON_CREDENTIAL_VERSION` (default 3.1), `AMAZON_PARTNER_TAG`, `AMAZON_FILL_IMAGES`. The API only runs in Actions (this workspace can't reach it and has no keys).
- `gen/amazon_api.py`: client. `gen/refresh_products.py`: daily "Amazon product check" workflow; maps picks to ASINs (`data/asin-map.json`, or an `asin` field on a pick when a short link can't be resolved), writes `data/amazon.json` during the run only (never commit it: non-image Amazon data may be cached 24 hours max) and commits `data/product-check.md`, opens/closes the "Amazon product check" issue. Every run puts the Amazon photo link on each matched pick (`img`) and renews it; Amazon allows storing an image link for 24 hours only, so keep the twice-daily run on and never download/re-host Amazon photos. `AMAZON_FILL_IMAGES=false` turns photos off.
- Product sourcing: `gh workflow run amazon-search.yml -f keywords="..." -f min_price=20` then read the run summary (`gh run view --log`). Use this instead of browsing Amazon.
- API gives no star ratings. Prices show only as rounded bands ("Under $25", never the exact price): the twice-daily check writes `assets/prices.js` (bands by ASIN + fetch time), and `site.js` puts the band in each pick's "Opens on Amazon" line with "Amazon price as of <time>" in US Eastern time (EST/EDT) and adds Amazon's "subject to change" sentence to the footer. Bands disappear on their own once that file is over 24 hours old, so keep the twice-daily run on. Picks on short links (no /dp/ASIN in the button) show no band.
- Access lapses after 30 days with no qualifying sales; a failed check usually means that or a wrong secret.

## Checking work cheaply
Run `python gen/build.py --check` first. Every push runs the "Build shop pages" workflow: rebuild + rules, then `gen/test_pages.js` in Chrome on every page at phone and desktop size. Check it with `gh run list -L 2` (and `gh run view --log-failed` if red) instead of taking screenshots. Use a screenshot only to preview one page for the owner.
- "Quality check" workflow (`gen/quality_check.js`) runs after every "Build shop pages" and "Amazon product check" run, plus daily: waits for Pages to publish, opens every LIVE page on phone and desktop with real photos loaded, and checks broken images, photos spilling or stretching tiles, uneven tile heights in a row, sideways scrolling, untagged Amazon links, footer disclosures, pick counts vs data, `build.py --check`, and whether the previous run failed. Problems go to the "Quality check" issue (closes itself when green). After any change, check it with `gh run list -w quality-check.yml -L 1`; when adding a new kind of page element, add a matching check there.
- Creators API license rules we follow (Associates Program IP License): every photo links to its Amazon product; photos are hotlinked, never downloaded or re-hosted, and never used in pins, Canva, emails or anything offline; photos of products Amazon stops returning are removed; footer carries the "Certain content that appears on this site comes from Amazon" notice; prices only with a time stamp + "subject to change" note; no Amazon API data fed to other AI tools or used to train anything; link-resolving requests identify as `Agent/YCN-ShopCheck`; keys stay in GitHub secrets only.
