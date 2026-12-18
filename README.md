# HOOPLA! — The Crowd That Watches You Back

一台 ESP32 四籃框投籃機的「虛擬觀眾席」。

**線上網址：<https://en47.github.io/hoopla/>**（Chrome / Edge）

> **負責實體機器的同學，請從這裡開始：**
> 1. 使用步驟（接線、上傳 ESP32、連線、常見問題）：[START-HERE.md](START-HERE.md)
> 2. ESP32 程式（用 Thonny 存到板子上，檔名 `main.py`）：[esp32/main.py](esp32/main.py)

整個畫面是一本 1962 年的美國運動雜誌《HOOPLA!》——〈看台特刊〉的封面，裡面的剪報觀眾突然活了過來，
而且一直盯著你。

## 啟動

```bash
node server.js          # 或 npm start
# 開啟 http://localhost:5173 （建議 Chrome），按 F 全螢幕
```

在 VS Code 裡可直接按 **F5**（`.vscode/launch.json` 會先啟動伺服器，再開啟 Chrome）。
也可以使用 Live Server 擴充功能開啟 `index.html`。

> 直接雙擊 `index.html`（file://）大致可以運作，但 Chrome 會擋掉 CSS mask，
> 所以人物陰影和「轉身後的剪報背面」不會出現。正式展出請透過本機伺服器開啟。

網頁**預設靜音**：點畫面上的「SOUND OFF · 點我開聲音」或按 M 打開（瀏覽器規定要有一次使用者操作才能播放聲音）。票根左下角顯示機器連線狀態（MACHINE OK / NO REPLY / NO MACHINE），網頁每 4 秒送一次 PING 確認機器還活著。展示時網頁會要求螢幕保持常亮。

## 隱藏測試鍵

| 鍵 | 功能 |
|---|---|
| Space | 模擬投中目標燈（1–4：投進第幾框，不是目標就算投錯） |
| C | 模擬連續進球（7 球連發，觀眾逐級失控） |
| X | 投籃未進（倒抽一口氣） |
| B | 強制喝倒采 |
| E | 遊戲結束（在結束畫面再按 E 會依序切換三種結局） |
| R | 重置回待機 |
| S | 開始遊戲 |
| F | 全螢幕 |
| M | 聲音開／關 |
| P | 連接 ESP32（Web Serial） |
| H | 顯示 / 隱藏操作卡 |

正式畫面上沒有任何按鈕，操作卡預設隱藏，滑鼠游標也會隱藏。

## 情緒系統

| 狀態 | 觸發 | 觀眾 |
|---|---|---|
| 待機 attract | 尚未開始 | 呼吸般的停格抖動、眨眼、突然瞪大眼、貓頭鷹式轉頭、整排一起往旁邊看、小聲說話（"we've been here since 1957."） |
| 進球 cheer | 投中目標燈 | 三排依前→中→後的延遲、不同的速度與高度跳動；下巴剪開成吶喊的嘴、眼睛放大、舉拳、鼓掌、揮旗；剪報字母拼出 NICE SHOT! 等字、貼紙、閃光、震動 |
| 連進 streak | 6.5 秒內再進球 | 等級 1→5：彈簧頭彈出身體、全場連續跳、紙片彩帶、巨大人頭特寫、「PANDEMONIUM!」，第 5 級頭會轉圈，特寫的嘴巴會把整個畫面吞掉 |
| 不耐煩 restless | 9 秒沒進 | 雙手抱胸、打哈欠、"tick… tock…" |
| 喝倒采 boo | 18 秒沒進 | 嘴巴剪下來上下顛倒變成誇張的下垂嘴、眼睛下垂、倒讚、抱頭、摀臉、標語翻面成「BOO!」「GO HOME」、刊頭字母一個個垂下來、放射紋褪成灰藍色 |
| 暴動 mutiny | 32 秒沒進 | 往鏡頭丟剪紙番茄、有人把頭轉過去（露出剪報背面的廣告）、REFUND! |
| 結束 end | E 或 ESP32 `end` | 依分數三種結局：**LEGEND**（號外報紙旋轉登場、彩帶、全場瘋狂）、**FINE**（全場禮貌鼓掌、SATISFACTORY 印章）、**REFUND**（觀眾一個個轉身沉下看台離場，只剩一位老太太慢慢鼓掌） |

所有時間與分數門檻都在 `js/config.js`，觀眾的台詞也在同一個檔案。

**排數**：預設 3 排。改 `js/config.js` 的 `rows: 2`，或在網址加 `?rows=2`，就會變成 2 排（人比較大、畫面比較乾淨）。

## 與 ESP32 連接

`js/bridge.js` 提供一個統一的事件介面，任何傳輸方式都可以同時使用：

