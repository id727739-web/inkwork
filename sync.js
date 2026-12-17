const InkSync = (() => {
  const origin = 'https://inkwork.psacard.online';
  const endpoint = origin + '/api/handwriting';
  const accounts = origin + '/api/account';
  const storageKey = 'inkwork.handwriting-sync.v1';
  const keyPattern = /^[A-Za-z0-9_-]{43}$/u;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function encode(bytes) {
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decode(text) {
    return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  }

  async function digest(text) {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
  }

  async function credentials(key) {
    const [access, secret] = await Promise.all([
      digest('inkwork sync authentication v1 ' + key),
      digest('inkwork sync encryption v1 ' + key)
    ]);
    return { access: encode(access), secret: await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }

  async function accountCredentials(password, salt) {
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2', salt: decode(salt), iterations: 600_000, hash: 'SHA-256'
    }, material, 256);
    const master = encode(new Uint8Array(bits));
    const [access, secret] = await Promise.all([
      digest('inkwork account authentication v1 ' + master),
      digest('inkwork account recovery v1 ' + master)
    ]);
    return { access: encode(access), secret: await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }

  async function accountRequest(username, method, access, body) {
    const headers = {};
    if (access) headers.Authorization = 'Bearer ' + access;
    if (body) headers['Content-Type'] = 'application/json';
    const url = accounts + '?username=' + encodeURIComponent(username);
    const response = await fetch(url, {
      method, headers, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'omit',
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(14000) : undefined
    });
    if (response.status === 401) throw new Error('The username or password was incorrect.');
    if (response.status === 403) throw new Error('Enter the owner setup code to activate JamesHimself controls.');
    if (response.status === 409) throw new Error('That username is taken. Choose a different one or sign in.');
    if (!response.ok) throw new Error('Accounts are temporarily unavailable. Your local samples are still saved.');
    return response.json();
  }

  async function changeCompression(bytes, zipped) {
    const stream = new Blob([bytes]).stream().pipeThrough(zipped
      ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function encrypt(profile, secret) {
    let bytes = encoder.encode(JSON.stringify(profile));
    const gzip = typeof CompressionStream === 'function';
    if (gzip) bytes = await changeCompression(bytes, true);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytesOut = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, secret, bytes);
    return { version: 1, gzip, iv: encode(iv), data: encode(new Uint8Array(bytesOut)) };
  }

  async function decrypt(envelope, secret) {
    const iv = decode(envelope.iv);
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, secret, decode(envelope.data));
    return JSON.parse(decoder.decode(envelope.gzip ? await changeCompression(bytes, false) : bytes));
  }

  async function indexProfile(profile) {
    const rows = await Promise.all(Object.entries(profile.samples).flatMap(([char, variants]) =>
      variants.map(async strokes => {
        const id = char + ':' + encode(await digest(JSON.stringify(strokes)));
        return [id, { char, strokes }];
      })));
    return { rows: new Map(rows), custom: [...new Set(profile.custom)] };
  }

  function unpack(index) {
    const samples = Object.create(null);
    for (const { char, strokes } of index.rows.values()) (samples[char] ??= []).push(strokes);
    return { samples, custom: index.custom };
  }

  function merge(base, local, remote) {
    const rows = new Map();
    const counts = new Map();
    for (const [source, other] of [[remote, local], [local, remote]]) {
      for (const [id, item] of source.rows) {
        if (rows.has(id) || (base.has(id) && !other.rows.has(id))) continue;
        const count = (counts.get(item.char) ?? 0) + 1;
        if (count > Ink.maxVariants) {
          throw new Error('Too many versions of “' + item.char + '” across devices. Remove an extra sample, then try syncing again.');
        }
        counts.set(item.char, count);
        rows.set(id, item);
      }
    }
    const custom = [...new Set([...remote.custom, ...local.custom])];
    if (custom.length > 350) throw new Error('The combined custom character list is full.');
    return { rows, custom };
  }

  function equal(left, right) {
    return left.rows.size === right.rows.size && left.custom.length === right.custom.length &&
      [...left.rows.keys()].every(id => right.rows.has(id)) && left.custom.every(char => right.custom.includes(char));
  }

  function readSettings() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      if (value && keyPattern.test(value.key)) return value;
    } catch { /* Local drawing remains available. */ }
    return null;
  }

  function connect({ readProfile, cleanProfile, applyProfile, status }) {
    let settings = readSettings();
    let timer;
    let active = false;
    let changes = 0;
    let retry = false;
    let failure = '';
    let secretCache;
    let linked = !!settings?.revision;

    function save() {
      try {
        if (settings) localStorage.setItem(storageKey, JSON.stringify(settings));
        else localStorage.removeItem(storageKey);
      } catch {
        failure = 'This browser could not save the sync connection.';
      }
    }

    function update(message, pending = false) {
      status({ connected: !!settings, linked, message, pending, failure, account: settings?.account,
        arenaSession: savedArenaSession(), playerSession: savedSession('playerSession') });
    }

    function savedArenaSession() {
      return savedSession('arenaSession');
    }

    function savedSession(type) {
      const session = settings?.[type];
      return typeof session === 'string' && Number(session.split('.')[0]) > Date.now() ? session : '';
    }

    function schedule(delay = 450) {
      clearTimeout(timer);
      timer = setTimeout(sync, delay);
    }

    async function request(access, revision, body) {
      const headers = { Authorization: 'Bearer ' + access };
      if (body) headers['Content-Type'] = 'application/json';
      const options = { headers, cache: 'no-store', credentials: 'omit', method: body ? 'PUT' : 'GET', body };
      if (typeof AbortSignal.timeout === 'function') options.signal = AbortSignal.timeout(14000);
      const response = await fetch(endpoint + (body ? '' : '?since=' + revision), options);
      if (response.status === 409) return null;
      if (!response.ok) throw new Error('Sync service unavailable. Your samples are saved on this device.');
      return response.json();
    }

    async function sync() {
      if (!settings) return;
      if (active) {
        retry = true;
        return;
      }
      if (navigator.onLine === false) {
        update('Offline · samples stay on this device');
        return;
      }
      active = true;
      failure = '';
      update('Syncing handwriting…', true);
      const session = settings;
      try {
        if (!secretCache || secretCache.key !== session.key) {
          secretCache = { key: session.key, keys: credentials(session.key) };
        }
        const { access, secret } = await secretCache.keys;
        const known = new Set(session.ids);
        for (let conflict = 0; conflict < 4; conflict++) {
          if (settings !== session) return;
          const firstChange = changes;
          const local = await indexProfile(readProfile());
          const response = await request(access, session.revision);
          let remote;
          if (response.envelope) {
            remote = await indexProfile(cleanProfile(await decrypt(response.envelope, secret)));
          } else if (response.revision === session.revision) {
            remote = {
              rows: new Map([...local.rows].filter(([id]) => known.has(id))),
              custom: session.custom
            };
          } else if (response.revision === 0) {
            remote = { rows: new Map(), custom: [] };
          } else {
            throw new Error('The sync service returned an incomplete profile.');
          }
          if (response.revision === 0 && !session.create) {
            throw new Error('No handwriting profile was found for this link.');
          }
          const agreed = merge(known, local, remote);
          let revision = response.revision;
          // A missing local sample in an unchanged remote snapshot is represented by its stored ID.
          const deleted = !response.envelope && revision > 0 && [...known].some(id => !local.rows.has(id));
          if (revision === 0 || deleted || !equal(agreed, remote)) {
            const envelope = await encrypt(unpack(agreed), secret);
            const body = JSON.stringify({ revision, envelope });
            if (body.length > 1_850_000) throw new Error('This handwriting collection is too large to sync.');
            const result = await request(access, revision, body);
            if (!result) continue;
            revision = result.revision;
          }
          if (settings !== session) return;
          let latest = local;
          let next = agreed;
          if (firstChange !== changes) {
            let checked;
            do {
              checked = changes;
              latest = await indexProfile(readProfile());
              next = merge(new Set(local.rows.keys()), latest, agreed);
            } while (checked !== changes && settings === session);
          }
          if (settings !== session) return;
          if (!equal(latest, next)) applyProfile(unpack(next));
          session.revision = revision;
          session.ids = [...agreed.rows.keys()];
          session.custom = agreed.custom;
          session.create = false;
          linked = true;
          save();
          update('Handwriting synced');
          if (!equal(next, agreed)) retry = true;
          return;
        }
        retry = true;
        update('Trying sync again…', true);
      } catch (error) {
        if (settings !== session) return;
        failure = navigator.onLine === false ? 'Offline · samples stay on this device' :
          error instanceof TypeError || error.name === 'TimeoutError'
            ? 'Could not reach sync. Your samples are saved on this device.' : error.message;
        update(failure);
      } finally {
        active = false;
        if (retry && settings) {
          retry = false;
          schedule(550);
        }
      }
    }

    function configure(key, create = false, account = '', arenaSession = null, playerSession = null) {
      if (!keyPattern.test(key)) throw new Error('Enter a valid Inkwork sync link.');
      if (settings?.key !== key) {
        settings = { key, revision: 0, ids: [], custom: [], create, account, arenaSession, playerSession };
        secretCache = undefined;
        linked = false;
      } else if (account) {
        settings.account = account;
        settings.arenaSession = arenaSession;
        settings.playerSession = playerSession;
        if (!settings.revision && create) settings.create = true;
      }
      save();
      schedule(0);
      update('Connecting handwriting…', true);
      window.dispatchEvent(new Event('inkwork-arena-account'));
    }

    async function useAccount(rawName, password, create, confirmMerge, ownerCode = '') {
      const username = rawName.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{2,31}$/u.test(username)) {
        throw new Error('Use 3–32 letters, numbers, underscores, or hyphens for the username.');
      }
      if (create && Array.from(password).length < 15) throw new Error('Use at least 15 characters for the password.');
      if (!crypto.subtle) throw new Error('Open Inkwork in a modern browser to use accounts.');
      const salt = create ? encode(crypto.getRandomValues(new Uint8Array(16))) : (await accountRequest(username, 'GET')).salt;
      const { access, secret } = await accountCredentials(password, salt);
      if (create) {
        const key = settings?.key || encode(crypto.getRandomValues(new Uint8Array(32)));
        const wrapped = await encrypt(key, secret);
        const account = await accountRequest(username, 'PUT', access, { salt, wrapped, ownerCode });
        configure(key, true, username, account.arenaSession, account.playerSession);
        return username;
      }
      const { wrapped, arenaSession, playerSession } = await accountRequest(username, 'POST', access, ownerCode ? { ownerCode } : undefined);
      const key = await decrypt(wrapped, secret);
      if (settings && settings.key !== key && !confirmMerge()) return;
      configure(key, true, username, arenaSession, playerSession);
      return username;
    }

    function parseLink(input) {
      const text = input.trim();
      if (keyPattern.test(text)) return text;
      try {
        const url = new URL(text);
        if (url.origin === origin) return new URLSearchParams(url.hash.slice(1)).get('sync') || '';
      } catch { /* The format is checked when connecting. */ }
      return '';
    }

    for (const event of ['focus', 'online']) window.addEventListener(event, () => { if (settings) schedule(100); });
    window.addEventListener('offline', () => { if (settings) update('Offline · samples stay on this device'); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && settings) schedule(100); });
    setInterval(() => { if (!document.hidden && settings) sync(); }, 25000);
    if (settings) schedule(0);
    update(settings ? 'Connecting handwriting…' : 'Device sync', !!settings);
    return {
      start: () => configure(encode(crypto.getRandomValues(new Uint8Array(32))), true),
      link: input => configure(parseLink(input)),
      useAccount,
      arenaSession: savedArenaSession,
      playerSession: () => savedSession('playerSession'),
      account: () => settings?.account || '',
      hasDifferentKey: input => !!settings && settings.key !== parseLink(input),
      linkUrl: () => settings && linked ? origin + '/#sync=' + settings.key : '',
      changed: () => { changes++; if (settings) schedule(); },
      syncNow: () => schedule(0),
      disconnect() {
        settings = null;
        secretCache = undefined;
        linked = false;
        failure = '';
        clearTimeout(timer);
        save();
        update('Device sync');
        window.dispatchEvent(new Event('inkwork-arena-account'));
      }
    };
  }

  return { connect };
})();
