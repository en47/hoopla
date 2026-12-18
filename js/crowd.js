/* ─────────────────────────────────────────────────────────────
   CROWD — collage puppets on three tiers of bleachers.
   A fan = photographic head (top, jaw, hole, eyes, lids, mouth)
         + cut-paper jersey + two stretchy sleeves with real hands
         + an optional prop. Animated "on twos" like stop motion.
   ───────────────────────────────────────────────────────────── */
(function () {
  const P = PAPER, C = P.C;
  const DEG = Math.PI / 180;
  const ROW_COUNT = +(new URLSearchParams(location.search).get('rows') || CONFIG.rows || 3);
  const LAYOUTS = {
    3: [
      { benchY: 978, headW: 250, jit: 26, benchH: 110, hop: 66, hopDur: .52, delay: 0, pad: 120, max: 8 },
      { benchY: 754, headW: 162, jit: 14, benchH: 66, hop: 44, hopDur: .43, delay: .1, pad: 90, max: 11 },
      { benchY: 526, headW: 114, jit: 10, benchH: 44, hop: 28, hopDur: .35, delay: .2, pad: 60, max: 11 },   // 後排 11 人（可加 right: 1650 讓出右上角）
    ],
    2: [
      { benchY: 984, headW: 290, jit: 26, benchH: 104, hop: 70, hopDur: .54, delay: 0, pad: 150, max: 7 },
      { benchY: 700, headW: 196, jit: 16, benchH: 70, hop: 48, hopDur: .45, delay: .12, pad: 110, max: 10 },
    ],
  };
  const ROWS = LAYOUTS[ROW_COUNT] || LAYOUTS[3];
  // hand photo geometry: wrist (where the sleeve covers the cut) and the wrist→fist angle
  const WRIST = [.66, .97], HAND_A0 = Math.atan2(-.45 * 474, -.23 * 420) / (Math.PI / 180);
  const fans = [];
  const G = { // global crowd drive, written by the director
    excite: 0, level: 0, displeasure: 0, gaze: 0, frenzy: 0, mode: 'idle', clapAll: false, leaving: false,
  };
  const img = (id, part) => `assets/heads/${id}_${part}.webp`;
  const handImg = 'assets/img/hand_thumb.webp', HAND_AR = 474 / 420;
  const BACKS = [];

  function el(tag, cls, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function box(e, b) { e.style.left = b[0] * 100 + '%'; e.style.top = b[1] * 100 + '%'; e.style.width = b[2] * 100 + '%'; e.style.height = b[3] * 100 + '%'; }

  /* ── head puppet (also used for giant close-ups) ───────── */
  function buildHead(m, hw) {
    const hh = hw * m.h / m.w;
    const head = el('div', 'head'); head.style.width = hw + 'px'; head.style.height = hh + 'px';
    const parts = { head };
    const sh = el('div', 'shadow', head); sh.style.webkitMaskImage = sh.style.maskImage = `url(${img(m.id, 'top')})`;
    const add = (k, cls, part) => { const i = el('img', cls, head); i.src = img(m.id, part); i.draggable = false; parts[k] = i; return i; };
    add('top', 'top', 'top'); box(parts.top, [0, 0, 1, 1]);
    add('hole', 'hole', 'hole'); box(parts.hole, [0, 0, 1, 1]);
    add('jaw', 'jaw', 'jaw'); box(parts.jaw, [0, 0, 1, 1]);
    for (const s of ['L', 'R']) {
      add('lid' + s, 'lid', 'lid' + s); box(parts['lid' + s], m['lid' + s]);
      add('eye' + s, 'eye', 'eye' + s); box(parts['eye' + s], m['eye' + s]);
    }
    add('mouth', 'mouth', 'mouth'); box(parts.mouth, m.mouth);
    const back = el('div', 'back', head);
    back.style.webkitMaskImage = back.style.maskImage = `url(${img(m.id, 'top')})`;
    if (!BACKS.length) for (let i = 0; i < 4; i++) BACKS.push(P.backPrint().toDataURL('image/jpeg', .7));
    back.style.backgroundImage = `url(${P.pick(BACKS)})`;
    parts.back = back;
    return { el: head, parts, hw, hh, m };
  }

  // pose a head's inner pieces. s = {jaw:0..1, eyes:scale|0, eyeRot, eyeDX, eyeDY, lids:bool, frown:bool, mega:scale|0, back:bool}
  function poseHead(H, s) {
    const p = H.parts, hh = H.hh, hw = H.hw;
    const j = s.jaw || 0;
    p.jaw.style.transform = j ? `translateY(${j * hh * .14}px) rotate(${(s.jawTilt || 0)}deg)` : '';
    p.hole.style.visibility = j > .02 ? 'visible' : 'hidden';
    const showEyes = !!s.eyes;
    for (const k of ['L', 'R']) {
      const e = p['eye' + k], sign = k === 'L' ? -1 : 1;
      e.style.visibility = showEyes && !s.lids ? 'visible' : 'hidden';
      if (showEyes) e.style.transform = `translate(${(s.eyeDX || 0) * hw}px, ${(s.eyeDY || 0) * hh}px) rotate(${(s.eyeRot || 0) * sign}deg) scale(${s.eyes})`;
      p['lid' + k].style.visibility = s.lids ? 'visible' : 'hidden';
    }
    const mo = p.mouth;
    if (s.frown) { mo.style.visibility = 'visible'; mo.style.transform = `translateY(${hh * .012}px) scale(${s.frownS || 1.18}, ${-(s.frownS || 1.18)})`; }
    else if (s.mega) { mo.style.visibility = 'visible'; mo.style.transform = `scale(${s.mega})`; }
    else mo.style.visibility = 'hidden';
    const b = !!s.back;
    p.back.style.display = b ? 'block' : 'none';
    for (const k of ['top', 'jaw']) p[k].style.visibility = b ? 'hidden' : 'visible';
    if (b) { p.hole.style.visibility = 'hidden'; p.mouth.style.visibility = 'hidden'; p.eyeL.style.visibility = p.eyeR.style.visibility = 'hidden'; p.lidL.style.visibility = p.lidR.style.visibility = 'hidden'; }
  }

  /* ── build a full fan ──────────────────────────────────── */
  function buildFan(m, row, x, idx) {
    const R = ROWS[row];
    const hw = R.headW + P.R(-R.jit, R.jit) * (m.id === '9dd1848e' ? -1.5 : 1) + (m.id === '9dd1848e' ? 40 : 0);
    const H = buildHead(m, hw), hh = H.hh;
    const bw = hw * (row === 0 ? P.R(1.3, 1.45) : P.R(1.4, 1.6)), bh = hw * 1.6;
    const bodyTop = -hw * (row === 0 ? P.R(.86, .96) : P.R(1.0, 1.1));
    const root = el('div', 'fan');
    root.style.left = x + 'px'; root.style.top = R.benchY + P.R(-6, 6) + 'px';

    // spring (behind head)
    const spr = P.spring(hw * .22, hw * 1.2);
    spr.className = 'spring'; root.appendChild(spr);
    spr.style.width = hw * .22 + 'px'; spr.style.height = hw * 1.2 + 'px';
    spr.style.left = -hw * .11 + 'px'; spr.style.top = bodyTop - hw * 1.2 + hw * .2 + 'px';

    // head (behind jersey neckline)
    const headTop = bodyTop + hw * .07 - m.chin[1] * hh;
    H.el.style.left = (-hw / 2 - (m.chin[0] - .5) * hw) + 'px'; H.el.style.top = headTop + 'px';
    root.appendChild(H.el);

    // body
    const B = P.body(bw, bh);
    const body = B.canvas; body.className = 'body'; root.appendChild(body);
    body.style.width = B.canvas.width + 'px'; body.style.height = B.canvas.height + 'px';
    body.style.left = (-bw / 2 - B.pad) + 'px'; body.style.top = (bodyTop - B.pad * .6) + 'px';

    // arms: only front row always, middle row about half, back row none
    const hasArms = row === 0 || (row === 1 && P.rnd() < .55);
    const sw = bw * .15, L0 = bh * .46, hs = hw * .4;
    const arms = [];
    if (hasArms) for (const side of [-1, 1]) {
      const hd = el('img', 'hand', root); hd.src = handImg; hd.draggable = false;
      const hH = hs * HAND_AR;
      hd.style.width = hs + 'px'; hd.style.height = hH + 'px';
      hd.style.left = (-hs * WRIST[0]) + 'px'; hd.style.top = (-hH * WRIST[1]) + 'px';
      hd.style.transformOrigin = `${WRIST[0] * 100}% ${WRIST[1] * 100}%`;
      const sl = P.sleeve(sw, L0, B.sleeve, B.cuff); sl.className = 'sleeve'; root.appendChild(sl);
      sl.style.width = sl.width + 'px'; sl.style.height = sl.height + 'px';
      const S = [side * bw * .36, bodyTop + bh * .12];
      sl.style.left = (S[0] - sl.width / 2) + 'px'; sl.style.top = (S[1] - 4) + 'px';
      sl.style.visibility = hd.style.visibility = 'hidden';
      arms.push({ side, sl, hd, S, cur: null, L0, shown: false, hs });
    }

    // props: few, and only some rows
    let prop = null, propKind = null, signWords = null;
    const pr = P.rnd();
    const propChance = [.25, .28, .22][row] ?? .2;
    if (pr < propChance) {
      propKind = row === 2 || !hasArms ? 'pennant' : P.pick(['sign', 'pennant', 'finger', 'sign']);
      let c;
      const col = P.pick([C.red, C.navy, C.mustard, C.teal]);
      const txt = col === C.mustard ? C.navy : C.cutWhite;
      if (propKind === 'pennant') c = P.pennant(P.pick(LINES.pennants), col, txt);
      else if (propKind === 'finger') c = P.foamFinger(P.pick([C.mustard, C.red, C.teal]), '#1');
      else {
        signWords = P.pick(LINES.signs);
        const a = P.sign(signWords[0], C.cutWhite, C.red), b = P.sign(signWords[1], C.ink, C.mustard);
        c = el('div'); c.appendChild(a); c.appendChild(b); a.style.position = b.style.position = 'absolute'; b.style.display = 'none';
        c.width = a.width; c.height = a.height; c._faces = [a, b];
      }
      prop = c; prop.classList.add('prop');
      root.insertBefore(prop, arms.length ? arms[0].hd : null);
      const sc = { pennant: hw * 1.15, finger: hw * .6, sign: hw * 1.05 }[propKind] / (c.width);
      prop._w = c.width * sc; prop._h = c.height * sc;
      prop.style.width = prop._w + 'px'; prop.style.height = prop._h + 'px';
      if (c._faces) c._faces.forEach(f => { f.style.width = prop._w + 'px'; f.style.height = prop._h + 'px'; });
      prop._grip = { pennant: [.05, .9], finger: [.5, .92], sign: [.5, .93] }[propKind];
      prop.style.left = (-prop._w * prop._grip[0]) + 'px'; prop.style.top = (-prop._h * prop._grip[1]) + 'px';
      prop.style.transformOrigin = `${prop._grip[0] * 100}% ${prop._grip[1] * 100}%`;
      // armless holders: the stick rises from behind the bench
      prop._fixed = !hasArms ? [(P.rnd() < .5 ? -1 : 1) * bw * .3, -hw * .05] : null;
    }

    const f = {
      m, row, x, idx, root, H, hw, hh, bw, bh, bodyTop, headTop, body, arms, spr, prop, propKind, signWords,
      propHand: P.rnd() < .5 ? 0 : 1,
      hype: P.R(.75, 1.3) * (m.id === 'e3e0beaa' || m.id === 'a8c0845d' ? 1.25 : 1),
      grump: P.R(.7, 1.3) * (m.id === '04891952' || m.id === '23cdf528' || m.id === 'a387c285' ? 1.3 : 1),
      lag: P.R(.12, .5),
      phase: P.R(0, 6.28), jawRate: P.R(9, 15),
      style: P.pick(['jaw', 'jaw', 'jaw', 'eyes', 'mouth']),
      cheerPose: P.pick(['cheer', 'cheer', 'clap', 'pump', 'clap']),
      sadPose: P.pick(['thumbsDown', 'thumbsDown', 'facepalm', 'crossed', 'thumbsDown', 'crossed']),
      turner: P.rnd() < .3, tiltDir: P.rnd() < .5 ? -1 : 1,
      E: 0, D: 0, hops: [], blinkAt: P.R(1, 6), blinkUntil: 0, turn: 0, turnT: 0,
      weird: null, say: null, forced: null, sinkOut: 0,
    };
    if (f.propKind && arms.length) f.cheerPose = 'prop';
    if (!arms.length) f.sadPose = 'none';
    root._fan = f;
    return f;
  }

  /* ── layout ───────────────────────────────────────────── */
  function build(stands) {
    const HEADS = window.HEADS;
    P.reseed(1962);
    for (let r = ROWS.length - 1; r >= 0; r--) {
      const R = ROWS[r];
      const rowEl = el('div', 'row row-' + r, stands);
      const list = HEADS.filter(h => h.row === r).slice(0, R.max);
      // shuffle a bit but keep it deterministic
      const order = list.map((h, i) => [h, P.rnd()]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
      const n = order.length, span = (R.right ?? 1920 + R.pad) + R.pad - R.headW * .2;
      const made = order.map((m, i) => {
        const x = -R.pad + R.headW * .1 + (i + .5) * span / n + P.R(-span / n * .18, span / n * .18) + (r % 2 ? span / n * .25 : 0);
        return buildFan(m, r, x, i);
      });
      // z-order: random interleave so bodies overlap like a real crowd
      made.map(f => [f, P.rnd()]).sort((a, b) => a[1] - b[1]).forEach(([f], z) => { f.root.style.zIndex = 10 + z; rowEl.appendChild(f.root); fans.push(f); });
      const riser = r === 0 ? 0 : 1080 - R.benchY - R.benchH + 20;
      const bc = P.bench(1980, R.benchH, r, riser, r === 0);
      const bench = el('div', 'bench', rowEl); bench.appendChild(bc);
      bench.style.top = (R.benchY - 6) + 'px'; bench.style.height = R.benchH + 20 + riser + 'px';
    }
    fans.sort((a, b) => a.row - b.row || a.x - b.x);
    return fans;
  }

  /* ── scheduling helpers for the director ──────────────── */
  function hopBurst(level, origin = 960) {
    const now = performance.now() / 1000;
    for (const f of fans) {
      const R = ROWS[f.row];
      const delay = R.delay + Math.abs(f.x - origin) * .00018 + P.R(0, .14) + f.lag * .2;
      const n = Math.round(2 + level * 1.6 + P.R(0, 2));
      let t = now + delay;
      for (let k = 0; k < n; k++) {
        const d = R.hopDur * P.R(.85, 1.15) * (1 - Math.min(.35, level * .05));
        const h = R.hop * P.R(.6, 1.1) * f.hype * (1 + level * .22) * (k === 0 ? 1.25 : 1);
        f.hops.push({ t0: t, d, h });
        t += d + P.R(0, .12) * (level > 3 ? .3 : 1);
      }
    }
  }
  const MAX_BUBBLES = 2;   // 同時最多幾個對話框（字太多遠看只是一堆白色小方塊）
  function say(f, text, dur = 2.4, force = false) {
    if (!f) return;
    if (!force && !f.say && fans.filter(x => x.say).length >= MAX_BUBBLES) return;
    if (f.say) f.say.el.remove();
    const b = el('div', 'bubble', f.root); b.textContent = text;
    const fs = [34, 28, 24][f.row] * (ROW_COUNT === 2 ? 1.1 : 1); b.style.fontSize = fs + 'px';
    b.style.left = (f.hw * .28) + 'px'; b.style.top = (f.headTop - fs * 2.2) + 'px';
    b.style.transform = `rotate(${P.R(-6, 4)}deg)`;
    f.say = { el: b, until: performance.now() / 1000 + dur };
  }
  function weird(f, kind, dur) { f.weird = { kind, t0: performance.now() / 1000, dur }; }

  /* ── per-frame posing ─────────────────────────────────── */
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const jitter = (a) => (Math.random() - .5) * 2 * a;

  // aim the sleeve from shoulder toward target; length only flexes a little.
  // the hand's wrist sits inside the cuff and turns with the forearm.
  function poseArm(a, T, twist = 0, k = .6) {
    if (!T) {
      if (a.shown) { a.sl.style.visibility = a.hd.style.visibility = 'hidden'; a.shown = false; a.cur = null; }
      return;
    }
    if (!a.shown) { a.sl.style.visibility = a.hd.style.visibility = 'visible'; a.shown = true; }
    if (!a.cur) a.cur = [T[0], T[1]];
    a.cur[0] = lerp(a.cur[0], T[0], k); a.cur[1] = lerp(a.cur[1], T[1], k);
    const [sx, sy] = a.S;
    let dx = a.cur[0] - sx, dy = a.cur[1] - sy;
    const d = Math.max(1, Math.hypot(dx, dy)), reach = a.hs * .5 * Math.cos(twist * DEG);
    const len = clamp(d - reach, a.L0 * .55, a.L0 * 1.25);
    const ux = dx / d, uy = dy / d;
    const th = Math.atan2(-dx, dy) / DEG;
    a.sl.style.transform = `rotate(${th}deg) scaleY(${len / a.L0})`;
    // wrist tucked a bit inside the cuff
    const ex = sx + ux * (len - a.hs * .12), ey = sy + uy * (len - a.hs * .12);
    const phi = Math.atan2(uy, ux) / DEG;
    const mirror = a.side < 0 ? -1 : 1;
    const a0 = mirror > 0 ? HAND_A0 : 180 - HAND_A0;
    const rot = phi - a0 + twist * mirror;
    a.hd.style.transform = `translate(${ex}px, ${ey}px) rotate(${rot}deg) scaleX(${mirror})`;
    const fa = (phi + twist * mirror) * DEG;   // fist direction (twist bends the wrist)
    a.hand = [ex + Math.cos(fa) * a.hs * .5, ey + Math.sin(fa) * a.hs * .5];
  }

  function update(t, dt) {
    const g = G;
    for (const f of fans) {
      // ── mood follow (each fan reacts with personal lag) ──
      const kE = 1 - Math.exp(-dt / (f.lag + .05)), kD = 1 - Math.exp(-dt / (f.lag * 3 + .4));
      const tE = g.excite * f.hype, tD = clamp(g.displeasure * f.grump, 0, 1.2);
      f.E = lerp(f.E, tE, kE); f.D = lerp(f.D, tD, kD);
      const E = f.E, D = f.D, lvl = g.level;

      // continuous hopping when the place is on fire
      if (E > 1.6 && !f.hops.some(h => t < h.t0 + h.d) && Math.random() < .5) {
        const R = ROWS[f.row]; f.hops.push({ t0: t + P.R(0, .1), d: R.hopDur * P.R(.8, 1.1), h: R.hop * P.R(.5, 1) * Math.min(2, E * .5) });
      }
      let hop = 0, squash = 0;
      for (let i = f.hops.length - 1; i >= 0; i--) {
        const h = f.hops[i], u = (t - h.t0) / h.d;
        if (u > 1) { f.hops.splice(i, 1); continue; }
        if (u < 0) continue;
        hop += -4 * h.h * u * (1 - u);
        if (u < .14 || u > .86) squash = Math.max(squash, .5);
      }

      // ── head ──
      let hx = 0, hy = 0, hr = 0, hs = 1;
      hr += jitter(.7) + Math.sin(t * 1.3 + f.phase) * 1.2;           // breathing boil
      if (E > .3) { hr += Math.sin(t * 8.5 + f.phase) * Math.min(12, E * 4); hy -= Math.min(1, E) * f.hh * .05; }
      if (D > .2) { hr += f.tiltDir * D * 11; hy += D * f.hh * .1; }
      // head pops off on a spring (level 3+)
      let lift = 0;
      if (E > 2.2) lift = (E - 2.2) * f.hh * .22 * (.6 + .4 * Math.abs(Math.sin(t * 6 + f.phase)));
      if (g.frenzy && f.row < 2) hr += Math.sin(t * 3 + f.phase) * 60 * g.frenzy;
      if (g.level >= 5 && (f.idx % 3 === 0)) hr = (t * 360 * 1.5 + f.phase * 57) % 360; // full spins
      hy -= lift;
      // sinking out of sight when the crowd leaves
      if (g.leaving && f.sinkOut > 0) hy += f.sinkOut;

      // head turn (backs of clippings) during mutiny / leaving
      const wantTurn = (D > .85 && f.turner) || (g.leaving && f.leaveT && t > f.leaveT);
      if (wantTurn && f.turn < 1) f.turn = Math.min(1, f.turn + .34);
      if (!wantTurn && f.turn > 0) f.turn = Math.max(0, f.turn - .34);
      const sx = Math.cos(f.turn * Math.PI);

      // weird idle moments
      const w = f.weird;
      let eyesScale = 0, eyeDX = g.gaze * .025, eyeRot = 0, eyeDY = 0;
      if (Math.abs(g.gaze) > .05) eyesScale = 1;
      if (w) {
        const u = (t - w.t0) / w.dur;
        if (u > 1) f.weird = null;
        else if (w.kind === 'stare') eyesScale = 1 + Math.min(1.3, u * 2.2) * (u < .92 ? 1 : 0);
        else if (w.kind === 'owl') hr += (u < .15 ? u / .15 : u > .85 ? (1 - u) / .15 : 1) * 95 * f.tiltDir;
        else if (w.kind === 'peek') lift = Math.sin(u * Math.PI) * f.hh * .6, hy -= lift;
        else if (w.kind === 'shrink') hs = 1 - Math.sin(u * Math.PI) * .45;
        else if (w.kind === 'grow') hs = 1 + Math.sin(u * Math.PI) * .55;
      }

      // ── face pieces ──
      let jaw = 0, lids = false, frown = false, mega = 0;
      if (E > .25) {
        const amt = clamp(E * .45, 0, 1);
        if (f.style === 'mouth' && E > .8) mega = 1.4 + Math.min(1.1, E * .3) * (.7 + .3 * Math.abs(Math.sin(t * f.jawRate)));
        else jaw = amt * (.45 + .55 * Math.abs(Math.sin(t * f.jawRate + f.phase)));
        if (f.style === 'eyes' && E > .7) eyesScale = 1.5 + Math.min(1, E * .25) * Math.abs(Math.sin(t * 5 + f.phase));
        if (E > 2.5 && f.idx % 2) eyesScale = Math.max(eyesScale, 1.6 + Math.random() * .6);
      }
      if (D > .45) { frown = true; eyesScale = eyesScale || (f.row < 2 ? .95 : 0); eyeRot = 14 * D; eyeDY = .012 * D; }
      if (D > .6 && g.mode === 'boo' && f.idx % 2 === 0) { jaw = .32 + .25 * Math.abs(Math.sin(t * 4 + f.phase)); frown = false; } // "BOOOO" o-mouth
      // restless yawns
      if (g.mode === 'restless' && D < .5 && ((t + f.phase * 3) % 11) < 1.6 && f.idx % 3 === 1) { jaw = .9; lids = true; }
      // blinks
      if (t > f.blinkAt) { f.blinkUntil = t + (Math.random() < .2 ? .25 : .12); f.blinkAt = t + P.R(2, 6.5); }
      if (t < f.blinkUntil) lids = true;
      if (E > 2.8 && f.idx % 4 === 0) lids = true;          // ecstatic squeeze

      poseHead(f.H, { jaw, eyes: eyesScale, eyeRot, eyeDX, eyeDY, lids, frown, mega, back: sx < 0, jawTilt: E > 1.5 ? jitter(6) : 0 });
      f.H.el.style.transform = `translate(${hx + jitter(.6)}px, ${hy}px) rotate(${hr}deg) scale(${hs * sx}, ${hs})`;
      if (lift > f.hh * .06) {
        f.spr.style.visibility = 'visible';
        f.spr.style.transform = `translateY(${hy * .0}px) scaleY(${clamp((lift + f.hw * .3) / (f.hw * 1.2), .2, 1.6)})`;
      } else f.spr.style.visibility = 'hidden';

      // ── body + arms ──
      const sq = squash ? `scale(${1 + .06 * squash}, ${1 - .08 * squash})` : '';
      f.body.style.transform = `${sq} rotate(${jitter(.5) + (D > .5 ? f.tiltDir * 1.5 : 0)}deg)`;
      let pose = 'rest';
      if (f.forced && t < f.forced.until) pose = f.forced.pose;
      else if (g.clapAll) pose = 'clap';
      else if (E > .55) pose = f.cheerPose;
      else if (D > .55) pose = f.sadPose;
      else if (D > .25) pose = f.idx % 2 ? 'crossed' : 'rest';
      else if (f.propKind) pose = 'propRest';
      armPose(f, pose, t, E, D);

      // root boil + hop
      const yOut = (g.leaving && f.sinkOut) ? f.sinkOut * .6 : 0;
      f.root.style.transform = `translate(${jitter(.8)}px, ${hop + yOut}px) rotate(${jitter(.35)}deg)`;

      // bubbles
      if (f.say && t > f.say.until) { f.say.el.remove(); f.say = null; }
      // sign flip
      if (f.prop && f.prop._faces) {
        const sour = D > .45;
        f.prop._faces[0].style.display = sour ? 'none' : 'block';
        f.prop._faces[1].style.display = sour ? 'block' : 'none';
      }
    }
  }

  function armPose(f, pose, t, E, D) {
    const hw = f.hw, hh = f.hh, bt = f.bodyTop, bh = f.bh, bw = f.bw;
    const wave = Math.sin(t * 9 + f.phase), wave2 = Math.sin(t * 9 + f.phase + 2);
    const at = (a, deg, k = 1) => [a.S[0] + Math.cos(deg * DEG) * a.L0 * k, a.S[1] + Math.sin(deg * DEG) * a.L0 * k];
    const headY = f.headTop + hh * (D > .2 ? .32 + D * .08 : .28);
    const T = [null, null], tw = [0, 0];
    const main = f.propHand;            // arm that holds the prop / does one-handed gestures
    f.arms.forEach((a, i) => {
      const s = a.side;                  // -1 = screen-left arm, +1 = screen-right arm
      switch (pose) {
        case 'cheer': T[i] = at(a, s > 0 ? -62 + (i ? wave : wave2) * 14 : -118 - (i ? wave : wave2) * 14); break;
        case 'pump': if (i === main) { const p = Math.abs(Math.sin(t * 7 + f.phase)); T[i] = at(a, s > 0 ? -75 : -105, .7 + .5 * p); } break;
        case 'clap': { const c = Math.abs(Math.sin(t * 11 + f.phase)); T[i] = [s * bw * (.05 + .12 * c), bt + bh * .36]; break; }
        case 'prop': if (i === main) T[i] = at(a, s > 0 ? -70 + wave * 10 : -110 - wave * 10, 1.05); else T[i] = at(a, s > 0 ? -50 + wave2 * 12 : -130 - wave2 * 12, .95); break;
        case 'propRest': if (i === main) T[i] = [s * bw * .16, bt + bh * .38]; break;
        case 'clutch': T[i] = [s * hw * .36, headY - hh * .12]; tw[i] = 25; break;
        case 'facepalm': if (i === main) { T[i] = [s * hw * .02, f.headTop + hh * .4]; tw[i] = -20; } break;
        case 'thumbsDown': { const p = Math.abs(Math.sin(t * 4 + f.phase)); T[i] = at(a, s > 0 ? -8 + p * 14 : 188 - p * 14, 1.1); tw[i] = 68; break; }
        case 'crossed': T[i] = [-s * bw * .14, bt + bh * (.42 + i * .05)]; break;
        case 'wave': if (i === main) T[i] = at(a, s > 0 ? -60 + wave * 22 : -120 - wave * 22); break;
        default: break; // rest: arms tucked away
      }
    });
    f.arms.forEach((a, i) => poseArm(a, T[i], tw[i]));
    if (f.prop) {
      let gx, gy, rr;
      const held = f.arms[main] && f.arms[main].shown;
      if (held) [gx, gy] = f.arms[main].hand;
      else if (f.prop._fixed) { [gx, gy] = f.prop._fixed; if (E > .5) gy -= Math.abs(Math.sin(t * 8 + f.phase)) * hw * .25; }
      else { gx = (main ? 1 : -1) * bw * .28; gy = -hw * .02; }
      rr = (pose === 'prop' || E > .5) ? Math.sin(t * 9 + f.phase) * 16 : (D > .45 ? 9 : 0);
      f.prop.style.transform = `translate(${gx}px, ${gy}px) rotate(${rr}deg)`;
    }
  }

  window.CROWD = { build, update, fans, G, ROWS, ROW_COUNT, hopBurst, say, weird, buildHead, poseHead };
})();
