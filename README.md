# Inkwork

Inkwork turns typed text into handwriting using samples you record. The editor runs in the browser and exports 300 dpi PNG images and lossless PDFs.

## Use Inkwork

Open [the live app](https://inkwork.psacard.online/) or double-click `start.bat` on Windows. You can also open `index.html` directly. The local editor works offline.

On the device that already has your samples, open **Sync** and create an Inkwork account. Sign in with the same username and password in your other browsers. You can also use a private link or scan the pairing QR once. Existing samples are merged when a device connects.

Leave the profile connected in your usual browser. Sync sends new samples, deletions, and custom characters when the app is online. Your draft text and page settings stay with the browser where you set them. Keep the private link to reconnect if you clear your browser data. Anyone with the link can read and edit the synced samples.

Open **My handwriting → Download database** to export a standard SQLite file with your samples and custom characters. Keep your password or private link. Either one can restore access to your handwriting on another device.

## Source

The HTML, CSS, and JavaScript files run directly in a modern browser. `node build.mjs` builds `dist/server/index.js`, a Cloudflare-compatible Worker that serves the app and sync API. For a separate deployment, bind a D1 database as `DB`, apply the SQL migrations in order, and set the service URL in `sync.js`. The browser encrypts profiles before upload and wraps the profile key with a password-derived key for sign-in. Git contains application code and licensed assets only.
