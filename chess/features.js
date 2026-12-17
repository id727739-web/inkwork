(function (global) {
  'use strict';

  const PROFILE_KEY = 'inkwork.chess.profile.v1';

  // Crisp Web Audio wooden chess move / capture / check / end sounds
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    _ensure() {
      if (!this.enabled) return null;
      if (!this.ctx && typeof AudioContext !== 'undefined') {
        this.ctx = new AudioContext();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    play(type) {
      const ctx = this._ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'move') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(85, now + 0.06);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.start(now);
        osc.stop(now + 0.07);
      } else if (type === 'capture') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.08);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'check') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (type === 'gameover') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554, now + 0.09);
        osc.frequency.setValueAtTime(659, now + 0.18);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
      }
    }
  }

  // Curated tactical puzzles across rating tiers
  const PUZZLES = [
    {
      id: 'pz-1',
      title: 'Back Rank Knockout',
      rating: 850,
      theme: 'Back Rank Mate',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solution: ['Rd8#']
    },
    {
      id: 'pz-2',
      title: 'Scholar’s Punishment',
      rating: 950,
      theme: 'Queen Mate',
      fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      solution: ['Qxf7#']
    },
    {
      id: 'pz-3',
      title: 'Royal Knight Fork',
      rating: 1150,
      theme: 'Fork',
      fen: 'r3k2r/ppp2ppp/2n5/3q4/3P4/2N2N2/PPP2PPP/R2Q1RK1 w kq - 0 1',
      solution: ['Nxd5']
    },
    {
      id: 'pz-4',
      title: 'Arabian Mate',
      rating: 1350,
      theme: 'Mate in 1',
      fen: '7k/8/5N2/6R1/8/8/8/6K1 w - - 0 1',
      solution: ['Rg8#']
    },
    {
      id: 'pz-5',
      title: 'Pinned Smothered Mate',
      rating: 1500,
      theme: 'Mate in 1',
      fen: '6rk/6pp/8/6N1/8/8/1B3PPP/6K1 w - - 0 1',
      solution: ['Nf7#']
    },
    {
      id: 'pz-6',
      title: 'Boden’s Mate',
      rating: 1650,
      theme: 'Mate in 1',
      fen: '2kr4/p2p4/1p6/8/5B2/8/4B3/6K1 w - - 0 1',
      solution: ['Ba6#']
    },
    {
      id: 'pz-7',
      title: 'Pin & Win the Queen',
      rating: 1250,
      theme: 'Skewer / Pin',
      fen: '4r1k1/5ppp/8/4q3/8/8/4RPPP/6K1 w - - 0 1',
      solution: ['Rxe5']
    },
    {
      id: 'pz-8',
      title: 'Greek Gift Check',
      rating: 1750,
      theme: 'King Hunt',
      fen: 'r1bq1rk1/pppn1ppp/4pn2/3p4/1b1P4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 8',
      solution: ['Bxh7+']
    },
    {
      id: 'pz-9',
      title: 'Back Rank Queen Sac (Mate in 2)',
      rating: 1250,
      theme: 'Mate in 2',
      fen: '2r3k1/3b1ppp/8/8/8/2Q5/4RPPP/6K1 w - - 0 1',
      solution: ['Qxc8+', 'Bxc8', 'Re8#']
    },
    {
      id: 'pz-10',
      title: 'Double Rook Overload (Mate in 2)',
      rating: 1350,
      theme: 'Mate in 2',
      fen: '3rr1k1/5p1p/5Pp1/8/8/8/4R3/4R1K1 w - - 0 1',
      solution: ['Rxe8+', 'Rxe8', 'Rxe8#']
    },
    {
      id: 'pz-11',
      title: 'Légal’s Knight Fork (Mate in 2)',
      rating: 1550,
      theme: 'Mate in 2',
      fen: 'r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 9',
      solution: ['Nf6+', 'gxf6', 'Bxf7#']
    }
  ];

  class ProfileManager {
    constructor() {
      this.accounts = [];
      this.activeId = null;
      this.load();
    }

    load() {
      try {
        const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
        if (raw && Array.isArray(raw.accounts) && raw.accounts.length) {
          this.accounts = raw.accounts;
          this.activeId = raw.activeId || this.accounts[0].id;
          return;
        }
      } catch {}
      const guest = this._makeProfile('PlayerOne', '#81b64c');
      this.accounts = [guest];
      this.activeId = guest.id;
      this.save();
    }

    save() {
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({
          activeId: this.activeId,
          accounts: this.accounts
        }));
      } catch {}
    }

    _makeProfile(username, color) {
      return {
        id: 'acc_' + Math.random().toString(36).slice(2, 10),
        username: username.trim().slice(0, 24) || 'Player',
        color: color || '#81b64c',
        createdAt: new Date().toISOString(),
        ratings: { bullet: 1000, blitz: 1200, rapid: 1250, puzzle: 1100 },
        games: [] // recent { date, white, black, result, pgn, opening, timeControl, accuracy }
      };
    }

    current() {
      return this.accounts.find(a => a.id === this.activeId) || this.accounts[0];
    }

    createAccount(username, color) {
      const clean = (username || '').trim().slice(0, 24);
      if (!clean) throw new Error('Enter a username.');
      const existing = this.accounts.find(a => a.username.toLowerCase() === clean.toLowerCase());
      if (existing) {
        this.activeId = existing.id;
        this.save();
        return existing;
      }
      const acc = this._makeProfile(clean, color);
      this.accounts.push(acc);
      this.activeId = acc.id;
      this.save();
      return acc;
    }

    switchAccount(id) {
      if (this.accounts.some(a => a.id === id)) {
        this.activeId = id;
        this.save();
      }
    }

    recordGame({ timeControl, opponentElo, score, pgn, opening, whiteName, blackName, result, accuracy }) {
      const acc = this.current();
      const bucket = timeControl === 'bullet' ? 'bullet' : timeControl === 'blitz' ? 'blitz' : 'rapid';
      const cur = acc.ratings[bucket] || 1200;
      const expected = 1 / (1 + Math.pow(10, ((opponentElo || 1200) - cur) / 400));
      acc.ratings[bucket] = Math.max(100, Math.round(cur + 24 * (score - expected)));
      acc.games.unshift({
        date: new Date().toLocaleDateString(),
        white: whiteName,
        black: blackName,
        result,
        opening,
        timeControl,
        accuracy: accuracy ?? null,
        pgn
      });
      if (acc.games.length > 40) acc.games.length = 40;
      this.save();
    }

    recordPuzzle(solved) {
      const acc = this.current();
      acc.ratings.puzzle = Math.max(100, (acc.ratings.puzzle || 1100) + (solved ? 16 : -10));
      this.save();
    }
  }

  // Review a full PGN/history using the Brain evaluation to score each move
  function analyzeGameHistory(pgnText, brain) {
    const chess = new global.__CC_Chess();
    try {
      chess.loadPgn(pgnText);
    } catch {
      return null;
    }
    const moves = chess.history({ verbose: true });
    const replay = new global.__CC_Chess();
    const report = [];
    let wLoss = 0, wCount = 0, bLoss = 0, bCount = 0;

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const turn = replay.turn();
      const best = brain.chooseBotMove(replay, global.ChessBots.BOT_MAP.magnus, 'arena', 20);
      replay.move(best);
      const bestEval = -brain.evaluateFast(replay, true);
      replay.undo();

      replay.move(m);
      const playedEval = -brain.evaluateFast(replay, true);
      const cpLoss = Math.max(0, Math.round(bestEval - playedEval));

      let quality = 'Best';
      if (cpLoss > 180) quality = 'Blunder';
      else if (cpLoss > 85) quality = 'Inaccuracy';
      else if (cpLoss > 25) quality = 'Good';

      if (turn === 'w') { wLoss += Math.min(300, cpLoss); wCount++; }
      else { bLoss += Math.min(300, cpLoss); bCount++; }

      report.push({
        ply: i + 1,
        turn,
        san: m.san,
        bestSan: best ? best.san : m.san,
        evalCp: turn === 'w' ? playedEval : -playedEval,
        cpLoss,
        quality,
        fen: replay.fen()
      });
    }

    const toAcc = (loss, n) => n ? Math.max(15, Math.min(99.5, Number((100 - (loss / n) * 0.42).toFixed(1)))) : 95;
    return {
      whiteAcc: toAcc(wLoss, wCount),
      blackAcc: toAcc(bLoss, bCount),
      moves: report
    };
  }

  global.ChessFeatures = {
    SoundFX,
    PUZZLES,
    ProfileManager,
    analyzeGameHistory
  };
})(typeof window !== 'undefined' ? window : self);
