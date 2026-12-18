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
#
#  診斷模式（DEBUG = True）：
#    每次銅箔接觸結束後，在 Thonny 印一行，例如
#      [診斷] 3號 接觸 0.72 ms｜斷續 4 段｜最長中斷 2.10 ms｜歷時 6.3 ms → 不算：接觸未滿 1 ms
#    每 10 秒印一次迴圈速度和各框「算到／接觸」次數。
#    在 Thonny 的 Shell 輸入 STATS 立刻看統計，CLEAR 歸零統計。
#    診斷只是旁邊記錄，不會改變計分；正式使用時改成 False 即可。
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
DEBUG    = True  # 診斷模式：True = 在 Thonny 印出每次接觸的細節

MIN_CONTACT_US = 1000   # 累積接觸滿多久才算進球（微秒，1000 = 1 ms）
RELEASE_US     = 3000   # 斷開超過多久算球離開、累積歸零（微秒，3000 = 3 ms）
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
    elif DEBUG and len(q) < 60:      # 診斷模式訊息多，多給一點空間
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
    if ended:
        return "ended"                           # 遊戲結束：不算
    if target < 0:
        return "gap"                             # 正在換燈：不算
    ms = time.ticks_ms()
    if i == target:
        score += POINTS
        leds[i].value(0)                         # 目標燈熄滅 = 投中了
        target = -1
        blink_at = 0
        next_at = time.ticks_add(ms, NEXT_MS)
        send('{"type":"score","hoop":%d,"points":%d,"total":%d,"t":%d}' % (i + 1, POINTS, score, ms))
        send("{}號（{}）命中！總分 {}".format(i + 1, names[i], score))
        return "score"
    else:
        leds[target].value(0)                    # 目標燈閃一下 = 投錯框
        blink_at = time.ticks_add(ms, BLINK_MS)
        send('{"type":"wrong","hoop":%d,"target":%d,"total":%d,"t":%d}' % (i + 1, target + 1, score, ms))
        send("{}號（{}）投錯了，目標是 {}號".format(i + 1, names[i], target + 1))
        return "wrong"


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


# ── 診斷模式 ──────────────────────────────────────────────
# 每一框記錄「一次接觸」（從第一次讀到 0，到斷開超過 RELEASE_US）的細節
b_on   = [False] * 4   # 這一框正在接觸中
b_t0   = [0] * 4       # 第一次讀到 0 的時間（µs）
b_seg  = [0] * 4       # 斷斷續續分成幾段
b_gap  = [0] * 4       # 段與段之間最長的中斷（µs）
b_sum  = [0] * 4       # 算進去的接觸時間（µs）
b_lost = [0] * 4       # 因為迴圈卡住（一輪超過 5 ms）沒算進去的時間（µs）
b_res  = [None] * 4    # 結果：score / wrong / gap / ended / locked / None（未滿門檻）
b_stuck = [False] * 4  # 已經警告過「球卡在銅箔上」
n_touch = [0] * 4      # 統計：接觸次數
n_hit   = [0] * 4      # 統計：累積達門檻（偵測到球）的次數
lp_n = 0               # 統計：這段時間迴圈跑了幾輪
lp_max = 0             # 統計：最慢的一輪（µs）
lp_t0 = time.ticks_us()
next_stat = 0
STAT_MS = 10000        # 每 10 秒印一次統計

RESULT_TEXT = {
    "score": "進球",
    "wrong": "有偵測到，但投錯框",
    "gap": "不算：換燈的 0.5 秒空檔",
    "ended": "不算：遊戲已結束（等網頁 RESET）",
    "locked": "不算：同一框 0.5 秒內，或前一顆球還沒離開銅箔",
    None: "不算：接觸未滿 {:.1f} ms".format(MIN_CONTACT_US / 1000),
}


def diag_low(i, now, dt):
    """讀到 0 時呼叫（要在更新 lastlow 之前）。"""
    if not b_on[i]:
        b_on[i] = True
        b_t0[i] = now
        b_seg[i] = 1
        b_gap[i] = 0
        b_sum[i] = 0
        b_lost[i] = 0
        b_res[i] = None
        b_stuck[i] = False
    else:
        g = time.ticks_diff(now, lastlow[i])
        if g > dt:                       # 上一輪讀到的是 1 → 這是新的一段接觸
            b_seg[i] += 1
            if g > b_gap[i]:
                b_gap[i] = g
    if dt < 5000:
        b_sum[i] += dt
    else:
        b_lost[i] += dt
    if not b_stuck[i] and time.ticks_diff(now, b_t0[i]) > 1000000:
        b_stuck[i] = True
        send("[診斷] {}號 銅箔已經連續接通超過 1 秒（球卡在銅箔上？卡住時這框不會再計分）".format(i + 1))


