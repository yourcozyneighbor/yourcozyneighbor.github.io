// Layout test for every page at phone + desktop size. Needs Chrome and puppeteer-core:
//   npm i puppeteer-core && python3 -m http.server 8766 &  then: node gen/test_pages.js
// Each row should show untagged:0 noVia:0 noTag:0 and reveal:ok; JSERR means a script broke.
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', args:['--no-sandbox']});
  const p = await b.newPage();
  await p.setRequestInterception(true);
  p.on('request', r => r.url().startsWith('http://localhost') ? r.continue() : r.abort());
  const errs=[]; p.on('pageerror', e=>errs.push(e.message));
  const slugs = require('fs').readdirSync('.').filter(d=>!d.startsWith('.')).filter(d => require('fs').existsSync(d+'/index.html'));
  const rows=[];
  for (const vp of [{w:390,h:844,n:'phone'},{w:1440,h:900,n:'desktop'}]) {
    await p.setViewport({width:vp.w,height:vp.h});
    for (const s of ['', ...slugs]) {
      errs.length=0;
      await p.goto('http://localhost:8766/'+(s?s+'/':''),{waitUntil:'load'});
      await new Promise(r=>setTimeout(r,300));
      const r = await p.evaluate(() => {
        const vis = el => el && el.getClientRects().length>0;
        const arts=[...document.querySelectorAll('article.product')];
        const btns=arts.flatMap(a=>[...a.querySelectorAll('a.btn')]);
        const firstVisible=arts.find(vis);
        const top = firstVisible ? Math.round(firstVisible.getBoundingClientRect().top+scrollY) : -1;
        const sticky=document.querySelector('.sticky');
        return {shop:document.body.classList.contains('is-shop'), picks:arts.length,
          untagged:arts.filter(a=>!a.querySelector('.tag')).length,
          noVia:arts.filter(a=>!a.querySelector('.via')).length,
          badBtn:btns.filter(a=>!/link\.amazon|amazon\.com/.test(a.href)).length,
          noTag:btns.filter(a=>/amazon\.com/.test(a.href)&&!/tag=/.test(a.href)).length,
          firstPickY:top, stickyOk: !sticky || !!sticky.querySelector('a[href*="amazon"]') || getComputedStyle(sticky).display==='none',
          primeShown:[...document.querySelectorAll('.prime-box')].filter(vis).length,
          moreBtn: !!document.querySelector('.more-picks')};
      });
      if (r.more) {}
      // the "show more" button reveals all picks
      let reveal='-';
      if (r.moreBtn) { reveal = await p.evaluate(()=>{document.querySelector('.more-picks').click(); return [...document.querySelectorAll('article.product')].filter(a=>a.hidden).length===0?'ok':'FAIL';}); }
      rows.push([vp.n,(s||'HOME').padEnd(26),JSON.stringify(r),'reveal:'+reveal,errs.length?'JSERR:'+errs.join(';'):''].join(' '));
    }
  }
  console.log(rows.join('\n'));
  await b.close();
})();
