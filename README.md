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

## Freefall screen questions and paired Android devices

- Open [Freefall](https://inkwork.psacard.online/#freefall) and expand **AI model and screen context**. Select Gemini, OpenAI, OpenRouter, or Claude and enter a session API key. Capture a window or attach a screenshot, then ask a question by voice or text. The model receives one image with the question. Local Inkwork commands need no API key.
- Sign in as JamesHimself in **Sync**, then open **Freefall → Android phones** and create a pairing link for each device. Open the link in a phone browser or paste the one-time code into the [Inkwork Phone Relay APK](https://id727739-web.github.io/inkwork/assist/downloads/InkworkPhoneRelay.apk). Keep Inkwork visible on each receiving device.
- Pick a device or **All online phones**. Try “open Chess” or “say dinner is ready” with **Send** or **Speak & send**. Remove devices from the controller to revoke their access. The relay uses the hosted Inkwork backend so the phones can be on different networks.

Use **Start live voice** once for successive commands. Say “stop” to interrupt work or “stop listening” to close the microphone. From Freefall, **Download all data** includes the saved conversation and, for the fleet owner, the phone roster and command history. See [the Claude-ready Android VM setup](cloud-android/README.md) to run persistent virtual phones on your own KVM-enabled Linux host.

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
