@echo off
setlocal
cd /d "%~dp0backend"
if not exist ".venv\Scripts\python.exe" (
  echo Please run start.bat first to create the environment.
  pause
  exit /b 1
)
echo [MSX AI] Backend: http://127.0.0.1:8003 (reload)
.venv\Scripts\python.exe run.py --reload
endlocal
