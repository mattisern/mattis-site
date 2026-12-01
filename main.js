/*
 * Lays the objects out around the portrait and strings each one to it.
 * The strings are taut and straight; hover an object, or drag the pointer
 * across a string, and it plucks.
 *
 * Content lives in index.html — each <a class="node"> is one string.
 */
(() => {
  const stage = document.getElementById('stage');
  const canvas = stage && stage.querySelector('.strings');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const mark = stage.querySelector('.mark');
  const h1 = mark.querySelector('h1');

  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  const nodes = [...stage.querySelectorAll('.node')].map((el, i) => ({
    el, i,
    side: el.dataset.side || 'left',
    lead: el.dataset.side === 'top',
    x: 0, y: 0,           // resting position
    ex: 0, ey: 0,         // where the string ends this frame (rest + drift)
    ph: i * 2.399,
    grow: 0, delay: 0, on: false,
    hover: 0, hoverTo: 0,
    pluckAt: -1e9, pluckAmp: 0, side0: 0,
  }));

  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  const darkMq = matchMedia('(prefers-color-scheme: dark)');

  let W = 0, H = 0, orbit = true;
  const C = { x: 0, y: 0 };                     // where every string is tied: behind the portrait's head
  const mouse = { x: -1, y: -1, px: -1, py: -1, live: false };
  const colors = { ink: '28 26 23', accent: '#e2701f' };

  /* ───────────── Layout ───────────── */
  function layout() {
    stage.style.minHeight = '';
    W = stage.clientWidth;
    H = stage.clientHeight;
    orbit = W >= 700;
    stage.dataset.mode = orbit ? 'orbit' : 'column';

    const u = orbit ? clamp(Math.min(W / 1320, H / 840), 0.76, 1.1) : clamp(W / 520, 0.64, 0.8);
    stage.style.setProperty('--u', u.toFixed(3));

    const tops = nodes.filter(n => n.side === 'top');
    const lefts = nodes.filter(n => n.side === 'left');
    const rights = nodes.filter(n => n.side === 'right');
    let D, py, labelMax;

    if (orbit) {
      // one composition: portrait, name beneath it, objects strung around on an ellipse
      const nameSize = parseFloat(getComputedStyle(h1).fontSize);
      D = clamp(Math.min(H * 0.31, W * 0.26), 160, 340);
      py = clamp(H * 0.49, D / 2 + 196 * u, H - 62 - (D / 2 + nameSize + 62));
      C.x = W / 2;
      C.y = py - D * 0.14;
      const nameTop = py + D / 2 - D * 0.05;       // tucked into the portrait's fade
      stage.style.setProperty('--name-top', nameTop.toFixed(1) + 'px');

      // strings may dip below the horizontal only as far as clears the name
      const nameHalf = h1.getBoundingClientRect().width / 2;
      const lim = clamp(Math.atan2(nameTop - C.y - 8, nameHalf + 56 * u), 8 * DEG, 40 * DEG);

      const rx = Math.min(W / 2 - Math.max(92, W * 0.085), 560);
      const ry = Math.max(150, C.y - 128 * u - 12);

      // the lead owns the top, straight above the head
      tops.forEach((n, i) => {
        n.x = C.x + (i - (tops.length - 1) / 2) * 190 * u;
        n.y = C.y - ry * 0.8;
        n.el.dataset.label = 'above';
      });

      // the creative work hangs in two loose brackets, one each side: every row sits well
      // out to the side, the middle row furthest out, so the top stays Lightly's and the
      // bottom the contact row's
      const dx = rx * 0.96;
      const yTop = C.y - ry * 0.6;
      const yBot = Math.min(
        C.y + dx * Math.tan(lim) * 0.9,                  // lowest string still clears the name
        H - 62 - 60 * u - 58                              // its label clears the footer
      );
      const KL = [1, 0.96, 1.02, 0.97], KR = [0.97, 1.02, 0.96, 1];  // loose, not a grid
      const bracket = (list, dir, K) => list.forEach((n, i) => {
        const len = list.length;
        const t = len === 1 ? 0.5 : i / (len - 1);
        const bulge = 0.84 + 0.16 * Math.sin(Math.PI * t);
        n.x = C.x + dir * dx * bulge * K[i % K.length];
        n.y = lerp(yTop, Math.max(yTop, yBot), t);
        n.el.dataset.label = 'below';
      });
      bracket(lefts, -1, KL);
      bracket(rights, 1, KR);
      // labels may be as wide as the nearest screen edge allows
      const edge = Math.min(...nodes.map(n => Math.min(n.x, W - n.x)));
      labelMax = Math.round(clamp(2 * edge - 20, 110, 190));
    } else {
      // phone: the name is the title; lead on top, the rest in rows down both sides.
      // The page grows past one screen if the rows need the room.
      const headB = mark.offsetTop + mark.offsetHeight;
      const half = 48 * u, labelH = 54;
      const yLead = headB + 12 + 40 + 11 + 46 * u;
      tops.forEach((n, i) => { n.x = W / 2 + (i - (tops.length - 1) / 2) * 170; n.y = yLead; n.el.dataset.label = 'above'; });
      const rows = Math.max(lefts.length, rights.length, 1);
      const A = yLead + 46 * u + 14 + labelH + 11 + half;           // top row's labels clear the lead card
      const tail = half + 11 + labelH + 58;                          // last row's label, then the footer
      const B = Math.max(H - tail, A + (rows - 1) * 168);
      if (B + tail > H + 1) {
        stage.style.minHeight = Math.ceil(B + tail) + 'px';
        H = stage.clientHeight;
      }
      D = clamp(Math.min(W * 0.36, (B - A) * 0.42), 112, 230);
      py = (A + B) / 2;
      C.x = W / 2;
      C.y = py - D * 0.14;
      stage.style.setProperty('--name-top', '0px');
      const xMin = Math.max(12, W * 0.035) + 54;
      const big = lefts.length >= rights.length ? lefts : rights;
      const col = (list, dir) => list.forEach((n, i) => {
        const len = list.length;
        const t = len === 1 ? 0.5 : (list === big || len === big.length) ? i / (len - 1) : (i + 0.5) / len;
        // rows level with the portrait hug the edge; rows above and below step inward,
        // which keeps each string clear of its neighbour's label
        const inset = 34 * Math.min(1, Math.abs(t - 0.5) * 2);
        n.y = lerp(A, B, t);
        n.x = C.x + dir * (C.x - xMin - inset);
        n.el.dataset.label = n.y < py - D * 0.25 ? 'above' : 'below';
      });
      col(lefts, -1);
      col(rights, 1);
      labelMax = Math.round(2 * (xMin - 6));
    }

    stage.style.setProperty('--cx', (W / 2) + 'px');
    stage.style.setProperty('--py', py.toFixed(1) + 'px');
    stage.style.setProperty('--D', D.toFixed(1) + 'px');
    stage.style.setProperty('--label-max', labelMax + 'px');
    nodes.forEach(n => {
      n.el.style.setProperty('--x', n.x.toFixed(1) + 'px');
      n.el.style.setProperty('--y', n.y.toFixed(1) + 'px');
      n.ex = n.x; n.ey = n.y;
    });

    // strings draw out clockwise from the top
    const turn = n => (Math.atan2(n.y - C.y, n.x - C.x) + Math.PI / 2 + TAU + 0.4) % TAU;
    [...nodes].sort((a, b) => turn(a) - turn(b)).forEach((n, k) => { n.delay = 450 + k * 140; });

    const cs = getComputedStyle(document.documentElement);
    colors.ink = cs.getPropertyValue('--ink-rgb').trim() || colors.ink;
    colors.accent = cs.getPropertyValue('--accent').trim() || colors.accent;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }

  /* ───────────── Strings ───────────── */
  function pluck(n, amp, time) {
    n.pluckAt = time;
    n.pluckAmp = amp;
  }

  // which side of a string the pointer is on, and how far along it (0 = portrait, 1 = object)
  function sideOf(n, x, y) {
    const vx = n.ex - C.x, vy = n.ey - C.y;
    const l2 = vx * vx + vy * vy || 1;
    return {
      s: vx * (y - C.y) - vy * (x - C.x),
      t: ((x - C.x) * vx + (y - C.y) * vy) / l2,
    };
  }

  let nextShimmer = 0;
  function draw(now) {
    const reduce = reduceMq.matches;
    const elapsed = now - t0;
    const time = now / 1000;

    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);

    let anyHover = 0;
    nodes.forEach(n => {
      n.hover = reduce ? n.hoverTo : n.hover + (n.hoverTo - n.hover) * 0.14;
      anyHover = Math.max(anyHover, n.hover);
      // slow drift at rest — the whole object floats, its string follows
      const dx = reduce ? 0 : 2.4 * Math.sin(time * 0.31 + n.ph);
      const dy = reduce ? 0 : 3 * Math.cos(time * 0.26 + n.ph * 1.3);
      n.ex = n.x + dx; n.ey = n.y + dy;
      n.el.style.translate = dx.toFixed(2) + 'px ' + dy.toFixed(2) + 'px';
    });

    // dragging the pointer across a string plucks it
    if (!reduce && mouse.live && mouse.px >= 0) {
      const speed = Math.hypot(mouse.x - mouse.px, mouse.y - mouse.py);
      for (const n of nodes) {
        if (n.grow < 1) continue;
        const a = sideOf(n, mouse.px, mouse.py), b = sideOf(n, mouse.x, mouse.y);
        if (a.s * b.s < 0 && b.t > 0.22 && b.t < 0.94 && time - n.pluckAt > 0.12) {
          pluck(n, clamp(2.5 + speed * 0.22, 3, 10), time);
        }
      }
    }
    mouse.px = mouse.x; mouse.py = mouse.y;

    // now and then one string shimmers on its own
    if (!reduce && now > nextShimmer) {
      const ready = nodes.filter(n => n.grow >= 1 && time - n.pluckAt > 2);
      if (ready.length && nextShimmer) pluck(ready[Math.floor(Math.random() * ready.length)], 2.2, time);
      nextShimmer = now + 3500 + Math.random() * 5000;
    }

    ctx.lineCap = 'round';
    for (const n of nodes) {
      n.grow = reduce ? 1 : easeOut(clamp((elapsed - n.delay) / 1100, 0, 1));
      if (!n.on && n.grow > 0.94) {
        n.on = true;
        n.el.classList.add('is-on');
        if (!reduce) pluck(n, 3.5, time);          // the object lands and the string twangs
      }
      if (n.grow <= 0) continue;

      const vx = n.ex - C.x, vy = n.ey - C.y;
      const L = Math.hypot(vx, vy) || 1;
      const nx = -vy / L, ny = vx / L;
      const tau = time - n.pluckAt;
      const env = tau < 2.5 ? n.pluckAmp * Math.exp(-2.8 * tau) : 0;
      const f = 190 / Math.sqrt(L);                 // shorter strings ring faster

      const S = 40;
      ctx.beginPath();
      for (let i = 0; i <= S; i++) {
        const t = i / S * n.grow;
        const off = env > 0.03
          ? env * (Math.sin(Math.PI * t) * Math.cos(TAU * f * tau) + 0.35 * Math.sin(TAU * t) * Math.cos(TAU * 2 * f * tau + 0.8))
          : 0;
        const x = C.x + vx * t + nx * off, y = C.y + vy * t + ny * off;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      const dim = 1 - 0.6 * anyHover * (1 - n.hover);
      ctx.strokeStyle = n.lead ? colors.accent : `rgb(${colors.ink})`;
      ctx.globalAlpha = (n.lead ? 0.95 : 0.52 + 0.4 * n.hover) * dim;
      ctx.lineWidth = (n.lead ? 1.7 : 1.15) + 0.5 * n.hover;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ───────────── Loop & events ───────────── */
  const t0 = performance.now();
  let raf = 0;
  function frame(now) {
    draw(now);
    raf = reduceMq.matches ? 0 : requestAnimationFrame(frame);
  }

  function refresh() {
    layout();
    if (reduceMq.matches) { cancelAnimationFrame(raf); raf = 0; draw(performance.now()); }
    else if (!raf) raf = requestAnimationFrame(frame);
  }

  nodes.forEach(n => {
    const set = v => {
      n.hoverTo = v;
      if (reduceMq.matches) draw(performance.now());
      else if (v) pluck(n, 8, performance.now() / 1000);
    };
    n.el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') set(1); });
    n.el.addEventListener('pointerleave', () => set(0));
    n.el.addEventListener('focus', () => { if (n.el.matches(':focus-visible')) set(1); });
    n.el.addEventListener('blur', () => set(0));
  });

  window.addEventListener('pointermove', e => {
    const r = stage.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    if (!mouse.live) { mouse.px = mouse.x; mouse.py = mouse.y; mouse.live = true; }
  }, { passive: true });
  const release = () => { mouse.live = false; };
  window.addEventListener('pointerup', e => { if (e.pointerType === 'touch') release(); }, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  document.documentElement.addEventListener('pointerleave', release);

  new ResizeObserver(refresh).observe(stage);
  darkMq.addEventListener('change', refresh);
  reduceMq.addEventListener('change', refresh);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);   // the name's width sets the layout

  refresh();
})();
