/* ─────────────────────────────────────────────────────────────
   DIRECTOR — turns game events into crowd drama.
   phases:  attract → play → end → attract
   moods:   idle · cheer · restless · boo · mutiny
   ───────────────────────────────────────────────────────────── */
(function () {
  const P = PAPER, C = P.C, G = CROWD.G;
  const now = () => performance.now() / 1000;
  const S = {
    phase: 'attract', score: 0, streak: 0, best: 0, shots: 0, misses: 0,
    startT: 0, lastScoreT: 0, excite: 0, level: 0, D: 0, mode: 'idle',
    forcedBooUntil: 0, nextWeird: 2, nextBooFx: 0, nextTomato: 0, nextMurmur: 0,
    endTier: null, endT: 0, endTimers: [], lastMode: 'idle',
    target: 0, wrongHoop: 0, wrongUntil: 0,   // 目標燈（1~4，0 = 沒亮）
  };
  const timers = [];
  const later = (s, fn) => { const id = setTimeout(fn, s * 1000); timers.push(id); return id; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers.length = 0; };

  function levelFor(streak) {
    const L = CONFIG.streakLevels; let l = 0;
    for (let i = 0; i < L.length; i++) if (streak >= L[i]) l = i + 1;
    return l;
  }
  const fans = () => CROWD.fans;
  const pickFan = (row) => { let f = fans().filter(f => row === undefined || f.row === row); if (!f.length) f = fans(); return P.pick(f); };

  /* ── events ────────────────────────────────────────────── */
  function start() {
    if (S.phase === 'play') return;
    clearTimers(); FX.clear(); resetCrowd();
    Object.assign(S, { phase: 'play', lastCount: 0, score: 0, streak: 0, best: 0, shots: 0, misses: 0, startT: now(), lastScoreT: now(), excite: 0, D: 0, forcedBooUntil: 0, endTier: null });
    document.getElementById('attract').classList.add('off');
    AUDIO.riff('gates');
    FX.headline('TIP-OFF!', { y: 420, size: 150, color: C.cutWhite, ext: C.navy, life: 1.1 });
    S.excite = .8; CROWD.hopBurst(0);
    status('GAME ON');
  }

  function score(data = {}) {
    if (S.phase === 'end') return;
    if (S.phase !== 'play') start();
    const t = now();
    const pts = data.points ?? CONFIG.pointsPerBasket ?? 1;
    if (data.hoop && data.hoop === S.target) S.target = 0;   // 投中：燈熄，等機器送下一個目標
    S.score = data.total ?? (S.score + pts);
    S.shots++;
    S.streak = (t - S.lastScoreT <= CONFIG.streakWindow && S.streak > 0) ? S.streak + 1 : 1;
    if (S.shots === 1) S.streak = 1;
    S.best = Math.max(S.best, S.streak);
    S.lastScoreT = t; S.forcedBooUntil = 0;
    const lvl = levelFor(S.streak);
    const prevLevel = S.level; S.level = lvl;
    S.excite = Math.min(5.2, Math.max(S.excite, 0) + 1.1 + lvl * .55);
    S.D = 0;
    const origin = data.hoop ? [360, 840, 1080, 1560][(data.hoop - 1) % 4] : P.R(500, 1420);
    CROWD.hopBurst(lvl, origin);
    AUDIO.cheer(lvl);
    // kinetic typography by level
    const word = lvl >= 3 && Math.random() < .6 ? P.pick(LINES.streak) : P.pick(LINES.cheer);
    const g = FX.newGroup();   // 這一球的大字是同一組，會把上一球的字趕走
    FX.ransom(word, { group: g, mood: lvl >= 3 ? 'streak' : 'cheer', size: 120 + lvl * 16, y: P.R(330, 470), life: 1.4 + lvl * .15 });
    FX.flash(P.pick([C.mustard, C.pink, '#f3c9a0']), .085);
    FX.shake(6 + lvl * 5, .25 + lvl * .08);
    for (let i = 0; i < Math.min(2, 1 + lvl); i++) FX.sticker(P.pick(['WOW!', 'POW!', 'YES!', 'SWISH!', 'HOT!', '+' + pts, 'ZING!']), { delay: .1 + i * .12, y: P.R(250, 560) });
    if (lvl >= 2) FX.confetti(60 + lvl * 60);
    if (lvl >= 3 && Math.random() < .35 + lvl * .12) {        // 大臉特寫只在連進 3 球以上
      const f = pickFan(0);
      FX.closeup(f.m, { w: 560 + lvl * 40, side: f.x < 960 ? -1 : 1, swallow: lvl >= 5 && Math.random() < .6, life: 1.3 });
    }
    if (lvl > prevLevel && lvl >= 2) {
      const banners = ['', '', 'DOUBLE!', 'ON FIRE!', 'UNSTOPPABLE!', 'PANDEMONIUM!'];
      FX.headline(banners[lvl], { group: g, y: 640, size: 120 + lvl * 12, color: C.mustard, ext: C.red, strip: lvl >= 4 ? C.ink : null, rot: P.R(-6, 3), delay: .35, life: 1.6 });
      if (lvl >= 4) { G.frenzy = 1; later(2.5, () => { G.frenzy = 0; }); }
    }
    // a few fans shout something
    for (let i = 0; i < 1 + (lvl > 2 ? 2 : 0); i++) { const f = pickFan(i % 2); later(P.R(.2, .9), () => CROWD.say(f, P.pick(LINES.cheerBubbles), 1.8)); }
    mastKick = 1;
  }

  function miss() {
    if (S.phase !== 'play') return;
    S.misses++;
    AUDIO.play('gasp', { vol: .9 }); AUDIO.play('reactions', { from: 2, dur: 2.4, vol: .4 });
    FX.ransom(P.pick(LINES.miss), { mood: 'boo', size: 110, y: 420, life: 1 });
    for (const f of fans()) if (Math.random() < .5) f.forced = { pose: Math.random() < .5 ? 'thumbsDown' : 'facepalm', until: now() + P.R(1, 1.8) };
    S.D = Math.min(1, S.D + .1);
  }

  /* 投錯框：不得分，觀眾指指點點 */
  function wrong(data = {}) {
    if (S.phase === 'end') return;
    if (S.phase !== 'play') start();          // 第一球就投錯也算開局
    if (data.target) S.target = data.target;
    if (data.total !== undefined) S.score = data.total;
    S.misses++; S.wrongHoop = data.hoop || 0; S.wrongUntil = now() + .8;
    S.streak = 0; S.level = 0;
    AUDIO.play('gasp', { vol: .8 }); AUDIO.play('reactions', { from: 2, dur: 2, vol: .4 });
    FX.ransom(P.pick(LINES.wrong), { mood: 'boo', size: 104, y: 420, life: 1.1 });
    if (S.target) FX.sticker('HOOP ' + S.target + '!', { delay: .25, y: P.R(260, 420), force: true });
    for (const f of fans()) if (Math.random() < .55) f.forced = { pose: Math.random() < .6 ? 'thumbsDown' : 'facepalm', until: now() + P.R(.9, 1.6) };
    S.D = Math.min(1, S.D + .15);
  }

  /* 鍵盤測試用：模擬機器（Space = 投中目標，1~4 = 投進第 n 框）*/
  function testShot(h) {
    const tgt = S.target || 1;
    if (h === undefined) h = tgt;
    if (h !== tgt) return wrong({ hoop: h, target: tgt });
    score({ hoop: h });
    S.target = 0;
    later(.5, () => { let n; do n = 1 + Math.floor(Math.random() * 4); while (n === h); S.target = n; });
  }

  function boo() {
    if (S.phase === 'end') return;
    S.forcedBooUntil = now() + 7;
    S.excite = 0;
    booFx(1);
  }

  function booFx(strength, group) {
    AUDIO.boo(strength);
    if (strength > .6) AUDIO.riff('sour');
    FX.ransom(P.pick(LINES.boo), { group, mood: 'boo', size: 140, y: P.R(360, 470), life: 2 });
    if (Math.random() < .7) { const f = pickFan(0); FX.closeup(f.m, { mood: 'boo', w: 560, side: f.x < 960 ? -1 : 1, life: 1.6 }); }
    FX.shake(4, .2);
    for (let i = 0; i < 2; i++) { const f = pickFan(i % 3); later(P.R(.1, 1.4), () => CROWD.say(f, P.pick(LINES.booBubbles), 2)); }
    if (strength > .9) for (let i = 0; i < 3; i++) FX.tomato({ delay: .3 + i * .35 });
  }

  function combo() {
    if (S.phase === 'end') return;
    const seq = [0, .62, 1.2, 1.75, 2.25, 2.7, 3.1];
    seq.forEach((d, i) => later(d, () => score({ hoop: (i % 4) + 1 })));
  }

  /* ── end of game ───────────────────────────────────────── */
  function end(data = {}) {
    if (S.phase === 'attract' && !data.force) { S.score = data.score ?? S.score; }
    if (data.score !== undefined) S.score = data.score;
    let tier = S.score >= CONFIG.legendScore ? 'legend' : S.score >= CONFIG.decentScore ? 'decent' : 'flop';
    if (S.phase === 'end') { // pressing E again cycles the endings (operator test)
      const order = ['legend', 'decent', 'flop']; tier = order[(order.indexOf(S.endTier) + 1) % 3];
    }
    clearTimers(); FX.clear(); resetCrowd(); AUDIO.stopAll(AUDIO.amb ? [AUDIO.amb] : []);
    S.phase = 'end'; S.endTier = tier; S.endT = now(); S.forcedBooUntil = 0; S.D = 0; S.excite = 0; S.target = 0;
    window.HOOPLA && HOOPLA.machine('END');     // 機器全部熄燈，進球不算，等下一局
    document.getElementById('attract').classList.add('off');
    const endEl = document.getElementById('end'); endEl.classList.add('on');
    status({ legend: 'LEGEND', decent: 'FINAL', flop: 'REFUND' }[tier]);
    const photo = (src, ink, paper) => { const c = MAIN.duotoneOf(src, 470, 290, ink, paper); return c; };
    const sc = S.score;
    if (tier === 'legend') {
      S.excite = 5; S.level = 5; G.frenzy = .6;
      AUDIO.riff('legend'); AUDIO.play('cheerBig', { vol: 1, dur: 9 }); AUDIO.play('applause2', { delay: .5, dur: 8 }); AUDIO.play('airhorn', { delay: .3 }); AUDIO.play('airhorn', { delay: 1.1, rate: 1.2 });
      FX.flash(C.mustard, .15); FX.shake(20, .6);
      const rain = () => { if (S.phase !== 'end') return; FX.confetti(120); later(.8, rain); }; rain();
      later(.4, () => FX.newspaper({
        head: `LOCAL HERO SINKS ${S.shots || Math.round(sc / (CONFIG.pointsPerBasket || 1))}!`, sub: 'Crowd loses mind — several hats lost forever',
        body: 'SECTION 13 — Witnesses report a performance of such outrageous accuracy that the bleachers briefly left the ground. One woman fainted twice. A baby was heard saying its first word ("SWISH"). Officials have ordered the hoops cleaned of fingerprints and the scoreboard sent for repairs. "We have been sitting here since 1957," said one spectator, "and we have never seen anything like it." The crowd has asked to be buried in these seats.',
        photo: photo('team', '#1d1a20', '#efe3c7'), rot: -2,
      }));
      later(2.2, () => FX.stamp('HALL OF FAME', { x: 1500, y: 820, size: 86, life: 0, rot: -12 }));
      later(1.5, () => { for (const f of fans()) if (f.row === 0 && Math.random() < .5) CROWD.say(f, P.pick(['MARRY ME!', 'LEGEND!', 'I FAINTED!', 'AGAIN!']), 3); });
      later(3, () => { const f = pickFan(0); FX.closeup(f.m, { w: 700, swallow: true, force: true }); });
      later(6, () => { G.frenzy = 0; });
    } else if (tier === 'decent') {
      S.excite = .2; G.clapAll = true;
      AUDIO.play('applause1', { vol: .9 }); AUDIO.play('applause2', { vol: .6, delay: .6, dur: 6 }); AUDIO.riff('meh');
      later(.3, () => FX.newspaper({
        head: `SHOOTER SCORES ${sc}, "FINE"`, sub: 'Spectators call evening "perfectly adequate"',
        body: 'SECTION 13 — The crowd rose, briefly, to offer what one usher described as "applause of a medium temperature." Mrs. Ethel P. of Row B said the performance was "nice," then asked whether there would be more popcorn. A man in a striped jersey was overheard saying he has "seen worse, and also better, mostly better." Asked for comment, the baby in Row A declined to say anything at all. Attendance is expected to be roughly the same next week.',
        photo: photo('crowd_b', '#223068', '#efe3c7'), rot: 2,
      }));
      later(1.8, () => FX.stamp('SATISFACTORY', { x: 1530, y: 830, size: 76, life: 0, rot: 9, color: C.navy }));
      later(1.2, () => { for (let i = 0; i < 5; i++) { const f = pickFan(i % 2); later(i * .5, () => CROWD.say(f, P.pick(['not bad, kid.', 'okay!', 'swell. I guess.', 'we’ve seen worse.', 'clap clap.']), 2.6)); } });
      later(7, () => { G.clapAll = false; });
    } else {
      S.excite = 0; S.D = 1; S.forcedBooUntil = now() + 999;
      AUDIO.boo(1); AUDIO.riff('sour'); AUDIO.play('slide', { delay: 1.6, vol: .7, rate: .8 });
      for (let i = 0; i < 6; i++) FX.tomato({ delay: .2 + i * .3 });
      later(1.2, () => FX.newspaper({
        head: 'CROWD DEMANDS REFUND', sub: `Final score: ${sc}. Bleachers empty by 9 p.m.`,
        body: 'SECTION 13 — In a historic display of disappointment, the entire crowd turned its back on the court and quietly left, taking the benches’ dignity with them. "I want my quarter back," said one elderly gentleman, who had paid nothing. Only one spectator remained in her seat, clapping slowly, and declined to explain why. Police describe her as "not dangerous, but very patient." The popcorn stand has filed for bankruptcy.',
        photo: photo('crowd_a', '#2c2a26', '#c9c0a8'), rot: -3,
      }));
      later(2.6, () => FX.stamp('NO REFUNDS', { x: 1520, y: 840, size: 80, life: 0, rot: -10 }));
      // the crowd walks out, one by one
      G.leaving = true;
      const stayer = fans().find(f => f.m.id === 'a387c285') || fans()[0];
      fans().forEach(f => { if (f === stayer) return; f.leaveT = now() + 1.8 + P.R(0, 4.5); });
      stayer.forced = { pose: 'clap', until: now() + 999 }; stayer.grumpOverride = true;
      later(5.5, () => CROWD.say(stayer, 'I’ll stay.', 4, true));
    }
    // final scorecard + next challenger
    later(2.8, () => {
      const card = document.createElement('div'); card.className = 'scorecard';
      card.innerHTML = `<div class="lbl">FINAL SCORE</div><div class="big">${String(sc).padStart(2, '0')}</div>`;
      card.style.left = '1470px'; card.style.top = '300px'; card.style.transform = 'rotate(6deg) scale(.62)'; card.style.transformOrigin = '0 0';
      endEl.appendChild(card);
      const nx = document.createElement('div'); nx.className = 'next-up';
      nx.innerHTML = '<span>NEXT CHALLENGER, PLEASE — 下一位挑戰者</span>'; endEl.appendChild(nx);
    });
    later(CONFIG.endHold || 22, reset);
  }

  function resetCrowd() {
    G.leaving = false; G.clapAll = false; G.frenzy = 0; G.gaze = 0;
    for (const f of fans()) { f.leaveT = 0; f.sinkOut = 0; f.forced = null; f.turn = 0; f.weird = null; f.hops.length = 0; if (f.say) { f.say.el.remove(); f.say = null; } }
  }

  function reset() {
    clearTimers(); FX.clear(); resetCrowd();
    AUDIO.stopAll(AUDIO.amb ? [AUDIO.amb] : []);
    if (AUDIO.amb) AUDIO.fade(AUDIO.amb, CONFIG.ambienceVolume, .5);
    Object.assign(S, { phase: 'attract', score: 0, streak: 0, best: 0, shots: 0, misses: 0, excite: 0, D: 0, level: 0, forcedBooUntil: 0, endTier: null, mode: 'idle' });
    document.getElementById('end').classList.remove('on');
    document.getElementById('attract').classList.remove('off');
    status('GATES CLOSED');
    window.HOOPLA && HOOPLA.machine('RESET');   // 機器分數也歸零，下一局兩邊都從 0 開始
  }

  function status(s) { document.getElementById('t-status').textContent = s; }

  /* ── per-frame ─────────────────────────────────────────── */
  let mastKick = 0;
  function update(t, dt) {
    // excitement decays; a live streak keeps a floor under it
    const floor = (S.phase === 'play' && t - S.lastScoreT < CONFIG.streakWindow) ? Math.max(0, (S.level - 1) * .55) : 0;
    if (S.phase !== 'end') S.excite = Math.max(floor, S.excite - dt * (S.excite > 2 ? .55 : .38));
    if (S.phase === 'play' && t - S.lastScoreT > CONFIG.streakWindow && S.streak) { S.streak = 0; S.level = 0; }
    // 最後 10 秒：畫面中間剪報字母大倒數
    if (S.phase === 'play' && CONFIG.gameLength > 0 && CONFIG.countdownFrom > 0) {
      const left = Math.ceil(CONFIG.gameLength - (t - S.startT));
      if (left >= 1 && left <= CONFIG.countdownFrom && left !== S.lastCount) {
        S.lastCount = left;
        const hot = left <= 3;
        FX.ransom(String(left), { kind: 'count', mood: hot ? 'streak' : 'boo', size: hot ? 420 : 320, y: 600, rot: P.R(-6, 6), life: .62, per: 0 });
        AUDIO.riff('tick');
        if (hot) { FX.shake(6, .15); mastKick = 1; }
      }
    }
    // 局時到了 → 結局
    if (S.phase === 'play' && CONFIG.gameLength > 0 && t - S.startT >= CONFIG.gameLength) end({});

    // patience
    let D = 0, mode = 'idle';
    if (S.phase === 'play') {
      const since = t - S.lastScoreT, c = CONFIG;
      if (since > c.mutinyAfter) { D = 1; mode = 'mutiny'; }
      else if (since > c.booAfter) { D = .5 + .35 * (since - c.booAfter) / (c.mutinyAfter - c.booAfter); mode = 'boo'; }
      else if (since > c.restlessAfter) { D = .12 + .3 * (since - c.restlessAfter) / (c.booAfter - c.restlessAfter); mode = 'restless'; }
      if (S.excite > .5) { mode = 'cheer'; D = 0; }
    }
    if (t < S.forcedBooUntil) { D = Math.max(D, S.phase === 'end' ? 1 : .92); mode = 'boo'; }
    if (S.phase === 'end' && S.endTier === 'flop') { D = 1; mode = 'mutiny'; }
    S.D += (D - S.D) * Math.min(1, dt * 3);
    S.mode = mode;

    // mode entry effects
    if (mode !== S.lastMode) {
      if (mode === 'restless') { AUDIO.play('reactions', { vol: .35, from: 8, dur: 4 }); for (let i = 0; i < 3; i++) { const f = pickFan(); later(i * .7, () => CROWD.say(f, P.pick(LINES.restless), 2.2)); } }
      if (mode === 'boo' && S.phase === 'play' && t > S.forcedBooUntil - 6.9) { booFx(.7); S.nextBooFx = t + P.R(4.5, 6); }
      if (mode === 'mutiny' && S.phase === 'play') { const g = FX.newGroup(); booFx(1, g); FX.headline('REFUND!', { group: g, y: 640, size: 150, color: C.cutWhite, ext: C.navy, rot: 5, life: 1.8 }); S.nextTomato = t + 1; }
      S.lastMode = mode;
    }
    if (S.phase === 'play') {
      if ((mode === 'boo' || mode === 'mutiny') && t > S.nextBooFx) { booFx(mode === 'mutiny' ? 1 : .7); S.nextBooFx = t + P.R(5, 7.5); }
      if (mode === 'mutiny' && t > S.nextTomato) { FX.tomato(); if (Math.random() < .5) FX.tomato({ delay: .25 }); S.nextTomato = t + P.R(1.6, 3.2); }
      if (mode === 'mutiny' && Math.random() < dt * .25) FX.stamp(P.pick(['GO HOME', 'REFUND', 'BOO', 'SHAME']), { x: P.R(200, 1700), y: P.R(300, 900), size: P.R(50, 80), life: 2.4 });
    }

    // weird idle moments — the crowd is always watching
    if ((S.phase === 'attract' || (S.phase === 'play' && mode === 'idle')) && t > S.nextWeird) {
      const r = Math.random(), f = pickFan();
      if (r < .3) CROWD.say(f, P.pick(LINES.idle), 2.8);
      else if (r < .45) CROWD.weird(f, 'stare', 2.2);
      else if (r < .58) CROWD.weird(f, 'owl', 1.6);
      else if (r < .7) CROWD.weird(f, 'peek', 1.4);
      else if (r < .78) CROWD.weird(f, P.pick(['shrink', 'grow']), 1.2);
      else if (r < .88) { G.gaze = P.pick([-1, 1]); later(P.R(1.2, 2.2), () => { G.gaze = 0; }); if (Math.random() < .5) CROWD.say(f, P.pick(['what was that?', 'did you hear that?', 'over there!']), 1.8); }
      else { for (const ff of fans()) if (ff.row === CROWD.ROWS.length - 1) CROWD.weird(ff, 'stare', 1.6 + Math.random()); CROWD.say(pickFan(1), 'we see you.', 2); }
      S.nextWeird = t + P.R(1.6, 3.8);
    }

    // crowd leaving (flop ending)
    if (G.leaving) for (const f of fans()) if (f.leaveT && t > f.leaveT + .4) f.sinkOut = Math.min(f.hh * 2.6, (f.sinkOut || 0) + dt * f.hh * 1.3);

    // push to the crowd
    G.excite = S.excite; G.displeasure = S.D; G.level = S.phase === 'end' && S.endTier === 'legend' ? 5 : (S.excite > .5 ? S.level : 0);
    G.mode = mode;
    mastKick = Math.max(0, mastKick - dt * 1.2);
  }

  window.DIRECTOR = {
    S, start, score, miss, wrong, testShot, boo, combo, end, reset,
    event(type, data = {}) {
      switch (String(type).toLowerCase()) {
        case 'start': return start();
        case 'score': case 'basket': case 'goal': return score(data);
        case 'miss': return miss();
        case 'wrong': return wrong(data);
        case 'target': S.target = data.hoop || 0; return;
        case 'boo': return boo();
        case 'combo': case 'streak': return combo();
        case 'end': case 'gameover': return end(data);
        case 'reset': return reset();
      }
    },
    update, get mastKick() { return mastKick; },
  };
})();
