// rotor3d.js: the 3D Rotor (logo Option A, "extruded mark on a dark stage") drawn live on a 2D canvas.
// It is vector drawing, so it stays sharp at any size and pixel density, and there is no video to download.
// Geometry: port of exports-logo-fable/src/geo.cjs rotorY (phi 60, a0 .46, g .18, cT 2.65, r .5).
// Look: port of build.cjs render3d (orthographic straight extrusion, elevation 52°, height .95, light from the upper
// right, sides #4C1705 -> #E4500F by how much light they catch, top gradient #FF8A4F / #FF5F24 / #E9480C, glow,
// two soft floor shadows). This file is the source since 19 Nov 2026: change the Rotor here. It started as a copy of
// the approved mockup (portfolio-design docs/mockups/rotor3d.js), which is now a frozen snapshot.

const RAD = Math.PI / 180;

/* ---- geometry: each piece is a polygon whose sides lie on lines at 60° steps; some corners are rounded ---- */
const Ln = (ang, k) => ({ n: [Math.cos(ang * RAD), Math.sin(ang * RAD)], c: k });
const inter = (a, b) => {
  const d = a.n[0] * b.n[1] - a.n[1] * b.n[0];
  return [(a.c * b.n[1] - b.c * a.n[1]) / d, (a.n[0] * b.c - b.n[0] * a.c) / d];
};
const Pt = (l1, l2, r = 0) => { const p = inter(l1, l2); return { x: p[0], y: p[1], r }; };

function corners(pts) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    if (!p.r) return { p, sharp: true };
    const da = [a.x - p.x, a.y - p.y], db = [b.x - p.x, b.y - p.y];
    const la = Math.hypot(...da), lb = Math.hypot(...db);
    da[0] /= la; da[1] /= la; db[0] /= lb; db[1] /= lb;
    const th = Math.acos(da[0] * db[0] + da[1] * db[1]), t = p.r / Math.tan(th / 2);
    const s = [p.x + da[0] * t, p.y + da[1] * t], e = [p.x + db[0] * t, p.y + db[1] * t];
    const bis = [da[0] + db[0], da[1] + db[1]], bl = Math.hypot(...bis), cd = p.r / Math.sin(th / 2);
    return { p, s, e, c: [p.x + bis[0] / bl * cd, p.y + bis[1] / bl * cd], r: p.r };
  });
}

function polyline(pts, sg) {
  const out = [];
  corners(pts).forEach((k) => {
    if (k.sharp) { out.push([k.p.x, k.p.y]); return; }
    const a0 = Math.atan2(k.s[1] - k.c[1], k.s[0] - k.c[0]), a1 = Math.atan2(k.e[1] - k.c[1], k.e[0] - k.c[0]);
    let da = a1 - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    for (let i = 0; i <= sg; i++) { const a = a0 + da * i / sg; out.push([k.c[0] + k.r * Math.cos(a), k.c[1] + k.r * Math.sin(a)]); }
  });
  return out;
}

function rotorY({ a0 = 0.46, g = 0.18, w = 1, cT = 2.65, r = 0.5, phi = 60 } = {}) {
  const a1 = a0 + g, a2 = a1 + w, pieces = [], u = (i, k) => Ln(phi + 60 * i, k);
  for (let k = 0; k < 3; k++) {
    const s = 2 * k, j = s + 1, p = s - 1, q = j + 1, cut = u(p, a1 - g), tipL = u(q, cT);
    pieces.push({ id: 'blade' + k, pts: [Pt(u(s, a1), cut), Pt(u(s, a1), u(j, a1), r), Pt(u(j, a1), tipL), Pt(u(j, a2), tipL), Pt(u(j, a2), u(s, a2)), Pt(u(s, a2), cut)] });
  }
  const hub = [];
  for (let i = 0; i < 6; i++) hub.push(Pt(u(i, a0), u(i + 1, a0), Math.max(r - g, 0)));
  pieces.unshift({ id: 'hub', pts: hub });
  return pieces;
}

// model outlines, plus the direction each blade slides when the mark opens (centre -> blade centroid)
export const MARK = rotorY().map((p) => {
  const pl = polyline(p.pts, 18);
  let sx = 0, sy = 0;
  pl.forEach(([x, y]) => { sx += x; sy += y; });
  sx /= pl.length; sy /= pl.length;
  const L = Math.hypot(sx, sy) || 1;
  return { id: p.id, pl, dir: [sx / L, sy / L] };
});

