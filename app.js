/* ══════════════════════════════════════════════════════════
   Leaf Track — microinteractions
   Each block is one contained moment: trigger · rules · feedback · loop
   ══════════════════════════════════════════════════════════ */

/* ── M1 · Nav scroll state ─────────────────────────────────
   Trigger  system, scrollY past 16px
   Rules    hysteresis so a 1px jitter can't flicker the bar
   Feedback the pill tightens, opaques, gains a shadow
   Loop     open, follows the page for its lifetime            */
(() => {
  const nav = document.getElementById('nav');
  if (!nav) return;
  let stuck = false;
  const sync = () => {
    const y = scrollY;
    if (!stuck && y > 16) { stuck = true; nav.classList.add('is-stuck'); }
    else if (stuck && y < 8) { stuck = false; nav.classList.remove('is-stuck'); }
  };
  addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  sync();
})();

/* ── M3 · Language MODE ────────────────────────────────────
   Trigger  manual, the EN / ID buttons
   Rules    one mode at a time; persisted; <html lang> follows
   Feedback aria-pressed + a tinted pill — never colour alone
   Loop     long, the choice survives reloads                  */
const lang = (() => {
  const KEY = 'leaftrack:lang';
  const buttons = [...document.querySelectorAll('[data-set-lang]')];
  let current = 'en';

  const apply = (next) => {
    current = next === 'id' ? 'id' : 'en';
    document.documentElement.lang = current;
    document.documentElement.dataset.lang = current;

    for (const el of document.querySelectorAll('[data-en]')) {
      const copy = el.dataset[current];
      if (copy != null) el.innerHTML = copy;
    }
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.setLang === current));
    try { localStorage.setItem(KEY, current); } catch {}
    document.dispatchEvent(new CustomEvent('langchange', { detail: current }));
  };

  for (const b of buttons) b.addEventListener('click', () => apply(b.dataset.setLang));

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch {}
  apply(saved || (navigator.language?.startsWith('id') ? 'id' : 'en'));

  return { get current() { return current; } };
})();

/* ── M5 · Hero mosaic, long loop ───────────────────────────
   Trigger  system on a 4s timer; manual on hover / focus
   Rules    exactly one tile is active
   Feedback gradient edge, lift, assignee + status read-out
   Loop     the auto-advance stops for good the first time the
            visitor points at a tile — they have taken over,
            and a carousel that keeps moving under the cursor
            is the thing everybody hates about carousels       */
(() => {
  const mosaic = document.getElementById('mosaic');
  if (!mosaic) return;
  const tiles = [...mosaic.querySelectorAll('.tile')];
  if (!tiles.length) return;

  /* The names, avatars and statuses are in the markup, and CSS shows them on
     hover — this block only advances the highlight and then gets out of the
     way. Nothing here is load-bearing for reading the page. */
  let i = Math.max(0, tiles.findIndex((t) => t.classList.contains('is-active')));
  const show = (n) => {
    tiles[i].classList.remove('is-active');
    i = (n + tiles.length) % tiles.length;
    tiles[i].classList.add('is-active');
  };
  show(i);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer = reduced ? 0 : setInterval(() => show(i + 1), 4000);

  for (const tile of tiles) {
    tile.addEventListener('pointerenter', () => {
      if (timer) { clearInterval(timer); timer = 0; }
      show(tiles.indexOf(tile));
    });
  }
})();

/* ── M12 · Pricing, packages from the app ─────────────────
   Trigger  system, once on load
   Rules    GET app.modelne.com/api/public/landing-packages —
            public, no credentials, CORS allow-listed by the app's
            LANDING_ORIGINS. The app decides which packages show
            (max 3) and in what order; this block only draws them.
   Feedback the default cards dim while the request is out
   Failure  network error, non-2xx, bad JSON, or an empty list
            all leave the default cards in place — a pricing
            section must never render blank
   Every string lands in data-en / data-id and goes through the
   language MODE (M3), which writes innerHTML — so everything
   from the API is HTML-escaped first. Admin-typed names are
   data, not markup.                                          */
