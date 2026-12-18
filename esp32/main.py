# ─────────────────────────────────────────────────────────────
#  HOOPLA 四籃框投籃機 — NodeMCU-32S / MicroPython
#  玩法：「目標燈」— 亮哪一框，就要投哪一框
#
#    - 同一時間只亮一顆燈（目標）。
#    - 投進目標框：+2 分，目標燈熄滅，NEXT_MS 後換另一框亮
#      （隨機，而且不會連續兩次同一框）。
#    - 投進別的框：不得分，目標燈閃一下（熄 BLINK_MS 再亮）。
#    - 換燈的空檔、或網頁宣布遊戲結束後，進球不算。
#
#  感測邏輯與原本的程式完全相同（1 ms 累積、3 ms 離開重置、
#  LOCK_MS、要球離開銅箔才能再計分）。
#
#  與網頁連線（USB / Web Serial），每則訊息一行 JSON：
#    ESP32 → 網頁
#      {"type":"target","hoop":3}                          新的目標燈
#      {"type":"score","hoop":3,"points":2,"total":8,"t":…} 投中目標
#      {"type":"wrong","hoop":1,"target":3,"total":8,"t":…} 投錯框
#      {"type":"reset","by":"button"}                      按了 BOOT 鍵
#    網頁 → ESP32
#      RESET  新的一局（分數歸零、四燈閃一下、亮新目標）
#      END    遊戲結束（全部熄燈、進球不算，直到 RESET）
#      PING   測試連線，回傳 pong
#
#  不會漏球的設計：
#    - 主迴圈只輪詢、不 sleep。
#    - 要送的文字先排隊，每 2 ms 最多送 16 個位元組（115200 baud
#      約 1.4 ms 傳完），晶片的傳送緩衝區不會滿，write() 不會卡住。
#    - 指令與 BOOT 鍵每 20 ms 才檢查一次。
#    - 沒插 USB、網頁沒開，機器照常玩（訊息送出去沒人收而已）。
#
#  USB 方式不需要 Wi-Fi，所以這個版本不會讀 secrets.py。
# ─────────────────────────────────────────────────────────────
from machine import Pin
import time
import sys
import select
import os

# 1左上 2右上 3左下 4右下
sense = [Pin(n, Pin.IN) for n in (34, 13, 35, 36)]
leds  = [Pin(n, Pin.OUT, value=0) for n in (25, 27, 33, 32)]
names = ["左上", "右上", "左下", "右下"]
LOCK_MS  = 500   # 同一框進球後，多久內不再計分（毫秒）
POINTS   = 2     # 投中目標幾分
NEXT_MS  = 500   # 投中後，隔多久亮下一個目標燈（毫秒）
BLINK_MS = 200   # 投錯框時，目標燈熄滅多久（毫秒）

boot_btn = Pin(0, Pin.IN, Pin.PULL_UP)   # 板子上的 BOOT 鍵，按下 = 0

acc = [0, 0, 0, 0]
lastlow = [0, 0, 0, 0]
lasthit = [0, 0, 0, 0]
armed = [True, True, True, True]
off_at = [0, 0, 0, 0]    # 計時關燈（重置時四燈一起閃用）
score = 0

target = -1        # 目前目標框（0~3），-1 = 沒有（換燈空檔或遊戲結束）
prev_target = -1   # 上一個目標，避免連續兩次同一框
next_at = 0        # 什麼時候亮下一個目標燈（0 = 沒排定）
blink_at = 0       # 投錯框閃燈，什麼時候把目標燈點回來（0 = 沒在閃）
ended = False      # 網頁宣布遊戲結束

# ── 送出佇列（不阻塞）──────────────────────────────────────
CHUNK  = 16      # 每次最多送幾個位元組
TX_GAP = 2       # 每次送出間隔（毫秒）
q = []           # 待送的訊息（bytes）
qpos = 0         # 目前這則訊息送到第幾個位元組
next_tx = 0
try:
    _write = sys.stdout.buffer.write
except AttributeError:
    _write = sys.stdout.write


def send(text):
    """把一行文字放進佇列，由主迴圈慢慢送出。"""
    if len(q) < 30:                  # 保險：最多排 30 則，不會吃光記憶體
        q.append((text + "\n").encode())


# ── 遊戲動作 ──────────────────────────────────────────────
def new_target():
    """隨機挑一個跟上一個不同的框，點亮它。"""
    global target, prev_target
    if ended:
        return
    others = [k for k in range(4) if k != prev_target]
    target = others[os.urandom(1)[0] % len(others)]   # 硬體亂數
    prev_target = target
    leds[target].value(1)
    send('{"type":"target","hoop":%d}' % (target + 1))
    send("目標燈：{}號（{}）".format(target + 1, names[target]))


