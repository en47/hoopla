/* ─────────────────────────────────────────────────────────────
   MAIN — boot, stage scaling, ground/mast/meter, the loop.
   ───────────────────────────────────────────────────────────── */
(function () {
  const P = PAPER, C = P.C;
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const IMG = {};
  let scale = 1, bursts = [], mastLetters = [], burstAngle = 0, needle = -70, needleV = 0, lastLamp = "";

  function fit() {
    const vw = innerWidth, vh = innerHeight;
    scale = Math.min(vw / 1920, vh / 1080);
  }
  function applyStage() {
    const sh = FX.SHAKE;
    stage.style.transform = `translate(${-960 * scale}px, ${-540 * scale}px) scale(${scale}) translate(${sh.x}px, ${sh.y}px) rotate(${sh.r}deg)`;
  }

  function loadImages(names) {
    return Promise.all(names.map(n => new Promise(res => { const i = new Image(); i.onload = () => { IMG[n] = i; res(); }; i.onerror = res; i.src = `assets/img/${n}.jpg`; })));
  }
  // pre-baked duotone photos drawn cover-fit into a canvas
  function duotoneOf(name, w, h) {
    const c = P.cv(w, h), x = c.getContext('2d'), i = IMG[name + '_duo'] || IMG[name + '_gray'];
    if (i) { const s = Math.max(w / i.width, h / i.height); x.drawImage(i, (w - i.width * s) / 2, (h - i.height * s) / 2, i.width * s, i.height * s); }
    return c;
  }

  function buildGround() {
    const specs = [
      [C.mustard, C.cream, null], // idle — warm
      [C.red, C.mustard, null],   // cheer — hot
      ['#5d6a8c', '#c9c0a8', null], // boo — sour
    ];
    for (const [a, b] of specs) { const c = P.sunburst(2000, a, b, 34); $('bursts').appendChild(c); bursts.push(c); }
    bursts.forEach((c, i) => c.style.visibility = i ? 'hidden' : 'visible');
    // the far stands: real 1920s bleacher photos, torn and pasted
    const fc = $('farcrowd');
    let x = -40;
    ['crowd_a', 'crowd_b', 'crowd_a', 'crowd_b'].forEach((n, k) => {
      const w = P.R(560, 640), c = duotoneOf(n + (k > 1 ? '' : ''), w, 330);
      P.tear(c, true, false, 16);
      c.style.left = x + 'px'; c.style.transform = `rotate(${P.R(-1.5, 1.5)}deg)`; c.style.width = w + 'px';
      fc.appendChild(c); x += w - P.R(30, 60);
    });
    // grain
    const gr = P.grain(420).toDataURL();
    $('grain').style.backgroundImage = `url(${gr})`;
  }

  function buildMast() {
    const w = $('mast-word');
    'HOOPLA!'.split('').forEach((ch, i) => { const s = document.createElement('span'); s.className = 'l'; s.textContent = ch; s._r = P.R(-5, 5); w.appendChild(s); mastLetters.push(s); });
    P.meterDial($('meter-dial'));
  }

  function updateMast(t) {
    const S = DIRECTOR.S, E = CROWD.G.excite, D = CROWD.G.displeasure;
    mastLetters.forEach((s, i) => {
      let y = 0, r = s._r + (Math.random() - .5) * 1.4, sc = 1;
      if (E > .4) { y = -Math.abs(Math.sin(t * 9 - i * .7)) * Math.min(60, E * 18); r += Math.sin(t * 7 + i) * E * 3; }
      if (D > .3) { y += D * (16 + i * 7); r += (i % 2 ? 1 : -1) * D * (8 + i * 3) + D * 6; sc = 1 - D * .04 * (i % 3); }
      if (S.phase === 'attract' && Math.sin(t * .9 + i * .9) > .96) y -= 18;
      s.style.transform = `translateY(${y}px) rotate(${r}deg) scale(${sc})`;
    });
    // sunburst: hard cuts between printings + stepped spin
    const E2 = E, which = D > .42 ? 2 : E2 > .55 ? 1 : 0;
    bursts.forEach((c, i) => c.style.visibility = i === which ? 'visible' : 'hidden');
    burstAngle += which === 1 ? 2 + Math.min(10, E * 3) : which === 2 ? -.4 : .35;
    bursts[which].style.transform = `rotate(${burstAngle}deg) scale(${1 + (which === 1 ? Math.min(.15, E * .03) : 0)})`;
    // meter: spring-loaded needle
    const mood = Math.max(-1, Math.min(1, E / 3 - D * 1.1));
    const target = mood * 78 - (DIRECTOR.S.phase === 'attract' ? 40 : 0);
    needleV += (target - needle) * .35; needleV *= .55; needle += needleV;
    $('meter-needle').style.transform = `rotate(${needle + (Math.random() - .5) * (E > 1 ? 6 : 1.5)}deg)`;
    // ticket
    $('t-score').textContent = String(S.score).padStart(2, '0');
    $('t-streak').textContent = '×' + S.streak;
    // 目標燈（2×2，跟機器一樣：左上 右上 / 左下 右下）
    const wrongNow = performance.now() / 1000 < S.wrongUntil ? S.wrongHoop : 0;
    const lampKey = S.target + ':' + wrongNow + ':' + S.phase;
    if (lampKey !== lastLamp) {
      lastLamp = lampKey;
      $('ticket').classList.toggle('ended', S.phase === 'end');
      [...$('t-lamps').children].forEach((u, i) => { u.classList.toggle('on', S.target === i + 1); u.classList.toggle('wrong', wrongNow === i + 1); });
    }
    if (S.phase === 'play') { const el = t - S.startT, s = CONFIG.gameLength > 0 ? Math.max(0, Math.ceil(CONFIG.gameLength - el)) : Math.floor(el); $('t-clock').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
    else if (S.phase === 'attract') $('t-clock').textContent = '--:--';
    else if (S.phase === 'end' && CONFIG.gameLength > 0 && performance.now() / 1000 - S.startT >= CONFIG.gameLength) $('t-clock').textContent = '00:00';
    stage.dataset.mood = CROWD.G.mode;
  }

  // the attract banner breathes in stop motion
  function updateAttract(t) {
    const a = $('attract'); if (a.classList.contains('off')) return;
    a.firstElementChild.style.transform = `rotate(${-2 + Math.sin(t * 2) * 1.2}deg) translateY(${Math.round(Math.sin(t * 3)) * 4}px)`;
    a.querySelector('.dots').textContent = '…'.slice(0, 1) + (Math.floor(t * 2) % 2 ? '?' : '');
  }

  let lastT = 0, accCrowd = 0, lastCrowdT = 0;
  function loop(ms) {
    const t = ms / 1000, dt = Math.min(.1, t - (lastT || t)); lastT = t;
    DIRECTOR.update(t, dt);
    // stop-motion crowd: on twos, a little faster when the place is on fire
    const fps = CONFIG.fps * (CROWD.G.excite > 2 ? 1.25 : 1);
    accCrowd += dt;
    if (accCrowd >= 1 / fps) {
      CROWD.update(t, t - (lastCrowdT || t)); lastCrowdT = t; accCrowd = 0;
      updateMast(t); updateAttract(t);
    }
    FX.update(t, dt);
    applyStage();
    requestAnimationFrame(loop);
  }

  async function boot() {
    fit(); applyStage(); addEventListener('resize', () => { fit(); applyStage(); });
    await document.fonts.ready;
    await Promise.all(['Ultra', 'Shrikhand', 'Anton', 'Elite', 'Abril', 'Rye'].map(f => document.fonts.load(`40px ${f}`)));
    await loadImages(['crowd_a_duo', 'crowd_b_duo', 'team_duo', 'crowd_a_gray', 'crowd_b_gray', 'team_gray']);
    buildGround(); buildMast();
    CROWD.build($('stands'));
    requestAnimationFrame(loop);
    // let external tools know we're alive
    window.dispatchEvent(new Event('hoopla:ready'));
  }

  window.MAIN = {
    duotoneOf,
    unlocked() { const s = $('attract-sub'); if (s) s.textContent = '(sink a basket to begin — 投進第一球開始)'; },
  };
  boot();
})();