(() => {
  const section = document.getElementById('pricing');
  const list = document.getElementById('plans');
  if (!section || !list || !section.dataset.src || !('fetch' in window)) return;

  const SIGNUP = section.dataset.signup || 'https://app.modelne.com/register';
  const TYPES = new Set(['demo', 'free', 'paid', 'contact']);
  const ARROW = '<svg class="btn__arrow" width="22" height="14" viewBox="0 0 22 14" fill="none" aria-hidden="true"><path d="M1 7h19m0 0-6-6m6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
  // Rupiah reads as "Rp149.000" in both languages, the way the default cards show it
  const idr = (n) => new Intl.NumberFormat('id-ID',
    { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n).replace(/\s/g, '');
  const safeUrl = (u) => {
    try { const url = new URL(u); return url.protocol === 'https:' ? url.href : null; }
    catch { return null; }
  };

  // one bilingual string → an element the language MODE can switch
  const el = (tag, cls, copy) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (copy) {
      n.dataset.en = esc(copy.en);
      n.dataset.id = esc(copy.id ?? copy.en);
      n.innerHTML = n.dataset[lang.current];
    }
    return n;
  };
  const both = (f) => ({ en: f('en'), id: f('id') });

  // "/ user / month" for 30-day periods, like the app; otherwise days
  const period = (days, l) => days === 30
    ? (l === 'id' ? 'bulan' : 'month')
    : (l === 'id' ? `${days} hari` : `${days} days`);

  function card(p) {
    const seats = num(p.seats), gb = num(p.storagePerSeatGb), days = num(p.periodDays);
    const price = num(p.price), min = num(p.minSeats);
    const name = { en: p.name?.en || p.type, id: p.name?.id || p.name?.en || p.type };
    let amount, per, cta, href = SIGNUP, features = [];

    if (p.type === 'demo') {
      amount = { en: 'Free', id: 'Gratis' };
      if (days) per = both((l) => (l === 'id' ? `selama ${days} hari` : `for ${days} days`));
      cta = { en: 'Start Demo', id: 'Mulai Demo' };
      features.push({ en: 'For every new Studio', id: 'Untuk setiap Studio baru' });
      if (seats) features.push(both((l) => (l === 'id' ? `Hingga ${seats} pengguna` : `Up to ${seats} users`)));
      features.push({ en: 'All features', id: 'Semua fitur' });
      if (seats && gb) features.push(both((l) => (l === 'id' ? `${seats * gb} GB penyimpanan` : `${seats * gb} GB storage`)));
    } else if (p.type === 'free') {
      amount = both((l) => idr(0, l));
      per = { en: 'no end date', id: 'tanpa batas waktu' };
      cta = { en: 'Sign Up Free', id: 'Daftar Gratis' };
      features.push(seats === 1 || !seats
        ? { en: 'Owner only', id: 'Hanya Owner' }
        : both((l) => (l === 'id' ? `Hingga ${seats} pengguna` : `Up to ${seats} users`)));
      features.push({ en: 'All features', id: 'Semua fitur' });
      if (gb) features.push(both((l) => (l === 'id' ? `${gb * (seats || 1)} GB penyimpanan` : `${gb * (seats || 1)} GB storage`)));
    } else if (p.type === 'paid') {
      if (price == null) return null; // a paid card without a price is worse than none
      amount = both((l) => idr(price, l));
      per = both((l) => (l === 'id' ? `/ pengguna / ${period(days || 30, l)}` : `/ user / ${period(days || 30, l)}`));
      cta = { en: 'Subscribe', id: 'Berlangganan' };
      const from = min || 1;
      features.push(both((l) => (l === 'id'
        ? `Mulai ${from} pengguna, tambah sesuai kebutuhan tim`
        : `From ${from} user${from > 1 ? 's' : ''}, add as your team grows`)));
      if (gb) features.push(both((l) => (l === 'id'
        ? `${gb} GB per pengguna, dipakai bersama satu Studio`
        : `${gb} GB per user, shared across the Studio`)));
      features.push(!days || days === 30
        ? { en: 'Billed monthly', id: 'Ditagih bulanan' }
        : both((l) => (l === 'id' ? `Ditagih setiap ${days} hari` : `Billed every ${days} days`)));
      features.push({ en: 'A receipt for every payment', id: 'Kuitansi untuk setiap pembayaran' });
    } else { // contact
      href = safeUrl(p.contactUrl);
      if (!href) return null;
      amount = { en: 'Custom', id: 'Kustom' };
      per = { en: 'tailored to your studio', id: 'disesuaikan untuk studio Anda' };
      cta = { en: 'Contact Us', id: 'Hubungi Kami' };
    }

    const featured = p.type === 'paid';
    const li = el('li', `plan${featured ? ' plan--featured' : ''}`);
    li.dataset.type = p.type;
    if (featured) li.append(el('span', 'plan__badge', { en: 'For teams', id: 'Untuk tim' }));
    li.append(el('h3', 'plan__name', name));
    if (p.description?.en || p.description?.id) {
      li.append(el('p', 'plan__pitch', { en: p.description.en || p.description.id, id: p.description.id || p.description.en }));
    }
    const priceRow = el('p', 'plan__price');
    priceRow.append(el('span', 'plan__amount', amount));
    if (per) priceRow.append(el('span', 'plan__per', per));
    li.append(priceRow);

    const a = el('a', `btn ${featured ? 'btn--grad' : 'btn--ghost'} plan__cta`);
    a.href = href;
    if (p.type === 'contact') { a.target = '_blank'; a.rel = 'noopener'; }
    a.append(el('span', '', cta));
    if (featured) a.insertAdjacentHTML('beforeend', ARROW);
    li.append(a);

    if (features.length) {
      const ul = el('ul', 'plan__features');
      ul.setAttribute('role', 'list');
      for (const f of features) ul.append(el('li', '', f));
      li.append(ul);
    }
    return li;
  }

  list.setAttribute('aria-busy', 'true');
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 8000);

  fetch(section.dataset.src, { credentials: 'omit', signal: ctrl.signal, headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((body) => {
      const cards = (Array.isArray(body?.packages) ? body.packages : [])
        .filter((p) => p && TYPES.has(p.type))
        .slice(0, 3)
        .map(card)
        .filter(Boolean);
      if (cards.length) list.replaceChildren(...cards);
    })
    .catch(() => { /* keep the default cards — see Failure above */ })
    .finally(() => { clearTimeout(timeout); list.setAttribute('aria-busy', 'false'); });
})();

/* ── M7 · Live demo dropzone ───────────────────────────────
   Trigger  manual — drag-and-drop (invisible) AND a visible
            "Choose a file" button, because a gesture with no
            visible twin is a feature nobody finds
   Rules    validate.js — GLB/FBX, ≤10MB, boundary inclusive
   Feedback one live region; honest progress driven by bytes
            actually read, never a decorative timer
   Modes    idle · over · reading · ready · error, each one
            visually distinct and announced in text            */
(() => {
  const drop = document.getElementById('drop');
  if (!drop) return;

  const { validateFile, t } = window.LeafTrackRules;

  const input  = document.getElementById('dropInput');
  const status = document.getElementById('dropStatus');
  const bar    = document.getElementById('dropBar');

  const setState = (state, message = '') => {
    drop.dataset.state = state;
    status.textContent = message;
  };

  let depth = 0; // dragenter/dragleave fire per child; count them
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };

  drop.addEventListener('dragenter', (e) => { stop(e); if (++depth === 1) setState('over'); });
  drop.addEventListener('dragover', stop);
  drop.addEventListener('dragleave', (e) => { stop(e); if (--depth <= 0) { depth = 0; setState('idle'); } });
  drop.addEventListener('drop', (e) => {
    stop(e); depth = 0;
    accept(e.dataTransfer?.files?.[0]);
  });

  /* the visible affordance is a <label for>, not a button — one control,
     one tab stop, and it still works with JS off */
  input.addEventListener('change', () => accept(input.files?.[0]));

  function accept(file) {
    if (!file) return setState('idle');

    const verdict = validateFile(file, lang.current);
    if (!verdict.ok) {
      bar.style.width = '0%';
      return setState('error', verdict.message);
    }

    setState('reading', t(lang.current, 'reading', file.name));
    bar.style.width = '0%';

    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (e.lengthComputable) bar.style.width = `${(e.loaded / e.total) * 100}%`;
    };
    reader.onerror = () => setState('error', `Couldn't read ${file.name} — the browser blocked it. Try dropping it again, or pick it with the button.`);
    reader.onload = () => {
      bar.style.width = '100%';
      setState('ready', t(lang.current, 'ok', file.name));
    };
    reader.readAsArrayBuffer(file);
  }
})();

