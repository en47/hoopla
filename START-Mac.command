#!/bin/bash
# HOOPLA 網頁伺服器（Mac）：點兩下執行。要關掉網頁時，關掉這個終端機視窗即可。
cd "$(dirname "$0")"
URL="http://localhost:5173"
open_browser() { sleep 1.5; open -a "Google Chrome" "$URL" 2>/dev/null || open -a "Microsoft Edge" "$URL" 2>/dev/null || open "$URL"; }
if command -v node >/dev/null 2>&1; then
  echo "HOOPLA 網頁伺服器啟動中……瀏覽器會自動打開 $URL（請用 Chrome 或 Edge）"
  open_browser & node server.js
elif command -v python3 >/dev/null 2>&1 && python3 -c 'import http.server' 2>/dev/null; then
  echo "用 Python 啟動網頁伺服器……瀏覽器會自動打開 $URL（請用 Chrome 或 Edge）"
  open_browser & python3 -m http.server 5173
else
  echo ""
  echo "找不到 Node.js。請先到 https://nodejs.org 下載並安裝「LTS」版本，裝好後再點兩下這個檔案。"
  echo ""
  read -n 1 -s -r -p "按任意鍵關閉"
fi
