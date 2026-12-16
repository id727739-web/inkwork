# Inkwork

Inkwork turns typed text into handwriting using samples you record. The editor runs in the browser and exports 300 dpi PNG images and lossless PDFs.

## Use Inkwork

Open [the live app](https://inkwork.psacard.online/) or double-click `start.bat` on Windows. You can also open `index.html` directly. The local editor works offline.

On the device that already has your samples, open **Sync** and choose **Turn on sync** once. Open the private link on your other devices, or use **Show phone QR** and scan it with your phone. On your PC, **Open synced website** connects the website to your Desktop profile. Existing samples on each device are merged when the device connects.

Leave the profile connected in your usual browser. Sync sends new samples, deletions, and custom characters when the app is online. Your draft text and page settings stay with the browser where you set them. Keep the private link to reconnect if you clear your browser data. Anyone with the link can read and edit the synced samples.

## Source

The HTML, CSS, and JavaScript files run directly in a modern browser. `node build.mjs` builds `dist/server/index.js`, a Cloudflare-compatible Worker that serves the app and encrypted sync endpoint. For a separate deployment, bind a D1 database as `DB`, apply `handwriting_sync.sql`, and set the service URL in `sync.js`. The app encrypts profiles before upload and stores the key on connected devices. Git contains application code and licensed assets only.
