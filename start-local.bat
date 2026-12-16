@echo off
cd /d "%~dp0"
title HSK 3.0 - Local Preview
echo.
echo Building the current code and starting the local preview...
echo (This does NOT use Netlify credits.)
echo.
if exist "C:\Users\86189\AppData\Local\Programs\nodejs\node.exe" (
  "C:\Users\86189\AppData\Local\Programs\nodejs\node.exe" scripts\local-preview.mjs
) else (
  call npm run local
)
echo.
echo Local preview stopped. Press any key to close.
pause >nul
