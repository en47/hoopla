@echo off
chcp 65001 >nul
cd /d "%~dp0"
title HOOPLA - 不要關掉這個視窗
where node >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & start http://localhost:5173"
  echo HOOPLA 網頁伺服器啟動中……瀏覽器會自動打開 http://localhost:5173
  echo 請用 Chrome 或 Edge。要關掉網頁時，把這個黑色視窗關掉即可。
  node server.js
  goto :end
)
where py >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & start http://localhost:5173"
  echo 用 Python 啟動網頁伺服器……瀏覽器會自動打開 http://localhost:5173
  py -m http.server 5173
  goto :end
)
echo.
echo 找不到 Node.js。
echo 請先到 https://nodejs.org 下載並安裝「LTS」版本，裝好後再點兩下這個檔案。
echo.
:end
pause
