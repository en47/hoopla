/* ─────────────────────────────────────────────────────────────
   HOOPLA! — tunables. Everything here is safe to tweak.
   ───────────────────────────────────────────────────────────── */
window.CONFIG = {
  fps: 12,                 // stop-motion frame rate of the crowd ("on twos")
  fxFps: 24,               // kinetic type / confetti frame rate
  rows: 3,                 // bleacher tiers: 3 (default) or 2  — also via URL ?rows=2

  // patience (seconds without a basket, game running)
  restlessAfter: 9,        // fidgeting, yawns, side-eye
  booAfter: 18,            // frowns, thumbs down, boos
  mutinyAfter: 32,         // tomatoes, backs turned

  streakWindow: 6.5,       // seconds between baskets to keep a streak alive
  streakLevels: [1, 2, 3, 5, 7], // streak counts that unlock crowd levels 1..5

  pointsPerBasket: 2,      // 每球幾分（ESP32 送來的 points 優先）

  // end-of-game tiers (final score, in points)
  legendScore: 30,         // 15 球
  decentScore: 12,         // 6 球
  gameLength: 60,
  countdownFrom: 10,       // 最後幾秒在畫面中間大倒數（0 = 不倒數）          // 一局幾秒，從第一球開始倒數；0 = 不計時（由 ESP32 送 end）
  endHold: 22,             // seconds the ending stays before returning to attract mode

  // audio
  masterVolume: 0.9,
  ambienceVolume: 0.22,

  // ESP32 bridge (also via URL: ?ws=ws://192.168.4.1:81)
  websocketUrl: '',
  serialBaud: 115200,
};

/* The crowd's vocabulary. */
window.LINES = {
  cheer: ['NICE SHOT!', 'YEAHHHH!', "LET'S GO!", 'OH MY GOD!', 'SWISH!', 'BANG!', 'ATTA KID!', 'SENSATIONAL!', 'HOLY MACKEREL!', 'BULLSEYE!', 'MAMA MIA!', 'WHAT A SHOT!'],
  streak: ['HE’S HEATING UP!', 'UNSTOPPABLE!', 'CALL THE FIRE DEPT!', 'SOMEBODY STOP THIS KID!', 'PANDEMONIUM!', 'THE CROWD HAS LOST ITS MIND!'],
  boo: ['BOOOOO!', 'COME ON!', 'SERIOUSLY?', 'WAKE UP!', 'REFUND!', 'BOO HOO!', 'GOOD GRIEF!', 'MY GRANDMA SHOOTS BETTER!'],
  restless: ['ahem.', 'any day now…', 'yawn.', 'is it over?', 'tick… tock…'],
  miss: ['OOOOH!', 'SO CLOSE!', 'AW, NUTS!', 'YIKES!'],
  wrong: ['WRONG HOOP!', 'NOT THAT ONE!', 'OTHER ONE!', 'WRONG WAY!', 'READ THE LIGHT!'],

  // little whispers from the bleachers while nobody plays
  idle: [
    'psst… is it starting?', 'we can see you.', 'nice shoes.', "don't blink.",
    'we’ve been here since 1957.', 'sit still, Harold.', 'shoot, darling. shoot.',
    'is that the one?', 'I brought snacks.', 'my eyes are up here.', 'we never leave.',
    'go on then.', 'smile for the paper!', 'who invited the baby?',
  ],
  cheerBubbles: ['ATTA BOY!', 'MARRY ME!', 'I FAINTED!', 'AGAIN! AGAIN!', 'HOT DOG!', 'WOWEE!', 'I CAN’T FEEL MY FACE', 'THAT’S MY KID!'],
  booBubbles: ['boo.', 'BOOO!', 'I want my quarter back.', 'pathetic.', 'zzz…', 'oh, come ON.', 'sit DOWN!', 'unbelievable.'],

  signs: [
    ['SHOOT!', 'BOO!'], ['WE ♥ #7', 'WE ♥ NOBODY'], ['HOOPLA!', 'REFUND!'], ['GO GO GO', 'NO NO NO'],
    ['MOM’S HERE', 'MOM LEFT'], ['DEFENSE?', 'GO HOME'], ['#1', '#0'],
  ],
  pennants: ['HOOPLA', 'COMETS', 'ACES', 'GO!', 'SEC 13', 'TIGERS', 'BOOM!'],
};
