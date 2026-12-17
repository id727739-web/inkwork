@echo off
cd /d "%~dp0"
where node >nul 2>&1
if %errorlevel%==0 (
  start "" http://127.0.0.1:8787/#chess
  node server.mjs
) else (
  start "" "%~dp0index.html#chess"
)
