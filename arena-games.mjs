import './chess/chess.js';

const value = { p: 100, n: 300, b: 320, r: 500, q: 900, k: 0 };
const square = index => 'abcdefgh'[index & 7] + (8 - (index >> 4));
const central = index => 7 - Math.abs((index & 7) - 3.5) - Math.abs((index >> 4) - 3.5);

export function buildArenaGames(count = 40) {
  return Array.from({ length: count }, (_, index) => {
    let seed = 0xada5 ^ Math.imul(index + 1, 0x9e3779b9);
    const random = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    const chess = new globalThis.__CC_Chess();
    const first = chess.fen();
    const frames = [];
    const repetitions = new Map([[first.split(' ').slice(0, 4).join(' '), 1]]);
    let result = 'Draw · move limit';
    for (let ply = 0; ply <= 140; ply++) {
      const legal = chess._moves();
      if (!legal.length) {
        result = chess.isCheck() ? (chess.turn() === 'w' ? 'Black wins by checkmate' : 'White wins by checkmate') : 'Draw · stalemate';
        break;
      }
      if (chess.isInsufficientMaterial()) { result = 'Draw · insufficient material'; break; }
      if (ply === 140) break;
      let chosen;
      let best = -Infinity;
      for (const move of legal) {
        const capture = move.captured ? value[move.captured] * .64 - value[move.piece] * .08 : 0;
        const progress = (central(move.to) - central(move.from)) * (ply < 24 ? 15 : 4);
        const castle = move.flags & 96 ? 46 : 0;
        const promote = move.promotion ? value[move.promotion] : 0;
        chess._makeMove(move);
        const attacked = chess.isAttacked(square(move.to), chess.turn());
        chess._undoMove();
        const risk = attacked ? value[move.promotion || move.piece] * (move.color === 'w' ? .61 : .71) : 0;
        const score = capture + progress + castle + promote - risk + random() * (ply < 18 ? 64 : 94);
        if (score > best) { best = score; chosen = move; }
      }
      chess._makeMove(chosen);
      const fen = chess.fen();
      frames.push({ fen, from: square(chosen.from), to: square(chosen.to), capture: !!chosen.captured });
      const position = fen.split(' ').slice(0, 4).join(' ');
      const seen = (repetitions.get(position) || 0) + 1;
      repetitions.set(position, seen);
      if (seen >= 3 || Number(fen.split(' ')[4]) >= 100) {
        result = seen >= 3 ? 'Draw · repetition' : 'Draw · fifty-move rule';
        break;
      }
    }
    return { first, frames, result };
  });
}
