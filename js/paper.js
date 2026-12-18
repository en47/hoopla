/* ─────────────────────────────────────────────────────────────
   PAPER — procedural print shop.
   Everything that is not a photograph is cut, inked and
   halftoned here on canvases: bodies, sleeves, benches, props,
   sunbursts, grain, the backs of clippings.
   ───────────────────────────────────────────────────────────── */
(function () {
  const TAU = Math.PI * 2;
  let seed = 1957;
  function rnd() { // mulberry32
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const R = (a, b) => a + rnd() * (b - a);
  const RI = (a, b) => Math.floor(R(a, b + 1));
  const pick = a => a[Math.floor(rnd() * a.length)];

  const C = {
    paper: '#efe3c7', paperHi: '#f7efdc', cutWhite: '#f6f0e2', ink: '#1d1a20',
    red: '#c9392a', tomato: '#e4552f', navy: '#233069', mustard: '#e9ab2a', teal: '#2a7a70',
    pink: '#e98aa0', olive: '#7d7a3b', green: '#2e7d4f', orange: '#e06a2c', purple: '#5b3a73',
    black: '#24212a', cream: '#efe3c7', sky: '#7fb3c8', brown: '#7a4a2c',
  };

  function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

  // jagged scissor polygon: subdivide edges and nudge points sideways
  function rough(pts, jit = 1.5, step = 26) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      const n = Math.max(1, Math.round(L / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, nx = -dy / (L || 1), ny = dx / (L || 1), j = k === 0 ? jit * .4 : R(-jit, jit);
        out.push([a[0] + dx * t + nx * j, a[1] + dy * t + ny * j]);
      }
    }
    return out;
  }
  function path(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }

  function shade(hex, k) { // k<0 darker, k>0 lighter
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
    if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  // halftone dots inside current clip
  function halftone(ctx, x0, y0, w, h, step, fn, color = 'rgba(20,12,16,.22)', angle = 0.26) {
    ctx.save(); ctx.fillStyle = color;
    const ca = Math.cos(angle), sa = Math.sin(angle), D = Math.hypot(w, h);
    const cx = x0 + w / 2, cy = y0 + h / 2;
    ctx.beginPath();
    for (let v = -D / 2; v < D / 2; v += step) for (let u = -D / 2; u < D / 2; u += step) {
      const x = cx + u * ca - v * sa, y = cy + u * sa + v * ca;
      if (x < x0 - step || y < y0 - step || x > x0 + w + step || y > y0 + h + step) continue;
      const r = fn((x - x0) / w, (y - y0) / h) * step * .62;
      if (r > .35) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
    }
    ctx.fill(); ctx.restore();
  }

  function speckle(ctx, w, h, n = 400, a = .1) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = rnd() < .5 ? `rgba(30,20,20,${R(0, a)})` : `rgba(255,250,235,${R(0, a * 1.4)})`;
      const s = R(.6, 2.2); ctx.fillRect(R(0, w), R(0, h), s, s);
    }
  }

  // draw a cut-paper shape: shadow, white cut margin, fill, halftone shading, misregistered keyline
  function cut(ctx, pts, fill, o = {}) {
    const border = o.border ?? 5, sh = o.shadow ?? [6, 7];
    const rp = rough(pts, o.jit ?? 1.6, o.step ?? 24);
    if (sh) { ctx.save(); ctx.translate(sh[0], sh[1]); path(ctx, rp); ctx.fillStyle = 'rgba(25,12,10,.34)'; ctx.fill(); ctx.restore(); }
    if (border) { path(ctx, rp); ctx.lineJoin = 'miter'; ctx.lineWidth = border * 2; ctx.strokeStyle = o.paper || C.cutWhite; ctx.stroke(); }
    ctx.save(); path(ctx, rp); ctx.clip();
    if (typeof fill === 'function') fill(ctx); else { ctx.fillStyle = fill; ctx.fill(); }
    if (o.tone !== false) {
      const b = bbox(rp);
      halftone(ctx, b[0], b[1], b[2], b[3], o.dot || 7, o.toneFn || ((u, v) => .1 + .55 * Math.max(0, u - .35) + .25 * v));
    }
    ctx.restore();
    if (o.key) { ctx.save(); ctx.translate(2, 1.5); path(ctx, rp); ctx.lineWidth = 2; ctx.strokeStyle = o.key; ctx.globalAlpha = .55; ctx.stroke(); ctx.restore(); }
    return rp;
  }
  function bbox(pts) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    return [x0, y0, x1 - x0, y1 - y0];
  }

  function text(ctx, s, x, y, font, color, o = {}) {
    ctx.save(); ctx.font = font; ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'alphabetic';
    if (o.rot) { ctx.translate(x, y); ctx.rotate(o.rot); x = 0; y = 0; }
    if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.strokeW || 4; ctx.strokeStyle = o.stroke; ctx.strokeText(s, x, y); }
    if (o.shadow) { ctx.fillStyle = o.shadow; ctx.fillText(s, x + (o.sd || 3), y + (o.sd || 3)); }
    ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  function arcText(ctx, s, cx, cy, r, font, color, spread, o = {}) {
    ctx.save(); ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const n = s.length;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * spread;
      ctx.save(); ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.rotate(a + Math.PI / 2);
      if (o.stroke) { ctx.lineWidth = o.strokeW || 3; ctx.strokeStyle = o.stroke; ctx.strokeText(s[i], 0, 0); }
      ctx.fillStyle = color; ctx.fillText(s[i], 0, 0); ctx.restore();
    }
    ctx.restore();
  }

  /* ── grain overlay tile ───────────────────────────────── */
  function grain(size = 420) {
    const c = cv(size, size), x = c.getContext('2d');
    const id = x.createImageData(size, size), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 255 - Math.pow(rnd(), 3.2) * 120;
      d[i] = v; d[i + 1] = v * .985; d[i + 2] = v * .95; d[i + 3] = 255;
    }
    x.putImageData(id, 0, 0);
    // fibres + dust
    for (let i = 0; i < 60; i++) {
      x.strokeStyle = `rgba(80,60,40,${R(.05, .16)})`; x.lineWidth = R(.4, 1.1);
      x.beginPath(); const px = R(0, size), py = R(0, size); x.moveTo(px, py);
      x.quadraticCurveTo(px + R(-20, 20), py + R(-20, 20), px + R(-30, 30), py + R(-30, 30)); x.stroke();
    }
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(40,25,20,${R(.15, .5)})`; const s = R(.6, 2.4); x.fillRect(R(0, size), R(0, size), s, s); }
    return c;
  }

  /* ── sunburst ─────────────────────────────────────────── */
  function sunburst(size, colA, colB, rays = 30, core) {
    const c = cv(size, size), x = c.getContext('2d'), m = size / 2;
    x.fillStyle = colB; x.fillRect(0, 0, size, size);
    const step = TAU / rays;
    for (let i = 0; i < rays; i += 2) {
      const a0 = i * step + R(-.02, .02), a1 = (i + 1) * step + R(-.02, .02);
      const pts = [[m, m]];
      for (let k = 0; k <= 6; k++) { const a = a0 + (a1 - a0) * k / 6; pts.push([m + Math.cos(a) * m * 1.5, m + Math.sin(a) * m * 1.5]); }
      x.fillStyle = colA; path(x, rough(pts, 3, 80)); x.fill();
    }
    // halftone fade from the core
    x.save(); x.beginPath(); x.rect(0, 0, size, size); x.clip();
    halftone(x, 0, 0, size, size, 22, (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; return Math.max(0, .9 - d * 1.15); }, 'rgba(255,246,220,.26)', .4);
    halftone(x, 0, 0, size, size, 26, (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; return Math.max(0, (d - .55) * 1.2); }, 'rgba(20,12,16,.18)', .1);
    x.restore();
    if (core) { x.fillStyle = core; x.beginPath(); x.arc(m, m, size * .06, 0, TAU); x.fill(); }
    speckle(x, size, size, 1800, .12);
    return c;
  }

  /* ── duotone a photo onto a canvas ─────────────────────── */
  function duotone(img, w, h, ink, paper, contrast = 1.15) {
    const c = cv(w, h), x = c.getContext('2d');
    const s = Math.max(w / img.width, h / img.height);
    x.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
    const id = x.getImageData(0, 0, w, h), d = id.data;
    const I = ink.match(/\w\w/g).map(v => parseInt(v, 16)), P = paper.match(/\w\w/g).map(v => parseInt(v, 16));
    for (let i = 0; i < d.length; i += 4) {
      let g = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255;
      g = Math.min(1, Math.max(0, (g - .5) * contrast + .5 + (rnd() - .5) * .08));
      d[i] = I[0] + (P[0] - I[0]) * g; d[i + 1] = I[1] + (P[1] - I[1]) * g; d[i + 2] = I[2] + (P[2] - I[2]) * g;
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  // torn paper edge mask applied to an existing canvas (top and/or bottom)
  function tear(c, top = true, bottom = true, depth = 14) {
    const x = c.getContext('2d'), w = c.width, h = c.height;
    x.save(); x.globalCompositeOperation = 'destination-in'; x.beginPath();
    let y = top ? depth : 0; x.moveTo(0, y);
    for (let px = 0; px <= w; px += R(6, 18)) x.lineTo(px, top ? R(2, depth) : 0);
    x.lineTo(w, h);
    for (let px = w; px >= 0; px -= R(6, 18)) x.lineTo(px, bottom ? h - R(2, depth) : h);
    x.closePath(); x.fill(); x.restore();
    return c;
  }

  /* ── bodies ───────────────────────────────────────────── */
  const TEAMS = ['HOOPLA', 'COMETS', 'ACES', 'RIVETS', 'BOMBERS', 'SPARKS', 'BEARS', 'ZEPHYRS', 'ROCKETS', 'DUKES'];
  const PALETTES = [
    [C.red, C.cream, C.navy], [C.navy, C.mustard, C.cream], [C.mustard, C.navy, C.red], [C.teal, C.cream, C.mustard],
    [C.green, C.cream, C.red], [C.purple, C.mustard, C.cream], [C.orange, C.navy, C.cream], [C.cream, C.red, C.navy],
    [C.pink, C.navy, C.cream], [C.black, C.mustard, C.red], [C.sky, C.navy, C.red], [C.brown, C.cream, C.mustard],
  ];
  const TYPES = ['jersey', 'jersey', 'varsity', 'stripes', 'ringer', 'jacket', 'cardigan', 'jersey', 'stripes', 'varsity'];

  function body(W, H, spec = {}) {
    const pad = 18, c = cv(W + pad * 2, H + pad), x = c.getContext('2d');
    x.translate(pad, pad * .6);
    const type = spec.type || pick(TYPES), pal = spec.pal || pick(PALETTES);
    const [c1, c2, c3] = pal;
    const neckDepth = type === 'cardigan' ? .34 : type === 'jersey' && rnd() < .5 ? .26 : .13;
    const P = (u, v) => [u * W, v * H];
    const neck = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, u = .38 + .24 * t, v = Math.sin(t * Math.PI) * neckDepth * (type === 'cardigan' || neckDepth > .2 ? (1 - Math.abs(t - .5) * 2) * 1.4 : 1); neck.push(P(u, Math.min(v, neckDepth) + .01)); }
    const pts = [P(.03, 1.02), P(0, .45), P(.05, .17), P(.27, .055), P(.37, .015), ...neck, P(.63, .015), P(.73, .055), P(.95, .17), P(1, .45), P(.97, 1.02)];
    cut(x, pts, ctx => {
      ctx.fillStyle = c1; ctx.fillRect(-10, -10, W + 20, H + 20);
      if (type === 'stripes') { for (let y = H * .08; y < H; y += H * .16) { ctx.fillStyle = c2; ctx.fillRect(-10, y, W + 20, H * .075); } }
      if (type === 'varsity' || type === 'cardigan') { ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.lineWidth = 1; for (let y = 0; y < H; y += 5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); } }
      if (type === 'varsity') { for (let k = 0; k < 2; k++) { ctx.fillStyle = k ? c3 : c2; ctx.fillRect(-10, H * (.83 + k * .06), W + 20, H * .035); } }
      if (type === 'jacket') {
        ctx.fillStyle = 'rgba(255,255,255,.16)'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.ellipse(W * R(.1, .9), H * R(.2, .9), W * .04, H * .3, R(-.3, .3), 0, TAU); ctx.fill(); }
        ctx.strokeStyle = shade(c1, -.35); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W * .5, H * .14); ctx.lineTo(W * .5, H); ctx.stroke();
      }
      // trim on neckline
      ctx.save(); ctx.lineWidth = W * .045; ctx.strokeStyle = type === 'ringer' ? c2 : c2; ctx.lineJoin = 'round';
      ctx.beginPath(); neck.forEach((p, i) => i ? ctx.lineTo(p[0], p[1] + W * .02) : ctx.moveTo(p[0], p[1] + W * .02)); ctx.stroke();
      if (type === 'jacket') { ctx.lineWidth = W * .02; ctx.strokeStyle = c3; ctx.beginPath(); neck.forEach((p, i) => i ? ctx.lineTo(p[0], p[1] + W * .05) : ctx.moveTo(p[0], p[1] + W * .05)); ctx.stroke(); }
      ctx.restore();
      // side panels on jersey
      if (type === 'jersey') { ctx.fillStyle = c2; ctx.fillRect(-4, H * .2, W * .07, H); ctx.fillRect(W * .93, H * .2, W * .1, H); }
      if (type === 'cardigan') {
        ctx.fillStyle = C.cutWhite; ctx.beginPath(); ctx.moveTo(W * .4, 0); ctx.lineTo(W * .5, H * .4); ctx.lineTo(W * .6, 0); ctx.fill();
        ctx.fillStyle = c3; ctx.beginPath(); ctx.moveTo(W * .47, H * .07); ctx.lineTo(W * .53, H * .07); ctx.lineTo(W * .51, H * .38); ctx.lineTo(W * .49, H * .38); ctx.fill();
        for (let k = 0; k < 4; k++) { ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(W * .5, H * (.48 + k * .13), W * .022, 0, TAU); ctx.fill(); }
      }
    }, { border: Math.max(3, W * .018), key: shade(c1, -.5), dot: Math.max(5, W * .022) });

    // chest decoration
    const team = spec.team || pick(TEAMS), num = spec.num ?? RI(0, 99);
    if (type === 'jersey') {
      arcText(x, team, W * .5, H * .95, H * .66, `${Math.round(W * .085)}px Anton`, c2, .085, { stroke: c3, strokeW: 3 });
      text(x, String(num), W * .5, H * .66, `${Math.round(W * .27)}px Ultra`, c2, { stroke: c3, strokeW: Math.max(3, W * .02), shadow: 'rgba(0,0,0,.3)', sd: 4 });
    } else if (type === 'varsity') {
      const L = team[0];
      cut(x, [[W * .58, H * .3], [W * .82, H * .29], [W * .83, H * .58], [W * .57, H * .6]], c2, { border: 0, shadow: [3, 3], tone: false });
      text(x, L, W * .7, H * .55, `${Math.round(W * .2)}px Ultra`, c3, { stroke: c2, strokeW: 3 });
    } else if (type === 'ringer') {
      text(x, pick(['HOOPS!', 'Swell!', 'Go!', 'Wow!', 'Champ']), W * .5, H * .5, `${Math.round(W * .17)}px Shrikhand`, c2, { rot: -.12, shadow: c3, sd: 3 });
    } else if (type === 'jacket') {
      x.fillStyle = c2; x.beginPath(); x.arc(W * .3, H * .4, W * .09, 0, TAU); x.fill();
      text(x, team[0], W * .3, H * .44, `${Math.round(W * .11)}px Ultra`, c3);
      arcText(x, team, W * .5, H * 1.15, H * .55, `${Math.round(W * .07)}px Rye`, c2, .07);
    } else if (type === 'stripes' && rnd() < .5) {
      x.fillStyle = C.cutWhite; x.fillRect(W * .62, H * .3, W * .2, W * .2);
      text(x, String(num), W * .72, H * .3 + W * .16, `${Math.round(W * .13)}px Anton`, C.ink);
    }
    speckle(x, W, H, 160, .12);
    return { canvas: c, pad, type, pal, sleeve: type === 'stripes' ? c2 : (type === 'jersey' && rnd() < .6 ? C.cutWhite : c1), cuff: c2 };
  }

  function sleeve(w, h, color, cuff) {
    const c = cv(w + 16, h + 16), x = c.getContext('2d'); x.translate(8, 4);
    cut(x, [[w * .1, 0], [w * .9, 0], [w, h * .9], [w * .5, h], [0, h * .9]], ctx => {
      ctx.fillStyle = color; ctx.fillRect(-5, -5, w + 10, h + 10);
      ctx.fillStyle = cuff; ctx.fillRect(-5, h * .8, w + 10, h * .12);
    }, { border: 3, shadow: [4, 4], dot: 5, toneFn: (u) => .15 + .5 * u });
    return c;
  }

  /* ── props ────────────────────────────────────────────── */
  function pennant(word, col, txt) {
    const w = 300, h = 120, c = cv(w + 30, h + 30), x = c.getContext('2d'); x.translate(10, 10);
    x.fillStyle = '#6b4a2b'; x.fillRect(0, -6, 10, h + 40);
    cut(x, [[10, 0], [w, h * .46], [10, h]], col, { border: 3, shadow: [5, 5], dot: 6 });
    x.fillStyle = C.cutWhite; x.fillRect(10, 0, 22, h);
    text(x, word, 40 + (w - 60) * .42, h * .62, `${Math.round(h * .38)}px Rye`, txt, { align: 'center' });
    return c;
  }
  function sign(word, col, ink) {
    const w = 260, h = 150, c = cv(w + 30, h + 90), x = c.getContext('2d'); x.translate(10, 8);
    x.fillStyle = '#6b4a2b'; x.fillRect(w / 2 - 7, h - 10, 14, 90);
    cut(x, [[0, 6], [w, 0], [w - 4, h], [4, h - 4]], col, { border: 4, shadow: [6, 6], dot: 7, jit: 2.2 });
    const fs = word.length > 7 ? 46 : 62;
    text(x, word, w / 2, h / 2 + fs * .36, `${fs}px Anton`, ink, { rot: R(-.06, .06) });
    return c;
  }
  function foamFinger(col, word) {
    const w = 150, h = 260, c = cv(w + 30, h + 30), x = c.getContext('2d'); x.translate(12, 10);
    const pts = [[w * .38, 0], [w * .62, 0], [w * .66, h * .38], [w * .98, h * .42], [w, h * .7], [w * .88, h], [w * .12, h], [0, h * .62], [w * .1, h * .42], [w * .34, h * .4]];
    cut(x, pts, col, { border: 4, shadow: [5, 6], dot: 6 });
    text(x, word, w * .52, h * .82, `${Math.round(w * .32)}px Ultra`, C.cutWhite, { stroke: C.ink, strokeW: 4 });
    return c;
  }
  function popcorn() {
    const w = 120, h = 150, c = cv(w + 30, h + 60), x = c.getContext('2d'); x.translate(10, 46);
    for (let i = 0; i < 26; i++) { x.fillStyle = rnd() < .7 ? '#f8f0d0' : '#f2cf62'; x.beginPath(); x.arc(R(5, w - 5), R(-38, 6), R(8, 14), 0, TAU); x.fill(); x.strokeStyle = 'rgba(80,50,20,.4)'; x.lineWidth = 1; x.stroke(); }
    cut(x, [[0, 0], [w, 0], [w * .86, h], [w * .14, h]], ctx => {
      for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? C.cutWhite : C.red; ctx.fillRect(k * w / 6, -5, w / 6 + 1, h + 10); }
    }, { border: 3, shadow: [4, 5], dot: 5 });
    x.fillStyle = C.cutWhite; x.fillRect(w * .12, h * .38, w * .76, h * .26);
    text(x, 'POP!', w / 2, h * .59, '30px Ultra', C.red);
    return c;
  }
  function cap(w, col, brim, letter) {
    const h = w * .62, c = cv(w + 20, h + 20), x = c.getContext('2d'); x.translate(10, 6);
    cut(x, [[w * .08, h * .78], [w * .12, h * .35], [w * .3, h * .08], [w * .5, 0], [w * .7, h * .08], [w * .88, h * .35], [w * .92, h * .78]], col, { border: 3, shadow: [3, 4], dot: 5 });
    cut(x, [[w * .02, h * .74], [w * .98, h * .74], [w * 1.02, h * .9], [w * .5, h], [-w * .02, h * .9]], brim, { border: 3, shadow: [3, 4], dot: 5 });
    x.fillStyle = brim; x.beginPath(); x.arc(w * .5, h * .02, w * .05, 0, TAU); x.fill();
    text(x, letter, w * .5, h * .62, `${Math.round(w * .32)}px Ultra`, C.cutWhite, { stroke: C.ink, strokeW: 3 });
    return c;
  }
  function spring(w, h, col = '#c8c2b0') {
    const c = cv(w, h), x = c.getContext('2d');
    x.lineWidth = w * .16; x.lineCap = 'round'; x.strokeStyle = '#3a3330';
    const coil = () => { x.beginPath(); const n = 9; for (let i = 0; i <= n; i++) { const y = h - i / n * h; x.lineTo(i % 2 ? w * .85 : w * .15, y); } x.stroke(); };
    x.save(); x.translate(2, 2); coil(); x.restore();
    x.strokeStyle = col; x.lineWidth = w * .12; coil();
    return c;
  }

  /* ── bench / ad-board strips ──────────────────────────── */
  const ADS = [
    ['FIZZ-O COLA', '5¢ · ICE COLD', 'Ultra'], ['BUTTER-NUT', 'POPCORN', 'Shrikhand'], ['PEP! TONIC', 'for the nerves', 'Abril'],
    ['GLOW-RITE', 'BULBS', 'Anton'], ['KOOL-KAT', 'SHOES', 'Rye'], ['ATOMIC GUM', "it's explosive!", 'Ultra'],
    ['SUNNY-SIDE', 'BREAD', 'Shrikhand'], ['DR. BOUNCE', 'HAIR OIL', 'Abril'], ['SWELL-O', 'RADIO', 'Anton'],
    ['MAPLE JACK', 'SYRUP', 'Rye'], ['ZIP-ZAP', 'SODA', 'Ultra'], ['GRANNY’S', 'PIE', 'Shrikhand'],
  ];
  function bench(W, H, row, riser = 0, ads = true) {
    const c = cv(W, H + 20 + riser), x = c.getContext('2d');
    const base = [C.red, C.mustard, C.navy][row];
    if (riser) { // bleacher risers below the lip, so hopping fans never reveal the void
      const rc = ['#2b2420', '#3a2f28', '#2a2c44'][row];
      x.fillStyle = rc; x.fillRect(0, H, W, riser + 20);
      for (let y = H + 24; y < H + riser + 20; y += 46) { x.fillStyle = 'rgba(255,240,210,.10)'; x.fillRect(0, y, W, 5); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, y + 5, W, 8); }
      halftone(x, 0, H, W, riser + 20, 10, (u, v) => .15 + .3 * v, 'rgba(0,0,0,.25)');
    }
    // shadow cast on the people behind
    x.fillStyle = 'rgba(25,12,10,.35)'; path(x, rough([[0, 4], [W, 0], [W, H + 20], [0, H + 20]], 2, 40)); x.fill();
    cut(x, [[0, 12], [W, 8], [W, H + 30], [0, H + 30]], base, { border: 4, shadow: null, dot: 9, jit: 2.5, step: 30, toneFn: (u, v) => .2 + .4 * v });
    // ad boards
    let px = R(10, 60);
    const bh = H * .62, by = 12 + H * .17;
    let k = RI(0, ADS.length - 1);
    if (!ads) { // plain painted rail with a single pin-stripe
      x.fillStyle = 'rgba(255,245,220,.55)'; x.fillRect(0, 12 + H * .62, W, Math.max(2, H * .05));
      px = W;
    }
    while (px < W - 40) {
      const ad = ADS[k++ % ADS.length], bw = bh * R(2.6, 3.6);
      const bg = pick([C.cutWhite, C.cream, C.mustard, C.sky, C.pink].filter(v => v !== base));
      cut(x, [[px, by], [px + bw, by + R(-2, 2)], [px + bw, by + bh], [px, by + bh]], bg, { border: 2, shadow: [3, 3], dot: 6, jit: 1 });
      const ink = pick([C.red, C.navy, C.ink, C.teal]);
      text(x, ad[0], px + bw / 2, by + bh * .56, `${Math.round(bh * .44)}px ${ad[2]}`, ink, {});
      text(x, ad[1], px + bw / 2, by + bh * .88, `${Math.round(bh * .2)}px Elite`, C.ink, {});
      px += bw + R(18, 50);
      if (rnd() < .4 && px < W - 100) { text(x, '★', px - 14, by + bh * .66, `${Math.round(bh * .5)}px Anton`, C.cutWhite); }
    }
    // stencilled seat numbers on the lip
    x.globalAlpha = .7;
    for (let s = 1, sx = 60; sx < W; sx += R(140, 200), s++) text(x, `${'CBA'[row]}${s}`, sx, 12 + H * .13, `${Math.round(H * .11)}px Anton`, C.cutWhite);
    x.globalAlpha = 1;
    speckle(x, W, H, 900, .14);
    return c;
  }

  /* ── the reverse side of a magazine clipping ──────────── */
  const BACKTEXT = ['REDUCE WITHOUT DIETING', 'Send no money!', 'NOW IN 3 COLORS', 'free booklet', 'Is your hair', 'TRY IT TONIGHT', 'mail coupon', 'ONLY $1.98', 'the modern way', 'MEN! WOMEN!', 'guaranteed', 'BRIGHTER TEETH', 'Act now —', 'stop that itch'];
  function backPrint(w = 300, h = 360) {
    const c = cv(w, h), x = c.getContext('2d');
    x.fillStyle = '#ece3cc'; x.fillRect(0, 0, w, h);
    x.save(); x.translate(w, 0); x.scale(-1, 1); x.globalAlpha = .34;
    let y = 30;
    while (y < h + 20) {
      if (rnd() < .25) {
        x.fillStyle = '#5a5248'; const bh = R(40, 90); x.fillRect(R(0, w * .3), y, R(w * .4, w * .8), bh);
        halftone(x, 0, y, w, bh, 6, () => R(.2, .9), 'rgba(236,227,204,.8)'); y += bh + 14;
      } else {
        const big = rnd() < .3, s = pick(BACKTEXT);
        text(x, big ? s.toUpperCase() : s, R(10, 40), y, big ? `${RI(22, 34)}px Anton` : `${RI(14, 18)}px Elite`, '#2a2420', { align: 'left' });
        y += big ? 36 : 22;
      }
    }
    x.restore();
    speckle(x, w, h, 300, .16);
    return c;
  }

  /* ── tomato + splat ───────────────────────────────────── */
  function tomato(r = 60) {
    const c = cv(r * 2.6, r * 2.6), x = c.getContext('2d'), m = r * 1.3;
    const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, rr = r * (1 + R(-.06, .06)) * (1 - .12 * Math.cos(a * 2)); pts.push([m + Math.cos(a) * rr, m + Math.sin(a) * rr * .9]); }
    cut(x, pts, C.tomato, { border: 4, shadow: [5, 6], dot: 7, toneFn: (u, v) => .1 + .6 * Math.hypot(u - .3, v - .3) });
    x.fillStyle = 'rgba(255,240,220,.6)'; x.beginPath(); x.ellipse(m - r * .35, m - r * .3, r * .22, r * .12, -.6, 0, TAU); x.fill();
    const leaf = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, rr = i % 2 ? r * .14 : r * .42; leaf.push([m + Math.cos(a) * rr, m - r * .78 + Math.sin(a) * rr * .5]); }
    cut(x, leaf, C.green, { border: 2, shadow: [2, 2], tone: false });
    return c;
  }
  function splat(r = 150) {
    const c = cv(r * 3, r * 3.6), x = c.getContext('2d'), m = r * 1.5;
    const pts = [];
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, rr = i % 2 ? r * R(.55, .75) : r * R(.9, 1.35); pts.push([m + Math.cos(a) * rr, m + Math.sin(a) * rr]); }
    for (let i = 0; i < 3; i++) {
      const dx = m + R(-r * .45, r * .45), w = R(12, 20), y0 = m + r * .45, L = R(r * .4, r * 1.2);
      x.save(); x.translate(4, 4); x.fillStyle = 'rgba(25,12,10,.3)'; x.beginPath(); x.moveTo(dx - w / 2, y0); x.lineTo(dx - w * .35, y0 + L); x.arc(dx, y0 + L, w * .42, Math.PI, 0, true); x.lineTo(dx + w / 2, y0); x.fill(); x.restore();
      x.fillStyle = C.tomato; x.beginPath(); x.moveTo(dx - w / 2, y0); x.lineTo(dx - w * .35, y0 + L); x.arc(dx, y0 + L, w * .42, Math.PI, 0, true); x.lineTo(dx + w / 2, y0); x.fill();
    }
    cut(x, pts, C.tomato, { border: 5, shadow: [7, 8], dot: 9 });
    for (let i = 0; i < 9; i++) { x.fillStyle = '#f4d77a'; x.beginPath(); x.ellipse(m + R(-r * .5, r * .5), m + R(-r * .5, r * .5), R(5, 9), R(3, 5), R(0, 3), 0, TAU); x.fill(); }
    return c;
  }

  /* ── starburst sticker ────────────────────────────────── */
  function starSticker(r, col, word, ink) {
    const c = cv(r * 2.4, r * 2.4), x = c.getContext('2d'), m = r * 1.2;
    const pts = []; const n = 18;
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? r * .74 : r; pts.push([m + Math.cos(a) * rr, m + Math.sin(a) * rr]); }
    cut(x, pts, col, { border: 5, shadow: [6, 7], dot: 8, jit: .8 });
    const fs = r * (word.length > 5 ? .42 : .55);
    text(x, word, m, m + fs * .36, `${Math.round(fs)}px Ultra`, ink, { rot: -.12, stroke: C.cutWhite, strokeW: 5 });
    return c;
  }

  /* ── meter dial ───────────────────────────────────────── */
  function meterDial(c) {
    const x = c.getContext('2d'), w = c.width, h = c.height, cx = w / 2, cy = h * .86, r = w * .44;
    x.clearRect(0, 0, w, h);
    cut(x, [[8, 10], [w - 8, 4], [w - 4, h - 6], [6, h - 2]], C.cutWhite, { border: 0, shadow: null, dot: 7 });
    const segs = [C.navy, C.olive, C.mustard, C.tomato, C.red];
    for (let i = 0; i < 5; i++) {
      const a0 = Math.PI + i / 5 * Math.PI, a1 = Math.PI + (i + 1) / 5 * Math.PI;
      x.beginPath(); x.arc(cx, cy, r, a0, a1); x.arc(cx, cy, r * .62, a1, a0, true); x.closePath(); x.fillStyle = segs[i]; x.fill();
    }
    x.strokeStyle = C.ink; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r, Math.PI, TAU); x.stroke();
    for (let i = 0; i <= 20; i++) { const a = Math.PI + i / 20 * Math.PI; x.lineWidth = i % 5 ? 2 : 4; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * .62, cy + Math.sin(a) * r * .62); x.lineTo(cx + Math.cos(a) * r * .52, cy + Math.sin(a) * r * .52); x.stroke(); }
    const labels = ['BOO', 'MEH', 'SWELL', 'WOW', 'HOOPLA!'];
    labels.forEach((l, i) => { const a = Math.PI + (i + .5) / 5 * Math.PI; text(x, l, cx + Math.cos(a) * r * .81, cy + Math.sin(a) * r * .81 + 7, `${i === 4 ? 17 : 19}px Anton`, C.cutWhite, { rot: a + Math.PI / 2 }); });
    speckle(x, w, h, 200, .15);
  }

  window.PAPER = { C, rnd, R, RI, pick, cv, rough, path, cut, text, arcText, halftone, shade, speckle, grain, sunburst, duotone, tear, body, sleeve, pennant, sign, foamFinger, popcorn, cap, spring, bench, backPrint, tomato, splat, starSticker, meterDial, PALETTES, TEAMS, reseed: s => { seed = s; } };
})();
