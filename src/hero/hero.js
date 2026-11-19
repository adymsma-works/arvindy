// Home page hero: the 3D Rotor drawn live on a canvas behind the headline (B1, 19 Nov 2026).
// Port of the approved mockup's script (portfolio-design docs/mockups/hero-rotor-live.html); the drawing is rotor3d.js.
// At rest: dim orange dots that turn slowly. "Watch showreel": the dots fill in to the full-colour Rotor, which keeps
// turning and opens its blades every 12 s. "Close" (or Esc): back to dots. No video, no sound.
// It draws only while the canvas is on screen and the tab is visible. Reduced motion (the OS setting) or the site's
// pause button (html.still) = one still frame. Without this script the stage stays plain charcoal and the buttons stay hidden.
import { drawRotor } from './rotor3d.js';

const TURN = 5;                      // degrees a second: after 24 s it has turned 120° and looks exactly as it started
const YAW0 = -14;                    // the approved still (3D-3)
const BREATHE = 12, OPEN = 0.42;     // the full Rotor slides its blades out 0.42 model units and back, every 12 s
const FILL_IN = 1.2, FILL_OUT = 0.8; // seconds for the dots to fill in / to come back
const DOT = 7;                       // dot grid step in CSS pixels (the approved stills)

const cl = (x) => Math.min(1, Math.max(0, x)), seg = (x, a, b) => cl((x - a) / (b - a));
const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smooth = (x) => x * x * (3 - 2 * x);

function breath(tt) { // 0 -> 1 -> 0 once every BREATHE seconds: out over 1.6 s, hold, back over 1.8 s
  const u = ((tt % BREATHE) + BREATHE) % BREATHE;
  return eio(seg(u, 6, 7.6)) * (1 - eio(seg(u, 9, 10.8)));
}

// Where the Rotor may go. It turns, so over the loop its outline sweeps a "pill" (measured 19 Nov over the full 24 s,
// blades opening included: 2.85 model units each side, 2.21 above the centre, 2.79 below). The top face sweeps an
// ellipse REACH wide and REACH x sin 52° tall (the camera looks down at 52°); the bottom face sweeps the same ellipse
// DROP lower (the walls, 0.95 tall); the walls fill the band in between.
const REACH = 2.9, UP = REACH * Math.sin(52 * Math.PI / 180), DROP = 0.95 * Math.cos(52 * Math.PI / 180);
const GAP = 16; // CSS pixels of air between the pill and any text

function halfWidth(dy) { // half the pill's width, dy model units below its centre (0 = outside the pill)
  const e = dy < 0 ? -dy : dy > DROP ? dy - DROP : 0, k = 1 - (e / UP) ** 2;
  return k > 0 ? REACH * Math.sqrt(k) : 0;
}

// The centre x closest to `want`, between lo and hi, where the pill (centre height cy, scale S) touches no box and
// fine(x) holds; or null.
function freeX(cy, S, boxes, lo, hi, want, fine) {
  // 1. each box bans the centres where the pill would touch it (an interval); what is left of [lo, hi] is free
  const bans = [];
  for (const [l, t, r, b] of boxes) {
    const a = (t - cy) / S, z = (b - cy) / S; // the box's top and bottom, in model units below the centre
    const hw = S * (z < 0 ? halfWidth(z) : a > DROP ? halfWidth(a) : REACH); // the pill's widest point beside the box
    if (hw > 0) bans.push([l - hw, r + hw]);
  }
  bans.sort((p, q) => p[0] - q[0]);
  const free = [];
  let x = lo;
  for (const [p, q] of bans) { if (p >= x) free.push([x, Math.min(p, hi)]); if (q > x) x = q; }
  free.push([x, hi]);
  // 2. in each free stretch: the point nearest `want`; if fine() says no there, the nearest of 11 points across the
  // stretch that it accepts, then halve the distance back towards `want` 10 times (fine() has edges of its own)
  let best = null, bestD = Infinity;
  for (const [a, b] of free) {
    if (a > b) continue;
    const c = Math.min(b, Math.max(a, want));
    if (Math.abs(c - want) >= bestD) continue;
    let x2 = null;
    if (fine(c)) x2 = c;
    else {
      for (let i = 0; i <= 10; i++) { const g = a + ((b - a) * i) / 10; if ((x2 === null || Math.abs(g - c) < Math.abs(x2 - c)) && fine(g)) x2 = g; }
      if (x2 !== null) for (let i = 0, no = c; i < 10; i++) { const m = (x2 + no) / 2; if (fine(m)) x2 = m; else no = m; }
    }
    if (x2 !== null && Math.abs(x2 - want) < bestD) { best = x2; bestD = Math.abs(x2 - want); }
  }
  return best;
}

