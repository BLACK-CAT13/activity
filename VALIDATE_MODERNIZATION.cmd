@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0PrepareLocks.ps1"
if errorlevel 1 goto fail
echo Review generated dependency lockfiles before proceeding.
git diff --stat
git status --short
set /p CONFIRM=Type LOCK to commit and push the lockfiles to feature/modernization: 
if /I not "%CONFIRM%"=="LOCK" goto end
git add -- ui/package-lock.json packages.lock.json
if errorlevel 1 goto fail
git diff --cached --stat
git commit -m "Lock resolved Windows build dependencies"
if errorlevel 1 goto fail
git push origin HEAD:feature/modernization
if errorlevel 1 goto fail
call "%~dp0INSTALL_PREVIEW.cmd"
goto end
:fail
echo Setup stopped. The current Activity installation has not been replaced.
:end
pause
