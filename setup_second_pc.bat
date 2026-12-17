@echo off
setlocal
cd /d "%~dp0"
echo === Inkwork + Universal Board Assist + Freefall Portable Setup ===
echo.

where python >nul 2>&1
if %errorlevel%==0 (
  echo [1/3] Installing Python runtime packages for Universal Board Assist & Freefall...
  python -m pip install --upgrade pip >nul 2>&1
  python -m pip install PyQt6 PyQt6-WebEngine onnxruntime mss pillow python-chess requests sounddevice numpy chessimg2pos
  if exist "%~dp0freefall\pyproject.toml" (
    python -m pip install -e "%~dp0freefall" --no-deps
  )
) else (
  echo [!] Python not found in PATH. Prebuilt universal_app\dist\UniversalBoardAssist.exe can still run directly.
)

echo.
echo [2/3] Checking Node.js server bundle...
where node >nul 2>&1
if %errorlevel%==0 (
  node build.mjs
  echo Built dist\server\index.js successfully.
) else (
  echo [!] Node.js not found. Install Node.js LTS to run server.mjs locally.
)

echo.
echo [3/3] Done! You can now run:
echo   - start.bat                                   (Inkwork Web + Chess Lab + Assist)
echo   - universal_app\dist\UniversalBoardAssist.exe (Desktop Scanner + Overlay + Freefall)
echo   - python freefall\src\freefall\cli.py --help  (Freefall CLI + Chess mode)
pause