/* ---- drawing ---- */
const LIGHT = [0.86, 0.51], EL = 52 * RAD, HEIGHT = 0.95, SE = Math.sin(EL);

function sideColour(I) {
  const a = [0x4C, 0x17, 0x05], b = [0xE4, 0x50, 0x0F], k = Math.pow(I, 0.9);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
}

// Smooth shading: a rounded corner is many short walls. Each wall is shaded from the light at its two ends, and where
// two walls meet at a gentle turn (part of one curve) the end light is averaged, so the curve reads as one smooth
// surface instead of thin stripes. Real corners (a turn of 20° or more) stay sharp.
const SMOOTH = Math.cos(20 * RAD);
const lit = (n) => Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1]);
function lightAt(n, o) { // n = this wall's outward normal, o = the neighbour's (null if none)
  if (!o || n[0] * o[0] + n[1] * o[1] < SMOOTH) return lit(n);
  const x = n[0] + o[0], y = n[1] + o[1], l = Math.hypot(x, y);
  return lit([x / l, y / l]);
}

// One reusable small canvas for the floor shadows. Blur is the costly part of a frame, and a blurred shape looks
// the same drawn at a quarter of the size and scaled up, so the shadows are blurred small.
let shadowCv = null;
function shadowLayer(w, h) {
  if (!shadowCv) shadowCv = document.createElement('canvas');
  if (shadowCv.width !== w || shadowCv.height !== h) { shadowCv.width = w; shadowCv.height = h; }
  return shadowCv;
}

/**
 * Draw the 3D Rotor.
 * @param {CanvasRenderingContext2D} ctx  target, drawn in its own pixels (no transform)
 * @param {{cx:number, cy:number, S:number, yaw:number}} cam  centre and scale in canvas pixels (S = pixels per model
 *   unit; the mark is about 5.4 units across), yaw in degrees
 * @param {{open?:number, hub?:number, alpha?:number, shadows?:boolean, shadowRes?:number, edgeMin?:number}} o
 *   open = how far each blade slides out along its arm (model units), hub = 0..1 hub size, shadows = draw the floor
 *   shadows, shadowRes = size of the shadow layer (.25 = quarter), edgeMin = thinnest light edge in pixels (0 for a
 *   tiny render that stands in for a scaled-down big one)
 */
