(function (global) {
  'use strict';
  let opened;
  function database() {
    if (!opened) opened = new Promise((resolve, reject) => {
      const request = indexedDB.open('inkwork-freefall', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    }).catch(error => { opened = null; throw error; });
    return opened;
  }

  async function transaction(mode, call) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('history', mode);
      const request = call(tx.objectStore('history'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Freefall history transaction canceled.'));
    });
  }

  global.FreefallArchive = {
    add: entry => transaction('readwrite', store => store.add(entry)),
    read: () => transaction('readonly', store => store.getAll()),
    async latest(limit) {
      const db = await database();
      return new Promise((resolve, reject) => {
        const rows = [];
        const request = db.transaction('history', 'readonly').objectStore('history').openCursor(null, 'prev');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor || rows.length === limit) return resolve(rows.reverse());
          rows.push(cursor.value);
          cursor.continue();
        };
      });
    },
    async restore(entries) {
      if (!Array.isArray(entries)) return;
      const db = await database();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('history', 'readwrite');
        const store = tx.objectStore('history');
        const existing = store.getAll();
        const key = e => JSON.stringify([e.kind, e.text, e.at]);
        existing.onsuccess = () => {
          const seen = new Set(existing.result.map(key));
          for (const entry of entries) {
            if (!['user', 'agent'].includes(entry?.kind) || typeof entry.text !== 'string' || !Number.isSafeInteger(entry.at)) continue;
            const id = key(entry);
            if (seen.has(id)) continue;
            seen.add(id);
            store.add({ kind: entry.kind, text: entry.text, at: entry.at });
          }
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('Freefall history could not be restored.'));
      });
    },
    clear: () => transaction('readwrite', store => store.clear())
  };
})(window);
