(function (global) {
  'use strict';
  const base = 'https://inkwork.psacard.online/api/phones';
  const key = 'inkwork.phone.device.v1';
  const ackKey = 'inkwork.phone.acks.v1';
  const views = { chess: 'chess', freefall: 'freefall', assist: 'assist',
    'board assist': 'assist', handwriting: 'workspace', workspace: 'workspace', samples: 'samples' };
  const errors = {
    sign_in: 'Activate your JamesHimself owner account in Sync.',
    invalid_pairing: 'The pairing code is invalid, expired or already used.',
    no_available_device: 'The selected phones are offline or their queues are full.',
    fleet_full: 'Remove an unused device before adding another.',
    invalid_label: 'Enter a name of 1 to 40 characters.'
  };
  function load(name) {
    try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
  }
  async function call(path, secret, body, signal) {
    const headers = {};
    if (secret) headers.Authorization = 'Bearer ' + secret;
    if (body) headers['Content-Type'] = 'application/json';
    const deadline = AbortSignal.timeout(8000);
    const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers,
      cache: 'no-store', credentials: 'omit', body: body && JSON.stringify(body), signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(errors[data.error] || 'Phone relay is unavailable.'), { status: response.status });
    return data;
  }

  class InkworkPhoneFleet {
    static async backup(session) {
      if (!session) return null;
      const archive = { devices: [], commands: [] };
      let query = '';
      for (;;) {
        const page = await call('/backup' + query, session);
        archive.commands.push(...page.commands);
        if (page.devices) archive.devices = page.devices;
        if (!page.cursor) return archive;
        query = '?cutoff=' + page.cutoff + '&cursor=' + encodeURIComponent(page.cursor);
      }
    }

    constructor(root, { ownerSession, signIn, speech, plan }) {
      this.root = root;
      this.ownerSession = ownerSession;
      this.plan = plan;
      this.device = load(key);
      this.acks = load(ackKey) || [];
      this.generation = 0;
      root.innerHTML = `
        <details data-fleet="section">
          <summary>Android phones</summary>
          <p>Pair a device you own. Keep Inkwork open on it to receive commands. <a class="text-button" href="https://id727739-web.github.io/inkwork/assist/downloads/InkworkPhoneRelay.apk">Download Android APK</a></p>
          <p data-fleet="status" role="status"></p>
          <form data-fleet="pair">
            <label>One-time pairing code <input name="code" maxlength="48" autocomplete="off" spellcheck="false" required></label>
            <button type="submit" class="button secondary ff-sm">Pair this device</button>
          </form>
          <button type="button" class="button secondary ff-sm" data-fleet="disconnect" hidden>Disconnect this device</button>
          <button type="button" class="button secondary ff-sm" data-fleet="signin">Owner sign-in</button>
          <div data-fleet="owner" hidden>
            <form data-fleet="invite">
              <label>New phone name <input name="label" maxlength="40" placeholder="Pixel" required></label>
              <button type="submit" class="button secondary ff-sm">Create pairing link</button>
            </form>
            <div data-fleet="linkbox" hidden>
              <label>Pairing link <input data-fleet="link" readonly></label>
              <button type="button" class="button secondary ff-sm" data-fleet="copy">Copy link</button>
              <button type="button" class="button secondary ff-sm" data-fleet="copy-code">Copy code for APK</button>
              <small>Open the link on the phone within five minutes.</small>
            </div>
            <ul data-fleet="devices"></ul>
            <form data-fleet="send">
              <label>Target <select data-fleet="target" required></select></label>
              <label>Command <input data-fleet="command" maxlength="320" placeholder="Open Chess or say dinner is ready" required></label>
              <button type="submit" class="button primary ff-sm">Send</button>
              <button type="button" class="button secondary ff-sm" data-fleet="speech">Speak &amp; send</button>
            </form>
          </div>
        </details>`;
      this.q('signin').onclick = signIn;
      this.q('pair').onsubmit = this.submit(async form => {
        if (this.device) return;
        this.device = await call('/pair', null, { code: form.elements.code.value.trim().toLowerCase() });
        localStorage.setItem(key, JSON.stringify(this.device));
        form.reset();
        this.paintDevice('Paired as ' + this.device.label + '.');
        this.pollSoon();
      });
      this.q('disconnect').onclick = () => this.forget('Device disconnected.');
      this.q('invite').onsubmit = this.submit(async form => {
        const session = this.ownerSession();
        this.q('link').value = '';
        this.q('linkbox').hidden = true;
        this.status('Creating pairing link.');
        const result = await call('/invite', session, { label: form.elements.label.value });
        if (session !== this.ownerSession()) return;
        this.q('link').value = 'https://inkwork.psacard.online/#freefall?pair=' + result.code;
        this.q('linkbox').hidden = false;
        this.status('Pairing link ready.');
        this.refresh();
      });
      this.q('copy').onclick = async () => {
        try {
          await navigator.clipboard.writeText(this.q('link').value);
          this.status('Pairing link copied.');
        } catch { this.q('link').select(); }
      };
      this.q('copy-code').onclick = async () => {
        const code = this.q('link').value.split('pair=')[1];
        if (!code) return;
        try { await navigator.clipboard.writeText(code); this.status('Pairing code copied.'); }
        catch { this.q('link').select(); }
      };
      this.q('send').onsubmit = this.submit(() => this.send(this.q('target').value, this.q('command').value));
      this.q('speech').onclick = () => {
        const target = this.q('target').value;
        if (target) speech((command, signal) => this.send(target, command, signal).catch(error => { if (!signal?.aborted) this.status(error.message); }));
        else this.status('Choose an online device first.');
      };
      this.q('section').ontoggle = () => this.refresh();
      global.addEventListener('inkwork-arena-account', () => {
        this.q('owner').hidden = true;
        this.q('linkbox').hidden = true;
        this.q('link').value = '';
        this.refresh();
      });
      document.addEventListener('visibilitychange', () => { this.pollSoon(); this.refresh(); });
      global.addEventListener('online', () => this.pollSoon());
      global.addEventListener('pagehide', () => this.goOffline());
      this.paintDevice(this.device ? 'Paired as ' + this.device.label + '.' : '');
      this.acceptLink();
      this.pollSoon();
    }

    goOffline() {
      clearTimeout(this.deviceTimer);
      clearTimeout(this.ownerTimer);
      if (!this.device?.credential) return;
      try {
        fetch(base + '/offline', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + this.device.credential, 'Content-Type': 'application/json' },
          body: '{}',
          keepalive: true,
          credentials: 'omit'
        }).catch(() => {});
      } catch {}
    }

    q(name) { return this.root.querySelector('[data-fleet="' + name + '"]'); }
    status(text) { this.q('status').textContent = text; }

    submit(run) {
      return async event => {
        event.preventDefault();
        const button = event.submitter;
        if (button) button.disabled = true;
        try { await run(event.currentTarget); }
        catch (error) { this.status(error.message); }
        finally { if (button) button.disabled = false; }
      };
    }

    acceptLink() {
      const code = new URLSearchParams(location.hash.split('?')[1] || '').get('pair');
      if (!/^[a-f0-9]{48}$/u.test(code)) return;
      history.replaceState(null, '', location.pathname + location.search + '#freefall');
      this.q('section').open = true;
      if (this.device) { this.status('Disconnect this device before accepting a new invitation.'); return; }
      this.q('pair').elements.code.value = code;
      this.status('Select Pair this device to accept the invitation.');
    }

    paintDevice(message) {
      this.q('pair').hidden = !!this.device;
      this.q('disconnect').hidden = !this.device;
      this.status(message);
    }

    async refresh() {
      clearTimeout(this.ownerTimer);
      const session = this.ownerSession();
      if (!session) {
        this.q('owner').hidden = true;
        this.q('signin').hidden = false;
        return;
      }
      if (!this.q('section').open || document.hidden || !this.root.getClientRects().length || this.refreshing) return;
      this.refreshing = true;
      try {
        const result = await call('', session);
        if (session !== this.ownerSession()) return;
        this.paintOwner(result.devices);
        this.q('owner').hidden = false;
        this.q('signin').hidden = true;
      } catch (error) { this.status(error.message); }
      finally {
        this.refreshing = false;
        this.ownerTimer = setTimeout(() => this.refresh(), 6500);
      }
    }

    paintOwner(devices) {
      const target = this.q('target');
      const selected = target.value;
      target.replaceChildren(new Option('Choose a device', ''));
      const list = this.q('devices');
      list.replaceChildren();
      for (const phone of devices) {
        if (phone.online) target.add(new Option(phone.label, phone.id));
        const row = document.createElement('li');
        row.append(document.createTextNode(phone.label + ' · ' + (phone.online ? 'Online' : phone.lastSeen ? 'Offline' : 'Invitation pending') +
          (phone.pending ? ' · ' + phone.pending + ' pending' : phone.lastDelivery ? ' · Delivered' : '')));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'text-button';
        remove.textContent = 'Remove';
        remove.setAttribute('aria-label', 'Remove ' + phone.label);
        remove.onclick = async () => {
          if (!confirm('Remove ' + phone.label + ' from your fleet?')) return;
          try { await call('/revoke', this.ownerSession(), { deviceId: phone.id }); this.refresh(); }
          catch (error) { this.status(error.message); }
        };
        row.append(remove);
        list.append(row);
      }
      if (target.length > 2) target.add(new Option('All online phones', 'all'));
      if (Array.from(target.options).some(option => option.value === selected)) target.value = selected;
    }

    async send(target, raw, signal) {
      const text = String(raw || '').trim().replace(/^(?:(?:please|can you|hey freefall)[, ]+)+/iu, '');
      const open = text.toLowerCase().match(/^(?:open|show|switch to|go to|bring up)\s+(?:the\s+)?(.+?)[.!?]*$/u);
      const say = text.match(/^(?:say|speak|read out|read aloud)\s+(.+)$/iu);
      let action;
      if (open && Object.hasOwn(views, open[1])) action = { action: 'open', value: views[open[1]] };
      if (say) action = { action: 'speak', value: say[1] };
      if (target && !action && this.plan) {
        this.status('Interpreting your phone command.');
        action = await this.plan(text, signal);
      }
      if (signal?.aborted) return;
      if (!target || !action) {
        this.status('Choose a phone and say “open Chess” or “say” followed by your message.');
        return;
      }
      const result = await call('/command', this.ownerSession(), { target, ...action }, signal);
      this.status('Sent to ' + result.queuedCount + (result.queuedCount === 1 ? ' phone.' : ' phones.'));
      this.q('command').value = '';
      this.refresh();
    }

    forget(message) {
      this.generation++;
      this.device = null;
      this.acks = [];
      localStorage.removeItem(key);
      localStorage.removeItem(ackKey);
      this.paintDevice(message);
      this.pollSoon();
    }

    pollSoon(delay = 0) {
      clearTimeout(this.deviceTimer);
      if (this.device && !document.hidden && !this.polling) this.deviceTimer = setTimeout(() => this.poll(), delay);
    }

    async poll() {
      this.polling = true;
      const generation = this.generation;
      let delay = Date.now() - (this.lastTaskAt || 0) < 30000 ? 850 : 2800;
      try {
        const sent = this.acks.slice();
        const result = await call('/poll', this.device.credential, { acks: sent });
        if (generation !== this.generation) return;
        this.acks = [];
        for (const task of result.commands) {
          const prior = sent.find(ack => ack.id === task.id);
          this.acks.push(prior || { id: task.id, ok: this.apply(task) });
        }
        localStorage.setItem(ackKey, JSON.stringify(this.acks));
        if (this.acks.length) { this.lastTaskAt = Date.now(); delay = 250; }
      } catch (error) {
        if (generation !== this.generation) return;
        if (error.status === 401) this.forget('This device was removed. Pair it again to reconnect.');
        else delay = 7500;
      } finally {
        this.polling = false;
        this.pollSoon(delay);
      }
    }

    apply({ action, value }) {
      if (action === 'open' && Object.values(views).includes(value)) { location.hash = '#' + value; return true; }
      if (action !== 'speak' || typeof value !== 'string' || value.length > 280) return false;
      if (global.InkworkAndroidBridge?.speak) { global.InkworkAndroidBridge.speak(value); return true; }
      if (!global.speechSynthesis || !global.SpeechSynthesisUtterance) return false;
      global.speechSynthesis.speak(new global.SpeechSynthesisUtterance(value));
      return true;
    }
  }

  global.InkworkPhoneFleet = InkworkPhoneFleet;
})(window);