// How much of the pill's on-screen box the soft boxes cover (0..1).
function covered(cx, cy, S, w, h, soft) {
  const x0 = Math.max(0, cx - REACH * S), x1 = Math.min(w, cx + REACH * S);
  const y0 = Math.max(0, cy - UP * S), y1 = Math.min(h, cy + (UP + DROP) * S);
  const area = (x1 - x0) * (y1 - y0);
  if (area <= 0) return 0;
  let c = 0;
  for (const [l, t, r, b] of soft) c += Math.max(0, Math.min(r, x1) - Math.max(l, x0)) * Math.max(0, Math.min(b, y1) - Math.max(t, y0));
  return c / area;
}

// The camera in CSS pixels: the approved stills' framing (3D-3: big, off the bottom right; phones: the upper part, off
// the right), moved as little as possible, and made smaller (4% a step) only when moving is not enough. The pill stays
// clear of every hard box (text); the soft boxes (the Watch / Close row: dark glass buttons, readable over the Rotor,
// as in the approved phone still) may cover at most 15% of its box, so a small Rotor is never hidden behind them.
// S = pixels per model unit (the mark is about 5.4 units across).
function solve(w, h, hard, soft) {
  const wide = w >= h;
  const pref = wide ? { cx: w - 0.403 * h, cy: 0.567 * h, S: 0.212 * h } : { cx: 0.62 * w, cy: 0.3 * h, S: Math.min(0.3 * w, 0.17 * h) };
  const [xLo, yLo] = wide ? [0.5 * w, 0.3 * h] : [0.4 * w, 0.1 * h];
  function at(S) { // the best place for the pill at scale S, or null
    // wide screens: at most a quarter of the pill off the right edge and a quarter off the bottom (the still: about a
    // sixth each), so it stays a whole Rotor and out of the darkest part of the bottom fade. Tall screens: at most 15%
    // off the right edge (a smaller Rotor cut by the edge looks like a mistake, not a choice)
    const xHi = wide ? w - 0.5 * REACH * S : w - 0.7 * REACH * S;
    const yHi = wide ? h - (UP + DROP) * S + 0.25 * (2 * UP + DROP) * S : 0.7 * h;
    // heights to try: a grid, plus each height where the pill just clears a box above or below it (half a pixel of
    // air), so a tight gap between the photo line and the headline is found exactly
    const ys = [];
    for (let y = yLo; y <= yHi; y += h / 100) ys.push(y);
    for (const [, t, , b] of hard) ys.push(b + UP * S + 0.5, t - (UP + DROP) * S - 0.5);
    let best = null;
    for (const cy of ys) {
      if (cy < yLo || cy > yHi || (best && Math.abs(cy - pref.cy) / h >= best.cost)) continue; // cannot beat the best
      const cx = freeX(cy, S, hard, xLo, xHi, pref.cx, (x) => covered(x, cy, S, w, h, soft) <= 0.15);
      if (cx === null) continue;
      const cost = Math.abs(cx - pref.cx) / w + Math.abs(cy - pref.cy) / h;
      if (!best || cost < best.cost) best = { cx, cy, S, cost };
    }
    return best;
  }
  // the largest S that fits, in 4% steps down to 15% of the still's: every 4th step first (fewer tries on a small
  // phone), then the three steps between the last one that did not fit and the first one that did, largest first
  const N = Math.floor(Math.log(0.15) / Math.log(0.96));
  let miss = -1, hit = null;
  for (let k = 0; !hit && miss < N; k = Math.min(k + 4, N)) { hit = at(pref.S * 0.96 ** k); if (!hit) miss = k; else hit.k = k; }
  if (!hit) return { ...pref, S: pref.S * 0.15 }; // nothing fits (a very small window): small, where the stills put it
  for (let k = miss + 1; k < hit.k; k++) { const r = at(pref.S * 0.96 ** k); if (r) return r; }
  return hit;
}

