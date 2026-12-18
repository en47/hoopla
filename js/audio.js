/* ─────────────────────────────────────────────────────────────
   AUDIO — real crowd recordings (CC0, freesound) + a little
   synthesized ballpark organ. HTMLAudio is used for samples so
   the page also works when opened straight from the file system.
   ───────────────────────────────────────────────────────────── */
(function () {
  const BANK = {
    cheer1: ['cheer1.mp3', .8], cheer2: ['cheer2.mp3', .85], cheer3: ['cheer3.mp3', .85], cheer4: ['cheer4.mp3', .8],
    cheerBig: ['cheer_big.mp3', .9], cheerClap: ['cheer_applause.mp3', .85],
    boo1: ['boo1.mp3', .9], boo2: ['boo2.mp3', .85], boo3: ['boo3.mp3', .7], booDisgust: ['boo_disgust.mp3', .8],
    applause1: ['applause1.mp3', .8], applause2: ['applause2.mp3', .75],
    gasp: ['gasp.mp3', .9], reactions: ['reactions.mp3', .6], charge: ['organ_charge.mp3', .7],
    airhorn: ['airhorn.mp3', .55], slide: ['slide.mp3', .6], ambience: ['ambience.mp3', 1],
  };
  const pool = {}; let muted = true, unlocked = false, ctx = null, organBus = null;
  const live = new Set();

  function load() {
    for (const k in BANK) {
      const a = new Audio('assets/audio/' + BANK[k][0]); a.preload = 'auto'; pool[k] = [a];
    }
  }
  function vol(v) { return muted ? 0 : Math.max(0, Math.min(1, v * CONFIG.masterVolume)); }

  function play(name, o = {}) {
    if (!pool[name]) return null;
    let a = pool[name].find(x => x.paused || x.ended);
    if (!a) { a = pool[name][0].cloneNode(); pool[name].push(a); }
    const base = BANK[name][1] * (o.vol ?? 1);
    a._base = base; a.volume = vol(base);
    a.playbackRate = o.rate ?? 1; a.preservesPitch = false;
    a.currentTime = o.from ?? 0; a.loop = !!o.loop;
    const go = () => { a.play().catch(() => {}); live.add(a); };
    if (o.delay) setTimeout(go, o.delay * 1000); else go();
    if (o.dur) setTimeout(() => fade(a, 0, .6, true), (o.dur + (o.delay || 0)) * 1000);
    a.onended = () => live.delete(a);
    return a;
  }
  function fade(a, to, secs = .5, stop = false) {
    if (!a) return;
    const from = a.volume, t0 = performance.now();
    clearInterval(a._fi);
    a._fi = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / (secs * 1000));
      a.volume = Math.max(0, from + (vol(to) - from) * k);
      if (k >= 1) { clearInterval(a._fi); if (stop) { a.pause(); live.delete(a); } else a._base = to; }
    }, 40);
  }
  function stopAll(except = []) { for (const a of [...live]) if (!except.includes(a)) fade(a, 0, .4, true); }

  /* ── ballpark organ (synth) ─────────────────────────────── */
  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC();
    organBus = ctx.createGain(); organBus.gain.value = .22;
    const trem = ctx.createGain(), lfo = ctx.createOscillator(), lfoAmt = ctx.createGain();
    lfo.frequency.value = 6.2; lfoAmt.gain.value = .25; lfo.connect(lfoAmt); lfoAmt.connect(trem.gain); trem.gain.value = .8; lfo.start();
    const comp = ctx.createDynamicsCompressor();
    organBus.connect(trem); trem.connect(comp); comp.connect(ctx.destination);
    return ctx;
  }
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  function organNote(midi, t, dur, gain = 1, bend = 0) {
    if (!ctx || muted) return;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9 * gain, t + .015);
    g.gain.setValueAtTime(.9 * gain, t + dur * .85); g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(organBus);
    [[1, .6], [2, .35], [3, .18], [4, .12], [6, .06], [.5, .25]].forEach(([h, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(NOTE(midi) * h, t);
      if (bend) o.frequency.linearRampToValueAtTime(NOTE(midi + bend) * h, t + dur);
      const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + .05);
    });
  }
  function riff(name) {
    if (!ensureCtx() || muted) return;
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + .03;
    const S = {
      // original little stings, not borrowed tunes
      levelUp: [[60, 0, .12], [64, .13, .12], [67, .26, .12], [72, .39, .34], [67, .76, .1], [72, .88, .5]],
      frenzy: [[72, 0, .09], [74, .1, .09], [76, .2, .09], [79, .3, .09], [76, .4, .09], [79, .5, .09], [84, .6, .5]],
      sour: [[67, 0, .42, 1, -1], [66, .45, .42, 1, -1], [65, .9, .42, 1, -1], [64, 1.35, 1.1, 1, -2]],
      tick: [[84, 0, .05, .6]],
      legend: [[60, 0, .2], [64, .2, .2], [67, .4, .2], [72, .6, .2], [76, .8, .2], [79, 1.0, .2], [84, 1.2, .9], [79, 1.2, .9], [76, 1.2, .9]],
      meh: [[67, 0, .3], [64, .32, .3], [65, .64, .5]],
      gates: [[55, 0, .25], [60, .27, .25], [64, .54, .25], [67, .81, .6]],
    }[name];
    if (S) S.forEach(([n, at, d, g, b]) => organNote(n, t + at, d, g ?? 1, b || 0));
  }

  function unlock() {
    if (unlocked) return; unlocked = true;
    ensureCtx(); if (ctx && ctx.state === 'suspended') ctx.resume();
    AUDIO.amb = play('ambience', { vol: CONFIG.ambienceVolume, loop: true });
  }
  function setMuted(m) {
    muted = m;
    for (const a of live) a.volume = vol(a._base ?? 1);
    if (organBus) organBus.gain.value = m ? 0 : .22;
    const b = document.getElementById('sound-btn');
    if (b) { b.classList.toggle('on', !m); b.innerHTML = m ? '<b>SOUND OFF</b> · 點我開聲音' : '<b>SOUND ON</b> · 聲音開'; }
  }

  /* ── crowd mixes ───────────────────────────────────────── */
  function cheer(level) {
    const opts = ['cheer1', 'cheer2', 'cheer3', 'cheer4', 'cheerClap'];
    play(opts[Math.floor(Math.random() * opts.length)], { vol: .8 + level * .05, rate: .96 + Math.random() * .1, dur: 5 + level });
    if (level >= 2) play('applause1', { vol: .6, delay: .25, dur: 4 });
    if (level >= 3) { play('cheerBig', { vol: .85, from: 2, dur: 6 }); play('airhorn', { vol: .45, delay: .1 }); }
    if (level >= 4) { play('cheer4', { vol: .7, rate: 1.12, delay: .4 }); play('airhorn', { vol: .5, rate: 1.15, delay: .7 }); }
    if (level === 2 || level === 3) riff('levelUp');
    if (level >= 4) riff('frenzy');
    if (AUDIO.amb) fade(AUDIO.amb, CONFIG.ambienceVolume * 1.6, .3);
  }
  function boo(strength) {
    play(['boo1', 'boo2'][Math.random() < .5 ? 0 : 1], { vol: .55 + strength * .4, dur: 4 + strength * 3 });
    if (strength > .6) play('booDisgust', { vol: .7, delay: .4 });
    if (strength > .8) play('boo3', { vol: .6, from: 3, dur: 5, delay: .2 });
  }

  load();
  setMuted(true);   // 預設靜音，按畫面上的 SOUND 或鍵盤 M 打開
  window.AUDIO = { play, fade, stopAll, riff, unlock, cheer, boo, setMuted, get muted() { return muted; }, amb: null };
})();
