@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b
)
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:3000"
if exist key.env (
  node --env-file=key.env server.js
) else (
  node server.js
)
pause