const art = document.getElementById('heroArt');
if (art) start(art);

function start(cv) {
  const ctx = cv.getContext('2d'), stage = cv.closest('.top'), root = document.documentElement;
  const row = document.getElementById('heroReel'), btn = document.getElementById('heroPlay');
  const lbl = document.getElementById('heroPlayLbl'), pauseBtn = document.getElementById('heroPause');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Test switches, dev server only (import.meta.env.DEV is false in the built site, so the address bar cannot change it):
  // ?state=play, ?t=seconds (freeze the clock), ?m=0..1 (freeze the fill: 0 = dots, 1 = full Rotor)
  const q = new URLSearchParams(import.meta.env.DEV ? location.search : '');
  const fixT = q.has('t') ? +q.get('t') : null;
  let fixM = q.has('m') ? +q.get('m') : null;

  // helpers: `small` = the Rotor at one pixel per dot (read back to size each dot), `col` = each dot's colour,
  // `layer` = the full Rotor while it fades (so the walls never show through the tops halfway)
  const mk = (o) => { const c = document.createElement('canvas'); return [c, c.getContext('2d', o)]; };
  const [small, sctx] = mk({ willReadFrequently: true }), [col, cctx] = mk(), [layer, lctx] = mk();

  let W = 0, H = 0, dpr = 1, step = 14, gw = 0, gh = 0, base, glow;
  let t = fixT ?? 0, f = fixM ?? (q.get('state') === 'play' ? 1 : 0), target = f >= 0.5 ? 1 : 0;
  let paused = false, raf = 0, lastTick = 0, lastDraw = 0, onScreen = true;
  const stats = { frames: 0, ms: 0, layoutMs: 0, solves: 0 };

  // Keep-out boxes, in CSS pixels from the canvas's top left. Hard (16 px of air around each): each line of text on the
  // stage, the photo line and the buttons; the header sits on the stage's top edge when the page is at the top, so its
  // boxes are measured from the header. Soft (no air): the Watch / Close row, see solve().
  function keepOut() {
    const o = cv.getBoundingClientRect(), bar = document.getElementById('bar'), hard = [], soft = [];
    const box = (r, top, out = hard, gap = GAP) => { if (r.width && r.height) out.push([r.left - o.left - gap, r.top - top - gap, r.right - o.left + gap, r.bottom - top + gap]); };
    if (bar) { const bt = bar.getBoundingClientRect().top; bar.querySelectorAll('.brand, .nav a').forEach((el) => box(el.getBoundingClientRect(), bt)); }
    // the photo line without the bunny's menu (the menu has its own solid background, so the Rotor may pass behind it)
    stage.querySelectorAll('.who > :not(.bmenu), .hero-btns .btn').forEach((el) => box(el.getBoundingClientRect(), o.top));
    // the Watch / Close row at its widest ("Watch showreel"), so the Rotor does not move when the label changes
    const rr = row.getBoundingClientRect(); reelW = Math.max(reelW, rr.width);
    box({ left: rr.left, top: rr.top, right: rr.left + reelW, bottom: rr.bottom, width: reelW, height: rr.height }, o.top, soft, 0);
    stage.querySelectorAll('h1, .lede').forEach((el) => { const rg = document.createRange(); rg.selectNodeContents(el); for (const r of rg.getClientRects()) box(r, o.top); });
    // drop boxes inside another one (a line's text inside its line's box, repeats): the same answer, less work
    const inside = (a, b) => b[0] <= a[0] && b[1] <= a[1] && b[2] >= a[2] && b[3] >= a[3];
    return { hard: hard.filter((a, i) => !hard.some((b, j) => j !== i && inside(a, b) && (j < i || !inside(b, a)))), soft };
  }

  // place = the camera in canvas pixels; fit = what solve() gave, in CSS pixels, and fitFor = what it was given
  let place = { cx: 0, cy: 0, S: 1 }, fit = null, fitFor = '', reelW = 0; // reelW: the Watch row's widest
  function layout() { // measure the text, place the Rotor clear of it, draw
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h || !W) return;
    const t0 = performance.now(), { hard, soft } = keepOut(), key = JSON.stringify([w, h, hard, soft]);
    if (key !== fitFor) { fit = solve(w, h, hard, soft); fitFor = key; stats.layoutMs = performance.now() - t0; stats.solves++; stats.boxes = hard.length; } // nothing moved: no new solve
    const k = W / w;
    place = { cx: fit.cx * k, cy: fit.cy * k, S: fit.S * k };
    draw();
  }

  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    // 3x phone screens draw at 2x: side by side the two look the same, and frames went up 1.3-2x in tests
    dpr = Math.min(devicePixelRatio || 1, 2);
    if (w * h * dpr * dpr > 5e6) dpr = Math.sqrt(5e6 / (w * h)); // very large screens: cap the pixels drawn
    W = cv.width = layer.width = Math.round(w * dpr); H = cv.height = layer.height = Math.round(h * dpr);
    step = Math.round(DOT * dpr);
    gw = small.width = col.width = Math.ceil(W / step); gh = small.height = col.height = Math.ceil(H / step);
    base = ctx.createLinearGradient(0, 0, 0, H); base.addColorStop(0, '#15181D'); base.addColorStop(1, '#1D1F23');
    glow = ctx.createRadialGradient(W * 0.88, H * 0.06, 0, W * 0.88, H * 0.06, Math.max(W, H) * 0.95);
    glow.addColorStop(0, 'rgba(255,90,31,.26)'); glow.addColorStop(0.4, 'rgba(255,90,31,.06)'); glow.addColorStop(1, 'rgba(255,90,31,0)');
    layout();
  }

  function dots(cam, o, m, alpha) {
    // 1. the Rotor at one pixel per dot (no shadows, hairline edge: it stands in for the big render scaled down)
    sctx.clearRect(0, 0, gw, gh);
    drawRotor(sctx, { cx: cam.cx / step, cy: cam.cy / step, S: cam.S / step, yaw: cam.yaw }, { ...o, shadows: false, edgeMin: 0 });
    const img = sctx.getImageData(0, 0, gw, gh), d = img.data;
    // 2. one circle per pixel, sized by its brightness (same formula as the approved stills); grows as it fills
    const path = new Path2D(), grow = 1 + 0.9 * m, cap = step * 0.72, half = step / 2;
    for (let j = 0, k = 0; j < gh; j++) for (let i = 0; i < gw; i++, k += 4) {
      const A = d[k + 3];
      if (A < 8) continue;
      const r = d[k], g = d[k + 1], b = d[k + 2];
      const L = ((0.3 * r + 0.59 * g + 0.11 * b) / 255) * (A / 255);
      const rad = Math.min(cap, step * 0.5 * Math.pow(Math.max(0, L - 0.07) / 0.93, 0.7) * grow);
      if (rad < 0.6) continue;
      const x = i * step + half, y = j * step + half;
      path.moveTo(x + rad, y); path.arc(x, y, rad, 0, 2 * Math.PI);
      if (!((Math.max(r, g, b) - Math.min(r, g, b)) / 255 > 0.35 && r > g)) { // dull wall colours: lift them a little
        d[k] = Math.min(255, r + 40); d[k + 1] = Math.min(255, g + 40); d[k + 2] = Math.min(255, b + 45);
      }
      d[k + 3] = 255;
    }
    cctx.putImageData(img, 0, 0);
    // 3. white circles, then each painted in its pixel's colour: `source-in` keeps new paint only inside the circles
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fill(path);
    ctx.globalCompositeOperation = 'source-in'; ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(col, 0, 0, gw, gh, 0, 0, gw * step, gh * step);
    ctx.restore();
  }

  function draw() {
    if (!W) return;
    const t0 = performance.now();
    const m = fixM ?? smooth(f);
    const a = eio(seg(m, 0.45, 1));            // full Rotor opacity
    const dotA = (0.38 + 0.62 * m) * (1 - a);  // the dots brighten, then hand over to the full Rotor
    const p = breath(t) * m;                   // only the full Rotor opens its blades
    const cam = { ...place, yaw: YAW0 + ((TURN * t) % 120) };
    const o = { open: OPEN * p, hub: 1 - 0.12 * p };
    ctx.clearRect(0, 0, W, H);
    if (dotA > 0.004) dots(cam, o, m, dotA);
    if (a > 0.004) {
      ctx.save(); // the stage (gradient + warm glow) goes in behind the dots
      ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = a;
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H); ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      if (a < 1) { lctx.clearRect(0, 0, W, H); drawRotor(lctx, cam, o); ctx.globalAlpha = a; ctx.drawImage(layer, 0, 0); ctx.globalAlpha = 1; }
      else drawRotor(ctx, cam, o);
    }
    stats.frames++; stats.ms += performance.now() - t0;
  }

  // still = the OS asks for reduced motion, or the visitor pressed the site's pause button (html.still):
  // nothing turns, and Watch/Close switch at once
  const still = () => reduce.matches || root.classList.contains('still');
  const moving = () => !paused && !still() && fixT === null;
  function schedule() { if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0;
    const dt = lastTick ? Math.min(0.1, (now - lastTick) / 1000) : 0;
    lastTick = now;
    if (moving()) t += dt;
    if (fixM === null && f !== target) {
      f = still() ? target : target > f ? Math.min(target, f + dt / FILL_IN) : Math.max(target, f - dt / FILL_OUT);
    }
    const busy = fixM === null && f !== target, go = moving() || busy;
    const atRest = !busy && (fixM ?? smooth(f)) === 0;
    if (!(atRest && go && now - lastDraw < 1000 / 30 - 4)) { lastDraw = now; draw(); } // dots: 30 frames a second
    if (go) schedule();
    if (!raf) lastTick = 0; // stopped (still, paused, off screen or tab hidden): no jump in time when it starts again
  }
  const restart = () => { lastTick = 0; schedule(); };

  function setState(play) {
    target = play ? 1 : 0;
    stage.dataset.state = play ? 'play' : 'rest';
    lbl.textContent = play ? 'Close' : 'Watch showreel';
    if (play) btn.setAttribute('aria-label', 'Close showreel'); else btn.removeAttribute('aria-label'); // "Close" alone says too little
    schedule();
  }

  resize(); // the first frame, before anything is wired up: if drawing fails here, the buttons stay hidden
  btn.addEventListener('click', () => setState(target === 0));
  pauseBtn.addEventListener('click', () => { paused = !paused; pauseBtn.setAttribute('aria-pressed', String(paused)); schedule(); });
  // Esc = Close, unless it is meant for something open on top (the build window, the bunny's menu). Capture phase:
  // this runs before their own Esc handlers, while they are still open.
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || target !== 1 || !onScreen) return;
    if (document.querySelector('dialog[open], #bmenu:not([hidden])')) return;
    setState(false);
  }, true);
  reduce.addEventListener('change', restart);
  addEventListener('motionchange', restart); // the site's pause button turned html.still on or off
  document.addEventListener('visibilitychange', restart);
  // the canvas changed size: new pixels and a new camera. The photo line or the headline changed size (the bunny's menu
  // opened on a phone, the headline re-wrapped): a new camera only. Fonts arriving can move the text too.
  const ro = new ResizeObserver((es) => (es.some((e) => e.target === cv) ? resize() : layout()));
  [cv, stage.querySelector('.who'), stage.querySelector('h1')].forEach((el) => el && ro.observe(el));
  if (document.fonts) document.fonts.ready.then(layout);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) restart(); }).observe(cv);
  setState(target === 1);
  row.hidden = false;

  if (import.meta.env.DEV) { // Playwright: draw one exact frame, read the state and the draw cost
    window.__frame = (tt, mm) => { t = tt; fixM = mm; draw(); };
    window.__state = () => ({ t, f, target, paused, W, H, dpr, step, gw, gh, cam: { cx: Math.round(place.cx / (W / cv.clientWidth)), cy: Math.round(place.cy / (W / cv.clientWidth)), S: +(place.S / (W / cv.clientWidth)).toFixed(1) } });
    window.__stats = stats;
    window.__layout = () => { fitFor = ''; layout(); return stats.layoutMs; }; // a fresh solve, timed
  }
}
