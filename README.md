# Inkwork — Handwriting Studio, Chess Lab, Universal Board Assist & Freefall

A completely self-contained, portable suite ready for **GitHub Pages**, local Wi-Fi hosting via Node.js, standalone Windows `.exe`, Android APK, and second-PC transfer:

- **Handwriting Studio**: Render typed text in custom or demo handwriting with fine-tuned size, line spacing, letter spacing, word spacing, and PNG/PDF/SQLite export.
- **Chess Lab** (`#chess`):
  - **220+ Coaches & Bots**, live Neural Brain training (`IndexedDB` + rolling backup), Mate-in-2 Radar, Offline Auto-Play, Board Vision AI (`chess/vision.js`), and Mobile & Online LAN sync.
- **Universal Board Assist** (`#assist`, `assist/`, `universal_app/`, `android_app/`, `assist-extension/`):
  - **Aurelia Self Engine**: 100% local self-created chess engine (Python + JS + Android).
  - **Desktop App (`universal_app/`)**: Screen board detection (`board.onnx` + `locator.onnx`), Win32 capture-excluded arrow overlay, human-like mouse click/drag auto-play, and embedded dashboard (`universal_app/dist/UniversalBoardAssist.exe`).
  - **Android APK (`android_app/`, `assist/downloads/UniversalBoardAssist.apk`)** & **Browser Extension (`assist-extension/`)**.
- **Freefall Voice + Screen Chess Agent** (`freefall/`):
  - Full `walidboulanouar/freefall` repository enhanced with `freefall.chess_player` (`freefall chess`) for natural-language chess moves (`Nf3`, `knight to f3`, `castle kingside`, `e2e4`, `play best move`, `analyze`, `style max`).
- **Roblox Piano Studio** (`roblox_piano_tool/`): Included desktop Python source.

## Run Locally or Transfer to a Second PC
1. Copy the entire `Inkwork` folder to your second PC.
2. Run `setup_second_pc.bat` once (if building/running from Python/Node source), or launch `universal_app\dist\UniversalBoardAssist.exe` directly.
3. Double-click `start.bat` (or run `node server.mjs`) and open `http://127.0.0.1:8787/`.

## Build From Source
```bash
# Standalone Node server bundle
node build.mjs
node dist/server/index.js

# Windows Desktop EXE (from Inkwork root)
pyinstaller universal_app\UniversalBoardAssist.spec --noconfirm
```
