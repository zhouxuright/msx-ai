@echo off
setlocal
cd /d "%~dp0backend"

if not exist ".venv\Scripts\python.exe" (
  echo [MSX AI] Creating Python virtual environment...
  python -m venv .venv
  .venv\Scripts\python.exe -m pip install -r requirements.txt
)

if not exist "..\frontend\dist\index.html" (
  echo [MSX AI] Building frontend...
  pushd ..\frontend
  call npm install
  call npm run build
  popd
)

echo [MSX AI] Starting FastAPI at http://127.0.0.1:8003 ...
start "MSX AI Backend" cmd /k ".venv\Scripts\python.exe run.py"
timeout /t 3 /nobreak >nul
start "" http://127.0.0.1:8003
endlocal
