// Open every link that leaves this site in a new tab.
document.querySelectorAll('a[href^="http"]').forEach(function (a) {
  if (a.host !== location.host) {
    a.target = '_blank';
    var rel = (a.rel || '').split(' ').filter(Boolean);
    if (rel.indexOf('noopener') < 0) rel.push('noopener');
    a.rel = rel.join(' ');
  }
});

// Homepage Quick Shop slider: rotates every 4.5s, pauses on hover/focus, dots to jump.
document.querySelectorAll('.slider').forEach(function (box) {
  var slides = [].slice.call(box.querySelectorAll('.slide'));
  var dots = [].slice.call(box.querySelectorAll('.dot'));
  var credit = box.parentElement.querySelector('.slider-credit a');
  if (slides.length < 2) return;
  var i = 0, timer = null;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(n) {
    i = (n + slides.length) % slides.length;
    slides.forEach(function (s, k) {
      var on = k === i;
      s.classList.toggle('is-active', on);
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
      s.tabIndex = on ? 0 : -1;
    });
    dots.forEach(function (d, k) { d.classList.toggle('is-active', k === i); });
    if (credit) {
      credit.textContent = slides[i].dataset.creditName;
      credit.href = 'https://unsplash.com/@' + slides[i].dataset.creditUser + '?utm_source=your_cozy_neighbor&utm_medium=referral';
    }
  }
  function start() { if (!reduce) { stop(); timer = setInterval(function () { show(i + 1); }, 4500); } }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); start(); }); });
  // Manual scrolling: arrows, swipe/drag, trackpad side-scroll, keyboard.
  var prev = box.querySelector('.slide-nav.prev'), next = box.querySelector('.slide-nav.next');
  if (prev) prev.addEventListener('click', function () { show(i - 1); start(); });
  if (next) next.addEventListener('click', function () { show(i + 1); start(); });
  var x0 = null, y0 = 0, moved = false;
  box.addEventListener('pointerdown', function (e) { if (e.target.closest('.slide-nav,.dot')) return; x0 = e.clientX; y0 = e.clientY; moved = false; });
  box.addEventListener('pointermove', function (e) { if (x0 !== null && Math.abs(e.clientX - x0) > 10) moved = true; });
  box.addEventListener('pointerup', function (e) {
    if (x0 === null) return;
    var dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { show(dx < 0 ? i + 1 : i - 1); start(); }
  });
  box.addEventListener('dragstart', function (e) { e.preventDefault(); });
  box.addEventListener('pointercancel', function () { x0 = null; });
  // Stop the slide's link from opening after a swipe.
  box.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);
  var wheelLock = false;
  box.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) < 25 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (wheelLock) return; wheelLock = true; setTimeout(function () { wheelLock = false; }, 600);
    show(e.deltaX > 0 ? i + 1 : i - 1); start();
  }, { passive: false });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { show(i + 1); start(); slides[i].focus(); }
    if (e.key === 'ArrowLeft') { show(i - 1); start(); slides[i].focus(); }
  });
  box.addEventListener('mouseenter', stop);
  box.addEventListener('mouseleave', start);
  box.addEventListener('focusin', stop);
  box.addEventListener('focusout', start);
  show(0); start();
});

