@echo off
title JUMP dev server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed for the editors. Install the LTS version from https://nodejs.org
  echo then double-click START-EDITOR.bat again.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
if not exist tools\serve.mjs (
  echo This launcher must sit next to the game files ^(tools\serve.mjs not found here^).
  echo Put START-EDITOR.bat in the folder with the exported JUMP-dev folder, or ask for a fresh copy.
  pause
  exit /b 1
)
if not defined PORT set PORT=8080
echo JUMP Studio: http://127.0.0.1:%PORT%/editor/
echo Keep this window open while you play or edit. Close it to stop.
echo If another program already uses port %PORT%, set PORT=8090 and double-click again.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 1; Start-Process 'http://127.0.0.1:%PORT%/editor/'"
node tools\serve.mjs
echo.
echo The server stopped. If it says the address is in use, another program has port %PORT%.
pause
