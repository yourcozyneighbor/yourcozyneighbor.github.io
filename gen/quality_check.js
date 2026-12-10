// Quality check of the LIVE site, with real product photos loaded, at phone and
// desktop size. Runs after every "Build shop pages" and "Amazon product check"
// run (and daily). Writes qa-report.md and exits 1 if anything needs fixing.
//   npm i puppeteer-core && BASE=https://yourcozyneighbor.github.io node gen/quality_check.js
const fs = require('fs');
const puppeteer = require('puppeteer-core');

const BASE = (process.env.BASE || 'https://yourcozyneighbor.github.io').replace(/\/$/, '');
const BUST = 'qa=' + (process.env.GITHUB_RUN_ID || Date.now());
const data = JSON.parse(fs.readFileSync('data/shop.json', 'utf8'));
const slugs = fs.readdirSync('.').filter(d => !d.startsWith('.') && !d.startsWith('_') && fs.existsSync(d + '/index.html'));

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const problems = [];
  const add = (where, what) => problems.push(`| ${where} | ${what} |`);

  for (const vp of [{ w: 390, h: 844, n: 'phone' }, { w: 1440, h: 900, n: 'desktop' }]) {
    await p.setViewport({ width: vp.w, height: vp.h });
    for (const s of ['', ...slugs]) {
      const where = `${s || 'home'} (${vp.n})`;
      errs.length = 0;
      let res;
      try {
        res = await p.goto(`${BASE}/${s ? s + '/' : ''}?${BUST}`, { waitUntil: 'networkidle2', timeout: 45000 });
      } catch (e) { add(where, 'page did not load: ' + e.message); continue; }
      if (!res || res.status() >= 400) { add(where, 'page returned HTTP ' + (res && res.status())); continue; }

      // Load every image (lazy ones too), then wait for them to finish.
      await p.evaluate(() => document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; }));
      await p.waitForFunction(() => [...document.querySelectorAll('img')].every(i => i.complete), { timeout: 20000 }).catch(() => {});
      // Open "Show more picks" so hidden cards get measured too.
      await p.evaluate(() => { const m = document.querySelector('.more-picks'); if (m) m.click(); });
      await new Promise(r => setTimeout(r, 400));

      const r = await p.evaluate((isPhone) => {
        const out = [];
        const vis = el => el && el.getClientRects().length > 0;
        // Broken images
        [...document.querySelectorAll('img')].filter(i => vis(i) && i.complete && i.naturalWidth === 0)
          .forEach(i => out.push('broken image: ' + (i.alt || i.src).slice(0, 80)));
        // Page wider than the screen
        if (document.documentElement.scrollWidth > innerWidth + 2) out.push(`page scrolls sideways (${document.documentElement.scrollWidth}px wide)`);
        const cards = [...document.querySelectorAll('article.product.is-tile')].filter(vis);
        const name = c => (c.querySelector('h3') || {}).textContent || c.id;
        cards.forEach(c => {
          const ph = c.querySelector('.ph'), body = c.querySelector('.body');
          if (!ph || !body) return;
          const t = ph.getBoundingClientRect(), bd = body.getBoundingClientRect();
          const img = ph.querySelector('img.photo');
          if (img) {
            const i = img.getBoundingClientRect();
            if (i.bottom > t.bottom + 2 || i.right > t.right + 2 || i.top < t.top - 2) out.push(`photo spills out of its frame: ${name(c)}`);
          }
          if (isPhone) {
            if (t.height > Math.max(bd.height, 170) + 6) out.push(`photo makes the card too tall (${Math.round(t.height)}px): ${name(c)}`);
          } else if (t.height > t.width * 1.2) {
            out.push(`photo tile too tall (${Math.round(t.height)}px for ${Math.round(t.width)}px wide): ${name(c)}`);
          }
          const btn = c.querySelector('a.btn');
          if (!btn) out.push('card has no button: ' + name(c));
          if (btn && /amazon\.com/.test(btn.href) && !/[?&]tag=/.test(btn.href)) out.push('Amazon link without tracking tag: ' + name(c));
          const bandEl = c.querySelector('.via .band, .via .deal, .proof');
          if (bandEl && !/as of/.test((c.querySelector('.via .checked') || {}).textContent || '')) out.push('price band without its checked time: ' + name(c));
        });
        // Photo tiles in one grid should all be the same size on desktop
        if (!isPhone) document.querySelectorAll('.products.grid').forEach(g => {
          const hs = [...g.querySelectorAll('.ph')].filter(vis).map(x => Math.round(x.getBoundingClientRect().height));
          if (hs.length > 1 && Math.max(...hs) - Math.min(...hs) > 4) out.push(`tiles in one row have different heights (${Math.min(...hs)}-${Math.max(...hs)}px)`);
        });
        const amazon = [...document.querySelectorAll('a[href*="amazon"]')].length > 0;
        const foot = (document.querySelector('footer') || {}).textContent || '';
        if (amazon && !/Certain content that appears on this site comes from Amazon/.test(foot)) out.push('footer is missing the Amazon content notice');
        if (amazon && !/Amazon Associate/.test(foot)) out.push('footer is missing the Amazon Associate disclosure');
        return { out, picks: document.querySelectorAll('article.product').length };
      }, vp.n === 'phone');

      r.out.forEach(x => add(where, x));
      if (errs.length) add(where, 'script error: ' + errs.join('; ').slice(0, 200));
      const want = s && data.shops[s] ? (data.shops[s].picks || []).length : null;
      if (want !== null && want !== r.picks) add(where, `shows ${r.picks} picks, data file has ${want}`);
    }
  }
  await b.close();

  const uniq = [...new Set(problems)];
  const lines = ['# Quality check', '', `Checked ${slugs.length + 1} pages on phone and desktop at ${BASE} (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC).`, ''];
  if (uniq.length) lines.push('| Page | Problem |', '|---|---|', ...uniq);
  else lines.push('Everything passed: pages load, photos fit their frames, no broken images, links tagged, disclosures in place.');
  fs.writeFileSync('qa-report.md', lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  process.exit(uniq.length ? 1 : 0);
})();