def diag_end(i):
    """一次接觸結束（斷開超過 RELEASE_US）時呼叫，印出結果。"""
    b_on[i] = False
    n_touch[i] += 1
    r = b_res[i]
    if r is not None:
        n_hit[i] += 1
    line = "[診斷] {}號 接觸 {:.2f} ms｜斷續 {} 段｜最長中斷 {:.2f} ms｜歷時 {:.1f} ms".format(
        i + 1, b_sum[i] / 1000, b_seg[i], b_gap[i] / 1000, time.ticks_diff(lastlow[i], b_t0[i]) / 1000)
    if b_lost[i]:
        line += "｜遺失 {:.1f} ms（迴圈卡住）".format(b_lost[i] / 1000)
    send(line + " → " + RESULT_TEXT[r])


def diag_stats():
    global lp_n, lp_max, lp_t0
    t = time.ticks_us()
    span = time.ticks_diff(t, lp_t0)
    avg = span / lp_n if lp_n else 0
    line = "[診斷] 迴圈每輪平均 {:.2f} ms，最慢 {:.2f} ms".format(avg / 1000, lp_max / 1000)
    if lp_max >= 5000:
        line += "（有超過 5 ms 的停頓，那段時間的接觸不會算進去）"
    line += "｜算到/接觸："
    for k in range(4):
        line += " {}號 {}/{}".format(k + 1, n_hit[k], n_touch[k])
    send(line)
    lp_n = 0
    lp_max = 0
    lp_t0 = t


def handle(cmd):
    cmd = cmd.strip().upper()
    if cmd == "RESET":
        new_game(False)          # 網頁要求的，不用再回傳 reset，避免來回打轉
    elif cmd == "END":
        end_game()
    elif cmd == "STATS":
        if DEBUG:
            diag_stats()
        else:
            send("[診斷] 診斷模式關閉中（把 main.py 的 DEBUG 改成 True）")
    elif cmd == "CLEAR":
        for k in range(4):
            n_touch[k] = 0
            n_hit[k] = 0
        send("[診斷] 統計已歸零")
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
if DEBUG:
    print("（診斷模式開啟：每次接觸都會印出細節；輸入 STATS 看統計）")
send('{"type":"hello","total":0}')
new_target()

prev = time.ticks_us()
try:
    while True:
        now = time.ticks_us()
        dt = time.ticks_diff(now, prev)
        prev = now
        if DEBUG:
            lp_n += 1
            if dt > lp_max:
                lp_max = dt
        # ── 原本的感測邏輯（沒有更動），進球交給 on_ball() ──
        for i in range(4):
            if sense[i].value() == 0:
                if DEBUG:
                    diag_low(i, now, dt)          # 診斷：只記錄，不影響計分
                if dt < 5000:
                    acc[i] += dt
                lastlow[i] = now
            elif time.ticks_diff(now, lastlow[i]) > RELEASE_US:
                acc[i] = 0
                # 球離開銅箔，而且距離上次進球超過 LOCK_MS，才能再計分
                if time.ticks_diff(now, lasthit[i]) > LOCK_MS * 1000:
                    armed[i] = True
                if DEBUG and b_on[i]:
                    diag_end(i)                   # 診斷：這次接觸結束，印出結果
            if armed[i] and acc[i] >= MIN_CONTACT_US:
                armed[i] = False
                lasthit[i] = now
                r = on_ball(i)
                if DEBUG:
                    b_res[i] = r
            elif DEBUG and acc[i] >= MIN_CONTACT_US and b_res[i] is None:
                b_res[i] = "locked"               # 診斷：達門檻但被鎖住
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

        # ── 診斷：每 10 秒印一次統計 ──
        if DEBUG and time.ticks_diff(ms, next_stat) >= 0:
            if next_stat:
                diag_stats()
            next_stat = time.ticks_add(ms, STAT_MS)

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
