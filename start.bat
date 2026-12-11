@echo off
setlocal
title AnnaChakra
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
  echo  First run - setting things up ...
  call "%~dp0install.bat"
  if not exist ".venv\Scripts\python.exe" exit /b 1
)
if not exist ".env" (
  echo  [!] No .env file - running without API keys (offline model only, no voice^).
  echo      Run install.bat to add your keys.
  echo.
)

if not defined PORT set "PORT=3001"
netstat -ano | findstr /r /c:"127.0.0.1:%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo  AnnaChakra already seems to be running - opening it.
  if not defined NO_BROWSER start "" "http://localhost:%PORT%"
  exit /b 0
)

rem Open the browser a moment after the server starts
if not defined NO_BROWSER start "" /min cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:%PORT%"
".venv\Scripts\python.exe" dev_server.py
echo.
echo  AnnaChakra has stopped.
pause