export function drawRotor(ctx, cam, { open = 0, hub = 1, alpha = 1, shadows = true, shadowRes = 0.25, edgeMin = 1 } = {}) {
  const { cx, cy, S, yaw } = cam, cs = Math.cos(yaw * RAD), sn = Math.sin(yaw * RAD), dz = S * HEIGHT * Math.cos(EL);
  const sides = [], tops = new Path2D(), bots = new Path2D();
  for (const p of MARK) {
    const isHub = p.id === 'hub';
    if (isHub && hub <= 0.001) continue;
    const off = isHub ? [0, 0] : [p.dir[0] * open, p.dir[1] * open], sc = isHub ? 0.4 + 0.6 * hub : 1;
    const pl = p.pl.map(([x, y]) => { x = x * sc + off[0]; y = y * sc + off[1]; return [x * cs - y * sn, x * sn + y * cs]; });
    let ar = 0;
    pl.forEach((a, i) => { const b = pl[(i + 1) % pl.length]; ar += a[0] * b[1] - b[0] * a[1]; });
    const sg = ar > 0 ? 1 : -1;
    const scr = pl.map(([X, V]) => [cx + S * X, cy + S * V * SE]);
    scr.forEach(([x, y], i) => {
      if (i) { tops.lineTo(x, y); bots.lineTo(x, y + dz); } else { tops.moveTo(x, y); bots.moveTo(x, y + dz); }
    });
    tops.closePath(); bots.closePath();
    // the visible walls are the edges that face the viewer (their outward normal points down the screen);
    // I0 / I1 = light at the wall's two ends (see lightAt); c0 / c1 = that end continues a curve into a visible wall
    const N = pl.length, en = pl.map((a, i) => {
      const b = pl[(i + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      return len < 1e-9 ? null : [sg * dy / len, -sg * dx / len];
    });
    const vis = (n) => n && n[1] > 0.001, curve = (n, o) => vis(o) && n[0] * o[0] + n[1] * o[1] >= SMOOTH;
    en.forEach((n, i) => {
      if (!vis(n)) return;
      const j = (i + 1) % N, pn = en[(i + N - 1) % N], nn = en[j];
      sides.push({ v: (pl[i][1] + pl[j][1]) / 2, I0: lightAt(n, pn), I1: lightAt(n, nn), c0: curve(n, pn), c1: curve(n, nn), q: [scr[i], scr[j]] });
    });
  }
  sides.sort((a, b) => a.v - b.v); // far walls first

  ctx.save();
  ctx.globalAlpha = alpha;
  // soft floor shadows: draw the base shape far off the layer and keep only its shadow (works in every browser)
  if (shadows) {
    const sw = Math.ceil(ctx.canvas.width * shadowRes), sh = Math.ceil(ctx.canvas.height * shadowRes);
    const sl = shadowLayer(sw, sh), sx = sl.getContext('2d'), FAR = 4 * (sw + sh), k = S / 98 * shadowRes;
    sx.clearRect(0, 0, sw, sh);
    const small = new Path2D();
    small.addPath(bots, new DOMMatrix([shadowRes, 0, 0, shadowRes, -FAR, 0]));
    for (const [blur, dx, dy, a] of [[26, -58, 14, 0.5], [7, -6, 4, 0.62]]) {
      sx.shadowColor = `rgba(0,0,0,${a})`; sx.shadowBlur = 2 * blur * k; // shadowBlur = 2 x the Gaussian's sigma
      sx.shadowOffsetX = FAR + dx * k; sx.shadowOffsetY = dy * k;
      sx.fillStyle = '#000'; sx.fill(small);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sl, 0, 0, sw, sh, 0, 0, sw / shadowRes, sh / shadowRes);
  }

  // walls, shaded by the light, then a soft darkening towards the floor
  const all = new Path2D();
  ctx.lineWidth = Math.max(0.6, S / 280);
  for (const s of sides) {
    const [a, b] = s.q, P = new Path2D();
    // Two shapes that only touch share their edge pixel and let the floor show through it (a thin dark line every
    // few pixels along a curve). So where a wall continues a curve, it reaches 1 px (at most half its length) under
    // the next wall. The paint is the same there, so the overlap does not show.
    let [ax, ay] = a, [bx, by] = b;
    if (s.c0 || s.c1) {
      const l = Math.hypot(bx - ax, by - ay) || 1, k = Math.min(1, l / 2) / l, ex = (bx - ax) * k, ey = (by - ay) * k;
      if (s.c0) { ax -= ex; ay -= ey; }
      if (s.c1) { bx += ex; by += ey; }
    }
    P.moveTo(ax, ay); P.lineTo(bx, by); P.lineTo(bx, by + dz); P.lineTo(ax, ay + dz); P.closePath();
    let paint = sideColour((s.I0 + s.I1) / 2);
    if (Math.abs(s.I1 - s.I0) > 0.002 && Math.abs(b[0] - a[0]) > 0.05) { // the light changes along this wall
      paint = ctx.createLinearGradient(a[0], 0, b[0], 0);
      paint.addColorStop(0, sideColour(s.I0)); paint.addColorStop(1, sideColour(s.I1));
    }
    ctx.fillStyle = paint; ctx.fill(P);
    ctx.strokeStyle = paint; ctx.stroke(P); // same paint, hides hairline gaps between walls
    all.addPath(P);
  }
  const wl = ctx.createLinearGradient(0, cy - 2.04 * S, 0, cy + 3.37 * S);
  wl.addColorStop(0, 'rgba(0,0,0,0)'); wl.addColorStop(1, 'rgba(0,0,0,.34)');
  ctx.fillStyle = wl; ctx.fill(all);

  // top faces: orange gradient, a white glow from the upper right, a thin light edge
  const tg = ctx.createLinearGradient(cx + 2.38 * S, cy - 2.67 * S, cx - 2.51 * S, cy + 2.24 * S);
  tg.addColorStop(0, '#FF8A4F'); tg.addColorStop(0.45, '#FF5F24'); tg.addColorStop(1, '#E9480C');
  ctx.fillStyle = tg; ctx.fill(tops);
  const gl = ctx.createRadialGradient(cx + 1.78 * S, cy - 1.55 * S, 0, cx + 1.78 * S, cy - 1.55 * S, 3.37 * S);
  gl.addColorStop(0, 'rgba(255,255,255,.42)'); gl.addColorStop(0.55, 'rgba(255,255,255,.06)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fill(tops);
  ctx.strokeStyle = 'rgba(255,194,161,.55)'; ctx.lineWidth = Math.max(edgeMin, S / 98); ctx.stroke(tops);
  ctx.restore();
}