* **USB（Web Serial）**：ESP32 以 115200 baud 每行輸出一則訊息，網頁按 P 選擇序列埠（之後會自動重連）。
* **Wi-Fi（WebSocket）**：ESP32 當 WebSocket 伺服器，網址加上 `?ws=ws://192.168.4.1:81`。
* **JavaScript**：`HOOPLA.score({hoop:2})`、`HOOPLA.end({score:12})`，或 `window.postMessage({hoopla:{type:'score'}}, '*')`。

訊息格式（JSON 或純文字皆可）：

```
{"type":"start"}
{"type":"score","hoop":2,"points":2,"total":8}
{"type":"miss"}
{"type":"end","score":12}
{"type":"reset"}

SCORE 2      MISS      START      END 12      RESET      BOO      COMBO
```

### 投籃機韌體（MicroPython）：`esp32/main.py`

用 USB 線連電腦，網頁用 Web Serial 讀取，不需要 Wi-Fi（所以不會用到 secrets.py）。

**玩法：目標燈**：同一時間只亮一顆燈，投進那一框才得 2 分。投中後燈熄滅，0.5 秒後隨機換另一框亮（不會連續同一框）。投錯框不得分，目標燈閃一下，觀眾喊 WRONG HOOP!。網頁右上角票根的 TARGET 會同步顯示目標燈（2×2，排法跟機器一樣）。數值在 `esp32/main.py` 開頭（`POINTS`、`NEXT_MS`、`BLINK_MS`、`LOCK_MS`）。

* ESP32 → 網頁：
  * `{"type":"target","hoop":3}`：新的目標燈
  * `{"type":"score","hoop":3,"points":2,"total":8,"t":12345}`：投中（`t` = ESP32 開機後的毫秒數）
  * `{"type":"wrong","hoop":1,"target":3,"total":8,"t":12345}`：投錯框
  * `{"type":"reset","by":"button"}`：按了板子上的 **BOOT 鍵**，開新的一局
* 網頁 → ESP32：
  * `RESET`：新的一局（分數歸零，四燈閃一下，亮新目標）。網頁連上時、每局結束回到待機時會自動送。
  * `END`：時間到（全部熄燈，進球不算，直到 RESET）
  * `PING`：回傳 `{"type":"pong",...}`，用來測試連線
* 一局 60 秒，從第一球開始倒數（`js/config.js` 的 `gameLength`）。30 分以上是 LEGEND，12 分以上是 FINE。
* 鍵盤測試（不接機器時）：空白鍵 = 投中目標燈，1～4 = 投進第 n 框（不是目標就算投錯）。
* 送出的文字先排進佇列，每 2 ms 最多送 16 個位元組，所以不會卡住感測輪詢。

**注意**：USB 連接埠一次只能給一個程式用。網頁要連 ESP32 時，Thonny 要先斷開（Thonny 選單「執行 → 中斷連線」，或直接關掉 Thonny）。

## 檔案結構

```
index.html          舞台（1920×1080，自動縮放到任何 16:9 螢幕）
css/style.css       美術指導：配色、字體、印刷記號
js/config.js        可調參數 + 觀眾台詞
js/paper.js         程式化印刷廠：球衣、看台廣告牌、標語、番茄、放射紋、紙紋、網點、剪報背面
js/crowd.js         拼貼人偶（頭頂、下巴、口腔、眼睛、眼皮、嘴巴零件）+ 停格動畫
js/fx.js            剪報字母動態排版、印章、貼紙、巨大特寫、彩帶、番茄、震動
js/director.js      狀態機：進球 / 連進 / 不耐煩 / 喝倒采 / 暴動 / 三種結局
js/bridge.js        ESP32 介面（Web Serial / WebSocket / postMessage）+ 鍵盤
js/audio.js         真實觀眾錄音（CC0）+ Web Audio 合成的球場風琴
assets/             人物零件、照片、音效、字體（全部在本地，無需網路）
tools/              產生人物零件的 Python 工具（mediapipe 臉部特徵點 + 分割 → 剪刀剪裁）
esp32/main.py       投籃機韌體（MicroPython，上傳到板子）
CREDITS.md          所有素材的來源與授權
```

## 人物是怎麼做的

38 位觀眾全部來自 Public Domain / CC0 的真實攝影（1900–1970 年代的美國肖像、Lewis Hine 的報童、
1920 年代的棒球觀眾，以及少數 CC0 現代照片再做成老印刷質感）。`tools/build_heads.py` 會：

1. 用 mediapipe 找出 478 個臉部特徵點並分割人物；
2. 以「剪刀剪」的直線多邊形剪下頭像，再加上白色紙邊；
3. 轉成黑白、棕褐、藍或紅雙色調，加上印刷顆粒；
4. 沿著嘴巴把下巴剪開（像胡桃鉗人偶），另外剪出眼睛、嘴巴、眼皮零件，並做出口腔與牙齒。

網頁再把這些零件裝在程式生成的剪紙球衣上，配上會伸縮的袖子和真實照片的手。
