(function (global) {
  const endpoint = 'https://inkwork.psacard.online/api/players';
  const gamePattern = /^[a-f0-9-]{36}$/u;
  const files = 'abcdefgh';
  const names = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };
  const displayName = name => name === 'jameshimself' ? 'JamesHimself' : name;
  const messages = {
    sign_in: 'Sign in again to play online.', invalid_username: 'Enter another player’s username.',
    unknown_username: 'No Inkwork account has that username.', challenge_exists: 'There is already a challenge or match between you.',
    request_exists: 'You already sent a request or are friends.', request_changed: 'This request has changed.',
    position_changed: 'The position changed. Try your move again.', game_changed: 'The match has changed.',
    illegal_move: 'That move is not legal.', unknown_game: 'This match is unavailable to this account.'
  };
  function button(label, fn, primary = false) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cs-btn' + (primary ? ' green' : '');
    el.textContent = label;
    el.addEventListener('click', fn);
    return el;
  }
  function clockLabel(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  class OnlinePlayers {
    constructor(root, { pieceSvg, session, signIn, learn, badge, onMatch }) {
      Object.assign(this, { root, pieceSvg, session, signIn, learn, badge, onMatch });
      this.epoch = 0;
      this.lobby = null;
      this.match = null;
      this.id = null;
      this.visible = false;
      this.active = false;
      this.selected = null;
      this.legal = [];
      this.mount();
    }

    q(name) { return this.root.querySelector('[data-players="' + name + '"]'); }

    mount() {
      this.root.innerHTML = `
        <div class="cs-online-head"><div><h1>Online Players</h1>
          <p>Find friends by username and play a live match with no bot assistance.</p></div>
          <button type="button" class="cs-btn green" data-players="signin">Sign in</button></div>
        <p data-players="message" class="cs-online-message" role="status"></p>
        <button type="button" class="cs-btn" data-players="back" hidden>Back to players</button>
        <div data-players="lobby" class="cs-player-lobby" hidden>
          <section class="cs-card">
            <h2>Find a player</h2>
            <form data-players="find" class="cs-player-find">
              <label>Inkwork username <input data-players="username" maxlength="32" autocomplete="off" autocapitalize="none" required></label>
              <label>Time control <select data-players="mode"><option value="rapid">10 min + 5 sec</option><option value="blitz">5 min + 3 sec</option><option value="classical">15 min + 10 sec</option></select></label>
              <button type="submit" class="cs-btn green" value="challenge">Challenge</button>
              <button type="submit" class="cs-btn" value="friend-request">Add friend</button>
            </form>
          </section>
          <section class="cs-card"><h2>Friends</h2><div data-players="friends"></div></section>
          <section class="cs-card"><h2>Challenges and matches</h2><div data-players="matches"></div></section>
        </div>
        <div data-players="match" class="cs-online-layout" hidden>
          <section class="cs-card cs-online-game">
            <div class="cs-online-players"><span data-players="top"></span><strong data-players="top-clock"></strong></div>
            <div class="cs-player-board" data-players="board" aria-label="Human chessboard"></div>
            <div class="cs-online-players"><span data-players="bottom"></span><strong data-players="bottom-clock"></strong></div>
            <div data-players="promotion" class="cs-player-actions" hidden></div>
          </section>
          <aside class="cs-card cs-online-controls">
            <h2 data-players="state">Match</h2>
            <div data-players="history" class="cs-player-moves" aria-label="Moves played"></div>
            <div data-players="actions" class="cs-player-actions"></div>
            <p data-players="learn" class="cs-online-message"></p>
          </aside>
        </div>`;
      this.q('signin').addEventListener('click', this.signIn);
      this.q('back').addEventListener('click', () => this.open(null));
      this.q('find').addEventListener('submit', event => {
        event.preventDefault();
        this.command({ action: event.submitter?.value || 'challenge',
          username: this.q('username').value, mode: this.q('mode').value });
      });
      global.addEventListener('inkwork-arena-account', () => {
        this.lobby = this.match = null;
        this.onMatch(false);
        this.epoch++;
        this.render();
        this.schedule();
      });
      document.addEventListener('visibilitychange', () => this.schedule());
      setInterval(() => { if (this.active && this.match?.state === 'playing') this.paintClocks(); }, 250);
    }

    setVisible(visible, active) {
      if (this.visible === visible && this.active === active) return;
      this.visible = visible;
      this.active = active;
      this.onMatch(visible && active && this.match?.state === 'playing');
      this.render();
      this.schedule();
    }

    fromHash() {
      const id = new URLSearchParams(location.hash.split('?')[1] || '').get('match');
      if (!gamePattern.test(id || '')) return false;
      if (this.id !== id) this.open(id, false);
      return true;
    }

    open(id, changeHash = true) {
      this.id = id;
      this.match = null;
      this.onMatch(false);
      this.selected = null;
      this.legal = [];
      this.epoch++;
      this.q('message').textContent = id ? 'Opening match…' : '';
      this.q('promotion').hidden = true;
      if (changeHash) history.replaceState(null, '', id ? '#chess?match=' + id : '#chess');
      this.render();
      this.schedule();
    }

    schedule(delay = 0) {
      clearTimeout(this.timer);
      if (this.visible && !document.hidden && this.session()) this.timer = setTimeout(() => this.poll(), delay);
    }

    async request(id, body) {
      const headers = { Authorization: 'Bearer ' + this.session() };
      if (body) headers['Content-Type'] = 'application/json';
      const response = await fetch(endpoint + (id ? '?game=' + id : ''), {
        method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(9000)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(messages[data.error] || 'The online service could not complete this request.');
      return data;
    }

    async poll() {
      const epoch = this.epoch;
      try {
        const detail = this.active && this.id;
        const includeLobby = !detail || Date.now() - (this.lobbyAt || 0) >= 8000;
        const [game, lobby] = await Promise.all([
          detail ? this.request(detail) : null,
          includeLobby ? this.request(null) : null
        ]);
        if (epoch !== this.epoch) return;
        if (lobby) { this.lobby = lobby; this.lobbyAt = Date.now(); }
        if (game) this.setMatch(game.match, game.username);
        this.render();
      } catch (error) {
        if (epoch === this.epoch) this.q('message').textContent = error.message;
      } finally {
        if (epoch === this.epoch) this.schedule(this.active && this.id ? 950 : this.active ? 3500 : 12500);
      }
    }

    async command(body, id = null) {
      if (this.sending || !this.session()) return;
      this.sending = true;
      const epoch = ++this.epoch;
      clearTimeout(this.timer);
      try {
        const result = await this.request(id, body);
        if (epoch !== this.epoch) return;
        if (body.action === 'rematch') {
          this.open(null);
          this.q('message').textContent = 'Rematch requested. Waiting for your opponent to accept.';
          return;
        }
        this.q('message').textContent = {
          challenge: 'Challenge sent.', 'friend-request': 'Friend request sent.',
          'friend-accept': 'Friend added.', 'friend-remove': 'Contact removed.'
        }[body.action] || '';
        if (id && result.match && !['declined', 'cancelled'].includes(result.match.state)) {
          if (this.id !== id) this.open(id);
          this.setMatch(result.match, this.lobby?.username || this.me);
        }
        this.lobbyAt = 0;
        this.render();
      } catch (error) {
        if (epoch === this.epoch) {
          this.q('message').textContent = error.message;
          this.selected = null;
          this.legal = [];
          this.paintBoard();
        }
      } finally {
        this.sending = false;
        this.schedule();
      }
    }

    setMatch(match, me) {
      if (this.match?.id === match.id && this.match.revision > match.revision) return;
      if (this.match?.fen !== match.fen) {
        this.selected = null;
        this.legal = [];
        this.q('promotion').hidden = true;
      }
      this.me = me;
      this.match = match;
      this.seen = performance.now();
      this.onMatch(this.active && match.state === 'playing');
      if (match.state === 'finished' && this.reviewId !== match.id) {
        this.reviewId = match.id;
        this.q('learn').textContent = 'Reviewing the completed game…';
        this.learn(match, me).then(text => {
          if (this.id === match.id) this.q('learn').textContent = text;
        }).catch(() => { if (this.id === match.id) this.q('learn').textContent = 'The match is saved. Post-game learning is unavailable.'; });
      } else if (match.state !== 'finished') {
        this.q('learn').textContent = '';
      }
    }

    render() {
      const authenticated = !!this.session();
      const pending = this.lobby?.matches.filter(match => match.state === 'pending' && match.recipient === this.lobby.username).length || 0;
      this.badge(authenticated ? pending : 0);
      this.q('signin').hidden = authenticated;
      this.q('back').hidden = !this.id;
      this.q('lobby').hidden = !authenticated || !!this.id;
      this.q('match').hidden = !authenticated || !this.id || !this.match;
      if (!authenticated) { this.q('message').textContent = 'Sign in with an Inkwork account to challenge a player.'; return; }
      if (this.lobby && this.lastLobby !== JSON.stringify(this.lobby)) {
        this.lastLobby = JSON.stringify(this.lobby);
        this.renderLobby();
      }
      if (this.match) this.renderMatch();
    }

    row(container, label, buttons) {
      const row = document.createElement('div');
      row.className = 'cs-player-row';
      const title = document.createElement('span');
      title.textContent = label;
      const actions = document.createElement('div');
      actions.className = 'cs-player-actions';
      actions.append(...buttons);
      row.append(title, actions);
      container.append(row);
    }

    renderLobby() {
      const friends = this.q('friends'), matches = this.q('matches');
      const me = this.lobby.username;
      friends.replaceChildren();
      matches.replaceChildren();
      if (!this.lobby.friends.length) friends.textContent = 'Add a friend by username.';
      if (!this.lobby.matches.length) matches.textContent = 'Challenge someone to start a match.';
      for (const friend of this.lobby.friends) {
        const actions = [];
        const action = value => this.command({ action: value, username: friend.name, mode: this.q('mode').value });
        if (friend.status === 'friend') actions.push(button('Challenge', () => action('challenge'), true));
        if (friend.status === 'received') actions.push(button('Accept friend', () => action('friend-accept'), true));
        actions.push(button(friend.status === 'friend' ? 'Remove' : friend.status === 'sent' ? 'Cancel request' : 'Decline', () => action('friend-remove')));
        const status = friend.status === 'friend' ? (friend.online ? 'Online' : 'Offline') : friend.status === 'sent' ? 'Request sent' : 'Friend request';
        this.row(friends, displayName(friend.name) + ' · ' + status, actions);
      }
      for (const match of this.lobby.matches) {
        const incoming = match.recipient === me;
        const opponent = displayName(incoming ? match.sender : match.recipient);
        const actions = [];
        const action = value => this.command({ action: value }, match.id);
        if (match.state === 'pending') {
          if (incoming) actions.push(button('Accept challenge', () => action('accept'), true));
          actions.push(button(incoming ? 'Decline' : 'Cancel', () => action(incoming ? 'decline' : 'cancel')));
        } else actions.push(button(match.state === 'playing' ? 'Open game' : 'Review game', () => this.open(match.id), true));
        const state = match.state === 'pending' ? (incoming ? 'Incoming challenge' : 'Waiting for reply') : match.state === 'playing' ? 'In play' : 'Finished';
        this.row(matches, opponent + ' · ' + state, actions);
      }
    }

    ownColor() { return this.match.white === this.me ? 'w' : 'b'; }

    paintClocks() {
      if (!this.match) return;
      const own = this.ownColor();
      const remaining = side => this.match.clocks[side] - (this.match.state === 'playing' && this.match.turn === side ? performance.now() - this.seen : 0);
      this.q('bottom-clock').textContent = clockLabel(remaining(own));
      this.q('top-clock').textContent = clockLabel(remaining(own === 'w' ? 'b' : 'w'));
    }

    renderMatch() {
      const match = this.match, own = this.ownColor();
      const white = displayName(match.white), black = displayName(match.black);
      this.q('top').textContent = own === 'w' ? black + ' · Black' : white + ' · White';
      this.q('bottom').textContent = own === 'w' ? white + ' · White' : black + ' · Black';
      this.paintClocks();
      const key = match.id + ':' + match.revision;
      if (this.rendered === key) return;
      this.rendered = key;
      this.paintBoard();
      const actions = this.q('actions'), state = this.q('state');
      actions.replaceChildren();
      const send = action => this.command({ action, revision: match.revision }, match.id);
      if (match.state === 'playing') {
        state.textContent = (match.turn === own ? 'Your turn' : 'Opponent’s turn') + (match.drawOffer ? ' · Draw offered' : '');
        if (!match.drawOffer) actions.append(button('Offer draw', () => send('offer-draw')));
        if (match.drawOffer && match.drawOffer !== this.me) actions.append(button('Accept draw', () => send('accept-draw'), true));
        if (match.drawOffer) actions.append(button(match.drawOffer === this.me ? 'Withdraw offer' : 'Decline draw', () => send('decline-draw')));
        actions.append(button('Resign', () => { if (confirm('Resign this match?')) send('resign'); }));
      } else if (match.state === 'finished') {
        state.textContent = (match.result === 'draw' ? 'Draw' : match.result === own ? 'You won' : 'Opponent won') + ' · ' + match.reason;
        const label = match.result !== 'draw' && match.result !== own ? 'Request revenge' : 'Request rematch';
        actions.append(button(label, () => this.command({ action: 'rematch' }, match.id), true));
      } else state.textContent = 'Challenge pending';
      this.q('history').textContent = match.history.map((move, index) => (index % 2 ? '' : (Math.floor(index / 2) + 1) + '. ') + move.san).join(' ');
      this.q('message').textContent = '';
    }

    paintBoard() {
      if (!this.match) return;
      const view = this.q('board'), own = this.ownColor(), board = new global.__CC_Chess(this.match.fen).board();
      const last = this.match.history.at(-1), mark = this.match.id + ':' + this.match.history.length;
      const slide = this.painted?.id === this.match.id && this.painted.ply + 1 === this.match.history.length &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const previous = view.clientWidth / 8;
      const squares = [];
      for (let index = 0; index < 64; index++) {
        const mapped = own === 'w' ? index : 63 - index, r = mapped >> 3, c = mapped & 7;
        const square = files[c] + (8 - r), item = board[r][c];
        const cell = button('', () => this.clickSquare(square), false);
        cell.className = 'cs-player-square ' + ((c + r) % 2 ? 'dark' : 'light');
        cell.setAttribute('aria-label', square + (item ? ' ' + (item.color === 'w' ? 'White ' : 'Black ') + names[item.type] : ''));
        if (last && [last.from, last.to].includes(square)) cell.classList.add('last');
        if (this.selected === square) cell.classList.add('selected');
        if (this.legal.some(move => move.to === square)) cell.classList.add('legal');
        if (item) cell.innerHTML = this.pieceSvg(item.color, item.type);
        if (slide && last?.to === square && item && this.painted.mark !== mark) {
          const direction = own === 'w' ? 1 : -1;
          const x = (files.indexOf(last.from[0]) - c) * previous * direction;
          const y = (8 - Number(last.from[1]) - r) * previous * direction;
          cell.firstElementChild.animate([{ transform: 'translate(' + x + 'px,' + y + 'px)' }, { transform: 'translate(0,0)' }],
            { duration: 260, easing: 'cubic-bezier(.22,.72,.24,1)' });
        }
        squares.push(cell);
      }
      view.replaceChildren(...squares);
      this.painted = { id: this.match.id, ply: this.match.history.length, mark };
    }

    clickSquare(square) {
      const match = this.match, own = this.ownColor();
      if (this.sending || match.state !== 'playing' || match.turn !== own) return;
      const matching = this.legal.filter(move => move.to === square);
      const send = move => {
        this.q('promotion').hidden = true;
        this.command({ action: 'move', revision: match.revision, from: move.from, to: move.to, promotion: move.promotion }, match.id);
      };
      if (matching.length > 1) {
        const choices = this.q('promotion');
        choices.replaceChildren(...matching.map(move => button('Promote to ' + names[move.promotion], () => send(move))));
        choices.hidden = false;
      } else if (matching.length) send(matching[0]);
      else {
        const chess = new global.__CC_Chess(match.fen);
        this.selected = chess.get(square)?.color === own && this.selected !== square ? square : null;
        this.legal = this.selected ? chess.moves({ square, verbose: true }) : [];
        this.q('promotion').hidden = true;
        this.paintBoard();
      }
    }
  }

  global.InkworkOnlinePlayers = OnlinePlayers;
})(window);
