/* ─────────────────────────────────────────────────────────────
   BRIDGE — how the physical machine talks to the crowd.

   One message per line, either JSON or plain words:
     {"type":"score","hoop":2,"points":1,"total":7}
     {"type":"miss"}  {"type":"start"}  {"type":"end","score":12}
     SCORE            SCORE 3          SCORE 3 2     (hoop, points)
     MISS   START   END 12   RESET   BOO   COMBO

   Target-light game (ESP32 lights one hoop; only that hoop scores):
     {"type":"target","hoop":3}
     {"type":"wrong","hoop":1,"target":3,"total":8}

   Page → machine (one line each):  RESET   END   PING
     PING is also a heartbeat every 4 s; the ticket shows MACHINE OK /
     NO REPLY / NO MACHINE.
     END is sent when the game clock runs out (machine goes dark).
     RESET is sent when the serial port opens and whenever the page
     returns to attract mode, so the machine's total restarts at 0.

   Transports (all optional, can be used together):
     • Web Serial  — press P, pick the ESP32's USB port (Chrome/Edge)
     • WebSocket   — ?ws=ws://192.168.4.1:81  (ESP32 as WS server)
     • postMessage — window.postMessage({hoopla:{type:'score'}}, '*')
     • JS          — HOOPLA.score(), HOOPLA.event('end',{score:9})
   ───────────────────────────────────────────────────────────── */
