@echo off
rem Double-click to start Find Nemo and open it in your browser.
setlocal
title Find Nemo
cd /d "%~dp0"

:check
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)"
if errorlevel 1 goto oldnode

echo Starting Find Nemo. Your browser will open in a moment...
echo.
node server.mjs --open
if errorlevel 1 pause
exit /b

:oldnode
echo Find Nemo needs Node.js 18 or newer. This computer has:
node -v
goto install

:nonode
echo Find Nemo needs Node.js 18 or newer, and it isn't installed yet.

:install
where winget >nul 2>nul
if errorlevel 1 goto manual
echo.
choice /c YN /m "Install Node.js (LTS) now with winget"
if errorlevel 2 goto manual
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
if errorlevel 1 goto manual
rem this window doesn't see the new PATH yet, so add the default install folder
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if not errorlevel 1 goto check
echo.
echo Node.js is installed. Close this window and double-click start-windows.cmd again.
pause
exit /b

:manual
echo.
echo Opening the Node.js download page. Install the LTS version, then double-click start-windows.cmd again.
start "" "https://nodejs.org/en/download"
pause
exit /b 1