/* ── M8 · Scroll reveal ────────────────────────────────────
   Trigger  system, element crosses 12% into view
   Rules    fires once per element, then unobserves
   Feedback 18px rise + fade, staggered by position in group
   Loop     closed — a reveal that replays on every scroll-by
            is an animation, not a signal

   Nothing is hidden by CSS. This script hides the elements that are
   below the fold, one frame before it starts watching them. If the
   script never runs — blocked, errored, an old browser — the page is
   simply plain and completely readable, which is the only acceptable
   failure mode for content. An earlier version gated the hiding on a
   `.js` class set inline in <head>; that lied, because inline script
   runs in situations where the deferred script does not. */
(() => {
  const items = [...document.querySelectorAll('.reveal')];
  if (!items.length || !('IntersectionObserver' in window)) return;

  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      io.unobserve(entry.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -40px' });

  for (const el of items) {
    // already on screen: leave it alone, there is nothing to reveal
    if (el.getBoundingClientRect().top < innerHeight) continue;

    // stagger index within the nearest group, so cards ripple in order
    if (!el.style.getPropertyValue('--i')) {
      const siblings = [...(el.parentElement?.children || [])].filter((n) => n.classList.contains('reveal'));
      el.style.setProperty('--i', String(Math.min(siblings.indexOf(el), 5)));
    }
    el.classList.add('reveal--pending');
    io.observe(el);
  }
})();