def on_ball(i):
    """第 i 框偵測到一球（已經通過 1 ms / LOCK_MS 的判斷）。"""
    global score, target, next_at, blink_at
    if ended or target < 0:
        return                                   # 遊戲結束或正在換燈：不算
    ms = time.ticks_ms()
    if i == target:
        score += POINTS
        leds[i].value(0)                         # 目標燈熄滅 = 投中了
        target = -1
        blink_at = 0
        next_at = time.ticks_add(ms, NEXT_MS)
        send('{"type":"score","hoop":%d,"points":%d,"total":%d,"t":%d}' % (i + 1, POINTS, score, ms))
        send("{}號（{}）命中！總分 {}".format(i + 1, names[i], score))
    else:
        leds[target].value(0)                    # 目標燈閃一下 = 投錯框
        blink_at = time.ticks_add(ms, BLINK_MS)
        send('{"type":"wrong","hoop":%d,"target":%d,"total":%d,"t":%d}' % (i + 1, target + 1, score, ms))
        send("{}號（{}）投錯了，目標是 {}號".format(i + 1, names[i], target + 1))


def new_game(by_button):
    """分數歸零，四燈一起亮 300 ms，接著亮新的目標燈。"""
    global score, target, next_at, blink_at, ended
    score = 0
    ended = False
    target = -1
    blink_at = 0
    ms = time.ticks_ms()
    for k in range(4):
        leds[k].value(1)
        off_at[k] = time.ticks_add(ms, 300)
    next_at = time.ticks_add(ms, 450)
    if by_button:
        send('{"type":"reset","by":"button"}')   # 告訴網頁：機器這邊重開一局了


def end_game():
    """網頁說時間到了：全部熄燈，進球不算，等 RESET。"""
    global target, next_at, blink_at, ended
    ended = True
    target = -1
    next_at = 0
    blink_at = 0
    for k in range(4):
        leds[k].value(0)
        off_at[k] = 0


def handle(cmd):
    cmd = cmd.strip().upper()
    if cmd == "RESET":
        new_game(False)          # 網頁要求的，不用再回傳 reset，避免來回打轉
    elif cmd == "END":
        end_game()
    elif cmd == "PING":
        send('{"type":"pong","total":%d,"target":%d,"t":%d}' % (score, target + 1, time.ticks_ms()))


# ── 接收網頁指令（不阻塞）──────────────────────────────────
poller = select.poll()
poller.register(sys.stdin, select.POLLIN)
rx = ""
CHECK_MS = 20    # 每 20 ms 檢查一次指令與 BOOT 鍵
next_chk = 0
boot_down_at = 0     # BOOT 鍵開始被按住的時間（0 = 沒按）
boot_done = False    # 這次按下已經處理過了

# ── 開機 LED 測試（還沒開始輪詢，可以用 sleep）──────────────
for i, l in enumerate(leds):
    print("{}號（{}）LED".format(i + 1, names[i]))
    l.value(1); time.sleep(0.5); l.value(0)

print("可以投球了")
send('{"type":"hello","total":0}')
new_target()

prev = time.ticks_us()
try:
    while True:
        now = time.ticks_us()
        dt = time.ticks_diff(now, prev)
        prev = now
        # ── 原本的感測邏輯（沒有更動），進球交給 on_ball() ──
        for i in range(4):
            if sense[i].value() == 0:
                if dt < 5000:
                    acc[i] += dt
                lastlow[i] = now
            elif time.ticks_diff(now, lastlow[i]) > 3000:
                acc[i] = 0
                # 球離開銅箔，而且距離上次進球超過 LOCK_MS，才能再計分
                if time.ticks_diff(now, lasthit[i]) > LOCK_MS * 1000:
                    armed[i] = True
            if armed[i] and acc[i] >= 1000:
                armed[i] = False
                lasthit[i] = now
                on_ball(i)
            if off_at[i] and time.ticks_diff(time.ticks_ms(), off_at[i]) >= 0:
                leds[i].value(1 if i == target else 0)
                off_at[i] = 0

        ms = time.ticks_ms()

        # ── 目標燈計時：換下一個目標、投錯閃燈結束 ──
        if next_at and time.ticks_diff(ms, next_at) >= 0:
            next_at = 0
            new_target()
        if blink_at and time.ticks_diff(ms, blink_at) >= 0:
            blink_at = 0
            if target >= 0:
                leds[target].value(1)

        # ── 送出：每 2 ms 最多 16 個位元組 ──
        if q and time.ticks_diff(ms, next_tx) >= 0:
            m = q[0]
            _write(m[qpos:qpos + CHUNK])
            qpos += CHUNK
            if qpos >= len(m):
                q.pop(0)
                qpos = 0
            next_tx = time.ticks_add(ms, TX_GAP)

        # ── 每 20 ms：讀指令、看 BOOT 鍵 ──
        if time.ticks_diff(ms, next_chk) >= 0:
            next_chk = time.ticks_add(ms, CHECK_MS)
            n = 0
            while n < 32 and poller.poll(0):      # 一次最多讀 32 個字，不會卡太久
                c = sys.stdin.read(1)
                n += 1
                if c == "\n" or c == "\r":
                    if rx:
                        handle(rx)
                    rx = ""
                elif len(rx) < 32:
                    rx += c
            # BOOT 鍵：按住超過 60 ms 才算（防彈跳），放開後才能再按
            if boot_btn.value() == 0:
                if boot_down_at == 0:
                    boot_down_at = ms
                elif not boot_done and time.ticks_diff(ms, boot_down_at) >= 60:
                    boot_done = True
                    new_game(True)
            else:
                boot_down_at = 0
                boot_done = False
finally:
    # 在 Thonny 按停止時，把燈關掉
    for l in leds:
        l.value(0)
