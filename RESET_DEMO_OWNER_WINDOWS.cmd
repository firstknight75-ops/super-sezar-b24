@echo off
setlocal
cd /d "%~dp0"
echo This resets only the local demo owner password and signs out its active sessions.
choice /C YN /N /M "Reset demo owner password? [Y/N] "
if errorlevel 2 exit /b 0
node scripts/demo-login.mjs reset-owner
set "DEMO_RESET_RESULT=%ERRORLEVEL%"
pause
exit /b %DEMO_RESET_RESULT%
