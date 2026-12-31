@echo off
setlocal
cd /d "%~dp0frontend"
if not exist "node_modules" call npm install
echo [MSX AI] Frontend: http://127.0.0.1:5176
call npm run dev
endlocal
