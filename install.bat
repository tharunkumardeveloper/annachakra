@echo off
setlocal
title AnnaChakra - install
cd /d "%~dp0"
echo.
echo  ==========================================
echo    AnnaChakra  -  one-time setup
echo  ==========================================
echo.

rem ---- 1. Find Python 3.10 - 3.13 -------------------------------------
set "PY="
for %%V in (3.12 3.11 3.13 3.10) do (
  if not defined PY (
    py -%%V -c "import sys" >nul 2>&1 && set "PY=py -%%V"
  )
)
if not defined PY (
  python -c "import sys; sys.exit(0 if (3,10) <= sys.version_info[:2] <= (3,13) else 1)" >nul 2>&1 && set "PY=python"
)
if not defined PY (
  echo  [X] Python 3.10 - 3.13 was not found.
  echo      Install Python 3.12 from https://www.python.org/downloads/
  echo      and tick "Add python.exe to PATH" during setup. Then run install.bat again.
  echo.
  pause
  exit /b 1
)
echo  [1/3] Using %PY%

rem ---- 2. Private Python environment + packages ------------------------
if not exist ".venv\Scripts\python.exe" (
  echo  [2/3] Creating a private Python environment in .venv ...
  %PY% -m venv .venv
  if errorlevel 1 (
    echo  [X] Could not create .venv
    pause
    exit /b 1
  )
) else (
  echo  [2/3] Python environment already exists
)
echo        Installing packages - this can take a few minutes ...
".venv\Scripts\python.exe" -m pip install --upgrade pip --quiet --disable-pip-version-check
".venv\Scripts\python.exe" -m pip install -r requirements.txt --quiet --disable-pip-version-check
if errorlevel 1 (
  echo.
  echo  [!] Some packages failed to install. The app still works with your API keys,
  echo      but the offline backup model will be unavailable.
  echo.
)

rem ---- 3. API keys --------------------------------------------------------
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo  [3/3] Created .env - opening it in Notepad.
  echo.
  echo        Paste your keys after the = signs, then save and close Notepad:
  echo          GROQ_API_KEY    - free at https://console.groq.com
  echo          GEMINI_API_KEY  - free at https://aistudio.google.com   ^(backup^)
  echo          SARVAM_API_KEY  - https://dashboard.sarvam.ai           ^(voice^)
  echo.
  start /wait notepad ".env"
) else (
  echo  [3/3] .env already exists - keeping your keys
)

echo.
echo  Done! Double-click start.bat to run AnnaChakra
echo.
pause
