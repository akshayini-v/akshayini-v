@echo off
title GlucoTrack server
cd /d "%~dp0"
if not exist "glucotrack\backend\app\main.py" (
  echo Unzipping GlucoTrack.zip ...
  powershell -NoProfile -Command "Expand-Archive -Force 'GlucoTrack.zip' '.'"
)
cd /d "%~dp0glucotrack\backend"
rem Stop an older GlucoTrack server that is still using port 8050
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8050 " ^| findstr LISTENING') do taskkill /F /PID %%p >nul 2>&1
set "PY=python"
if exist "%USERPROFILE%\anaconda3\python.exe" set "PY=%USERPROFILE%\anaconda3\python.exe"
if not exist ".venv\Scripts\python.exe" (
  echo Creating a Python environment for GlucoTrack ...
  "%PY%" -m venv .venv
  if errorlevel 1 goto fail
)
echo Installing packages (the first time takes 1 to 3 minutes) ...
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check fastapi "uvicorn[standard]" pydantic PyJWT reportlab
if errorlevel 1 goto fail
echo.
echo ============================================================
echo  GlucoTrack is running at  http://localhost:8050
echo  Demo login: doctor@riverside.demo   password: GlucoDemo2026
echo  Keep this window open. Close it to stop GlucoTrack.
echo ============================================================
echo.
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8050
goto end
:fail
echo.
echo Something went wrong. Please send a photo of this window to Claude.
:end
pause
