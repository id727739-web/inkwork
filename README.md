# Inkwork — Handwriting Studio & Chess Lab

A completely self-contained, offline-capable web application (ready for **GitHub Pages**, local Wi-Fi hosting via Node.js, or standalone `dist/server/index.js` deployment) combining:

- **Handwriting Studio**: Render typed text in custom handwriting samples with PNG/PDF/SQLite export.
- **Chess Lab** (`#chess`):
  - **220+ Chess.com-style Coaches & Bots**: Beginner through Super-GM icons (Magnus Carlsen, Garry Kasparov, Hikaru Nakamura, Fabiano Caruana, GothamChess, Mittens, etc.) + specialized Mate-in-2, Endgame, Opening, and Tactics coaches.
  - **Live Neural Brain & Pro Training**: Continuously trains a browser-native MLP + tapered PST + Opening Book (`IndexedDB` + rolling backup mirror) with optional Stockfish WASM distillation over HTTP/HTTPS. Start/stop training anytime from the menu.
  - **Pro Coach & Checkmate-in-2 Radar**: Exact Mate-in-1 / Mate-in-2 forced line detector with SVG board arrows.
  - **Offline Auto-Play & Wait Time**: Configurable move delay (`0.4s–8.0s`), natural pacing jitter, loop mode, and instant Start/Stop.
  - **Board Vision AI**: Pure-JS/Canvas chessboard screenshot detector & piece classifier (`chess/vision.js`) that outputs FEN, lets you adjust pieces, and loads directly into Play Coaches or Mate-in-2 analysis.
  - **Full Backup & Restore**: One-click export/restore (`.json` full bundle + `.sqlite`) of Neural Brain, Vision AI weights, profiles, and game archives.
  - **Mobile & Online Companion**: Scan the QR code over Wi-Fi (`server.mjs`) or online to open and sync boards & Brain state with your phone.

## Run Locally (PC + Mobile Wi-Fi + Stockfish WASM)
1. Double-click `start.bat` (or run `node server.mjs`).
2. Open `http://127.0.0.1:8787/#chess`.
3. Open **Mobile & Online** in the Chess sidebar to scan the QR code from your phone on the same Wi-Fi.

## Host Independently on GitHub Pages
The public Live Arena uses the Inkwork cloud service for room clocks and match state. Start a game or share a room link from any device. Only the verified JamesHimself account can pause, resume, or reset a shared match. Existing local training and Wi-Fi companion controls apply to games on that device.

1. Push the `Inkwork` folder contents (`index.html`, `styles.css`, `app.js`, `ink.js`, `sync.js`, `qrcode.js`, `sql-asm.js`, `chess/`) to a GitHub repository.
2. Enable **Settings → Pages → Deploy from branch** (`main` / `/root`).
3. Every feature (220+ Coaches, Neural Brain training, Stockfish WASM, Vision AI, Mate-in-2 Radar, Auto-Play, and Full Backup/Restore) works 100% client-side on GitHub Pages.

## Build Standalone Node Server Bundle
```bash
node build.mjs
node dist/server/index.js
```