(function () {
  const log = [];
  function note(s) {
    log.unshift(new Date().toLocaleTimeString() + '  ' + s); log.length = Math.min(log.length, 6);
    const h = document.getElementById('help-status'); if (h) h.textContent = log.join('\n');
  }

  let lastRx = 0;   // 最後一次收到機器訊息的時間（判斷機器還活著）
  function parse(line) {
    line = String(line).trim(); if (!line) return;
    let type, data = {};
    if (line[0] === '{') {
      try { const j = JSON.parse(line); type = j.type || j.event || j.t; data = j; } catch (e) { return note('bad json: ' + line); }
    } else {
      const parts = line.split(/[\s,:]+/); type = parts[0];
      const n = parts.slice(1).map(Number).filter(v => !isNaN(v));
      const T = type.toUpperCase();
      if (T === 'SCORE' || T === 'BASKET') { if (n[0] !== undefined) data.hoop = n[0]; if (n[1] !== undefined) data.points = n[1]; }
      if (T === 'END' && n[0] !== undefined) data.score = n[0];
      if (T === 'TOTAL') { type = 'score'; data.total = n[0]; }
    }
    if (!type) return;
    lastRx = performance.now();
    if (String(type).toLowerCase() === 'pong') return updateLink();   // 心跳回應，不記錄
    note(`← ${line}`);
    DIRECTOR.event(type, data);
  }

  /* ── Web Serial (USB) ──────────────────────────────────── */
  // ESP32 每進一球送一行 JSON；網頁可以回傳指令（RESET、PING）。
  let port = null, writer = null;
  const enc = new TextEncoder();
  async function openPort(p, how) {
    if (port) return;
    try { await p.open({ baudRate: CONFIG.serialBaud }); }
    catch (e) { return note('serial: ' + e.message + '（Thonny 還連著嗎？同一個連接埠只能給一個程式用）'); }
    port = p; lastRx = 0; note('serial ' + how); updateLink();
    try { writer = p.writable.getWriter(); } catch (e) { writer = null; }
    toMachine('RESET');                         // 連上就讓機器分數歸零，兩邊從 0 開始
    const dec = new TextDecoderStream();
    p.readable.pipeTo(dec.writable).catch(() => {});
    const reader = dec.readable.getReader(); let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += value; let i;
        while ((i = buf.indexOf('\n')) >= 0) { parse(buf.slice(0, i)); buf = buf.slice(i + 1); }
      }
    } catch (e) { note('serial lost: ' + e.message); }
    try { reader.releaseLock(); } catch (e) {}
    try { writer && writer.releaseLock(); } catch (e) {}
    writer = null; port = null; updateLink();
    try { await p.close(); } catch (e) {}
    note('serial closed — 重新插上 USB 會自動連回');
  }
  async function connectSerial() {
    if (!('serial' in navigator)) return note('Web Serial not supported (use Chrome / Edge)');
    if (port) return note('serial already connected');
    try { openPort(await navigator.serial.requestPort(), 'connected'); } catch (e) { note('serial: ' + e.message); }
  }
  // reconnect automatically to a previously granted port (page load, or USB plugged back in)
  async function autoSerial() {
    if (!('serial' in navigator) || port) return;
    const ports = await navigator.serial.getPorts();
    if (ports.length) openPort(ports[0], 're-attached');
  }
  if ('serial' in navigator) navigator.serial.addEventListener('connect', () => setTimeout(autoSerial, 600));

  // send a command line to the machine (USB and/or WebSocket)
  function toMachine(cmd) {
    if (writer) writer.write(enc.encode(cmd + '\n')).catch(() => {});
    if (ws && ws.readyState === 1) ws.send(cmd);
  }

  /* ── WebSocket (Wi-Fi) ─────────────────────────────────── */
  let ws = null, wsUrl = new URLSearchParams(location.search).get('ws') || CONFIG.websocketUrl;
  function connectWS() {
    if (!wsUrl) return;
    try { ws = new WebSocket(wsUrl); } catch (e) { return note('ws: ' + e.message); }
    ws.onopen = () => { lastRx = 0; note('ws connected ' + wsUrl); updateLink(); };
    ws.onmessage = e => String(e.data).split('\n').forEach(parse);
    ws.onclose = () => { note('ws closed, retrying…'); setTimeout(connectWS, 2500); };
    ws.onerror = () => {};
  }
  // let the page talk back (e.g. to sync LEDs with the crowd) — optional
  function send(obj) { const s = JSON.stringify(obj); if (ws && ws.readyState === 1) ws.send(s); }

  window.addEventListener('message', e => { if (e.data && e.data.hoopla) { const m = e.data.hoopla; DIRECTOR.event(m.type, m); } });

  /* ── keyboard (hidden operator controls) ───────────────── */
  function fullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  }
  window.addEventListener('keydown', e => {
    AUDIO.unlock(); MAIN.unlocked();
    if (e.repeat && e.code !== 'Space') return;
    const k = e.key.toLowerCase();
    if (e.code === 'Space') { e.preventDefault(); DIRECTOR.testShot(); return; }
    if (k >= '1' && k <= '4') return DIRECTOR.testShot(+k);
    switch (k) {
      case 'b': DIRECTOR.boo(); break;
      case 'c': DIRECTOR.combo(); break;
      case 'r': DIRECTOR.reset(); break;
      case 'e': DIRECTOR.end({}); break;
      case 's': DIRECTOR.start(); break;
      case 'x': DIRECTOR.miss(); break;
      case 'f': fullscreen(); break;
      case 'm': AUDIO.setMuted(!AUDIO.muted); break;
      case 'h': case '?': { const h = document.getElementById('help'); h.hidden = !h.hidden; document.body.classList.toggle('cursor', !h.hidden); break; }
      case 'p': connectSerial(); break;
    }
  });
  window.addEventListener('pointerdown', () => { AUDIO.unlock(); MAIN.unlocked(); });

  /* ── 聲音開關（預設關）────────────────────────────────── */
  document.getElementById('sound-btn').addEventListener('click', () => { AUDIO.unlock(); AUDIO.setMuted(!AUDIO.muted); });

  /* ── 滑鼠：平常隱藏，移動時出現 2.5 秒（方便點聲音開關）── */
  let cursorT = 0;
  window.addEventListener('mousemove', () => {
    document.body.classList.add('cursor'); clearTimeout(cursorT);
    cursorT = setTimeout(() => { if (document.getElementById('help').hidden) document.body.classList.remove('cursor'); }, 2500);
  });

  /* ── 機器連線狀態（票根左下角）＋ 每 4 秒 PING 一次 ───── */
  function updateLink() {
    const el = document.getElementById('t-link'); if (!el) return;
    const connected = !!port || !!(ws && ws.readyState === 1);
    const state = !connected ? 'off' : performance.now() - lastRx < 9000 ? 'ok' : 'quiet';
    if (el.dataset.state !== state) {
      el.dataset.state = state;
      el.textContent = { off: 'NO MACHINE', ok: 'MACHINE OK', quiet: 'NO REPLY' }[state];
    }
  }
  setInterval(() => { if (port || (ws && ws.readyState === 1)) toMachine('PING'); updateLink(); }, 4000);

  /* ── 展示時螢幕不要自己睡著（Screen Wake Lock）───────── */
  let wakeLock = null;
  async function keepAwake() {
    if (!('wakeLock' in navigator) || wakeLock || document.visibilityState !== 'visible') return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      note('screen stays awake');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) { /* 不支援或被拒絕就算了 */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
  window.addEventListener('pointerdown', keepAwake);
  window.addEventListener('keydown', keepAwake);
  keepAwake();

  window.HOOPLA = {
    event: (t, d) => DIRECTOR.event(t, d), score: d => DIRECTOR.score(d || {}), miss: () => DIRECTOR.miss(),
    start: () => DIRECTOR.start(), end: d => DIRECTOR.end(d || {}), reset: () => DIRECTOR.reset(), boo: () => DIRECTOR.boo(),
    line: parse, connectSerial, send, machine: toMachine, state: () => ({ ...DIRECTOR.S }),
  };
  connectWS(); autoSerial();
})();
