@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0IMPORT_TO_GITHUB.ps1"
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" echo Import failed. Please preserve the error output.
pause
exit /b %RC%
