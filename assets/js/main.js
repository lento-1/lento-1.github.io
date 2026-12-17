/* Lento 1.0 page behaviour: theme, TOC, reveal, hero, tabs, rollouts, context demo, lightbox, KaTeX. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;

  /* ---------- day / night ---------- */
  const label = $('#themeLabel');
  const syncLabel = () => { label.textContent = root.dataset.theme === 'dark' ? 'Night' : 'Day'; };
  syncLabel();
  $('#themeToggle').addEventListener('click', () => {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = t; localStorage.setItem('lento-theme', t); syncLabel();
  });

  /* ---------- header over hero, TOC visibility, progress ---------- */
  const header = $('#siteHeader'), toc = $('#toc'), hero = $('#top'), prog = $('#tocProgress');
  const onScroll = () => {
    const past = scrollY > hero.offsetHeight - 70;
    header.classList.toggle('on-hero', !past);
    toc.classList.toggle('show', past);
    const max = document.documentElement.scrollHeight - innerHeight;
    prog.style.width = (Math.max(0, scrollY - hero.offsetHeight) / Math.max(1, max - hero.offsetHeight) * 100) + '%';
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // mobile / narrow TOC dropdown
  const tocBtn = $('#tocBtn');
  tocBtn.addEventListener('click', e => { e.stopPropagation(); const o = !toc.classList.contains('open'); toc.classList.toggle('open', o); tocBtn.setAttribute('aria-expanded', o); });
  document.addEventListener('click', e => { if (!toc.contains(e.target)) { toc.classList.remove('open'); tocBtn.setAttribute('aria-expanded', false); } });
  $$('#toc a').forEach(a => a.addEventListener('click', () => toc.classList.remove('open')));

  // scroll spy: the active entry is the last section whose top passed 35% of the viewport
  const links = $$('#toc a');
  const targets = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const spy = () => {
    const line = innerHeight * 0.35;
    let cur = targets[0];
    targets.forEach(t => { if (t.getBoundingClientRect().top < line) cur = t; });
    links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur.id));
    // keep the parent "Performance" lit while inside a subsection
    const sub = links.find(a => a.classList.contains('active'));
    if (sub && sub.closest('li li')) sub.closest('ol').previousElementSibling.classList.add('active');
  };
  addEventListener('scroll', spy, { passive: true }); spy();

  /* ---------- reveal on scroll ---------- */
  const rio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((n, i) => { n.style.transitionDelay = (i % 3) * 70 + 'ms'; rio.observe(n); });

  /* ---------- hero slideshows (top-left & top-right) ---------- */
  $$('.hero-slide').forEach(fig => {
    const n = +fig.dataset.n, interval = +fig.dataset.interval || 1600;
    const tpl = fig.dataset.slides;
    const srcs = Array.from({ length: n }, (_, i) => tpl.replace('{i}', i + 1));
    srcs.forEach(s => { const im = new Image(); im.src = s; });
    const imgs = [ $('.slide-a', fig), $('.slide-b', fig) ];
    const dotsBox = $('.hero-dots', fig);
    dotsBox.innerHTML = '<i></i>'.repeat(n);
    const dots = $$('i', dotsBox);
    let idx = 0, front = 0, timer = null;
    imgs[0].src = srcs[0]; imgs[0].classList.add('active');
    dots[0].classList.add('on');
    const step = () => {
      idx = (idx + 1) % n;
      const back = 1 - front;
      imgs[back].src = srcs[idx];
      imgs[back].classList.add('active');
      imgs[front].classList.remove('active');
      front = back;
      dots.forEach((d, j) => d.classList.toggle('on', j === idx));
    };
    const start = () => { if (!timer) timer = setInterval(step, interval); };
    const stop = () => { clearInterval(timer); timer = null; };
    new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? start() : stop()), { threshold: 0.1 }).observe(fig);
  });

  /* ---------- Keep Row-2 hero Typing 2-A & 2-B tightly synchronized ---------- */
  const heroTypeA = $('#heroTypeA'), heroTypeB = $('#heroTypeB');
  if (heroTypeA && heroTypeB) {
    let syncing = false;
    const lockAB = () => {
      if (syncing || heroTypeA.readyState < 2 || heroTypeB.readyState < 2) return;
      if (Math.abs(heroTypeA.currentTime - heroTypeB.currentTime) > 0.18) {
        syncing = true;
        heroTypeB.currentTime = heroTypeA.currentTime;
        setTimeout(() => { syncing = false; }, 200);
      }
    };
    heroTypeA.addEventListener('seeked', lockAB);
    setInterval(lockAB, 1200);
  }

  /* ---------- Smooth jump with layout-shift correction (Play with Lento & Lento Piano) ---------- */
  $$('a[href="#play-with-lento"], a[href="#lento-piano"]').forEach(link => {
    link.addEventListener('click', e => {
      const id = link.getAttribute('href');
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      history.replaceState(null, '', id);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => {
        if (Math.abs(target.getBoundingClientRect().top - 76) > 48) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 520);
    });
  });

  /* ---------- 6.2 Autoplay muted capability videos in view ---------- */
  const capVids = $$('video[data-autoplay-inview]');
  if (capVids.length) {
    const vio = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) e.target.play().catch(() => {});
      else e.target.pause();
    }), { threshold: 0.25 });
    capVids.forEach(v => vio.observe(v));
  }

  /* ---------- 6.4 Real-world demo gallery: platform filter + speed control ---------- */
  const rwGallery = $('#rwGallery');
  if (rwGallery) {
    let rwRate = 4;
    const applyRwRate = v => { v.defaultPlaybackRate = rwRate; v.playbackRate = rwRate; };
    $$('video', rwGallery).forEach(v => {
      applyRwRate(v);
      v.addEventListener('loadedmetadata', () => applyRwRate(v));
      v.addEventListener('play', () => applyRwRate(v));
    });
    $$('#rwPlatformSeg button').forEach(btn => btn.addEventListener('click', () => {
      const plat = btn.dataset.plat;
      $$('#rwPlatformSeg button').forEach(b => b.setAttribute('aria-selected', b === btn));
      $$('.rw-demo', rwGallery).forEach(card => {
        const show = plat === 'all' || card.dataset.plat === plat;
        card.hidden = !show;
        if (!show) $('video', card).pause();
      });
    }));
    $$('#rwSpeedBar button').forEach(btn => btn.addEventListener('click', () => {
      rwRate = +btn.dataset.rate;
      $$('#rwSpeedBar button').forEach(b => b.setAttribute('aria-pressed', b === btn));
      $$('video', rwGallery).forEach(applyRwRate);
    }));
  }

  /* ---------- Part 8: Lento Plays Piano (default 3x speed) ---------- */
  const pianoVids = $$('video[data-piano-vid]');
  if (pianoVids.length) {
    let pianoRate = 3;
    const applyPianoRate = v => { v.defaultPlaybackRate = pianoRate; v.playbackRate = pianoRate; };
    pianoVids.forEach(v => {
      applyPianoRate(v);
      v.addEventListener('loadedmetadata', () => applyPianoRate(v));
      v.addEventListener('play', () => applyPianoRate(v));
    });
    $$('#pianoSpeedBar button').forEach(btn => btn.addEventListener('click', () => {
      pianoRate = +btn.dataset.rate;
      $$('#pianoSpeedBar button').forEach(b => b.setAttribute('aria-pressed', b === btn));
      pianoVids.forEach(applyPianoRate);
    }));
  }

  /* ---------- Play with Lento: interactive Plan A typewriter ---------- */
  const twForm = $('#twForm'), twInput = $('#twInput'), twCount = $('#twCount');
  const twStage = $('#twStage'), twHint = $('#twHint'), twReplay = $('#twReplay');
  if (twForm && twStage) {
    const MAX_LEN = 15;
    const ALLOWED_RE = /[^A-Z /,，;；|\\]/g;
    const SEP_RE = /[\s/,，;；|\\]+/;
    let speedMode = 'fast'; // 'fast' (4x) or 'full' (1x)
    let timers = [];
    let currentWord = 'LENTO';
    let hasAutoPlayed = false;

    const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
    const sanitize = raw => {
      const upper = raw.toUpperCase();
      const stripped = upper.replace(ALLOWED_RE, '');
      const cleaned = stripped.slice(0, MAX_LEN);
      const dropped = stripped.length !== upper.length;
      return { cleaned, dropped };
    };
    const updateCounter = () => {
      twCount.textContent = `${twInput.value.length} / ${MAX_LEN}`;
    };
    const srcFor = ch => speedMode === 'full' ? `assets/video/letters_full/${ch}.mp4?v=2` : `assets/video/letters/${ch}.mp4?v=3`;
    const blobCache = new Map();
    let runId = 0;

    const loadBlobUrl = url => {
      if (blobCache.has(url)) return blobCache.get(url);
      const p = fetch(url)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(b => URL.createObjectURL(b))
        .catch(() => url); // graceful fallback to direct URL
      blobCache.set(url, p);
      return p;
    };

    const startPlay = (tile, vid, restart = false) => {
      tile.dataset.state = 'writing';
      vid.playbackRate = speedMode === 'full' ? 1 : 2.0;
      const tryPlay = () => {
        if (restart && vid.readyState >= 1) {
          try { vid.currentTime = 0; } catch (_) {}
        }
        const p = vid.play();
        if (p && p.catch) p.catch(() => {});
      };
      if (vid.readyState >= 2) {
        tryPlay();
      } else {
        vid.addEventListener('canplay', tryPlay, { once: true });
      }
    };

    const playWord = raw => {
      clearTimers();
      const myRun = ++runId;
      const { cleaned, dropped } = sanitize(raw);
      twInput.value = cleaned;
      updateCounter();
      const lines = cleaned.split(SEP_RE).filter(Boolean);
      if (!lines.length) {
        twHint.textContent = 'Enter at least one English letter (A–Z).';
        twStage.innerHTML = '<p class="tw-empty">Type a word above and press Write.</p>';
        return;
      }
      twHint.textContent = dropped ? 'Only A–Z and line-break separators (space, /, ,) are supported (up to 15 chars).' : '';
      currentWord = cleaned.trim();
      twStage.innerHTML = '';
      twStage.style.setProperty('--tw-cols', Math.max(5, ...lines.map(l => l.length)));

      const tiles = [];
      for (const line of lines) {
        const row = document.createElement('div');
        row.className = 'tw-row';
        for (const ch of line) {
          const tile = document.createElement('div');
          tile.className = 'tw-tile';
          tile.dataset.ch = ch;
          tile.dataset.state = 'waiting';
          tile.title = `Click to replay "${ch}"`;
          tile.innerHTML = `<video muted playsinline preload="auto"></video><span class="tw-char">${ch}</span><span class="tw-status">writing…</span>`;
          const vid = $('video', tile);
          vid.muted = true;
          vid.addEventListener('ended', () => { tile.dataset.state = 'done'; });
          tile.addEventListener('click', () => startPlay(tile, vid, true));
          row.appendChild(tile);
          tiles.push({ tile, vid, url: srcFor(ch) });
        }
        twStage.appendChild(row);
      }

      // Deduplicated parallel HTTP/2 fetch into RAM Blob URLs (bypasses browser 6-stream <video> throttle)
      const uniqueUrls = [...new Set(tiles.map(t => t.url))];
      Promise.all(uniqueUrls.map(u => loadBlobUrl(u).then(b => [u, b]))).then(pairs => {
        if (myRun !== runId) return;
        const map = Object.fromEntries(pairs);
        tiles.forEach(({ vid, url }) => { vid.src = map[url]; });
        const staggerMs = speedMode === 'full' ? 150 : 0;
        tiles.forEach(({ tile, vid }, i) => {
          if (staggerMs === 0) {
            startPlay(tile, vid, false);
          } else {
            const id = setTimeout(() => startPlay(tile, vid, false), i * staggerMs);
            timers.push(id);
          }
        });
      });
    };

    twInput.addEventListener('input', () => {
      const { cleaned, dropped } = sanitize(twInput.value);
      if (cleaned !== twInput.value) twInput.value = cleaned;
      updateCounter();
      twHint.textContent = dropped ? 'Letters A–Z and line-break separators (space, /, ,) only (max 15 chars).' : '';
    });
    twForm.addEventListener('submit', e => { e.preventDefault(); playWord(twInput.value); });
    twReplay.addEventListener('click', () => playWord(twInput.value || currentWord));
    $$('.tw-presets button').forEach(btn => btn.addEventListener('click', () => playWord(btn.dataset.word)));
    $$('.tw-speed button').forEach(btn => btn.addEventListener('click', () => {
      speedMode = btn.dataset.speed;
      $$('.tw-speed button').forEach(b => b.setAttribute('aria-pressed', b === btn));
      playWord(twInput.value || currentWord);
    }));

    // Auto-play default "LENTO" once when scrolled into view
    new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting && !hasAutoPlayed) {
        hasAutoPlayed = true;
        playWord(currentWord);
      }
    }), { threshold: 0.25 }).observe(twStage);
    updateCounter();
  }

  /* ---------- disabled links ---------- */
  $$('[data-soon]').forEach(a => { a.title = 'Coming soon'; a.addEventListener('click', e => e.preventDefault()); });

  /* ---------- Min ARI primitive explorer ---------- */
  const API = {
    ground: ['Visual localization. Resolve a language query to a point in a chosen camera view.', 'r = robo.ground(query="rim of bowl", camera="wrist")'],
    move_pose: ['Grounded reaching. Move the end-effector to a grounded target, optionally with an offset. Bimanual robots add an arm selector; mobile robots use navigate_to.', 'r = robo.move_pose(\n    target={"query": "open top of yellow-white mug",\n            "camera": "agentview", "offset_xyz": [0, 0, 0.05]},\n    gripper=0)'],
    move_delta: ['3D relative motion. Cartesian displacement (meters) and rotation vector (radians). Mobile counterparts: move_base and move_torso.', 'r = robo.move_delta(dxyz=[0.03, 0.00, -0.03], rotvec=[0, 0, 0])'],
    set_gripper: ['Gripper actuation, open or close.', 'r = robo.set_gripper(gripper=1, steps=30)'],
    finish: ['Task termination with a status and a short summary.', 'if r["state"].get("task_success", False):\n    robo.finish(status="success", summary="mug placed on plate")']
  };
  const detail = $('#apiDetail');
  if (detail) {
    const pick = k => {
      $$('#apiStrip button').forEach(b => b.setAttribute('aria-pressed', b.dataset.api === k));
      detail.innerHTML = `<b><code>${k}</code></b> ${API[k][0]}<pre>${API[k][1].replace(/</g, '&lt;')}</pre>`;
    };
    $$('#apiStrip button').forEach(b => { b.addEventListener('click', () => pick(b.dataset.api)); b.addEventListener('mouseenter', () => pick(b.dataset.api)); });
    pick('move_pose');
  }

  /* ---------- tabs (training data) ---------- */
  $$('#dataTabs button').forEach(b => b.addEventListener('click', () => {
    $$('#dataTabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    $$('#dataPanels .tab-panel').forEach(p => { p.hidden = p.dataset.panel !== b.dataset.tab; });
  }));

  /* ---------- scrubbable rollouts ---------- */
  $$('.rollout').forEach(fig => {
    const n = +fig.dataset.n, view = $('.ro-view', fig), img = $('img', view);
    const srcs = Array.from({ length: n }, (_, i) => fig.dataset.frames.replace('{i}', i + 1));
    srcs.forEach(s => { const im = new Image(); im.src = s; }); // preload
    const bar = document.createElement('div'); bar.className = 'ro-bar'; bar.innerHTML = '<i></i>'.repeat(n); view.appendChild(bar);
    const step = document.createElement('span'); step.className = 'ro-step'; view.appendChild(step);
    let cur = -1, auto = null, k = 0;
    const show = i => {
      if (i === cur) return; cur = i; img.src = srcs[i];
      $$('i', bar).forEach((x, j) => x.classList.toggle('on', j <= i));
      step.textContent = i === n - 1 ? 'done ✓' : `t = ${i + 1}`;
    };
    const fromX = x => { const r = view.getBoundingClientRect(); show(Math.max(0, Math.min(n - 1, Math.floor((x - r.left) / r.width * n)))); };
    const startAuto = () => { if (!auto) auto = setInterval(() => show(k = (k + 1) % n), 900); };
    const stopAuto = () => { clearInterval(auto); auto = null; };
    view.addEventListener('pointermove', e => { stopAuto(); fromX(e.clientX); });
    view.addEventListener('pointerdown', e => { stopAuto(); fromX(e.clientX); });
    view.addEventListener('pointerleave', () => { k = cur; startAuto(); });
    show(0);
    new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? startAuto() : stopAuto())).observe(view);
  });

  /* ---------- prefix-stacked context demo (illustrative sizes) ---------- */
  const SZ = { ins: 18, img: 46, st: 12, cell: 22 }, LIMIT = 760;
  const blk = (cls, w, extra = '') => `<span class="ctx-blk ${cls} ${extra}" style="width:${w}px"></span>`;
  function ctx(t) {
    $('#ctxTurnLabel').textContent = t;
    const scale = Math.min(1, ($('#ctxFull').clientWidth - 12) / LIMIT) || 1;
    // Full history: ℓ, then (o_k, s_k, a_k r_k) for k<t, then current o_t, s_t.
    let full = [], used = SZ.ins;
    full.push(['ins', SZ.ins, 'cached']);
    for (let k = 1; k < t; k++) { full.push(['img', SZ.img, 'cached'], ['st', SZ.st, 'cached'], ['cell', SZ.cell, k === t - 1 ? 'new' : 'cached']); used += SZ.img + SZ.st + SZ.cell; }
    full.push(['img', SZ.img, 'new'], ['st', SZ.st, 'new']); used += SZ.img + SZ.st;
    const over = used > LIMIT;
    if (over) { // truncation drops the oldest turns and breaks the cache for everything after ℓ
      let drop = used - LIMIT, i = 1;
      while (drop > 0 && i < full.length) { drop -= full[i][1]; full[i][2] = 'trunc'; i++; }
      full = full.map((b, j) => (j > 0 && b[2] === 'cached') ? [b[0], b[1], 'new'] : b);
    }
    $('#ctxFull').innerHTML = full.map(b => blk(b[0], Math.max(2, b[1] * scale), b[2])).join('');
    $('#ctxFullLen').textContent = over ? 'cache miss' : '~' + Math.round(used / 7.6) + 'k';
    $('#ctxFullLen').classList.toggle('over', over);
    // Lento: ℓ, (a_k, r_k) for k<t (cached except newest), then s_t, o_t.
    let le = [['ins', SZ.ins, 'cached']], lu = SZ.ins;
    for (let k = 1; k < t; k++) { le.push(['cell', SZ.cell, k === t - 1 ? 'new' : 'cached']); lu += SZ.cell; }
    le.push(['st', SZ.st, 'new'], ['img', SZ.img, 'new']); lu += SZ.st + SZ.img;
    $('#ctxLento').innerHTML = le.map(b => blk(b[0], Math.max(2, b[1] * scale), b[2])).join('');
    $('#ctxLentoLen').textContent = '~' + Math.round(lu / 7.6) + 'k';
  }
  const range = $('#ctxTurn');
  range.addEventListener('input', () => ctx(+range.value));
  addEventListener('resize', () => ctx(+range.value));
  ctx(+range.value);

  /* ---------- lightbox ---------- */
  const lb = $('#lightbox');
  $$('.zoomable img').forEach(im => im.addEventListener('click', () => { $('img', lb).src = im.src; $('img', lb).alt = im.alt; lb.hidden = false; }));
  lb.addEventListener('click', () => { lb.hidden = true; });
  addEventListener('keydown', e => { if (e.key === 'Escape') lb.hidden = true; });

  /* ---------- BibTeX copy ---------- */
  $('#copyBib').addEventListener('click', async e => {
    try { await navigator.clipboard.writeText($('#bibtex').textContent); e.target.textContent = 'Copied ✓'; }
    catch { e.target.textContent = 'Select & copy'; }
    setTimeout(() => (e.target.textContent = 'Copy'), 1600);
  });

  /* ---------- KaTeX ---------- */
  const tex = () => window.renderMathInElement && renderMathInElement(document.body, {
    delimiters: [{ left: '$$', right: '$$', display: true }], throwOnError: false
  });
  if (window.renderMathInElement) tex(); else addEventListener('load', tex);
})();
