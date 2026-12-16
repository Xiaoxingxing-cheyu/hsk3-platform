@echo off
cd /d "%~dp0"
title HSK 3.0 - Reset QA student
echo.
echo Resetting the local QA student (progress, attempts, XP, devices)...
echo.
if exist "C:\Users\86189\AppData\Local\Programs\nodejs\node.exe" (
  "C:\Users\86189\AppData\Local\Programs\nodejs\node.exe" scripts\local-qa.mjs reset
) else (
  call npm run local:reset
)
echo.
echo Done. Press any key to close.
pause >nul
