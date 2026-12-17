/*
 * Aurelia Self Engine — a from-scratch, self-contained chess engine.
 *
 * No third-party engine binaries and no remote evaluation services.
 * Own board representation, legal move generator, iterative-deepening
 * alpha-beta search, quiescence search, tapered hand-authored evaluation,
 * opening repertoire and human-style calibration driven by a trained profile.
 *
 * Works in browsers, Web Workers, extension offscreen documents and Node.js.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.AureliaEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = "1.0.0";
  const ENGINE_NAME = "Aurelia Self Engine";
  const WHITE = 1;
  const BLACK = -1;
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const INF = 100000000;
  const MATE = 100000;
  const MATE_THRESHOLD = 99000;

  // Move flags
  const FLAG_CAPTURE = 1;
  const FLAG_EP = 2;
  const FLAG_CASTLE = 4;
  const FLAG_DOUBLE = 8;

  // Promotion codes in packed moves: 1=N, 2=B, 3=R, 4=Q
  const PROMO_N = 1, PROMO_B = 2, PROMO_R = 3, PROMO_Q = 4;
  const PROMO_CHARS = { 1: "n", 2: "b", 3: "r", 4: "q" };
  const PROMO_FROM_CHAR = { n: 1, b: 2, r: 3, q: 4 };

  const PIECE_CHARS = {
    1: "P", 2: "N", 3: "B", 4: "R", 5: "Q", 6: "K",
    "-1": "p", "-2": "n", "-3": "b", "-4": "r", "-5": "q", "-6": "k"
  };
  const CHAR_TO_PIECE = {
    P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6,
    p: -1, n: -2, b: -3, r: -4, q: -5, k: -6
  };

  const FILE_CHARS = "abcdefgh";

  function sqName(sq) {
    return FILE_CHARS[sq & 7] + String((sq >> 3) + 1);
  }

  function nameToSq(name) {
    if (!name || name.length < 2) return -1;
    const f = FILE_CHARS.indexOf(name[0]);
    const r = parseInt(name[1], 10) - 1;
    if (f < 0 || r < 0 || r > 7) return -1;
    return r * 8 + f;
  }

  function packMove(from, to, promo, flags) {
    return (from & 63) | ((to & 63) << 6) | ((promo || 0) << 12) | ((flags || 0) << 16);
  }
  function moveFrom(mv) { return mv & 63; }
  function moveTo(mv) { return (mv >> 6) & 63; }
  function movePromo(mv) { return (mv >> 12) & 15; }
  function moveFlags(mv) { return (mv >> 16) & 31; }

  function moveToUci(mv) {
    if (!mv) return "";
    const promo = movePromo(mv);
    return sqName(moveFrom(mv)) + sqName(moveTo(mv)) + (promo ? PROMO_CHARS[promo] : "");
  }

  // ---------------------------------------------------------------------------
  // Evaluation tables (hand-authored for Aurelia, square index 0=a1 .. 63=h8)
  // ---------------------------------------------------------------------------
  // Tables below are written rank 8 -> rank 1 (visual order) and converted.
  function fromVisual(rows) {
    const out = new Int16Array(64);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        out[(7 - r) * 8 + f] = rows[r][f];
      }
    }
    return out;
  }

  const PST = {
    // pawns: advancement + central push
    1: fromVisual([
      [0, 0, 0, 0, 0, 0, 0, 0],
      [70, 72, 68, 62, 62, 68, 72, 70],
      [34, 40, 44, 48, 48, 44, 40, 34],
      [16, 20, 26, 30, 30, 26, 20, 16],
      [5, 8, 13, 18, 18, 13, 8, 5],
      [0, 0, 4, 10, 10, 4, 0, 0],
      [0, 0, 0, -8, -8, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ]),
    // knights: centralization
    2: fromVisual([
      [-42, -26, -18, -12, -12, -18, -26, -42],
      [-26, -12, 0, 6, 6, 0, -12, -26],
      [-18, 2, 14, 20, 20, 14, 2, -18],
      [-12, 8, 22, 28, 28, 22, 8, -12],
      [-12, 8, 22, 28, 28, 22, 8, -12],
      [-18, 2, 14, 20, 20, 14, 2, -18],
      [-26, -12, 0, 6, 6, 0, -12, -26],
      [-42, -26, -18, -12, -12, -18, -26, -42]
    ]),
    // bishops: long diagonals + center
    3: fromVisual([
      [-12, -6, -10, -6, -6, -10, -6, -12],
      [-6, 8, 4, 2, 2, 4, 8, -6],
      [-4, 8, 12, 10, 10, 12, 8, -4],
      [0, 6, 14, 18, 18, 14, 6, 0],
      [0, 6, 14, 18, 18, 14, 6, 0],
      [-4, 8, 12, 10, 10, 12, 8, -4],
      [-6, 8, 4, 2, 2, 4, 8, -6],
      [-12, -6, -10, -6, -6, -10, -6, -12]
    ]),
    // rooks: 7th rank and open files (file bonus added in eval)
    4: fromVisual([
      [4, 8, 10, 14, 14, 10, 8, 4],
      [18, 22, 24, 26, 26, 24, 22, 18],
      [-4, 0, 2, 4, 4, 2, 0, -4],
      [-8, -4, -2, 0, 0, -2, -4, -8],
      [-10, -6, -4, -2, -2, -4, -6, -10],
      [-10, -6, -2, 0, 0, -2, -6, -10],
      [-14, -8, -4, -2, -2, -4, -8, -14],
      [-8, -4, 0, 4, 4, 0, -4, -8]
    ]),
    // queen: moderate centralization, avoid early sorties
    5: fromVisual([
      [-16, -8, -4, 0, 0, -4, -8, -16],
      [-8, 0, 6, 8, 8, 6, 0, -8],
      [-4, 6, 12, 14, 14, 12, 6, -4],
      [0, 8, 14, 18, 18, 14, 8, 0],
      [0, 8, 14, 18, 18, 14, 8, 0],
      [-4, 6, 12, 14, 14, 12, 6, -4],
      [-8, 0, 6, 8, 8, 6, 0, -8],
      [-16, -8, -4, 0, 0, -4, -8, -16]
    ]),
    // king middlegame: stay back and castled
    6: fromVisual([
      [-50, -40, -34, -50, -50, -34, -40, -50],
      [-34, -26, -22, -34, -34, -22, -26, -34],
      [-26, -20, -16, -26, -26, -16, -20, -26],
      [-28, -22, -18, -28, -28, -18, -22, -28],
      [-32, -26, -20, -30, -30, -20, -26, -32],
      [-20, -18, -12, -22, -22, -12, -18, -20],
      [-6, -4, -4, -12, -12, -4, -4, -6],
      [18, 26, 10, -12, 0, 12, 30, 20]
    ])
  };
  // King endgame table (activity)
  const KING_EG = fromVisual([
    [-30, -20, -12, -8, -8, -12, -20, -30],
    [-18, -6, 2, 8, 8, 2, -6, -18],
    [-10, 4, 16, 22, 22, 16, 4, -10],
    [-6, 10, 24, 30, 30, 24, 10, -6],
    [-6, 10, 24, 30, 30, 24, 10, -6],
    [-10, 4, 16, 22, 22, 16, 4, -10],
    [-18, -6, 2, 8, 8, 2, -6, -18],
    [-30, -20, -12, -8, -8, -12, -20, -30]
  ]);

  const MATERIAL = [0, 100, 320, 330, 500, 900, 0];
  const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0];

  const KNIGHT_DELTAS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING_DELTAS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const QUEEN_DIRS = BISHOP_DIRS.concat(ROOK_DIRS);

  // ---------------------------------------------------------------------------
  // Position
  // ---------------------------------------------------------------------------
  class Position {
    constructor(fen) {
      this.board = new Int8Array(64);
      this.turn = WHITE;
      this.castling = 0; // 1=WK, 2=WQ, 4=BK, 8=BQ
      this.ep = -1;
      this.halfmove = 0;
      this.fullmove = 1;
      this.setFen(fen || START_FEN);
    }

    setFen(fen) {
      const parts = String(fen).trim().split(/\s+/);
      const placement = parts[0] || "8/8/8/8/8/8/8/8";
      this.board.fill(0);
      let rank = 7, file = 0;
      for (const ch of placement) {
        if (ch === "/") { rank--; file = 0; continue; }
        if (ch >= "1" && ch <= "8") { file += parseInt(ch, 10); continue; }
        const p = CHAR_TO_PIECE[ch];
        if (p && rank >= 0 && file < 8) this.board[rank * 8 + file] = p;
        file++;
      }
      this.turn = parts[1] === "b" ? BLACK : WHITE;
      this.castling = 0;
      const cast = parts[2] || "-";
      if (cast.includes("K")) this.castling |= 1;
      if (cast.includes("Q")) this.castling |= 2;
      if (cast.includes("k")) this.castling |= 4;
      if (cast.includes("q")) this.castling |= 8;
      this.ep = parts[3] && parts[3] !== "-" ? nameToSq(parts[3]) : -1;
      this.halfmove = parseInt(parts[4] || "0", 10) || 0;
      this.fullmove = parseInt(parts[5] || "1", 10) || 1;
      return this;
    }

    clone() {
      const p = Object.create(Position.prototype);
      p.board = new Int8Array(this.board);
      p.turn = this.turn;
      p.castling = this.castling;
      p.ep = this.ep;
      p.halfmove = this.halfmove;
      p.fullmove = this.fullmove;
      return p;
    }

    placement() {
      let out = "";
      for (let rank = 7; rank >= 0; rank--) {
        let empty = 0;
        for (let file = 0; file < 8; file++) {
          const p = this.board[rank * 8 + file];
          if (!p) { empty++; continue; }
          if (empty) { out += String(empty); empty = 0; }
          out += PIECE_CHARS[p];
        }
        if (empty) out += String(empty);
        if (rank > 0) out += "/";
      }
      return out;
    }

    fen() {
      let cast = "";
      if (this.castling & 1) cast += "K";
      if (this.castling & 2) cast += "Q";
      if (this.castling & 4) cast += "k";
      if (this.castling & 8) cast += "q";
      return (
        this.placement() + " " + (this.turn === WHITE ? "w" : "b") + " " +
        (cast || "-") + " " + (this.ep >= 0 ? sqName(this.ep) : "-") + " " +
        this.halfmove + " " + this.fullmove
      );
    }

    boardFen() { return this.placement(); }

    kingSquare(side) {
      const k = side * 6;
      for (let sq = 0; sq < 64; sq++) if (this.board[sq] === k) return sq;
      return -1;
    }

    isAttacked(sq, bySide) {
      if (sq < 0) return false;
      const f = sq & 7, r = sq >> 3, b = this.board;
      // Pawns
      const pr = r - bySide;
      if (pr >= 0 && pr < 8) {
        const pawn = bySide; // 1 = white pawn, -1 = black pawn
        if (f > 0 && b[pr * 8 + f - 1] === pawn) return true;
        if (f < 7 && b[pr * 8 + f + 1] === pawn) return true;
      }
      // Knights
      const knight = bySide * 2;
      for (let i = 0; i < 8; i++) {
        const nf = f + KNIGHT_DELTAS[i][0], nr = r + KNIGHT_DELTAS[i][1];
        if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === knight) return true;
      }
      // King
      const king = bySide * 6;
      for (let i = 0; i < 8; i++) {
        const nf = f + KING_DELTAS[i][0], nr = r + KING_DELTAS[i][1];
        if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === king) return true;
      }
      // Bishops / Queens
      const bishop = bySide * 3, queen = bySide * 5, rook = bySide * 4;
      for (let i = 0; i < 4; i++) {
        let nf = f + BISHOP_DIRS[i][0], nr = r + BISHOP_DIRS[i][1];
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const p = b[nr * 8 + nf];
          if (p) { if (p === bishop || p === queen) return true; break; }
          nf += BISHOP_DIRS[i][0]; nr += BISHOP_DIRS[i][1];
        }
      }
      // Rooks / Queens
      for (let i = 0; i < 4; i++) {
        let nf = f + ROOK_DIRS[i][0], nr = r + ROOK_DIRS[i][1];
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const p = b[nr * 8 + nf];
          if (p) { if (p === rook || p === queen) return true; break; }
          nf += ROOK_DIRS[i][0]; nr += ROOK_DIRS[i][1];
        }
      }
      return false;
    }

    inCheck(side) {
      const k = this.kingSquare(side);
      return k >= 0 && this.isAttacked(k, -side);
    }

    generatePseudoMoves(capturesOnly) {
      const moves = [];
      const b = this.board;
      const us = this.turn;
      const usWhite = us === WHITE;
      const pawnDir = usWhite ? 8 : -8;
      const startRank = usWhite ? 1 : 6;
      const promoRank = usWhite ? 7 : 0;

      for (let sq = 0; sq < 64; sq++) {
        const p = b[sq];
        if (!p) continue;
        if ((p > 0 ? WHITE : BLACK) !== us) continue;
        const type = p > 0 ? p : -p;
        const f = sq & 7, r = sq >> 3;

        if (type === 1) {
          const nr = r + (usWhite ? 1 : -1);
          if (nr < 0 || nr > 7) continue;
          const fwd = sq + pawnDir;
          if (b[fwd] === 0) {
            if (nr === promoRank) {
              const promos = capturesOnly ? [PROMO_Q] : [PROMO_Q, PROMO_R, PROMO_B, PROMO_N];
              for (const pr of promos) moves.push(packMove(sq, fwd, pr, 0));
            } else if (!capturesOnly) {
              moves.push(packMove(sq, fwd, 0, 0));
              if (r === startRank) {
                const fwd2 = fwd + pawnDir;
                if (b[fwd2] === 0) moves.push(packMove(sq, fwd2, 0, FLAG_DOUBLE));
              }
            }
          }
          for (const df of [-1, 1]) {
            const cf = f + df;
            if (cf < 0 || cf > 7) continue;
            const to = nr * 8 + cf;
            const target = b[to];
            if (target && ((target > 0 ? WHITE : BLACK) !== us)) {
              if (nr === promoRank) {
                const promos = capturesOnly ? [PROMO_Q] : [PROMO_Q, PROMO_R, PROMO_B, PROMO_N];
                for (const pr of promos) moves.push(packMove(sq, to, pr, FLAG_CAPTURE));
              } else {
                moves.push(packMove(sq, to, 0, FLAG_CAPTURE));
              }
            } else if (!target && to === this.ep) {
              moves.push(packMove(sq, to, 0, FLAG_CAPTURE | FLAG_EP));
            }
          }
          continue;
        }

        if (type === 2 || type === 6) {
          const deltas = type === 2 ? KNIGHT_DELTAS : KING_DELTAS;
          for (let i = 0; i < 8; i++) {
            const nf = f + deltas[i][0], nr = r + deltas[i][1];
            if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
            const to = nr * 8 + nf, target = b[to];
            if (!target) {
              if (!capturesOnly) moves.push(packMove(sq, to, 0, 0));
            } else if ((target > 0 ? WHITE : BLACK) !== us) {
              moves.push(packMove(sq, to, 0, FLAG_CAPTURE));
            }
          }
          if (type === 6 && !capturesOnly) {
            if (usWhite && sq === 4) {
              if ((this.castling & 1) && b[5] === 0 && b[6] === 0 && b[7] === 4 &&
                  !this.isAttacked(4, BLACK) && !this.isAttacked(5, BLACK) && !this.isAttacked(6, BLACK)) {
                moves.push(packMove(4, 6, 0, FLAG_CASTLE));
              }
              if ((this.castling & 2) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === 4 &&
                  !this.isAttacked(4, BLACK) && !this.isAttacked(3, BLACK) && !this.isAttacked(2, BLACK)) {
                moves.push(packMove(4, 2, 0, FLAG_CASTLE));
              }
            } else if (!usWhite && sq === 60) {
              if ((this.castling & 4) && b[61] === 0 && b[62] === 0 && b[63] === -4 &&
                  !this.isAttacked(60, WHITE) && !this.isAttacked(61, WHITE) && !this.isAttacked(62, WHITE)) {
                moves.push(packMove(60, 62, 0, FLAG_CASTLE));
              }
              if ((this.castling & 8) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === -4 &&
                  !this.isAttacked(60, WHITE) && !this.isAttacked(59, WHITE) && !this.isAttacked(58, WHITE)) {
                moves.push(packMove(60, 58, 0, FLAG_CASTLE));
              }
            }
          }
          continue;
        }

        const dirs = type === 3 ? BISHOP_DIRS : type === 4 ? ROOK_DIRS : QUEEN_DIRS;
        for (let i = 0; i < dirs.length; i++) {
          let nf = f + dirs[i][0], nr = r + dirs[i][1];
          while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
            const to = nr * 8 + nf, target = b[to];
            if (!target) {
              if (!capturesOnly) moves.push(packMove(sq, to, 0, 0));
            } else {
              if ((target > 0 ? WHITE : BLACK) !== us) moves.push(packMove(sq, to, 0, FLAG_CAPTURE));
              break;
            }
            nf += dirs[i][0]; nr += dirs[i][1];
          }
        }
      }
      return moves;
    }

    applyMove(mv) {
      const from = moveFrom(mv), to = moveTo(mv), promo = movePromo(mv), flags = moveFlags(mv);
      const b = this.board;
      const us = this.turn;
      const moved = b[from];
      const undo = {
        mv, from, to, moved,
        castling: this.castling,
        ep: this.ep,
        halfmove: this.halfmove,
        fullmove: this.fullmove,
        captured: 0,
        capturedSq: -1
      };
      b[from] = 0;
      if (flags & FLAG_EP) {
        const capSq = (from & 56) | (to & 7);
        undo.captured = b[capSq];
        undo.capturedSq = capSq;
        b[capSq] = 0;
      } else if (b[to] !== 0) {
        undo.captured = b[to];
        undo.capturedSq = to;
      }
      const placed = promo ? us * promo : moved;
      b[to] = placed;
      if (flags & FLAG_CASTLE) {
        const rankBase = from & 56;
        if ((to & 7) === 6) {
          b[rankBase + 5] = b[rankBase + 7];
          b[rankBase + 7] = 0;
        } else {
          b[rankBase + 3] = b[rankBase];
          b[rankBase] = 0;
        }
      }
      let c = this.castling;
      if (moved === 6) c &= ~3;
      else if (moved === -6) c &= ~12;
      if (from === 7 || to === 7) c &= ~1;
      if (from === 0 || to === 0) c &= ~2;
      if (from === 63 || to === 63) c &= ~4;
      if (from === 56 || to === 56) c &= ~8;
      this.castling = c;
      const movedType = moved > 0 ? moved : -moved;
      if (movedType === 1 && (flags & FLAG_DOUBLE)) {
        this.ep = (from + to) >> 1;
      } else {
        this.ep = -1;
      }
      if (movedType === 1 || undo.captured !== 0) this.halfmove = 0;
      else this.halfmove++;
      if (us === BLACK) this.fullmove++;
      this.turn = -us;
      return undo;
    }

    undoMove(undo) {
      const b = this.board;
      const { from, to, moved, promo, flags } = {
        from: undo.from, to: undo.to, moved: undo.moved,
        promo: movePromo(undo.mv), flags: moveFlags(undo.mv)
      };
      this.turn = -this.turn;
      b[from] = moved;
      b[to] = 0;
      if (flags & FLAG_EP) {
        b[undo.capturedSq] = undo.captured;
      } else if (undo.captured !== 0) {
        b[to] = undo.captured;
      }
      if (flags & FLAG_CASTLE) {
        const rankBase = from & 56;
        if ((to & 7) === 6) {
          b[rankBase + 7] = b[rankBase + 5];
          b[rankBase + 5] = 0;
        } else {
          b[rankBase] = b[rankBase + 3];
          b[rankBase + 3] = 0;
        }
      }
      this.castling = undo.castling;
      this.ep = undo.ep;
      this.halfmove = undo.halfmove;
      this.fullmove = undo.fullmove;
    }

    isLegalPseudo(mv) {
      const us = this.turn;
      const undo = this.applyMove(mv);
      const ok = !this.inCheck(us);
      this.undoMove(undo);
      return ok;
    }

    legalMoves() {
      const pseudo = this.generatePseudoMoves(false);
      const out = [];
      const us = this.turn;
      for (let i = 0; i < pseudo.length; i++) {
        const mv = pseudo[i];
        const undo = this.applyMove(mv);
        if (!this.inCheck(us)) out.push(mv);
        this.undoMove(undo);
      }
      return out;
    }

    /** Apply a UCI move to this position; returns true on success. */
    pushUci(uci) {
      const legal = this.legalMoves();
      for (let i = 0; i < legal.length; i++) {
        if (moveToUci(legal[i]) === uci) {
          this.applyMove(legal[i]);
          return true;
        }
      }
      return false;
    }

    isGameOver() {
      if (this.halfmove >= 100) return true;
      return this.legalMoves().length === 0;
    }

    inCheckmate() {
      return this.inCheck(this.turn) && this.legalMoves().length === 0;
    }

    inStalemate() {
      return !this.inCheck(this.turn) && this.legalMoves().length === 0;
    }

    perft(depth) {
      if (depth === 0) return 1;
      const moves = this.generatePseudoMoves(false);
      let nodes = 0;
      const us = this.turn;
      for (let i = 0; i < moves.length; i++) {
        const undo = this.applyMove(moves[i]);
        if (!this.inCheck(us)) nodes += depth === 1 ? 1 : this.perft(depth - 1);
        this.undoMove(undo);
      }
      return nodes;
    }
  }

  // ---------------------------------------------------------------------------
  // Evaluation
  // ---------------------------------------------------------------------------
  const DEFAULT_WEIGHTS = {
    material: 1.0,
    pst: 1.0,
    mobility: 1.0,
    king_safety: 1.0,
    pawn_structure: 1.0,
    passed_pawns: 1.0,
    bishop_pair: 1.0,
    tempo: 1.0
  };

  function weightsOf(profile) {
    const w = Object.assign({}, DEFAULT_WEIGHTS);
    if (profile && profile.weights) {
      for (const k of Object.keys(w)) {
        const v = Number(profile.weights[k]);
        if (Number.isFinite(v)) w[k] = Math.max(0.25, Math.min(2.5, v));
      }
    }
    return w;
  }

  function pieceMobility(pos, sq, type, us) {
    const b = pos.board;
    const f = sq & 7, r = sq >> 3;
    let count = 0;
    if (type === 2) {
      for (let i = 0; i < 8; i++) {
        const nf = f + KNIGHT_DELTAS[i][0], nr = r + KNIGHT_DELTAS[i][1];
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const t = b[nr * 8 + nf];
        if (!t || (t > 0 ? 1 : -1) !== us) count++;
      }
      return count;
    }
    if (type === 4 || type === 5) {
      for (const d of ROOK_DIRS) {
        let nf = f + d[0], nr = r + d[1];
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const t = b[nr * 8 + nf];
          if (!t) count++;
          else { if ((t > 0 ? 1 : -1) !== us) count++; break; }
          nf += d[0]; nr += d[1];
        }
      }
    }
    if (type === 3 || type === 5) {
      for (const d of BISHOP_DIRS) {
        let nf = f + d[0], nr = r + d[1];
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const t = b[nr * 8 + nf];
          if (!t) count++;
          else { if ((t > 0 ? 1 : -1) !== us) count++; break; }
          nf += d[0]; nr += d[1];
        }
      }
    }
    return count;
  }

  /** Static evaluation from White's perspective. */
  function evaluateWhite(pos, profileOrWeights) {
    const w = profileOrWeights && profileOrWeights.weights ? weightsOf(profileOrWeights) : (profileOrWeights && profileOrWeights.material !== undefined ? profileOrWeights : DEFAULT_WEIGHTS);
    const b = pos.board;
    let whiteScore = 0, blackScore = 0;
    let phase = 0;
    let whiteBishops = 0, blackBishops = 0;
    let whiteMobility = 0, blackMobility = 0;
    const whitePawnsByFile = [0, 0, 0, 0, 0, 0, 0, 0];
    const blackPawnsByFile = [0, 0, 0, 0, 0, 0, 0, 0];
    const whitePawns = [];
    const blackPawns = [];
    let wKing = -1, bKing = -1;

    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p) continue;
      const white = p > 0;
      const type = white ? p : -p;
      const mirror = sq ^ 56;
      phase += PHASE_WEIGHT[type];
      const mat = MATERIAL[type] * w.material;
      let score = mat;
      let pst;
      if (type === 6) {
        const egBlend = Math.max(0, Math.min(1, (24 - phase) / 24));
        pst = (PST[6][white ? sq : mirror] * (1 - egBlend) + KING_EG[white ? sq : mirror] * egBlend) * w.pst;
      } else {
        pst = PST[type][white ? sq : mirror] * w.pst;
      }
      score += pst;
      if (type === 2 || type === 3 || type === 4 || type === 5) {
        const mob = pieceMobility(pos, sq, type, white ? WHITE : BLACK);
        const mobBonus = mob * (type === 2 ? 4 : type === 3 ? 3 : type === 4 ? 2 : 1) * w.mobility;
        if (white) whiteMobility += mobBonus; else blackMobility += mobBonus;
      }
      if (type === 3) { if (white) whiteBishops++; else blackBishops++; }
      if (type === 1) {
        const file = sq & 7, rank = sq >> 3;
        if (white) { whitePawnsByFile[file]++; whitePawns.push({ sq, file, rank }); }
        else { blackPawnsByFile[file]++; blackPawns.push({ sq, file, rank }); }
      }
      if (type === 6) { if (white) wKing = sq; else bKing = sq; }
      if (white) whiteScore += score; else blackScore += score;
    }

    // Bishop pair
    if (whiteBishops >= 2) whiteScore += 26 * w.bishop_pair;
    if (blackBishops >= 2) blackScore += 26 * w.bishop_pair;

    // Pawn structure
    for (let f = 0; f < 8; f++) {
      if (whitePawnsByFile[f] > 1) whiteScore -= (whitePawnsByFile[f] - 1) * 11 * w.pawn_structure;
      if (blackPawnsByFile[f] > 1) blackScore -= (blackPawnsByFile[f] - 1) * 11 * w.pawn_structure;
      if (whitePawnsByFile[f] > 0) {
        const left = f > 0 ? whitePawnsByFile[f - 1] : 0;
        const right = f < 7 ? whitePawnsByFile[f + 1] : 0;
        if (!left && !right) whiteScore -= 12 * w.pawn_structure;
      }
      if (blackPawnsByFile[f] > 0) {
        const left = f > 0 ? blackPawnsByFile[f - 1] : 0;
        const right = f < 7 ? blackPawnsByFile[f + 1] : 0;
        if (!left && !right) blackScore -= 12 * w.pawn_structure;
      }
    }
    const PASSED = [0, 6, 12, 24, 42, 68, 100, 0];
    for (const pw of whitePawns) {
      let passed = true;
      for (const pb of blackPawns) {
        if (pb.file >= pw.file - 1 && pb.file <= pw.file + 1 && pb.rank > pw.rank) { passed = false; break; }
      }
      if (passed) whiteScore += PASSED[pw.rank] * w.passed_pawns;
    }
    for (const pb of blackPawns) {
      let passed = true;
      for (const pw of whitePawns) {
        if (pw.file >= pb.file - 1 && pw.file <= pb.file + 1 && pw.rank < pb.rank) { passed = false; break; }
      }
      if (passed) blackScore += PASSED[7 - pb.rank] * w.passed_pawns;
    }

    // King safety: pawn shield and castled position in the middlegame
    const egFactor = Math.max(0, Math.min(1, (24 - phase) / 24));
    const mgFactor = 1 - egFactor;
    function shield(kingSq, sideSign, pawnsByFile) {
      if (kingSq < 0) return 0;
      const kf = kingSq & 7, kr = kingSq >> 3;
      let bonus = 0;
      for (let df = -1; df <= 1; df++) {
        const f = kf + df;
        if (f < 0 || f > 7) continue;
        const rank = sideSign === WHITE ? kr + 1 : kr - 1;
        if (rank >= 0 && rank < 8 && b[rank * 8 + f] === sideSign) bonus += 10;
        else if (pawnsByFile[f] > 0) bonus += 4;
      }
      if ((sideSign === WHITE && (kf === 6 || kf === 2) && kr === 0) ||
          (sideSign === BLACK && (kf === 6 || kf === 2) && kr === 7)) bonus += 18;
      return bonus * w.king_safety * mgFactor;
    }
    whiteScore += shield(wKing, WHITE, whitePawnsByFile);
    blackScore += shield(bKing, BLACK, blackPawnsByFile);

    // Tempo
    const tempo = pos.turn === WHITE ? 8 : -8;
    return (whiteScore + whiteMobility + tempo * w.tempo) - (blackScore + blackMobility);
  }

  // ---------------------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------------------
  const MAX_PLY = 64;

  class Searcher {
    constructor(pos, profileWeights, deadline, onProgress) {
      this.pos = pos;
      this.weights = profileWeights || DEFAULT_WEIGHTS;
      this.deadline = deadline || 0;
      this.onProgress = onProgress || null;
      this.nodes = 0;
      this.stopped = false;
      this.killers = new Int32Array(MAX_PLY * 2);
      this.history = new Int32Array(2 * 64 * 64);
      this.pvTable = [];
      this.pvLen = new Int32Array(MAX_PLY + 4);
      for (let i = 0; i < MAX_PLY + 4; i++) this.pvTable.push(new Int32Array(MAX_PLY + 4));
      this.now = (typeof performance !== "undefined" && performance.now) ? () => performance.now() : () => Date.now();
    }

    evalSide() {
      const white = evaluateWhite(this.pos, this.weights);
      return this.pos.turn === WHITE ? white : -white;
    }

    checkTime() {
      if (this.deadline && (this.nodes & 1023) === 0 && this.now() >= this.deadline) {
        this.stopped = true;
      }
    }

    scoreMove(mv, ply, ttMove) {
      if (mv === ttMove) return 2000000;
      const flags = moveFlags(mv);
      const promo = movePromo(mv);
      let score = 0;
      if (flags & FLAG_CAPTURE) {
        const to = moveTo(mv), from = moveFrom(mv);
        const victim = (flags & FLAG_EP) ? 1 : Math.abs(this.pos.board[to]);
        const attacker = Math.abs(this.pos.board[from]);
        score += 1000000 + victim * 100 - attacker * 10 + (promo === PROMO_Q ? 800 : 0);
      } else if (promo) {
        score += 900000 + promo * 100;
      }
      const k0 = this.killers[ply * 2], k1 = this.killers[ply * 2 + 1];
      if (mv === k0) score += 80000;
      else if (mv === k1) score += 70000;
      const from = moveFrom(mv), to = moveTo(mv);
      const sideIdx = this.pos.turn === WHITE ? 0 : 1;
      score += this.history[sideIdx * 4096 + from * 64 + to];
      return score;
    }

    orderMoves(moves, ply, ttMove) {
      const scored = new Array(moves.length);
      for (let i = 0; i < moves.length; i++) scored[i] = [this.scoreMove(moves[i], ply, ttMove), moves[i]];
      scored.sort((a, b) => b[0] - a[0]);
      for (let i = 0; i < moves.length; i++) moves[i] = scored[i][1];
      return moves;
    }

    quiesce(alpha, beta, ply) {
      this.nodes++;
      this.checkTime();
      if (this.stopped) return 0;
      this.pvLen[ply] = 0;
      if (ply >= MAX_PLY - 2) return this.evalSide();
      if (this.pos.halfmove >= 100) return 0;
      const standPat = this.evalSide();
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
      const moves = this.pos.generatePseudoMoves(true);
      this.orderMoves(moves, ply, 0);
      const us = this.pos.turn;
      let best = standPat;
      for (let i = 0; i < moves.length; i++) {
        const mv = moves[i];
        const undo = this.pos.applyMove(mv);
        if (this.pos.inCheck(us)) { this.pos.undoMove(undo); continue; }
        const score = -this.quiesce(-beta, -alpha, ply + 1);
        this.pos.undoMove(undo);
        if (this.stopped) return 0;
        if (score > best) best = score;
        if (score > alpha) {
          alpha = score;
          if (score >= beta) return beta;
        }
      }
      return best;
    }

    negamax(depthInput, alpha, beta, ply) {
      this.pvLen[ply] = 0;
      this.nodes++;
      this.checkTime();
      if (this.stopped) return 0;
      if (ply >= MAX_PLY - 2) return this.evalSide();
      if (ply > 0 && this.pos.halfmove >= 100) return 0;
      const inCheck = this.pos.inCheck(this.pos.turn);
      let depth = depthInput;
      if (inCheck && depth < 30) depth++;
      if (depth <= 0) return this.quiesce(alpha, beta, ply);

      const moves = this.pos.generatePseudoMoves(false);
      this.orderMoves(moves, ply, 0);
      const us = this.pos.turn;
      let legalCount = 0;
      let best = -INF;
      let bestMove = 0;
      const alphaOrig = alpha;

      for (let i = 0; i < moves.length; i++) {
        const mv = moves[i];
        const undo = this.pos.applyMove(mv);
        if (this.pos.inCheck(us)) { this.pos.undoMove(undo); continue; }
        legalCount++;
        let score;
        if (legalCount === 1) {
          score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
        } else {
          score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1);
          if (!this.stopped && score > alpha && score < beta) {
            score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
          }
        }
        this.pos.undoMove(undo);
        if (this.stopped) return 0;
        if (score > best) {
          best = score;
          bestMove = mv;
          if (score > alpha) {
            alpha = score;
            // PV update
            const childLen = this.pvLen[ply + 1];
            this.pvTable[ply][0] = mv;
            for (let p = 0; p < childLen && p < MAX_PLY - 1; p++) {
              this.pvTable[ply][p + 1] = this.pvTable[ply + 1][p];
            }
            this.pvLen[ply] = childLen + 1;
            if (score >= beta) {
              if (!(moveFlags(mv) & FLAG_CAPTURE)) {
                const kIdx = ply * 2;
                if (this.killers[kIdx] !== mv) {
                  this.killers[kIdx + 1] = this.killers[kIdx];
                  this.killers[kIdx] = mv;
                }
                const sideIdx = us === WHITE ? 0 : 1;
                const hIdx = sideIdx * 4096 + moveFrom(mv) * 64 + moveTo(mv);
                this.history[hIdx] = Math.min(20000, this.history[hIdx] + depth * depth);
              }
              break;
            }
          }
        }
      }

      if (legalCount === 0) {
        return inCheck ? -MATE + ply : 0;
      }
      if (alphaOrig === alpha && this.pvLen[ply] === 0 && bestMove) {
        this.pvTable[ply][0] = bestMove;
        this.pvLen[ply] = 1;
      }
      return best;
    }
  }

  function mateDistance(mateInMoves) {
    return MATE - Math.abs(mateInMoves) * 2 + 1;
  }

  function scoreToLine(score, turnWhite) {
    let mate = null, cp = null;
    if (Math.abs(score) >= MATE_THRESHOLD) {
      const plies = MATE - Math.abs(score);
      const moves = Math.max(1, Math.ceil(plies / 2));
      mate = score > 0 ? moves : -moves;
    } else {
      cp = Math.round(score);
    }
    return { evaluation: formatEval(cp, mate, turnWhite), cp, mate };
  }

  function formatEval(cp, mate, turnWhite) {
    const sign = turnWhite ? 1 : -1;
    if (mate !== null && mate !== undefined) {
      const m = mate * sign;
      return m > 0 ? "M" + m : "M-" + Math.abs(m);
    }
    if (cp !== null && cp !== undefined) {
      const val = (cp * sign) / 100;
      return (val >= 0 ? "+" : "") + val.toFixed(2);
    }
    return "0.00";
  }

  /**
   * Raw position analysis with iterative deepening, exact MultiPV root scores.
   * Returns null when game over.
   */
  function analyzePosition(pos, opts) {
    opts = opts || {};
    const profile = opts.profile || null;
    const weights = weightsOf(profile);
    const maxDepth = Math.max(1, Math.min(6, opts.maxDepth || opts.depth || 4));
    const movetimeMs = Math.max(30, opts.movetimeMs || 800);
    const multiPv = Math.max(1, Math.min(5, opts.multiPv || 1));
    const now = (typeof performance !== "undefined" && performance.now) ? () => performance.now() : () => Date.now();
    const started = now();
    const searcher = new Searcher(pos, weights, started + movetimeMs, opts.onProgress);

    const rootPseudo = pos.legalMoves();
    if (rootPseudo.length === 0) return null;
    const turnWhite = pos.turn === WHITE;
    const rootSide = pos.turn;

    let ordered = rootPseudo.map((mv) => ({ mv, score: -INF, pv: [moveToUci(mv)], evaluated: false }));
    let completedDepth = 0;
    let aborted = false;

    for (let depth = 1; depth <= maxDepth; depth++) {
      let abortedThisDepth = false;
      const iteration = [];
      for (let i = 0; i < ordered.length; i++) {
        const mv = ordered[i].mv;
        const undo = pos.applyMove(mv);
        searcher.pvLen[1] = 0;
        let childScore = -searcher.negamax(depth - 1, -INF, INF, 1);
        const childLen = searcher.pvLen[1];
        const pv = [moveToUci(mv)];
        for (let p = 0; p < childLen && p < 12; p++) pv.push(moveToUci(searcher.pvTable[1][p]));
        pos.undoMove(undo);
        if (searcher.stopped) { abortedThisDepth = true; break; }
        iteration.push({ mv, score: childScore, pv, evaluated: true });
      }
      if (abortedThisDepth) {
        aborted = true;
        break;
      }
      iteration.sort((a, b) => b.score - a.score);
      ordered = iteration;
      completedDepth = depth;
      if (opts.onProgress) {
        opts.onProgress({
          depth, nodes: searcher.nodes,
          lines: ordered.slice(0, multiPv).map((it) => {
            const sc = scoreToLine(it.score, turnWhite);
            return { moves: it.pv, evaluation: sc.evaluation, cp: sc.cp, mate: sc.mate };
          })
        });
      }
      // Stop early if a forced mate is proven at low depth
      if (Math.abs(ordered[0].score) >= MATE_THRESHOLD && depth >= Math.max(2, maxDepth - 1)) break;
      if (now() >= started + movetimeMs) break;
    }

    // If time ran out during depth 1, fall back to a safe legal move evaluation
    if (ordered.length === 0 || !ordered[0].evaluated) {
      ordered = rootPseudo.map((mv) => ({ mv, score: 0, pv: [moveToUci(mv)], evaluated: true }));
      completedDepth = 0;
    }

    const lines = ordered.slice(0, multiPv).map((it) => {
      const sc = scoreToLine(it.score, turnWhite);
      return {
        moves: it.pv,
        evaluation: sc.evaluation,
        cp: sc.cp,
        mate: sc.mate
      };
    });
    const topSc = scoreToLine(ordered[0].score, turnWhite);
    return {
      fen: pos.fen(),
      bestMove: moveToUci(ordered[0].mv),
      evaluation: topSc.evaluation,
      cp: topSc.cp,
      mate: topSc.mate,
      depth: completedDepth,
      nodes: searcher.nodes,
      lines,
      elapsedMs: Math.round(now() - started),
      aborted,
      rootScore: ordered[0].score,
      turnWhite
    };
  }

  // ---------------------------------------------------------------------------
  // Opening repertoire (trained profile lines -> weighted position book)
  // ---------------------------------------------------------------------------
  const DEFAULT_OPENING_LINES = [
    "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6",  // Spanish
    "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6",  // Italian
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3", // Open Sicilian
    "e2e4 c7c5 g1f3 b8c6 f1b5",                 // Rossolimo
    "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5",  // Caro-Kann
    "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5",       // French
    "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4",       // Scotch
    "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7",  // Queen's Gambit
    "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3",       // Slav
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6",  // King's Indian
    "d2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3",       // Nimzo/QGD
    "c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3",       // English
    "g1f3 d7d5 d2d4 g8f6 c2c4",                 // Reti
    // Black replies
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6",
    "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4",
    "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 b8d7",
    "e2e4 e7e6 d2d4 d7d5 b1c3 f8b4",
    "e2e4 d7d6 d2d4 g8f6 b1c3 g7g6",
    "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4",
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8",
    "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7",
    "d2d4 g8f6 c2c4 c7c5 d4d5 b7b5"
  ];

  const bookCache = new WeakMap();
  const normCache = new WeakMap();

  function normaliseProfile(profile) {
    const source = (profile && typeof profile === "object") ? profile : DEFAULT_PROFILE;
    const cached = normCache.get(source);
    if (cached) return cached;
    const p = Object.assign({}, source);
    // Weights: merge defaults and clamp to the same bounds as the Python engine.
    const weights = Object.assign({}, DEFAULT_WEIGHTS);
    const srcWeights = source && source.weights && typeof source.weights === "object" ? source.weights : null;
    if (srcWeights) {
      for (const k of Object.keys(weights)) {
        const v = Number(srcWeights[k]);
        if (Number.isFinite(v)) weights[k] = Math.max(0.25, Math.min(2.5, v));
      }
    }
    p.weights = weights;
    // Style: fill missing fields from defaults, keep numeric fields finite.
    const style = Object.assign({}, DEFAULT_PROFILE.style);
    const srcStyle = source && source.style && typeof source.style === "object" ? source.style : null;
    if (srcStyle) {
      for (const k of Object.keys(srcStyle)) {
        if (srcStyle[k] === undefined || srcStyle[k] === null) continue;
        if (typeof style[k] === "number") {
          const v = Number(srcStyle[k]);
          if (Number.isFinite(v)) style[k] = v;
        } else {
          style[k] = srcStyle[k];
        }
      }
    }
    p.style = style;
    // Opening repertoire: accept strings or {line, weight}; fall back to the built-in book.
    let openings = [];
    if (Array.isArray(source && source.openings)) {
      for (const entry of source.openings) {
        if (typeof entry === "string" && entry.trim()) {
          openings.push({ line: entry.trim(), weight: 20 });
        } else if (entry && typeof entry === "object" && typeof entry.line === "string" && entry.line.trim()) {
          const w = Number(entry.weight);
          openings.push({ line: entry.line.trim(), weight: Math.max(1, Number.isFinite(w) ? w : 20) });
        }
      }
    }
    if (!openings.length) {
      openings = DEFAULT_OPENING_LINES.map((line, i) => ({ line, weight: 20 + (i % 5) * 3 }));
    }
    p.openings = openings;
    // Metrics: merge defaults so missing history etc. never breaks the UI.
    const metrics = Object.assign({}, DEFAULT_PROFILE.metrics);
    if (source && source.metrics && typeof source.metrics === "object") {
      Object.assign(metrics, source.metrics);
    }
    if (!Array.isArray(metrics.history)) metrics.history = [];
    p.metrics = metrics;
    normCache.set(source, p);
    return p;
  }

  function buildBook(profile) {
    const norm = normaliseProfile(profile);
    const book = new Map();
    for (const entry of norm.openings) {
      const line = typeof entry === "string" ? entry : entry && entry.line;
      const weight = typeof entry === "object" && entry ? Math.max(1, Number(entry.weight) || 10) : 20;
      if (!line) continue;
      const pos = new Position();
      const tokens = line.trim().split(/\s+/);
      for (const uci of tokens) {
        const legal = pos.legalMoves();
        let found = 0;
        for (const mv of legal) if (moveToUci(mv) === uci) { found = mv; break; }
        if (!found) break;
        const key = pos.boardFen() + (pos.turn === WHITE ? " w" : " b");
        let arr = book.get(key);
        if (!arr) { arr = []; book.set(key, arr); }
        const existing = arr.find((e) => e.uci === uci);
        if (existing) existing.weight += weight;
        else arr.push({ uci, weight });
        pos.applyMove(found);
      }
    }
    return book;
  }

  function getBook(profile) {
    const norm = normaliseProfile(profile);
    const keyObj = profile && typeof profile === "object" ? profile : norm;
    if (profile && typeof profile === "object") {
      let cached = bookCache.get(profile);
      if (cached) return cached;
      cached = buildBook(norm);
      bookCache.set(profile, cached);
      return cached;
    }
    return buildBook(norm);
  }

  function bookCandidates(pos, profile) {
    if (!profile || pos.fullmove > 10) return [];
    const book = getBook(profile);
    const key = pos.boardFen() + (pos.turn === WHITE ? " w" : " b");
    const raw = book.get(key);
    if (!raw) return [];
    const legal = pos.legalMoves().map(moveToUci);
    return raw.filter((e) => legal.includes(e.uci));
  }

  function weightedPick(candidates, rng) {
    const r = rng || Math.random;
    let total = 0;
    for (const c of candidates) total += Math.max(1, c.weight);
    let roll = r() * total;
    for (const c of candidates) {
      roll -= Math.max(1, c.weight);
      if (roll < 0) return c.uci;
    }
    return candidates[candidates.length - 1].uci;
  }

  // ---------------------------------------------------------------------------
  // Style presets, human calibration and high-level API
  // ---------------------------------------------------------------------------
  const STYLE_PRESETS = {
    Human: { maxDepth: 4, movetimeMs: 900, multiPv: 5 },
    Strong: { maxDepth: 5, movetimeMs: 1400, multiPv: 4 },
    Max: { maxDepth: 6, movetimeMs: 2200, multiPv: 3 }
  };

  const DEFAULT_PROFILE = {
    version: 1,
    engine: ENGINE_NAME,
    engine_version: VERSION,
    generation: 1,
    created_at: "2026-12-17T00:00:00Z",
    weights: Object.assign({}, DEFAULT_WEIGHTS),
    style: {
      human_accuracy: 79,
      human_slip_rate: 0.22,
      max_inaccuracy_pawns: 0.85,
      think_min_ms: 700,
      think_max_ms: 2600,
      book_temperature: 1.0
    },
    openings: DEFAULT_OPENING_LINES.map((line, i) => ({ line, weight: 20 + (i % 5) * 3 })),
    metrics: { selfplay_games: 0, tactical_score: 0, fitness: 0, generation: 1, history: [] }
  };

  function toPlayerPawns(cp, mate, turnWhite, playerWhite) {
    if (mate !== null && mate !== undefined) {
      const m = (turnWhite ? 1 : -1) * mate;
      return m > 0 ? 100 : -100;
    }
    const whitePawns = (cp || 0) / 100;
    return playerWhite ? whitePawns : -whitePawns;
  }

  /**
   * Choose a move using Aurelia's trained human-like policy.
   * opts: {style, profile, maxDepth, movetimeMs, multiPv, forcedLoss, rng, useBook, onProgress}
   */
  function chooseMove(fen, opts) {
    opts = opts || {};
    const pos = new Position(fen);
    const styleName = opts.style || "Human";
    const preset = STYLE_PRESETS[styleName] || STYLE_PRESETS.Human;
    const profile = normaliseProfile(opts.profile || DEFAULT_PROFILE);
    const rng = opts.rng || Math.random;
    const forcedLoss = !!opts.forcedLoss;
    const maxDepth = opts.maxDepth || preset.maxDepth;
    const movetimeMs = opts.movetimeMs || preset.movetimeMs;
    const multiPv = forcedLoss ? Math.max(5, preset.multiPv) : (opts.multiPv || preset.multiPv);
    const playerWhite = pos.turn === WHITE;

    const analysis = analyzePosition(pos, {
      profile,
      maxDepth,
      movetimeMs,
      multiPv,
      onProgress: opts.onProgress
    });
    if (!analysis) return null;

    let chosen = analysis.lines[0];
    let bookMove = false;
    let reason = "engine";

    if (forcedLoss) {
      // Pick the weakest evaluated legal continuation (used only by forced-loss policy).
      let worst = analysis.lines[analysis.lines.length - 1];
      let worstScore = Infinity;
      for (const line of analysis.lines) {
        const sc = line.mate !== null && line.mate !== undefined
          ? (line.mate > 0 ? 100 : -100)
          : (line.cp || 0);
        if (sc < worstScore) { worstScore = sc; worst = line; }
      }
      chosen = worst;
      reason = "forced-loss";
    } else if (opts.useBook !== false) {
      const candidates = bookCandidates(pos, profile);
      if (candidates.length) {
        const uci = weightedPick(candidates, rng);
        const found = analysis.lines.find((l) => l.moves[0] === uci);
        if (found) chosen = found;
        else {
          // Keep engine PV for book move where available
          const sc = { evaluation: analysis.evaluation, cp: analysis.cp, mate: analysis.mate };
          const line = { moves: [uci], evaluation: sc.evaluation, cp: sc.cp, mate: sc.mate };
          chosen = line;
        }
        bookMove = true;
        reason = "book";
      }
    }

    if (!forcedLoss && !bookMove && styleName === "Human" && analysis.lines.length > 1) {
      const style = profile.style || {};
      const accuracy = Math.max(55, Math.min(96, Number(style.human_accuracy) || 79));
      const maxDrop = Math.max(0.2, Math.min(1.4, Number(style.max_inaccuracy_pawns) || 0.85));
      const slipRate = opts.slipRate !== undefined ? opts.slipRate : Math.max(0.05, Math.min(0.45, (100 - accuracy) / 85));
      const bestScore = toPlayerPawns(analysis.cp, analysis.mate, analysis.turnWhite, playerWhite);
      const isMateSoon = analysis.mate !== null && analysis.mate !== undefined && analysis.mate > 0 && analysis.mate <= 2;
      if (!isMateSoon) {
        const pool = [];
        for (let i = 1; i < analysis.lines.length; i++) {
          const line = analysis.lines[i];
          if (line.mate !== null && line.mate !== undefined && line.mate < 0) continue;
          const altScore = toPlayerPawns(line.cp, line.mate, analysis.turnWhite, playerWhite);
          const drop = bestScore - altScore;
          if (drop >= 0.1 && drop <= Math.min(maxDrop, analysis.lines.length > 2 ? 0.75 : maxDrop)) {
            pool.push({ line, drop });
          }
        }
        if (pool.length && rng() < slipRate) {
          // Prefer a modest inaccuracy near 0.2-0.45 pawns; never pick forced mate for opponent
          pool.sort((a, b) => Math.abs(a.drop - 0.32) - Math.abs(b.drop - 0.32));
          const pickIdx = pool.length > 1 && rng() < 0.25 ? 1 : 0;
          chosen = pool[pickIdx].line;
          reason = "human-inaccuracy";
        }
      }
    }

    // Expose the chosen line first (mirrors the Python engine's calibration),
    // so callers can always trust lines[0].moves[0] === move.
    const rest = analysis.lines.filter((ln) => ln !== chosen);
    const exposed = [chosen].concat(rest).slice(0, Math.max(1, multiPv));

    return {
      move: chosen.moves[0],
      pv: chosen.moves,
      lines: exposed,
      evaluation: chosen.evaluation,
      bestEvaluation: analysis.evaluation,
      cp: chosen.cp,
      mate: chosen.mate,
      depth: analysis.depth,
      nodes: analysis.nodes,
      elapsedMs: analysis.elapsedMs,
      style: styleName,
      reason,
      book: bookMove,
      forcedLoss
    };
  }

  /** Worker-friendly raw analysis (top lines, no style sampling). */
  function analyze(fen, opts) {
    opts = opts || {};
    const pos = new Position(fen);
    const profile = normaliseProfile(opts.profile || DEFAULT_PROFILE);
    const style = opts.style || "Max";
    const preset = STYLE_PRESETS[style] || STYLE_PRESETS.Max;
    const res = analyzePosition(pos, {
      profile,
      maxDepth: opts.maxDepth || opts.depth || preset.maxDepth,
      movetimeMs: opts.movetimeMs || preset.movetimeMs,
      multiPv: opts.multiPv || 3
    });
    if (!res) return null;
    res.bookCandidates = bookCandidates(pos, opts.profile ? profile : null);
    return res;
  }

  return {
    VERSION,
    ENGINE_NAME,
    START_FEN,
    WHITE,
    BLACK,
    DEFAULT_WEIGHTS,
    DEFAULT_PROFILE,
    STYLE_PRESETS,
    Position,
    Searcher,
    evaluateWhite,
    analyzePosition,
    analyze,
    chooseMove,
    buildBook,
    bookCandidates,
    formatEval,
    moveToUci,
    sqName,
    nameToSq,
    weightsOf,
    normaliseProfile,
    toPlayerPawns,
    perft(fen, depth) {
      const pos = new Position(fen);
      return pos.perft(depth);
    }
  };
});
