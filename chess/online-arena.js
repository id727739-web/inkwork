(function (global) {
  const origin = 'https://inkwork.psacard.online';
  const roomPattern = /^(arena|r-[A-Za-z0-9_-]{20})$/u;
  const coordinates = square => [square.charCodeAt(0) - 97, 8 - Number(square[1])];

  class OnlineArena {
    constructor(root, { pieceSvg, session, signIn }) {
      this.root = root;
      this.pieceSvg = pieceSvg;
      this.session = session;
      this.signIn = signIn;
      this.room = 'arena';
      try {
        const savedRoom = localStorage.getItem('inkwork.arena.last-room');
        if (roomPattern.test(savedRoom || '')) this.room = savedRoom;
      } catch {}
      this.active = false;
      this.epoch = 0;
      this.pieces = new Map();
      this.state = null;
      this.timer = null;
      this.busy = false;
      this.mount();
    }

    q(name) { return this.root.querySelector('[data-arena="' + name + '"]'); }

    mount() {
      this.root.innerHTML = `
        <div class="cs-online-head">
          <div><h1>Live Arena</h1><p>Open the same room on any device to follow the same match.</p></div>
          <span class="cs-online-status" data-arena="status" role="status">Connecting…</span>
        </div>
        <div class="cs-online-layout">
          <section class="cs-card cs-online-game" aria-label="Live chessboard">
            <div class="cs-online-players"><span>White · Meridian</span><span>Black · Nightfall</span></div>
            <div class="cs-online-board" data-arena="board" aria-label="Current chess position" role="img"></div>
            <div class="cs-online-game-footer"><span data-arena="move">Starting position</span><span data-arena="progress"></span></div>
          </section>
          <aside class="cs-card cs-online-controls">
            <h2>Room controls</h2>
            <button type="button" class="cs-btn green" data-arena="start" disabled>Start game</button>
            <div class="cs-online-admin" data-arena="admin" hidden>
              <button type="button" class="cs-btn" data-arena="pause">Pause</button>
              <button type="button" class="cs-btn" data-arena="resume" hidden>Resume</button>
              <button type="button" class="cs-btn" data-arena="reset">Reset</button>
            </div>
            <button type="button" class="cs-btn" data-arena="signin">Inkwork account</button>
            <div class="cs-online-share">
              <h2>Watch on another device</h2>
              <div><button type="button" class="cs-btn" data-arena="copy">Copy room link</button>
              <button type="button" class="cs-btn" data-arena="qr-toggle">Show QR</button></div>
              <input data-arena="link" aria-label="Room link" readonly hidden>
              <img data-arena="qr" alt="Scan to open this chess room on your phone" width="172" height="172" hidden>
            </div>
            <div class="cs-online-room-buttons">
              <button type="button" class="cs-btn" data-arena="new">New room</button>
              <button type="button" class="cs-btn" data-arena="lobby" hidden>Public arena</button>
            </div>
            <p data-arena="message" class="cs-online-message"></p>
          </aside>
        </div>`;
      const board = this.q('board');
      const grid = document.createElement('div');
      grid.className = 'cs-online-squares';
      for (let index = 0; index < 64; index++) grid.append(document.createElement('div'));
      this.layer = document.createElement('div');
      this.layer.className = 'cs-online-pieces';
      this.scene = document.createElement('div');
      this.scene.className = 'cs-online-scene';
      this.scene.hidden = true;
      board.append(grid, this.layer, this.scene);
      this.draw(new global.__CC_Chess().fen());
      for (const action of ['start', 'pause', 'resume', 'reset']) {
        this.q(action).addEventListener('click', () => this.update(action));
      }
      this.q('signin').addEventListener('click', this.signIn);
      this.q('copy').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(this.link());
          this.message('Room link copied.');
        } catch {
          const field = this.q('link');
          field.value = this.link();
          field.hidden = false;
          field.select();
        }
      });
      this.q('qr-toggle').addEventListener('click', () => {
        const image = this.q('qr');
        if (image.hidden) {
          const code = global.qrcode(0, 'M');
          code.addData(this.link());
          code.make();
          image.src = code.createDataURL(4, 16);
        }
        image.hidden = !image.hidden;
        this.q('qr-toggle').textContent = image.hidden ? 'Show QR' : 'Hide QR';
      });
      this.q('new').addEventListener('click', () => {
        const bytes = global.crypto.getRandomValues(new Uint8Array(15));
        const id = 'r-' + btoa(String.fromCharCode(...bytes)).replace(/\+/gu, '-').replace(/\//gu, '_');
        this.enter(id);
      });
      this.q('lobby').addEventListener('click', () => this.enter('arena'));
      this.q('lobby').hidden = this.room === 'arena';
      document.addEventListener('visibilitychange', () => this.reschedule());
      global.addEventListener('inkwork-arena-account', () => this.reschedule());
    }

    link() { return origin + '/#chess?room=' + encodeURIComponent(this.room); }

    fromHash() {
      const room = new URLSearchParams(location.hash.split('?')[1] || '').get('room');
      if (!roomPattern.test(room || '')) return false;
      this.enter(room, false);
      return true;
    }

    enter(room, changeHash = true) {
      if (!roomPattern.test(room)) return;
      if (changeHash) history.replaceState(null, '', '#chess?room=' + encodeURIComponent(room));
      if (this.room === room && this.state) return;
      this.room = room;
      try { localStorage.setItem('inkwork.arena.last-room', room); } catch {}
      this.epoch++;
      this.state = null;
      this.busy = false;
      this.q('lobby').hidden = room === 'arena';
      this.q('qr').hidden = true;
      this.q('qr-toggle').textContent = 'Show QR';
      this.q('link').hidden = true;
      this.q('start').disabled = true;
      this.q('admin').hidden = true;
      this.q('status').textContent = 'Connecting…';
      this.draw(new global.__CC_Chess().fen());
      this.message('');
      this.reschedule();
    }

    setActive(active) {
      if (this.active === active) return;
      this.active = active;
      this.reschedule();
    }

    reschedule(delay = 0) {
      clearTimeout(this.timer);
      if (this.active && !document.hidden) this.timer = setTimeout(() => this.update(), delay);
    }

    message(text) { this.q('message').textContent = text; }

    async update(action) {
      if (this.busy && !action) return;
      const epoch = ++this.epoch;
      this.busy = true;
      let delay = 1000;
      try {
        const headers = {};
        const session = this.session();
        if (session) headers.Authorization = 'Bearer ' + session;
        if (action) headers['Content-Type'] = 'application/json';
        const res = await fetch(origin + '/api/arena?room=' + encodeURIComponent(this.room), {
          headers, method: action ? 'POST' : 'GET', body: action ? JSON.stringify({ action }) : undefined,
          credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000)
        });
        if (this.epoch !== epoch) return;
        if (res.status === 403) {
          this.message('Sign in as JamesHimself to use owner controls.');
          delay = 0;
          return;
        }
        if (res.status === 409) {
          this.message('The room has changed. Getting the current match…');
          delay = 0;
          return;
        }
        if (!res.ok) throw new Error('Room unavailable');
        const state = await res.json();
        if (this.epoch !== epoch) return;
        const boardChanged = !this.state || this.state.game !== state.game || this.state.ply !== state.ply;
        if (boardChanged) {
          const adjacent = this.state?.game === state.game && this.state.ply + 1 === state.ply;
          const move = state.moves.at(-1);
          if (adjacent && move) {
            this.slide(move);
            if (move.capture) this.cutscene('Capture', move.from + ' → ' + move.to);
          } else {
            this.draw(state.fen);
            if (state.game && state.ply === 0) this.cutscene('Match begins', 'Meridian vs Nightfall');
          }
          this.q('move').textContent = move ? move.from + ' → ' + move.to : 'Starting position';
          this.q('progress').textContent = state.total ? 'Ply ' + state.ply : '';
        }
        if (state.result && this.state?.status !== 'finished') this.cutscene('Match complete', state.result);
        const label = { ready: 'Ready to start', playing: 'Live', paused: 'Paused by JamesHimself', finished: state.result }[state.status];
        if (this.q('status').textContent !== label) this.q('status').textContent = label;
        this.q('status').dataset.state = state.status;
        this.q('start').disabled = !['ready', 'finished'].includes(state.status);
        this.q('admin').hidden = !state.owner;
        this.q('pause').hidden = state.status !== 'playing';
        this.q('resume').hidden = state.status !== 'paused';
        this.q('reset').disabled = state.status === 'ready';
        if (action) this.message('');
        this.state = state;
        delay = state.status === 'playing' ? 850 : 1800;
      } catch {
        if (this.epoch !== epoch) return;
        this.q('status').textContent = 'Reconnecting…';
        if (action) this.message('Could not send the command. The shared board will recover when connected.');
        delay = 3000;
      } finally {
        if (this.epoch === epoch) {
          this.busy = false;
          this.reschedule(delay);
        }
      }
    }

    cutscene(title, caption) {
      clearTimeout(this.sceneTimer);
      this.scene.hidden = false;
      const heading = document.createElement('strong');
      const detail = document.createElement('span');
      heading.textContent = title;
      detail.textContent = caption;
      this.scene.replaceChildren(heading, detail);
      this.scene.getAnimations().forEach(animation => animation.cancel());
      this.scene.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none', offset: .19 },
        { opacity: 1, offset: .78 }, { opacity: 0 }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 950 });
      this.sceneTimer = setTimeout(() => { this.scene.hidden = true; }, 960);
    }

    draw(fen) {
      const chess = new global.__CC_Chess(fen);
      this.layer.replaceChildren();
      this.pieces.clear();
      for (const piece of chess.board().flat().filter(Boolean)) this.add(piece);
    }

    add(piece) {
      const el = document.createElement('div');
      el.className = 'cs-online-piece';
      el.innerHTML = this.pieceSvg(piece.color, piece.type);
      this.place(el, piece.square);
      this.pieces.set(piece.square, el);
      this.layer.append(el);
    }

    place(el, square) {
      const [x, y] = coordinates(square);
      el.style.transform = 'translate(' + (x * 100) + '%, ' + (y * 100) + '%)';
    }

    slide(move) {
      const chess = new global.__CC_Chess(move.fen);
      const piece = this.pieces.get(move.from);
      if (!piece) { this.draw(move.fen); return; }
      const [x, y] = coordinates(move.from);
      const [nextX, nextY] = coordinates(move.to);
      const pieceType = chess.get(move.to);
      if (pieceType?.type === 'k' && Math.abs(nextX - x) === 2) {
        const rookFrom = (nextX > x ? 'h' : 'a') + move.from[1];
        const rookTo = (nextX > x ? 'f' : 'd') + move.from[1];
        this.movePiece(rookFrom, rookTo);
      }
      if (move.capture && !this.pieces.has(move.to) && x !== nextX && y !== nextY) {
        this.removePiece(move.to[0] + move.from[1]);
      }
      this.movePiece(move.from, move.to);
      if (pieceType) {
        const svg = this.pieceSvg(pieceType.color, pieceType.type);
        if (piece.innerHTML !== svg) setTimeout(() => { piece.innerHTML = svg; }, 260);
      }
    }

    removePiece(square) {
      const captured = this.pieces.get(square);
      if (!captured) return;
      this.pieces.delete(square);
      captured.classList.add('cs-online-captured');
      setTimeout(() => captured.remove(), 220);
    }

    movePiece(from, to) {
      const piece = this.pieces.get(from);
      if (!piece) return;
      this.removePiece(to);
      this.pieces.delete(from);
      this.pieces.set(to, piece);
      this.layer.append(piece);
      this.place(piece, to);
    }
  }

  global.InkworkOnlineArena = OnlineArena;
})(window);
