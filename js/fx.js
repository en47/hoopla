/* ─────────────────────────────────────────────────────────────
   FX — ransom-note kinetic type, stickers, giant close-ups,
   thrown tomatoes, paper confetti, print flashes, shakes.
   Everything steps at CONFIG.fxFps for a hand-animated feel.
   ───────────────────────────────────────────────────────────── */
(function () {
  const P = PAPER, C = P.C;
  const layer = () => document.getElementById('fx');
  const glass = () => document.getElementById('glass');
  const active = [];
  const SHAKE = { x: 0, y: 0, r: 0, until: 0, amt: 0 };
  const now = () => performance.now() / 1000;
  const J = a => (Math.random() - .5) * 2 * a;

  const FONTS = ['Ultra', 'Anton', 'Shrikhand', 'Abril', 'Rye', 'Elite', 'Ultra', 'Anton'];
  const CHIPS = {
    cheer: [[C.red, C.cutWhite], [C.mustard, C.ink], [C.cutWhite, C.red], [C.ink, C.mustard], [C.navy, C.cutWhite], [C.pink, C.ink], [C.cutWhite, C.navy], [C.teal, C.cutWhite]],
    boo: [[C.navy, C.cutWhite], [C.olive, C.cutWhite], ['#b8b09a', C.ink], [C.ink, '#c9c0a8'], ['#8d8a80', C.cutWhite], [C.cutWhite, C.navy]],
    streak: [[C.red, C.mustard], [C.mustard, C.red], [C.ink, C.cutWhite], [C.pink, C.navy], [C.cutWhite, C.red], [C.tomato, C.ink]],
  };

  function add(fx) { active.push(fx); return fx; }

  // 同一時間只留一組大字：新的一組出現，舊的字立刻飛走。
  // 同一個事件的字（例如 ransom + headline）用同一個 group，彼此不會互相趕走。
  let groupId = 0;
  function newGroup() { return ++groupId; }
  function dismiss(kind, g) {
    for (const a of active) if (a.kind === kind && a.group !== g && a.dismiss) a.dismiss();
  }

  /* ── ransom-note words ─────────────────────────────────── */
  function ransom(str, o = {}) {
    const mood = o.mood || 'cheer', size = o.size || 150;
    const kind = o.kind || 'word', group = o.group ?? newGroup();
    dismiss(kind, group);
    const w = document.createElement('div'); w.className = 'word';
    w.style.fontSize = size + 'px';
    const chips = CHIPS[mood];
    const chars = [];
    for (const ch of str) {
      const s = document.createElement('span'); s.className = 'ch';
      if (ch === ' ') { s.style.width = '.35em'; s.style.boxShadow = 'none'; s.innerHTML = '&nbsp;'; }
      else {
        s.textContent = ch;
        const [bg, fg] = P.pick(chips);
        s.style.fontFamily = P.pick(FONTS);
        s.style.background = bg; s.style.color = fg;
        s.style.fontSize = (P.R(.78, 1.18)) + 'em';
        if (Math.random() < .25) s.style.clipPath = `polygon(${P.R(0, 8)}% 0, 100% ${P.R(0, 10)}%, ${P.R(92, 100)}% 100%, 0 ${P.R(90, 100)}%)`;
      }
      s.style.visibility = 'hidden';
      s._r = P.R(-9, 9); s._y = P.R(-.06, .06);
      w.appendChild(s); chars.push(s);
    }
    layer().appendChild(w);
    const x = o.x ?? 960, y = o.y ?? 400, rot = o.rot ?? P.R(-7, 7);
    const t0 = now() + (o.delay || 0);
    let life = o.life || 1.8, fast = 1;
    return add({
      kind, group, el: w,
      dismiss() { const u = now() - t0; if (u < 0) { w.remove(); this.dead = true; } else { life = Math.min(life, u); fast = 2.4; } },
      update(t) {
        if (this.dead) return false;
        const u = t - t0;
        if (u < 0) return true;
        if (!this.ww) { this.ww = w.offsetWidth; this.wh = w.offsetHeight; }
        const ww = this.ww, wh = this.wh;
        const base = `translate(${x - ww / 2}px, ${y - wh / 2}px) rotate(${rot}deg)`;
        const per = o.per || .055;
        chars.forEach((s, i) => {
          const a = u - i * per;
          if (a < 0) return;
          s.style.visibility = 'visible';
          let sc = a < .05 ? 1.7 : a < .1 ? .86 : 1;
          let ty = s._y * size, tr = s._r + J(1.8);
          if (mood === 'boo') { const sag = Math.max(0, u - .4) * (.4 + i * .08); ty += sag * size * .25; tr += sag * 14 * (i % 2 ? 1 : -1); }
          if (u > life) { const v = (u - life) * fast; ty += (mood === 'boo' ? 1 : -1) * v * v * 2400 * (.6 + (i % 3) * .2); tr += v * 300 * (i % 2 ? 1 : -1); }
          s.style.transform = `translateY(${ty}px) rotate(${tr}deg) scale(${sc})`;
        });
        const sh = u < .25 ? J(6) : J(1.2);
        w.style.transform = base + ` translate(${sh}px, ${J(1.2)}px)`;
        if (u > life + .55 / fast) { w.remove(); return false; }
        return true;
      },
    });
  }

  /* ── 3D retro headline banner ──────────────────────────── */
  function headline(str, o = {}) {
    const kind = o.kind || 'word', group = o.group ?? newGroup();
    dismiss(kind, group);
    const w = document.createElement('div'); w.className = 'word headline';
    const size = o.size || 120;
    w.style.fontSize = size + 'px'; w.style.fontFamily = o.font || 'Ultra';
    w.style.color = o.color || C.mustard;
    w.style.webkitTextStroke = `${Math.max(3, size * .05)}px ${C.ink}`; w.style.paintOrder = 'stroke fill';
    const ext = []; for (let i = 1; i <= 9; i++) ext.push(`${i * size * .012}px ${i * size * .012}px 0 ${i < 7 ? (o.ext || C.red) : C.ink}`);
    w.style.textShadow = ext.join(',');
    w.style.background = o.strip || 'transparent'; w.style.padding = o.strip ? '.08em .4em 0' : '0';
    w.textContent = str;
    layer().appendChild(w);
    const x = o.x ?? 960, y = o.y ?? 300, rot = o.rot ?? -4, t0 = now() + (o.delay || 0);
    let life = o.life || 2;
    w.style.visibility = 'hidden';
    return add({
      kind, group, el: w,
      dismiss() { const u = now() - t0; if (u < 0) { w.remove(); this.dead = true; } else life = Math.min(life, u); },
      update(t) {
        if (this.dead) return false;
        const u = t - t0; if (u < 0) return true;
        w.style.visibility = 'visible';
        if (!this.ww) { this.ww = w.offsetWidth; this.wh = w.offsetHeight; }
        const ww = this.ww, wh = this.wh;
        const steps = [3.2, 1.6, .8, 1.12, .96, 1];
        let sc = steps[Math.min(steps.length - 1, Math.floor(u * 14))];
        let ox = 0;
        if (u > life) { const v = u - life; ox = v * v * 9000 * (o.exit || 1); }
        w.style.transform = `translate(${x - ww / 2 + ox + J(2)}px, ${y - wh / 2 + J(2)}px) rotate(${rot + J(.8)}deg) scale(${sc})`;
        if (u > life + .4) { w.remove(); return false; }
        return true;
      },
    });
  }

  /* ── rubber stamp ──────────────────────────────────────── */
  function stamp(str, o = {}) {
    const s = document.createElement('div'); s.className = 'stamp';
    s.style.fontSize = (o.size || 70) + 'px'; s.textContent = str;
    if (o.color) { s.style.color = o.color; s.style.borderColor = o.color; }
    (o.parent || layer()).appendChild(s);
    const t0 = now(), life = o.life || 1.6, rot = o.rot ?? P.R(-14, 14);
    s.style.left = (o.x ?? 960) + 'px'; s.style.top = (o.y ?? 540) + 'px';
    return add({
      el: s, update(t) {
        const u = t - t0;
        const sc = u < .06 ? 2.4 : u < .12 ? .9 : 1;
        s.style.transform = `translate(-50%, -50%) rotate(${rot}deg) scale(${sc})`;
        if (life > 0 && u > life) { s.remove(); return false; }
        return true;
      },
    });
  }

  /* ── starburst sticker ─────────────────────────────────── */
  function sticker(word, o = {}) {
    const live = active.filter(a => a.kind === 'sticker' && !a.dead);
    if (live.length >= 2) {                     // 同時最多 2 張貼紙
      if (!o.force) return null;
      live[0].el.remove(); live[0].dead = true;  // 重要的貼紙（例如 HOOP 2!）擠掉最舊的
    }
    const r = o.r || P.R(80, 120);
    const col = o.col || P.pick([C.mustard, C.red, C.pink, C.cutWhite, C.teal]);
    const c = P.starSticker(r, col, word, col === C.red || col === C.teal ? C.cutWhite : C.ink);
    c.className = 'sticker'; c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
    layer().appendChild(c);
    const x = o.x ?? P.R(150, 1770), y = o.y ?? P.R(320, 900), t0 = now() + (o.delay || 0), life = o.life || 1.6, rot = P.R(-25, 25);
    c.style.visibility = 'hidden';
    return add({
      kind: 'sticker', el: c, update(t) {
        if (this.dead) return false;
        const u = t - t0; if (u < 0) return true;
        c.style.visibility = 'visible';
        const sc = u < .05 ? .3 : u < .1 ? 1.35 : u < .15 ? .92 : 1;
        c.style.transform = `translate(${x - c.width / 2}px, ${y - c.height / 2}px) rotate(${rot + J(2)}deg) scale(${sc})`;
        if (u > life) { c.remove(); return false; }
        return true;
      },
    });
  }

  /* ── giant close-up of a fan ───────────────────────────── */
  let closeBusyUntil = 0;
  function closeup(m, o = {}) {
    if (now() < closeBusyUntil && !o.force) return null;
    closeBusyUntil = now() + (o.life || 1.5) + 1.2;
    const wrap = document.createElement('div'); wrap.className = 'closeup';
    const W = o.w || 640;
    const disc = P.sunburst(900, o.mood === 'boo' ? C.navy : C.red, o.mood === 'boo' ? '#b8b09a' : C.mustard, 22);
    const dc = P.cv(900, 900), dx = dc.getContext('2d');
    dx.save(); P.path(dx, P.rough(Array.from({ length: 40 }, (_, i) => [450 + Math.cos(i / 40 * 6.283) * (i % 2 ? 400 : 440), 450 + Math.sin(i / 40 * 6.283) * (i % 2 ? 400 : 440)]), 3, 40)); dx.lineWidth = 16; dx.strokeStyle = C.cutWhite; dx.stroke(); dx.clip(); dx.drawImage(disc, 0, 0); dx.restore();
    dc.style.position = 'absolute'; dc.style.width = W * 1.25 + 'px'; dc.style.height = W * 1.25 + 'px'; dc.style.left = -W * .125 + 'px'; dc.style.top = -W * .1 + 'px';
    wrap.appendChild(dc);
    const H = CROWD.buildHead(m, W);
    wrap.appendChild(H.el);
    layer().appendChild(wrap);
    const side = o.side ?? (Math.random() < .5 ? -1 : 1);
    const tx = o.x ?? (side < 0 ? 120 : 1920 - W - 120), ty = o.y ?? 1080 - H.hh * .92;
    const t0 = now(), life = o.life || 1.5, rot0 = side * 18;
    const swallow = !!o.swallow;
    return add({
      el: wrap, update(t) {
        const u = t - t0;
        const k = [0, .35, .7, .92, 1.04, 1][Math.min(5, Math.floor(u * 12))];
        let y = ty + (1 - k) * 900, r = rot0 * (1 - k) + J(1.5), sc = 1;
        let jaw = .5 + .5 * Math.abs(Math.sin(u * 16));
        if (o.mood === 'boo') jaw = .2 + .2 * Math.abs(Math.sin(u * 6));
        if (u > life && !swallow) { const v = u - life; y += v * v * 6000; }
        if (swallow && u > .7) {
          jaw = 1; const v = Math.min(1, (u - .7) / .7);
          sc = 1 + Math.pow(v, 2.4) * 16;
          wrap.style.transformOrigin = `${m.mouthC[0] * W}px ${(m.mouthC[1] + .07) * H.hh}px`;
        }
        CROWD.poseHead(H, { jaw, eyes: o.mood === 'boo' ? 1 : 1.7 + .3 * Math.abs(Math.sin(u * 9)), eyeRot: o.mood === 'boo' ? 14 : 0, frown: o.mood === 'boo', lids: false });
        wrap.style.transform = `translate(${tx}px, ${y}px) rotate(${r}deg) scale(${sc})`;
        if (swallow && u > 1.45) { flash(C.ink, .25); wrap.remove(); return false; }
        if (!swallow && u > life + .5) { wrap.remove(); return false; }
        return true;
      },
    });
  }

  /* ── confetti (canvas) ─────────────────────────────────── */
  const cvs = () => document.getElementById('confetti');
  const bits = [];
  const CONF = [C.red, C.mustard, C.navy, C.cutWhite, C.teal, C.pink, C.tomato];
  function confetti(n = 160, o = {}) {
    for (let i = 0; i < n; i++) bits.push({
      x: o.x ?? P.R(0, 1920), y: o.y ?? P.R(-300, -20), vx: P.R(-260, 260), vy: o.burst ? P.R(-1400, -500) : P.R(40, 260),
      w: P.R(10, 26), h: P.R(6, 16), a: P.R(0, 6.28), va: P.R(-9, 9), f: P.R(0, 6.28), vf: P.R(4, 14),
      c: P.pick(CONF), life: P.R(3, 5.5), t0: now(), dots: Math.random() < .3,
    });
  }
  function drawConfetti(t, dt) {
    const c = cvs(), x = c.getContext('2d');
    x.clearRect(0, 0, 1920, 1080);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.vy += 900 * dt; b.vy = Math.min(b.vy, 380 + b.w * 6); b.vx *= .985;
      b.x += b.vx * dt + Math.sin(t * 3 + b.f) * 30 * dt; b.y += b.vy * dt; b.a += b.va * dt; b.f += b.vf * dt;
      if (b.y > 1140 || t - b.t0 > b.life) { bits.splice(i, 1); continue; }
      x.save(); x.translate(b.x, b.y); x.rotate(b.a); x.scale(Math.cos(b.f), 1);
      x.fillStyle = 'rgba(25,12,10,.25)'; x.fillRect(-b.w / 2 + 3, -b.h / 2 + 3, b.w, b.h);
      x.fillStyle = b.c; x.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      if (b.dots) { x.fillStyle = 'rgba(20,10,10,.3)'; x.fillRect(-b.w / 2, -1, b.w, 2); }
      x.restore();
    }
  }

  /* ── tomatoes ──────────────────────────────────────────── */
  let TOM = null, SPLATS = [];
  function tomato(o = {}) {
    if (glass().querySelectorAll('.splat').length + active.filter(a => a.kind === 'tom').length >= 3) return null;
    if (!TOM) { TOM = P.tomato(60).toDataURL(); for (let i = 0; i < 3; i++) SPLATS.push(P.splat(140).toDataURL()); }
    const i = new Image(); i.src = TOM; i.className = 'splat'; i.style.width = '156px'; i.style.height = '156px';
    layer().appendChild(i);
    const x0 = o.x0 ?? P.R(200, 1720), x1 = o.x ?? P.R(260, 1660), y1 = o.y ?? P.R(200, 560), t0 = now() + (o.delay || 0), T = .62;
    i.style.visibility = 'hidden';
    return add({
      kind: 'tom', el: i, update(t) {
        const u = (t - t0) / T; if (u < 0) return true;
        i.style.visibility = 'visible';
        if (u >= 1) {
          i.remove(); splatAt(x1, y1); AUDIO.play('slide', { vol: .25, rate: 2.2 });
          shake(10, .18); return false;
        }
        const x = x0 + (x1 - x0) * u, y = 1180 + (y1 - 1180) * u - Math.sin(u * Math.PI) * 260, sc = .35 + u * u * 1.9;
        i.style.transform = `translate(${x - 78}px, ${y - 78}px) rotate(${u * 720}deg) scale(${sc})`;
        return true;
      },
    });
  }
  function splatAt(x, y) {
    const s = new Image(); s.src = P.pick(SPLATS); s.className = 'splat';
    const sz = P.R(230, 300); s.style.width = sz + 'px'; s.style.height = sz * 1.2 + 'px';
    glass().appendChild(s);
    const t0 = now(), rot = P.R(-40, 40);
    add({
      el: s, update(t) {
        const u = t - t0;
        const sc = u < .05 ? 1.25 : 1, slide = Math.max(0, u - .6) * 22;
        s.style.transform = `translate(${x - sz / 2}px, ${y - sz * .45 + slide}px) rotate(${rot}deg) scale(${sc})`;
        s.style.opacity = u > 4.5 ? Math.max(0, 1 - (u - 4.5) * 1.5) : 1;
        if (u > 5.3) { s.remove(); return false; }
        return true;
      },
    });
  }

  /* ── flash + shake ─────────────────────────────────────── */
  function flash(col = C.mustard, dur = .09) {
    const f = document.createElement('div'); f.className = 'flash'; f.style.background = col;
    glass().appendChild(f);
    const t0 = now();
    add({ el: f, update(t) { if (t - t0 > dur) { f.remove(); return false; } return true; } });
  }
  function shake(amt = 14, dur = .35) { SHAKE.amt = Math.max(SHAKE.amt, amt); SHAKE.until = Math.max(SHAKE.until, now() + dur); }

  /* ── newspaper spin (end) ──────────────────────────────── */
  function newspaper(o) {
    const n = document.createElement('div'); n.className = 'paper-sheet newspaper';
    n.innerHTML = `
      <div class="np-name">The Daily Hoopla</div>
      <div class="np-line"><span>EXTRA! EXTRA!</span><span>${o.date || 'SECTION 13 EDITION'}</span><span>PRICE 5¢</span></div>
      <div class="np-head">${o.head}</div>
      <div class="np-sub">${o.sub}</div>
      <div class="np-cols"><div class="np-photo"></div><div class="np-text">${o.body}</div></div>`;
    document.getElementById('end').appendChild(n);
    if (o.photo) n.querySelector('.np-photo').appendChild(o.photo);
    const t0 = now();
    add({
      el: n, update(t) {
        const u = Math.min(1, (t - t0) / 1.25);
        const q = Math.floor(u * 15) / 15; // stepped
        const sc = (.04 + q * .96) * (o.scale || .72), r = (1 - q) * 1080 + (o.rot || -3);
        n.style.transform = `rotate(${r}deg) scale(${sc})`;
        if (o.hold && t - t0 > o.hold) { n.remove(); return false; }
        return true;
      },
    });
    return n;
  }

  /* ── tick ──────────────────────────────────────────────── */
  let last = 0, acc = 0;
  function update(t, dt) {
    acc += dt;
    const step = 1 / CONFIG.fxFps;
    if (acc < step) return;
    const d = acc; acc = 0;
    for (let i = active.length - 1; i >= 0; i--) if (!active[i].update(t)) active.splice(i, 1);
    drawConfetti(t, d);
    if (t < SHAKE.until) { SHAKE.x = J(SHAKE.amt); SHAKE.y = J(SHAKE.amt * .7); SHAKE.r = J(SHAKE.amt * .03); }
    else { SHAKE.x = SHAKE.y = SHAKE.r = 0; SHAKE.amt = 0; }
  }
  function clear() {
    for (const a of active) a.el && a.el.remove();
    active.length = 0; bits.length = 0;
    document.getElementById('end').innerHTML = '';
  }

  window.FX = { newGroup, ransom, headline, stamp, sticker, closeup, confetti, tomato, flash, shake, newspaper, update, clear, SHAKE, active };
})();