/* Quick Shops pagination: N cards per page with numbered pages */
document.querySelectorAll('.cards[data-per-page]').forEach(function (grid) {
  var per = parseInt(grid.getAttribute('data-per-page'), 10) || 4;
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.card'));
  var pages = Math.ceil(cards.length / per);
  if (pages < 2) return;
  var nav = document.createElement('nav');
  nav.className = 'pager';
  nav.setAttribute('aria-label', 'Quick Shops pages');
  grid.parentNode.insertBefore(nav, grid.nextSibling);
  var cur = 0;
  function btn(label, aria, cls) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    if (aria) b.setAttribute('aria-label', aria);
    if (cls) b.className = cls;
    return b;
  }
  function go(p, scroll) {
    cur = Math.max(0, Math.min(pages - 1, p));
    cards.forEach(function (c, i) { c.hidden = Math.floor(i / per) !== cur; });
    nav.innerHTML = '';
    var prev = btn('‹ Previous', 'Previous page', 'pg-step');
    prev.disabled = cur === 0;
    prev.addEventListener('click', function () { go(cur - 1, true); });
    nav.appendChild(prev);
    for (var i = 0; i < pages; i++) {
      (function (i) {
        var b = btn(String(i + 1), 'Page ' + (i + 1));
        if (i === cur) b.setAttribute('aria-current', 'page');
        b.addEventListener('click', function () { if (i !== cur) go(i, true); });
        nav.appendChild(b);
      })(i);
    }
    var next = btn('Next ›', 'Next page', 'pg-step');
    next.disabled = cur === pages - 1;
    next.addEventListener('click', function () { go(cur + 1, true); });
    nav.appendChild(next);
    if (scroll) {
      var h = document.getElementById('quick-shops') || grid;
      h.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  go(0, false);
});

/* Quick Shop finder uses the same searchable catalog as the header. */
(function () {
  var header = document.querySelector('header form.site-search');
  var layout = document.querySelector('.layout');
  if (!header || !layout || !window.YCN_SEARCH) return;

  var style = document.createElement('style');
  style.textContent = `
    .finder-launch{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:21;border:0;cursor:pointer;box-shadow:0 4px 16px #2f2a2540}
    body:has(.sticky) .finder-launch{bottom:calc(72px + env(safe-area-inset-bottom))}
    .shop-categories,.finder-dialog{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius);padding:16px}
    .shop-categories h2,.finder-dialog h2{margin:0 0 10px;font-size:20px}
    .finder-dialog{width:min(440px,calc(100% - 32px));max-height:85dvh;box-shadow:0 12px 30px #2f2a2540}
    .finder-dialog::backdrop{background:#2f2a2566}
    .finder-close{float:right;border:1px solid var(--line);background:var(--soft);color:var(--ink);border-radius:999px;font:inherit;min-width:44px;min-height:44px;cursor:pointer}
    .finder-dialog .site-search{margin:0;max-width:none}
    .finder-dialog .site-search input{font-size:16px}
    .finder-dialog .site-search button{top:21px}
    .finder-dialog .search-results{position:static;margin-top:8px;box-shadow:none;max-height:38dvh}
    .shop-categories{display:none}
    .shop-categories details + details{border-top:1px solid var(--line)}
    .shop-categories summary{padding:8px 0;cursor:pointer;font-weight:700;font-size:14px}
    .shop-categories ul{list-style:none;margin:0 0 8px;padding:0 0 0 12px}
    .shop-categories a{display:block;padding:4px 0;font-size:14px;line-height:1.4}
    .shop-categories a[aria-current="page"]{color:var(--ink);font-weight:700}
    @media(min-width:768px){
      .finder-launch{display:none}
      .layout{display:grid;grid-template-columns:190px minmax(0,1fr);gap:24px;align-items:start}
      .shop-categories{display:block;position:sticky;top:20px;margin-top:28px;max-height:calc(100dvh - 40px);overflow:auto}
      .layout > .side{display:none}
      .layout > .content > .prime-inline{display:block}
    }
    @media(min-width:768px) and (max-width:1099px){.home-hero{grid-template-columns:1fr}}
    @media(min-width:1240px){
      .layout{max-width:1360px;grid-template-columns:205px minmax(0,1fr) 250px;gap:24px}
      .layout > .side{display:block}
      .layout > .content > .prime-inline{display:none}
    }
  `;
  document.head.appendChild(style);

  function addForm(container, id) {
    var form = header.cloneNode(true);
    var input = form.querySelector('input[type="search"]');
    var list = form.querySelector('.search-results');
    form.id = id;
    form.dataset.shopFinder = id;
    input.value = '';
    input.placeholder = 'Search Quick Shops';
    input.setAttribute('aria-label', 'Search Quick Shops');
    input.setAttribute('aria-controls', id + '-results');
    list.id = id + '-results';
    container.appendChild(form);
    return input;
  }

  var categories = document.createElement('nav');
  categories.className = 'shop-categories';
  categories.setAttribute('aria-labelledby', 'shop-categories-title');
  categories.innerHTML = '<h2 id="shop-categories-title">Shop by Category</h2>';

  var groups = new Map();
  window.YCN_SEARCH.forEach(function (shop) {
    if (shop.t !== 's') return;
    if (!groups.has(shop.s)) groups.set(shop.s, []);
    groups.get(shop.s).push(shop);
  });

  var currentPath = location.pathname.replace(/index\.html$/, '');
  Array.from(groups.keys()).sort().forEach(function (category) {
    var group = document.createElement('details');
    var label = document.createElement('summary');
    var shops = document.createElement('ul');
    label.textContent = category;
    groups.get(category).forEach(function (shop) {
      var item = document.createElement('li');
      var link = document.createElement('a');
      link.href = shop.u;
      link.textContent = shop.n;
      if (shop.u === currentPath) {
        link.setAttribute('aria-current', 'page');
        group.open = true;
      }
      item.appendChild(link);
      shops.appendChild(item);
    });
    group.append(label, shops);
    categories.appendChild(group);
  });
  layout.prepend(categories);

  if (typeof HTMLDialogElement === 'undefined') return;
  var dialog = document.createElement('dialog');
  dialog.className = 'finder-dialog';
  dialog.id = 'finder-dialog';
  dialog.setAttribute('aria-labelledby', 'finder-dialog-title');
  dialog.innerHTML = '<button type="button" class="finder-close" aria-label="Close shop finder">×</button><h2 id="finder-dialog-title">Find a Quick Shop</h2>';
  var mobileInput = addForm(dialog, 'finder-mobile-search');
  var launch = document.createElement('button');
  launch.type = 'button';
  launch.className = 'btn finder-launch';
  launch.textContent = 'Find a Shop';
  launch.setAttribute('aria-haspopup', 'dialog');
  launch.setAttribute('aria-controls', dialog.id);
  document.body.append(launch, dialog);

  launch.addEventListener('click', function () {
    dialog.showModal();
    dialog.querySelector('.finder-close').focus();
    mobileInput.dispatchEvent(new Event('input'));
  });
  dialog.querySelector('.finder-close').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('close', function () { if (launch.getClientRects().length) launch.focus(); });
  var wide = matchMedia('(min-width:768px)');
  wide.addEventListener('change', function () { if (wide.matches && dialog.open) dialog.close(); });
})();

/* Site search: live results for every Quick Shop and pick (index in /assets/search-index.js). */
(function () {
  var data = window.YCN_SEARCH || [];
  document.querySelectorAll('form.site-search').forEach(function (form) {
    var input = form.querySelector('input[type="search"]');
    var list = form.querySelector('.search-results');
    var finder = form.dataset.shopFinder;
    var catalog = finder ? data.filter(function (item) { return item.t === 's'; }) : data;
    var active = -1, shown = [];
    function norm(s) { return s.toLowerCase().replace(/[^a-z0-9$\- ]+/g, ' ').trim(); }
    function stem(w) { return w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '') : w; }
    function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function search(q) {
      var words = norm(q).split(/\s+/).filter(Boolean).map(stem);
      if (!words.length) return [];
      var out = [];
      catalog.forEach(function (it) {
        var score = 0, name = it.n.toLowerCase();
        for (var j = 0; j < words.length; j++) {
          if (it.k.indexOf(words[j]) < 0) return;
          score += name.indexOf(words[j]) >= 0 ? 3 : 1;
        }
        if (it.t === 's') score += 1;
        out.push({ it: it, score: score });
      });
      out.sort(function (a, b) { return b.score - a.score; });
      return out.slice(0, 8).map(function (o) { return o.it; });
    }
    function render() {
      var q = input.value.trim();
      var browse = !q && finder === 'finder-mobile-search';
      shown = browse ? catalog : search(q); active = -1;
      input.removeAttribute('aria-activedescendant');
      if (!q && !browse) { list.hidden = true; list.innerHTML = ''; input.setAttribute('aria-expanded', 'false'); return; }
      if (!shown.length) {
        list.innerHTML = '<li class="sr-empty">No ' + (finder ? 'Quick Shops' : 'picks') + ' match "' + esc(q) + '".' + (finder ? '' : ' Try "mugs", "candles" or "storage".') + '</li>';
      } else {
        list.innerHTML = shown.map(function (it, k) {
          var thumb = it.i ? '<img src="' + it.i + '" alt="" width="44" height="44" loading="lazy">' : '<span class="sr-dot" aria-hidden="true"></span>';
          var meta = it.t === 's' ? 'Quick Shop · ' + esc(it.s) : 'In ' + esc(it.s);
          return '<li role="option" id="' + form.id + '-o' + k + '"><a href="' + it.u + '">' + thumb +
            '<span><b>' + esc(it.n) + '</b><small>' + meta + '</small></span></a></li>';
        }).join('');
      }
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
    }
    function move(d) {
      var opts = list.querySelectorAll('li[role="option"]');
      if (!opts.length) return;
      active = (active + d + opts.length) % opts.length;
      opts.forEach(function (o, k) { o.classList.toggle('is-active', k === active); });
      input.setAttribute('aria-activedescendant', opts[active].id);
    }
    input.addEventListener('input', render);
    input.addEventListener('focus', function () { if (input.value.trim() || finder === 'finder-mobile-search') render(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Escape' && finder !== 'finder-mobile-search') { list.hidden = true; input.blur(); }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pick = shown[active >= 0 ? active : 0];
      if (pick) location.href = pick.u; else render();
    });
    document.addEventListener('click', function (e) { if (!finder && !form.contains(e.target)) list.hidden = true; });
    var q0 = new URLSearchParams(location.search).get('q');
    if (q0 && !finder) { input.value = q0; render(); }
  });
})();

// Quick Shop product grid: each pick becomes a tile with a colorful icon, the key line
// ("Best for"), a fold-out for the rest, and its button. The first list of picks moves
// up under the disclosure so shoppers see products before anything else.
// Icons: Microsoft Fluent Emoji (MIT), stored in /assets/icons/.
(function () {
  var main = document.querySelector('main.content');
  if (!main) return;
  var lists = main.querySelectorAll('.products');
  if (!lists.length) return;
  var slug = location.pathname.split('/').filter(Boolean)[0] || '';
  var ICONS = {
    '7-brew-christmas-drinks': { peppermint: 'candy', 'butter-pecan': 'chestnut', 'chocolate-sauce': 'chocolate', 'creme-brulee': 'custard', shortbread: 'cookie', chai: 'teacup', pumps: 'lotion' },
    'beaded-tinsel-tree': { garland: 'beads', icicles: 'sparkles', clips: 'paperclip', 'tabletop-tree': 'xmas-tree', lights: 'bulb', 'tree-skirt': 'snowflake' },
    'christmas-kitchen': { 'velvet-bows': 'ribbon', 'removable-hooks': 'hook', 'tension-rod': 'ruler', 'faux-pine-garland': 'herb', 'timer-fairy-lights': 'bulb', 'mini-trees': 'evergreen', 'led-taper-candles': 'candle' },
    'coffee-bar': { caddy: 'basket', 'mug-tree': 'teacup', syrup: 'honey', espresso: 'coffee', cabinet: 'ice', station: 'file-box', 'syrup-rack': 'file-cabinet', 'cup-holder': 'cup-straw', frother: 'milk', grinder: 'gear', carafe: 'teapot' },
    'gevi-espresso': { 'dual-boiler': 'coffee', 'built-in-grinder': 'beans', 'semi-auto': 'gear', 'starter-set': 'gift' },
    'hot-cocoa-bar': { 'bella-slow-cooker': 'pot', 'magnifique-slow-cooker': 'fondue', mugs: 'coffee', organizer: 'file-box', 'topping-jars': 'honey', 'syrup-pumps': 'lotion' },
    'january-reset': { hangers: 'coat', 'hanging-shelves': 'tshirt', 'over-door': 'door', 'vacuum-bags': 'package', 'pantry-door': 'can', containers: 'jar', 'under-sink': 'sponge', 'cabinet-shelves': 'plate', 'shelf-risers': 'teacup', 'lid-organizer': 'pot', 'over-toilet': 'toilet', 'tank-tray': 'soap' },
    'kitchen-countertop-decor': { riser: 'wood', crock: 'cutlery', oil: 'olive', carafe: 'teapot', candles: 'candle', mats: 'yarn' },
    'moody-bedroom': { 'bow-holders': 'ribbon', 'brass-tapers': 'candle', hurricane: 'diya', flameless: 'sparkles', 'velvet-duvet': 'bed', satin: 'zzz' },
    'small-apartment': { rug: 'yarn', throw: 'ewe', baskets: 'basket', sconces: 'bulb', mirror: 'mirror' },
    'small-bathroom': { 'over-toilet': 'toilet', 'tp-basket': 'paper-roll', 'rug-set': 'yarn', 'single-rug': 'footprints', 'boho-curtain': 'shower', 'ruffle-curtain': 'bathtub' },
    'spring-bedding': { 'linen-duvet': 'bed', 'cotton-duvet': 'cloud', quilt: 'blossom', waffle: 'waffle', sheets: 'herb', shams: 'feather' },
    'spring-decor': { tulips: 'tulip', vases: 'amphora', wreath: 'leaf', pillows: 'blossom', 'shower-linen': 'shower', 'shower-washable': 'bathtub' },
    'sugar-cookie-latte': { 'almond-extract': 'chestnut', 'pump-bottle': 'lotion', coffee: 'beans', sprinkles: 'confetti', 'oat-milk': 'milk', frother: 'cyclone' },
    'two-season-coffee-bar': { organizer: 'file-box', carafe: 'teapot', 'syrup-rack': 'file-cabinet', cabinet: 'plug' },
    'valentines-porch': { wreath: 'heart-ribbon', 'door-sign': 'wave', 'porch-sign': 'wood', doormat: 'heart', garland: 'cherries', pillows: 'two-hearts' },
    'valentine-gifts': { 'heated-throw': 'ewe', frother: 'milk', 'heart-waffle': 'waffle', 'bed-tray': 'wood', 'mug-warmer': 'coffee', 'candle-lamp': 'candle', diffuser: 'cloud', 'couple-mugs': 'two-hearts' }
  };
  var pageIcons = ICONS[slug] || {};
  var TINTS = ['#FBE3E1', '#E3EEF7', '#EDE6F5', '#E4F1E4', '#FFF3D6', '#E1F0E6', '#FDEBDD'];
  var n = 0;

  [].forEach.call(lists, function (list) {
    list.classList.add('grid');
    [].forEach.call(list.querySelectorAll('article.product'), function (p) {
      var btns = p.querySelectorAll('a.btn');
      var h3 = p.querySelector('h3');
      if (!btns.length || !h3) return;
      var first0 = btns[0];
      var tile = document.createElement('a');
      tile.className = 'ph';
      tile.href = first0.href;
      tile.target = '_blank';
      tile.rel = first0.rel || 'nofollow sponsored noopener noreferrer';
      // Every button reads the same, so screen readers also get the product name.
      var pname = h3.textContent.trim();
      p.setAttribute('data-name', pname);
      [].forEach.call(btns, function (b) { b.setAttribute('aria-label', b.textContent.trim() + ': ' + pname); });
      tile.setAttribute('aria-label', first0.textContent.trim() + ': ' + pname);
      tile.style.setProperty('--tint', TINTS[n++ % TINTS.length]);
      var photo = p.getAttribute('data-img');
      if (photo) {
        // A real product photo (data "img") replaces the icon.
        tile.classList.add('has-photo');
        tile.innerHTML = '<img class="photo" src="' + photo + '" alt="' + h3.textContent.trim().replace(/"/g, '&quot;') +
          '" loading="lazy" decoding="async">';
      } else {
        tile.innerHTML = '<span class="ic"><img src="/assets/icons/' + (p.getAttribute('data-icon') || pageIcons[p.id] || 'gift') +
          '.svg" alt="" width="64" height="64" loading="lazy" decoding="async"></span>';
      }

      var body = document.createElement('div');
      body.className = 'body';
      body.appendChild(h3);
      var facts = p.querySelector('ul.facts');
      var first = facts && facts.querySelector('li');
      if (first) {
        var bf = document.createElement('p');
        bf.className = 'bf';
        bf.innerHTML = first.innerHTML;
        first.parentNode.removeChild(first);
        body.appendChild(bf);
      }
      if (facts && facts.children.length) {
        var more = document.createElement('details');
        more.innerHTML = '<summary>Why it works</summary>';
        more.appendChild(facts);
        body.appendChild(more);
      }
      var row = document.createElement('div');
      row.className = 'btns';
      [].forEach.call(btns, function (b) { row.appendChild(b); });
      body.appendChild(row);
      p.insertBefore(tile, p.firstChild);
      p.appendChild(body);
      p.classList.add('is-tile');
    });
  });

  // Move the first set of picks (its heading, any intro line, and a tip right after it)
  // up under the disclosure. Pages whose picks sit inside room sections stay as they are.
  var picks = lists[0];
  var disclosure = main.querySelector(':scope > .disclosure');
  if (!disclosure || picks.parentNode !== main) return;
  var head = picks.previousElementSibling;
  var block = [];
  while (head && head.tagName === 'P' && !head.classList.length) { block.unshift(head); head = head.previousElementSibling; }
  if (!head || head.tagName !== 'H2') return;
  block.unshift(head);
  block.push(picks);
  var tip = picks.nextElementSibling;
  if (tip && tip.classList.contains('tip')) block.push(tip);
  var at = disclosure;
  block.forEach(function (el) { at.parentNode.insertBefore(el, at.nextSibling); at = el; });
})();

/* ---------- Quick Shop funnel (all shop pages) ----------
   Goal: the reader sees picks on the first screen and every exit points to Amazon.
   - short disclosure line (full text one tap away)
   - "pick by your space" chips right under the headline
   - optional reader-is-the-hero headline per pick (data-win on the article)
   - "Opens on Amazon" under each pick's buttons
   - first 3 picks shown, the rest (later lists too) behind "Show more picks" when a page has more than 6
   - guide link only once, at the bottom
   - one sticky button to the top pick on Amazon */
(function () {
  var main = document.querySelector('main.content');
  if (!main || !main.querySelector('.products')) return;
  var isShop = !!main.querySelector(':scope > .hero');
  function whereTo(href) {
    return /amazon\.|amzn\.to|link\.amazon|urlgeni\.us\/amazon\//.test(href) ? 'Opens on Amazon' : "Opens on the brand's site";
  }
  if (isShop) document.body.classList.add('is-shop');

  // 1. Short disclosure, full text in a fold-out.
  var disc = isShop && main.querySelector(':scope > .disclosure');
  if (disc) {
    var full = disc.innerHTML;
    disc.innerHTML = '<span><b>Affiliate links:</b> I earn from qualifying purchases.</span>' +
      '<details><summary>How I pick</summary><p>' + full + '</p></details>';
    disc.classList.add('is-short');
  }

  // 2. "Pick by your space" chips under the headline.
  var hero = main.querySelector('.hero');
  var picker = main.querySelector('.picker');
  if (isShop && hero && picker) {
    var ph = picker.previousElementSibling;
    if (ph && ph.tagName === 'H2') ph.parentNode.removeChild(ph);
    picker.classList.add('chips');
    [].forEach.call(picker.querySelectorAll('.pick'), function (c) {
      var st = c.querySelector('strong');
      if (st) { c.title = c.textContent.replace(st.textContent, '').trim(); c.textContent = st.textContent; }
    });
    var lede = hero.querySelector('.lede');
    (lede || hero.querySelector('h1')).insertAdjacentElement('afterend', picker);
  }

  // 3 + 4. Hero headline per pick and the Amazon note under its buttons.
  [].forEach.call(main.querySelectorAll('article.product'), function (p) {
    var body = p.querySelector('.body') || p;
    var h3 = body.querySelector('h3');
    var win = p.getAttribute('data-win');
    if (win && h3 && !body.querySelector('.win')) {
      var w = document.createElement('p');
      w.className = 'win';
      w.textContent = win;
      h3.parentNode.insertBefore(w, h3);
      h3.classList.add('pname');
    }
    var row = body.querySelector('.btns');
    var out = row && row.querySelector('a[href^="http"]');
    if (out && !body.querySelector('.via')) {
      var v = document.createElement('p');
      v.className = 'via';
      v.textContent = whereTo(out.href);
      row.insertAdjacentElement('afterend', v);
    }
    var ml = p.querySelector(':scope > .more-link');
    if (ml) body.appendChild(ml);
  });

  // Home page: same slim Prime line and one-per-row picks on phones as the shops.
  if (!isShop && main.querySelector('.home-hero')) {
    document.body.classList.add('is-home');
    var homePrime = main.querySelector('.prime-inline');
    if (homePrime) homePrime.classList.add('is-compact');
  }

  if (!isShop) return;

  // 4b. Price band on each pick ("Under $25 · Opens on Amazon") with the time Amazon was
  // checked. Bands come from assets/prices.js (twice-daily Amazon check) and are hidden
  // entirely once that data is over 24 hours old (Amazon's price display rules).
  var P = window.YCN_PRICES;
  var at = P && P.at && new Date(P.at);
  if (at && !isNaN(at) && Date.now() - at.getTime() < 24 * 3600 * 1000) {
    var when = at.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    var shownBands = 0;
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    [].forEach.call(main.querySelectorAll('article.product'), function (p) {
      // Deep links (link.amazon) carry no ASIN, so the pick's data-asin comes first.
      var a = p.querySelector('.btns a[href*="amazon.com/dp/"]');
      var m = p.getAttribute('data-asin') ? [0, p.getAttribute('data-asin')] : a && a.href.match(/\/dp\/([A-Z0-9]{10})/);
      if (!m) return;
      var b = P.bands[m[1]];
      var r = P.ranks && P.ranks[m[1]];
      var d = P.deals && P.deals[m[1]];
      var v = p.querySelector('.via');
      if (!v || !(b || r || d)) return;
      // Real Amazon category rank, only when top 10, on the product-name line.
      if (r && r[0] <= 10) {
        var nm = p.querySelector('.pname') || p.querySelector('h3');
        if (nm) nm.insertAdjacentHTML('beforeend', ' <span class="proof">· #' + r[0] + ' in ' + esc(r[1]) + '</span>');
      } else r = null;
      if (!b && !d && !r) return;
      // One price line: "Under $25 on Amazon · Year-end deal", then the as-of time.
      var line = b ? '<b class="band">' + b + '</b> on Amazon' : esc(v.textContent);
      if (d) line += ' · <b class="deal">' + esc(d) + '</b>';
      v.innerHTML = line + '<span class="checked">Amazon info as of ' + when + '</span>';
      shownBands++;
    });
    var foot = shownBands && document.querySelector('.site-foot p');
    if (foot) foot.insertAdjacentHTML('beforeend', ' Product prices and availability are accurate as of the date/time indicated and are subject to change. Any price and availability information displayed on Amazon at the time of purchase will apply to the purchase of the product.');
  }

  // 5. Show the first 3 picks; fold the rest behind one button. When a page has more
  // than 6 picks across several lists (e.g. core picks + add-ons), the later lists fold
  // too, with their headings and intro lines. Room-section pages stay as they are.
  var lists = [].slice.call(main.querySelectorAll('.products')).filter(function (l) { return !l.closest('.room-sec'); });
  var first = lists[0];
  var total = 0;
  lists.forEach(function (l) { total += l.querySelectorAll(':scope > article.product').length; });
  if (first && total > 6) {
    var items = [].slice.call(first.querySelectorAll(':scope > article.product'));
    var rest = items.slice(3);
    var count = rest.length;
    lists.slice(1).forEach(function (l) {
      var block = [l];
      var h = l.previousElementSibling;
      while (h && h.tagName === 'P' && !h.classList.length) { block.unshift(h); h = h.previousElementSibling; }
      if (h && h.tagName === 'H2') block.unshift(h);
      var tip = l.nextElementSibling;
      if (tip && tip.classList.contains('tip')) block.push(tip);
      rest = rest.concat(block);
      count += l.querySelectorAll(':scope > article.product').length;
    });
    if (count) {
      if (items.length > 3) first.classList.add('top3');
      rest.forEach(function (el) { el.hidden = true; });
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn alt more-picks';
      more.textContent = 'Show ' + count + ' more picks';
      more.addEventListener('click', function () {
        rest.forEach(function (el) { el.hidden = false; });
        more.remove();
      });
      first.insertAdjacentElement('afterend', more);
      // A chip or link that points at a folded pick or section opens the fold first.
      function reveal() {
        var id = decodeURIComponent(location.hash.slice(1));
        var t = id && document.getElementById(id);
        if (t && more.isConnected && rest.some(function (el) { return el === t || el.contains(t); })) { more.click(); t.scrollIntoView(); }
      }
      window.addEventListener('hashchange', reveal);
      reveal();
    }
  }

  // 5b. The first list's heading becomes a slim label on phones, so the first buy button
  // lands on the first screen.
  if (first && first.previousElementSibling && first.previousElementSibling.tagName === 'H2') first.previousElementSibling.classList.add('first-head');

  // 6. Guide link once, at the very end of the page content.
  var guides = [].slice.call(main.querySelectorAll('.guide'));
  if (guides.length > 1) guides.slice(0, -1).forEach(function (g) { g.remove(); });
  else if (guides.length === 1) main.appendChild(guides[0]);

  // 6b. Prime trial: one slim line after all the picks, not a big box between them.
  var prime = main.querySelector('.prime-inline');
  if (prime) {
    prime.classList.add('is-compact');
    var lastGuide = main.querySelector('.guide');
    var anchor = lastGuide && lastGuide.previousElementSibling && lastGuide.previousElementSibling.tagName === 'P' ? lastGuide.previousElementSibling : lastGuide;
    if (anchor && anchor.previousElementSibling && anchor.previousElementSibling.tagName === 'H2') anchor = anchor.previousElementSibling;
    if (anchor) main.insertBefore(prime, anchor); else main.appendChild(prime);
  }

  // 7. One sticky button: the top pick, on Amazon.
  var sticky = document.querySelector('.sticky');
  var top = main.querySelector('article.product:not([hidden])');
  var topBtn = top && top.querySelector('.btns a.btn, a.btn');
  if (sticky && topBtn) {
    var t = top.querySelector('.win') || top.querySelector('h3');
    sticky.innerHTML = '';
    var a = document.createElement('a');
    a.className = 'btn';
    a.href = topBtn.href;
    a.rel = topBtn.rel || 'sponsored nofollow noopener';
    a.target = '_blank';
    // The button text is the same on every pick, so the small line carries the benefit and
    // data-product tells analytics which product was tapped.
    a.setAttribute('data-product', (top.getAttribute('data-name') || (top.querySelector('h3') || {}).textContent || '').trim());
    var big = document.createElement('span'), small = document.createElement('small');
    big.textContent = topBtn.textContent.trim();
    small.textContent = 'Top pick · ' + (t ? t.textContent.trim() : whereTo(topBtn.href));
    a.appendChild(big); a.appendChild(small);
    if (t) a.setAttribute('aria-label', topBtn.textContent.trim() + ': ' + t.textContent.trim() + ' (' + whereTo(topBtn.href).toLowerCase() + ')');
    sticky.appendChild(a);
    sticky.classList.add('is-one');
    // Hide the sticky copy while the real top-pick button is on screen, so it never covers it.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        sticky.classList.toggle('is-hidden', es[0].isIntersecting);
      }, { threshold: 0.6 }).observe(topBtn);
    }
  }
})();
