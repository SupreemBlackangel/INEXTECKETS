@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Please install Node.js 24 or newer from https://nodejs.org/
 pause
 exit /b 1
)
if not exist node_modules (
 call npm ci --no-fund --no-audit
 if errorlevel 1 exit /b 1
)
echo Open http://localhost:3080 in your browser.
call npm start
pause
