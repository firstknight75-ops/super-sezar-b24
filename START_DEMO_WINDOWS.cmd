@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 LTS or newer first.
  pause
  exit /b 1
)
if not exist ".next\standalone\server.js" (
  echo Install Python 3.11 or newer, then follow the setup in START_HERE_AR.md.
  echo Run npm ci and npm run build before starting the demo.
  pause
  exit /b 1
)
node scripts/demo-login.mjs start
if errorlevel 1 pause
