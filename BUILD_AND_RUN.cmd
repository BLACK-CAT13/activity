@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Build.ps1"
if errorlevel 1 (
  echo Build or native self-test failed. See the output above.
  pause
  exit /b 1
)
start "Activity" "%~dp0release\GameActivityLab.exe"
