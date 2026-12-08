@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 LTS or newer, then follow START_HERE_AR.md.
  pause
  exit /b 1
)
node scripts/start-company-local.mjs
set "SEZAR_EXIT=%ERRORLEVEL%"
if not "%SEZAR_EXIT%"=="0" pause
exit /b %SEZAR_EXIT%
