"""Aurelia Self Engine — the self-created, human-like chess engine (Python).

No Stockfish, no Lichess/chess.com cloud evaluation, no external binaries.
Own evaluation, iterative-deepening alpha-beta, quiescence search, MultiPV,
opening repertoire and human calibration driven by the trained profile.

python-chess is used only as a rules/board library (legal move generation and
game termination); every evaluation and search decision is authored here.
The browser/Android/extension clients run the matching JavaScript engine in
``site/js/engine.js`` on the same trained profile schema.
"""
from __future__ import annotations

import json
import math
import os
import random
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import chess

ENGINE_NAME = "Aurelia Self Engine"
ENGINE_VERSION = "1.0.0"
START_FEN = chess.STARTING_FEN

INF = 10 ** 8
MATE = 100000
MATE_THRESHOLD = 99000
MAX_PLY = 64
MAX_DEPTH = 6

WHITE = chess.WHITE
BLACK = chess.BLACK
PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING = (
    chess.PAWN, chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN, chess.KING,
)
MATERIAL = {PAWN: 100, KNIGHT: 320, BISHOP: 330, ROOK: 500, QUEEN: 900, KING: 0}
PHASE_WEIGHT = {PAWN: 0, KNIGHT: 1, BISHOP: 1, ROOK: 2, QUEEN: 4, KING: 0}
PASSED_BONUS = [0, 6, 12, 24, 42, 68, 100, 0]

DEFAULT_WEIGHTS: Dict[str, float] = {
    "material": 1.0,
    "pst": 1.0,
    "mobility": 1.0,
    "king_safety": 1.0,
    "pawn_structure": 1.0,
    "passed_pawns": 1.0,
    "bishop_pair": 1.0,
    "tempo": 1.0,
}


def _from_visual(rows: List[List[int]]) -> Tuple[int, ...]:
    """Convert rank-8-to-rank-1 visual tables to a1=0 .. h8=63 indices."""
    out = [0] * 64
    for r in range(8):
        for f in range(8):
            out[(7 - r) * 8 + f] = rows[r][f]
    return tuple(out)


PST: Dict[int, Tuple[int, ...]] = {
    PAWN: _from_visual([
        [0, 0, 0, 0, 0, 0, 0, 0],
        [70, 72, 68, 62, 62, 68, 72, 70],
        [34, 40, 44, 48, 48, 44, 40, 34],
        [16, 20, 26, 30, 30, 26, 20, 16],
        [5, 8, 13, 18, 18, 13, 8, 5],
        [0, 0, 4, 10, 10, 4, 0, 0],
        [0, 0, 0, -8, -8, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
    ]),
    KNIGHT: _from_visual([
        [-42, -26, -18, -12, -12, -18, -26, -42],
        [-26, -12, 0, 6, 6, 0, -12, -26],
        [-18, 2, 14, 20, 20, 14, 2, -18],
        [-12, 8, 22, 28, 28, 22, 8, -12],
        [-12, 8, 22, 28, 28, 22, 8, -12],
        [-18, 2, 14, 20, 20, 14, 2, -18],
        [-26, -12, 0, 6, 6, 0, -12, -26],
        [-42, -26, -18, -12, -12, -18, -26, -42],
    ]),
    BISHOP: _from_visual([
        [-12, -6, -10, -6, -6, -10, -6, -12],
        [-6, 8, 4, 2, 2, 4, 8, -6],
        [-4, 8, 12, 10, 10, 12, 8, -4],
        [0, 6, 14, 18, 18, 14, 6, 0],
        [0, 6, 14, 18, 18, 14, 6, 0],
        [-4, 8, 12, 10, 10, 12, 8, -4],
        [-6, 8, 4, 2, 2, 4, 8, -6],
        [-12, -6, -10, -6, -6, -10, -6, -12],
    ]),
    ROOK: _from_visual([
        [4, 8, 10, 14, 14, 10, 8, 4],
        [18, 22, 24, 26, 26, 24, 22, 18],
        [-4, 0, 2, 4, 4, 2, 0, -4],
        [-8, -4, -2, 0, 0, -2, -4, -8],
        [-10, -6, -4, -2, -2, -4, -6, -10],
        [-10, -6, -2, 0, 0, -2, -6, -10],
        [-14, -8, -4, -2, -2, -4, -8, -14],
        [-8, -4, 0, 4, 4, 0, -4, -8],
    ]),
    QUEEN: _from_visual([
        [-16, -8, -4, 0, 0, -4, -8, -16],
        [-8, 0, 6, 8, 8, 6, 0, -8],
        [-4, 6, 12, 14, 14, 12, 6, -4],
        [0, 8, 14, 18, 18, 14, 8, 0],
        [0, 8, 14, 18, 18, 14, 8, 0],
        [-4, 6, 12, 14, 14, 12, 6, -4],
        [-8, 0, 6, 8, 8, 6, 0, -8],
        [-16, -8, -4, 0, 0, -4, -8, -16],
    ]),
    KING: _from_visual([
        [-50, -40, -34, -50, -50, -34, -40, -50],
        [-34, -26, -22, -34, -34, -22, -26, -34],
        [-26, -20, -16, -26, -26, -16, -20, -26],
        [-28, -22, -18, -28, -28, -18, -22, -28],
        [-32, -26, -20, -30, -30, -20, -26, -32],
        [-20, -18, -12, -22, -22, -12, -18, -20],
        [-6, -4, -4, -12, -12, -4, -4, -6],
        [18, 26, 10, -12, 0, 12, 30, 20],
    ]),
}

KING_EG = _from_visual([
    [-30, -20, -12, -8, -8, -12, -20, -30],
    [-18, -6, 2, 8, 8, 2, -6, -18],
    [-10, 4, 16, 22, 22, 16, 4, -10],
    [-6, 10, 24, 30, 30, 24, 10, -6],
    [-6, 10, 24, 30, 30, 24, 10, -6],
    [-10, 4, 16, 22, 22, 16, 4, -10],
    [-18, -6, 2, 8, 8, 2, -6, -18],
    [-30, -20, -12, -8, -8, -12, -20, -30],
])

KNIGHT_DELTAS = [(-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1)]
KING_DELTAS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
BISHOP_DIRS = [(-1, -1), (-1, 1), (1, -1), (1, 1)]
ROOK_DIRS = [(-1, 0), (1, 0), (0, -1), (0, 1)]
QUEEN_DIRS = BISHOP_DIRS + ROOK_DIRS

DEFAULT_OPENING_LINES = [
    "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6",
    "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6",
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3",
    "e2e4 c7c5 g1f3 b8c6 f1b5",
    "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5",
    "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5",
    "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4",
    "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7",
    "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3",
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6",
    "d2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3",
    "c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3",
    "g1f3 d7d5 d2d4 g8f6 c2c4",
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6",
    "e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4",
    "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 b8d7",
    "e2e4 e7e6 d2d4 d7d5 b1c3 f8b4",
    "e2e4 d7d6 d2d4 g8f6 b1c3 g7g6",
    "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4",
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8",
    "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7",
    "d2d4 g8f6 c2c4 c7c5 d4d5 b7b5",
]

STYLE_PRESETS = {
    "Human": {"max_depth": 3, "movetime_ms": 800, "multi_pv": 5},
    "Strong": {"max_depth": 4, "movetime_ms": 1200, "multi_pv": 4},
    "Max": {"max_depth": 5, "movetime_ms": 1800, "multi_pv": 3},
}

DEFAULT_PROFILE = {
    "version": 1,
    "engine": ENGINE_NAME,
    "engine_version": ENGINE_VERSION,
    "generation": 1,
    "created_at": "2026-12-17T00:00:00Z",
    "weights": dict(DEFAULT_WEIGHTS),
    "style": {
        "human_accuracy": 79,
        "human_slip_rate": 0.22,
        "max_inaccuracy_pawns": 0.85,
        "think_min_ms": 700,
        "think_max_ms": 2600,
        "book_temperature": 1.0,
    },
    "openings": [{"line": line, "weight": 20 + (i % 5) * 3} for i, line in enumerate(DEFAULT_OPENING_LINES)],
    "metrics": {"selfplay_games": 0, "tactical_score": 0, "fitness": 0, "generation": 1, "history": []},
}


# ---------------------------------------------------------------------------
# Formatting / calibration helpers
# ---------------------------------------------------------------------------
def format_eval(cp: Optional[int], mate: Optional[int], root_turn: bool) -> str:
    """Format score from White's perspective (matching the desktop UI)."""
    sign = 1 if root_turn == WHITE else -1
    if mate is not None:
        m = mate * sign
        return f"M{m}" if m > 0 else f"M-{abs(m)}"
    if cp is not None:
        val = (cp * sign) / 100.0
        return f"{val:+.2f}"
    return "0.00"


def score_to_line(score: int, root_turn: bool) -> Tuple[str, Optional[int], Optional[int]]:
    """Return (evaluation string, cp, mate) from a root-perspective score."""
    if abs(score) >= MATE_THRESHOLD:
        plies = MATE - abs(score)
        moves = max(1, (plies + 1) // 2)
        mate = moves if score > 0 else -moves
        return format_eval(None, mate, root_turn), None, mate
    cp = int(round(score))
    return format_eval(cp, None, root_turn), cp, None


def weights_of(profile: Optional[dict]) -> Dict[str, float]:
    w = dict(DEFAULT_WEIGHTS)
    if profile and isinstance(profile.get("weights"), dict):
        for k in w:
            try:
                val = float(profile["weights"].get(k, w[k]))
                if math.isfinite(val):
                    w[k] = max(0.25, min(2.5, val))
            except (TypeError, ValueError):
                pass
    return w


# ---------------------------------------------------------------------------
# Evaluation
# ---------------------------------------------------------------------------
def _piece_mobility(board64: List[int], sq: int, ptype: int, us: int) -> int:
    f, r = sq & 7, sq >> 3
    count = 0
    if ptype == KNIGHT:
        for df, dr in KNIGHT_DELTAS:
            nf, nr = f + df, r + dr
            if 0 <= nf < 8 and 0 <= nr < 8:
                p = board64[nr * 8 + nf]
                if p == 0 or (1 if p > 0 else -1) != us:
                    count += 1
        return count
    if ptype in (ROOK, QUEEN):
        for df, dr in ROOK_DIRS:
            nf, nr = f + df, r + dr
            while 0 <= nf < 8 and 0 <= nr < 8:
                p = board64[nr * 8 + nf]
                if p == 0:
                    count += 1
                else:
                    if (1 if p > 0 else -1) != us:
                        count += 1
                    break
                nf += df
                nr += dr
    if ptype in (BISHOP, QUEEN):
        for df, dr in BISHOP_DIRS:
            nf, nr = f + df, r + dr
            while 0 <= nf < 8 and 0 <= nr < 8:
                p = board64[nr * 8 + nf]
                if p == 0:
                    count += 1
                else:
                    if (1 if p > 0 else -1) != us:
                        count += 1
                    break
                nf += df
                nr += dr
    return count


# ---- Precomputed bitboard helpers for the evaluator ------------------------
FILE_MASKS = tuple(sum(1 << (r * 8 + f) for r in range(8)) for f in range(8))
ADJ_FILE_MASKS = tuple(
    sum(FILE_MASKS[g] for g in range(max(0, f - 1), min(8, f + 2)))
    for f in range(8)
)
PASSED_MASKS_W = [0] * 64
PASSED_MASKS_B = [0] * 64
SHIELD_W = [0] * 64
SHIELD_B = [0] * 64
SHIELD_W_FILES = [0] * 64
SHIELD_B_FILES = [0] * 64
for _sq in range(64):
    _f, _r = _sq & 7, _sq >> 3
    _pw = _pb = 0
    for _sq2 in range(64):
        _f2, _r2 = _sq2 & 7, _sq2 >> 3
        if abs(_f2 - _f) <= 1:
            if _r2 > _r:
                _pw |= 1 << _sq2
            if _r2 < _r:
                _pb |= 1 << _sq2
    PASSED_MASKS_W[_sq] = _pw
    PASSED_MASKS_B[_sq] = _pb
    for _df in (-1, 0, 1):
        _sf = _f + _df
        if not (0 <= _sf < 8):
            continue
        SHIELD_W_FILES[_sq] |= 1 << _sf
        SHIELD_B_FILES[_sq] |= 1 << _sf
        if _r + 1 < 8:
            SHIELD_W[_sq] |= 1 << ((_r + 1) * 8 + _sf)
        if _r - 1 >= 0:
            SHIELD_B[_sq] |= 1 << ((_r - 1) * 8 + _sf)

_MOBILITY_FACTOR = {KNIGHT: 4, BISHOP: 3, ROOK: 2, QUEEN: 1}
_PIECE_ORDER = (QUEEN, ROOK, BISHOP, KNIGHT, PAWN, KING)
_WEIGHT_KEYS = ("material", "pst", "mobility", "king_safety", "pawn_structure", "passed_pawns", "bishop_pair", "tempo")
_EVAL_TABLE_CACHE: Dict[tuple, list] = {}


def _eval_tables(weights: Dict[str, float]) -> list:
    key = tuple(round(float(weights[k]), 6) for k in _WEIGHT_KEYS)
    cached = _EVAL_TABLE_CACHE.get(key)
    if cached is not None:
        return cached
    wm, wp, wmob, wks, wps, wpp, wbp, wt = (weights[k] for k in _WEIGHT_KEYS)
    tables = []
    for ptype in (QUEEN, ROOK, BISHOP, KNIGHT, PAWN):
        base = MATERIAL[ptype] * wm
        white_tbl = tuple(base + PST[ptype][sq] * wp for sq in range(64))
        black_tbl = tuple(white_tbl[sq ^ 56] for sq in range(64))
        tables.append((ptype, white_tbl, black_tbl))
    kbase = MATERIAL[KING] * wm
    king_mg = tuple(kbase + PST[KING][sq] * wp for sq in range(64))
    king_eg = tuple(kbase + KING_EG[sq] * wp for sq in range(64))
    out = (tables, king_mg, king_eg, wmob, wks, wps, wpp, wbp, wt)
    if len(_EVAL_TABLE_CACHE) > 64:
        _EVAL_TABLE_CACHE.clear()
    _EVAL_TABLE_CACHE[key] = out
    return out


def _iter_bits(bb: int):
    while bb:
        lsb = bb & -bb
        yield lsb.bit_length() - 1
        bb ^= lsb


def evaluate_white(board: chess.Board, weights: Optional[dict] = None) -> float:
    """Static evaluation from White's perspective (centipawns)."""
    w = weights if weights is not None and "material" in weights else weights_of(weights)
    tables, king_mg, king_eg, wmob, wks, wps, wpp, wbp, wt = _eval_tables(w)

    white_occ = board.occupied_co[WHITE]
    black_occ = board.occupied_co[BLACK]
    wpawns = board.pawns & white_occ
    bpawns = board.pawns & black_occ
    wk = board.kings & white_occ
    bk = board.kings & black_occ
    w_king = wk.bit_length() - 1 if wk else -1
    b_king = bk.bit_length() - 1 if bk else -1

    phase = (board.knights | board.bishops).bit_count() + 2 * board.rooks.bit_count() + 4 * board.queens.bit_count()
    eg_factor = max(0.0, min(1.0, (24 - phase) / 24.0))

    white_score = 0.0
    black_score = 0.0
    white_mobility = 0
    black_mobility = 0

    attacks_mask = board.attacks_mask
    for ptype, white_tbl, black_tbl in tables:
        bb = board.pieces_mask(ptype, WHITE)
        factor = _MOBILITY_FACTOR.get(ptype, 0)
        while bb:
            lsb = bb & -bb
            sq = lsb.bit_length() - 1
            white_score += white_tbl[sq]
            if factor:
                white_mobility += (attacks_mask(sq) & ~white_occ).bit_count() * factor
            bb ^= lsb
        bb = board.pieces_mask(ptype, BLACK)
        while bb:
            lsb = bb & -bb
            sq = lsb.bit_length() - 1
            black_score += black_tbl[sq]
            if factor:
                black_mobility += (attacks_mask(sq) & ~black_occ).bit_count() * factor
            bb ^= lsb
    if w_king >= 0:
        white_score += king_mg[w_king] * (1.0 - eg_factor) + king_eg[w_king] * eg_factor
    if b_king >= 0:
        bsq = b_king ^ 56
        black_score += king_mg[bsq] * (1.0 - eg_factor) + king_eg[bsq] * eg_factor
    white_score += white_mobility * wmob
    black_score += black_mobility * wmob

    if (board.bishops & white_occ).bit_count() >= 2:
        white_score += 26 * wbp
    if (board.bishops & black_occ).bit_count() >= 2:
        black_score += 26 * wbp

    # Pawn structure: doubled, isolated and passed pawns via bitboards.
    for f in range(8):
        wcount = (wpawns & FILE_MASKS[f]).bit_count()
        if wcount:
            if wcount > 1:
                white_score -= (wcount - 1) * 11 * wps
            if not (wpawns & ADJ_FILE_MASKS[f] & ~FILE_MASKS[f]):
                white_score -= 12 * wps
        bcount = (bpawns & FILE_MASKS[f]).bit_count()
        if bcount:
            if bcount > 1:
                black_score -= (bcount - 1) * 11 * wps
            if not (bpawns & ADJ_FILE_MASKS[f] & ~FILE_MASKS[f]):
                black_score -= 12 * wps

    bb = wpawns
    while bb:
        lsb = bb & -bb
        sq = lsb.bit_length() - 1
        if not (bpawns & PASSED_MASKS_W[sq]):
            white_score += PASSED_BONUS[sq >> 3] * wpp
        bb ^= lsb
    bb = bpawns
    while bb:
        lsb = bb & -bb
        sq = lsb.bit_length() - 1
        if not (wpawns & PASSED_MASKS_B[sq]):
            black_score += PASSED_BONUS[7 - (sq >> 3)] * wpp
        bb ^= lsb

    # King safety: pawn shield + castled bonus in the middlegame.
    ks_factor = wks * (1.0 - eg_factor)
    if ks_factor > 0.0:
        if w_king >= 0:
            direct = (wpawns & SHIELD_W[w_king]).bit_count()
            files_mask = SHIELD_W_FILES[w_king]
            any_file = 0
            for f in range(8):
                if files_mask & (1 << f) and (wpawns & FILE_MASKS[f]):
                    any_file += 1
            shape = direct * 10 + max(0, any_file - direct) * 4
            if ((w_king >> 3) == 0) and ((w_king & 7) in (2, 6)):
                shape += 18
            white_score += shape * ks_factor
        if b_king >= 0:
            direct = (bpawns & SHIELD_B[b_king]).bit_count()
            files_mask = SHIELD_B_FILES[b_king]
            any_file = 0
            for f in range(8):
                if files_mask & (1 << f) and (bpawns & FILE_MASKS[f]):
                    any_file += 1
            shape = direct * 10 + max(0, any_file - direct) * 4
            if ((b_king >> 3) == 7) and ((b_king & 7) in (2, 6)):
                shape += 18
            black_score += shape * ks_factor

    tempo = 8.0 if board.turn == WHITE else -8.0
    return (white_score + tempo * wt) - black_score


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------
class _Searcher:
    def __init__(self, board: chess.Board, weights: Dict[str, float], deadline: float):
        self.board = board
        self.weights = weights
        self.deadline = deadline
        self.nodes = 0
        self.stopped = False
        self.killers: Dict[int, List[chess.Move]] = {}
        self.history: Dict[Tuple[bool, int, int], int] = {}
        self.pv_table: List[List[chess.Move]] = [[] for _ in range(MAX_PLY + 2)]
        self.pv_len = [0] * (MAX_PLY + 2)

    def eval_side(self) -> float:
        white = evaluate_white(self.board, self.weights)
        return white if self.board.turn == WHITE else -white

    def check_time(self) -> None:
        if self.deadline and (self.nodes & 255) == 0:
            if time.perf_counter() >= self.deadline:
                self.stopped = True

    def order_moves(self, moves: List[chess.Move], ply: int) -> List[chess.Move]:
        board = self.board
        killers = self.killers.get(ply, ())
        side = board.turn

        def key(mv: chess.Move) -> int:
            score = 0
            if board.is_capture(mv):
                victim = board.piece_at(mv.to_square)
                if victim is not None:
                    vtype = victim.piece_type
                elif board.is_en_passant(mv):
                    vtype = PAWN
                else:
                    vtype = PAWN
                attacker = board.piece_at(mv.from_square)
                atype = attacker.piece_type if attacker else PAWN
                score += 1000000 + MATERIAL[vtype] * 100 - MATERIAL[atype] * 10
            if mv.promotion:
                score += 900000 + mv.promotion * 100
            if mv == (killers[0] if len(killers) > 0 else None):
                score += 80000
            elif mv == (killers[1] if len(killers) > 1 else None):
                score += 70000
            score += self.history.get((side, mv.from_square, mv.to_square), 0)
            return score

        moves.sort(key=key, reverse=True)
        return moves

    def quiesce(self, alpha: int, beta: int, ply: int) -> int:
        self.nodes += 1
        self.check_time()
        if self.stopped:
            return 0
        self.pv_len[ply] = 0
        if ply >= MAX_PLY - 2:
            return int(self.eval_side())
        if self.board.halfmove_clock >= 100:
            return 0
        in_check = self.board.is_check()
        if not in_check:
            stand_pat = int(self.eval_side())
            if stand_pat >= beta:
                return beta
            if stand_pat > alpha:
                alpha = stand_pat
        else:
            stand_pat = -INF

        if in_check:
            moves = list(self.board.legal_moves)
        else:
            moves = list(self.board.generate_legal_captures())
            moves = [m for m in moves if m.promotion in (None, QUEEN)]
        if not moves:
            if in_check:
                return -MATE + ply
            return stand_pat if stand_pat != -INF else int(self.eval_side())

        # In check, search all evasions even at quiescence depth cap; limit check extension.
        if ply >= MAX_PLY - 8 and in_check:
            return int(self.eval_side())
        self.order_moves(moves, ply)
        best = -INF if in_check else stand_pat
        for mv in moves:
            self.board.push(mv)
            score = -self.quiesce(-beta, -alpha, ply + 1)
            self.board.pop()
            if self.stopped:
                return 0
            if score > best:
                best = score
            if score > alpha:
                alpha = score
                if score >= beta:
                    return beta
        return best

    def negamax(self, depth: int, alpha: int, beta: int, ply: int) -> int:
        self.pv_len[ply] = 0
        self.nodes += 1
        self.check_time()
        if self.stopped:
            return 0
        if ply >= MAX_PLY - 2:
            return int(self.eval_side())
        if ply > 0 and self.board.halfmove_clock >= 100:
            return 0
        in_check = self.board.is_check()
        if in_check and depth < 30:
            depth += 1
        if depth <= 0:
            return self.quiesce(alpha, beta, ply)

        moves = list(self.board.legal_moves)
        if not moves:
            return (-MATE + ply) if in_check else 0
        self.order_moves(moves, ply)
        us = self.board.turn
        alpha_orig = alpha
        best = -INF
        best_move: Optional[chess.Move] = None

        for idx, mv in enumerate(moves):
            is_capture = self.board.is_capture(mv)
            self.board.push(mv)
            if idx == 0:
                score = -self.negamax(depth - 1, -beta, -alpha, ply + 1)
            else:
                score = -self.negamax(depth - 1, -alpha - 1, -alpha, ply + 1)
                if not self.stopped and alpha < score < beta:
                    score = -self.negamax(depth - 1, -beta, -alpha, ply + 1)
            self.board.pop()
            if self.stopped:
                return 0
            if score > best:
                best = score
                best_move = mv
                if score > alpha:
                    alpha = score
                    child_len = self.pv_len[ply + 1]
                    child = self.pv_table[ply + 1][:child_len]
                    self.pv_table[ply] = [mv] + child[: MAX_PLY - 1]
                    self.pv_len[ply] = len(self.pv_table[ply])
                    if score >= beta:
                        if not is_capture:
                            kl = self.killers.setdefault(ply, [])
                            if not kl or kl[0] != mv:
                                if kl:
                                    kl[1:2] = kl[:1]
                                kl.insert(0, mv)
                                del kl[2:]
                            hk = (us, mv.from_square, mv.to_square)
                            self.history[hk] = min(20000, self.history.get(hk, 0) + depth * depth)
                        return beta

        if best_move is not None and self.pv_len[ply] == 0:
            self.pv_table[ply] = [best_move]
            self.pv_len[ply] = 1
        return best


def analyze_position(
    board: chess.Board,
    weights: Optional[Dict[str, float]] = None,
    max_depth: int = 3,
    movetime_ms: int = 800,
    multi_pv: int = 3,
    progress=None,
) -> Optional[dict]:
    """Raw iterative-deepening MultiPV analysis. Scores are root-side centipawns."""
    board = board.copy(stack=False)
    weights = weights_of({"weights": weights}) if weights is not None else weights_of(None)
    max_depth = max(1, min(MAX_DEPTH, int(max_depth or 3)))
    movetime_ms = max(20, int(movetime_ms or 800))
    multi_pv = max(1, min(5, int(multi_pv or 1)))
    root_moves = list(board.legal_moves)
    if not root_moves:
        return None
    multi_pv = min(multi_pv, len(root_moves))
    root_turn = board.turn
    started = time.perf_counter()
    deadline = started + movetime_ms / 1000.0
    searcher = _Searcher(board, weights, deadline)

    # Initial capture-first ordering.
    def root_order_key(mv: chess.Move) -> int:
        s = 0
        if board.is_capture(mv):
            victim = board.piece_at(mv.to_square)
            attacker = board.piece_at(mv.from_square)
            s += 100000 + (MATERIAL[victim.piece_type] if victim else MATERIAL[PAWN]) * 10
            if attacker is not None:
                s -= MATERIAL[attacker.piece_type]
        if mv.promotion:
            s += 90000 + mv.promotion * 100
        return s

    root_sorted = sorted(root_moves, key=root_order_key, reverse=True)
    ordered: List[dict] = []
    completed_depth = 0
    aborted = False

    # MultiPV at the root: search the best remaining root move with alpha-beta,
    # then exclude it and search again for the next line. This keeps full
    # alpha-beta pruning at the root (far faster than a full-window search per
    # root move) while still returning exact scores for the top lines.
    for depth in range(1, max_depth + 1):
        searcher.stopped = False
        prev_order = [entry["mv"] for entry in ordered] if ordered else []
        order = prev_order + [mv for mv in root_sorted if mv not in prev_order]
        excluded = set()
        iteration: List[dict] = []
        aborted_this_depth = False
        for _pv_idx in range(multi_pv):
            candidates = [mv for mv in order if mv not in excluded]
            if not candidates:
                break
            best_score = -INF
            best_mv: Optional[chess.Move] = None
            best_pv: List[str] = []
            alpha = -INF
            beta = INF
            for idx, mv in enumerate(candidates):
                if depth > 1 and time.perf_counter() >= deadline:
                    searcher.stopped = True
                    break
                board.push(mv)
                searcher.pv_len[1] = 0
                if idx == 0:
                    score = -searcher.negamax(depth - 1, -beta, -alpha, 1)
                else:
                    score = -searcher.negamax(depth - 1, -alpha - 1, -alpha, 1)
                    if not searcher.stopped and score > alpha:
                        score = -searcher.negamax(depth - 1, -beta, -alpha, 1)
                child_len = searcher.pv_len[1]
                child_pv = [m.uci() for m in searcher.pv_table[1][:child_len]]
                board.pop()
                if searcher.stopped:
                    break
                if score > best_score:
                    best_score = score
                    best_mv = mv
                    best_pv = [mv.uci()] + child_pv[:11]
                    if score > alpha:
                        alpha = score
            if searcher.stopped or best_mv is None:
                aborted_this_depth = True
                break
            iteration.append({"mv": best_mv, "score": best_score, "pv": best_pv, "evaluated": True})
            excluded.add(best_mv)
        if aborted_this_depth:
            aborted = True
            break
        ordered = iteration
        completed_depth = depth
        if progress:
            try:
                progress({
                    "depth": depth,
                    "nodes": searcher.nodes,
                    "lines": _format_lines(ordered[:multi_pv], root_turn),
                })
            except Exception:
                pass
        if ordered and abs(ordered[0]["score"]) >= MATE_THRESHOLD and depth >= min(2, max_depth):
            break
        if time.perf_counter() >= deadline:
            break

    if not ordered:
        ordered = [{"mv": mv, "score": 0, "pv": [mv.uci()], "evaluated": True} for mv in root_sorted[:multi_pv]]
        completed_depth = 0

    lines = _format_lines(ordered, root_turn)[:multi_pv]
    top_eval, top_cp, top_mate = score_to_line(ordered[0]["score"], root_turn)
    return {
        "fen": board.fen(),
        "bestMove": ordered[0]["mv"].uci(),
        "evaluation": top_eval,
        "cp": top_cp,
        "mate": top_mate,
        "depth": completed_depth,
        "nodes": searcher.nodes,
        "lines": lines,
        "rootScore": ordered[0]["score"],
        "turnWhite": root_turn == WHITE,
        "aborted": aborted,
        "elapsedMs": int(round((time.perf_counter() - started) * 1000)),
    }


def _format_lines(ordered: List[dict], root_turn: bool) -> List[dict]:
    out = []
    for it in ordered:
        ev, cp, mate = score_to_line(it["score"], root_turn)
        out.append({"moves": list(it["pv"]), "evaluation": ev, "cp": cp, "mate": mate, "score": it["score"]})
    return out


# ---------------------------------------------------------------------------
# Engine class
# ---------------------------------------------------------------------------
class SelfEngine:
    """Thread-safe Aurelia Self Engine with trained profile, book and calibration."""

    def __init__(self, profile: Optional[dict] = None, profile_path: Optional[Path] = None, threads: int = None, hash_mb: int = None):
        self._profile_path = Path(profile_path) if profile_path else _default_profile_path()
        self.profile: dict = self._load_profile(profile)
        self._book: Optional[Dict[str, List[dict]]] = None

    @staticmethod
    def _normalise_profile(profile: Optional[dict]) -> dict:
        base = json.loads(json.dumps(DEFAULT_PROFILE))
        if not isinstance(profile, dict):
            return base
        out = dict(base)
        for k, v in profile.items():
            if k not in ("weights", "style", "metrics", "openings"):
                out[k] = v
        out["weights"] = dict(DEFAULT_WEIGHTS)
        for k, v in (profile.get("weights") or {}).items():
            if k in out["weights"]:
                try:
                    val = float(v)
                    if math.isfinite(val):
                        out["weights"][k] = max(0.25, min(2.5, val))
                except (TypeError, ValueError):
                    pass
        out["style"] = dict(DEFAULT_PROFILE["style"])
        for k, v in (profile.get("style") or {}).items():
            out["style"][k] = v
        out["metrics"] = dict(DEFAULT_PROFILE["metrics"])
        out["metrics"].update(profile.get("metrics") or {})
        if not isinstance(out["metrics"].get("history"), list):
            out["metrics"]["history"] = []
        openings = profile.get("openings")
        if isinstance(openings, list) and openings:
            clean = []
            for entry in openings:
                if isinstance(entry, str):
                    clean.append({"line": entry, "weight": 20})
                elif isinstance(entry, dict) and entry.get("line"):
                    try:
                        weight = max(1.0, float(entry.get("weight", 20)))
                    except (TypeError, ValueError):
                        weight = 20.0
                    clean.append({"line": str(entry["line"]), "weight": weight})
            out["openings"] = clean or base["openings"]
        return out

    def _load_profile(self, profile: Optional[dict]) -> dict:
        if isinstance(profile, dict):
            return self._normalise_profile(profile)
        env_path = os.environ.get("BOARD_ASSIST_PROFILE")
        path = Path(env_path) if env_path else self._profile_path
        try:
            if path and path.exists():
                data = json.loads(path.read_text(encoding="utf-8"))
                return self._normalise_profile(data)
        except Exception:
            pass
        return self._normalise_profile(None)

    def set_profile(self, profile: dict) -> None:
        self.profile = self._normalise_profile(profile)
        self._book = None

    def reload_profile(self) -> dict:
        self.profile = self._load_profile(None)
        self._book = None
        return self.profile

    def close(self) -> None:
        """Compatibility no-op: the self engine owns no external process."""
        return None

    # ---- opening book ----
    def _get_book(self) -> Dict[str, List[dict]]:
        if self._book is not None:
            return self._book
        book: Dict[str, List[dict]] = {}
        for entry in self.profile.get("openings", []):
            line = entry.get("line", "")
            weight = max(1.0, float(entry.get("weight", 20) or 20))
            tokens = line.split()
            if not tokens:
                continue
            board = chess.Board()
            for uci in tokens:
                try:
                    mv = chess.Move.from_uci(uci)
                except ValueError:
                    break
                if mv not in board.legal_moves:
                    break
                key = board.board_fen() + (" w" if board.turn == WHITE else " b")
                arr = book.setdefault(key, [])
                found = next((e for e in arr if e["uci"] == uci), None)
                if found is not None:
                    found["weight"] += weight
                else:
                    arr.append({"uci": uci, "weight": weight})
                board.push(mv)
        self._book = book
        return book

    def book_candidates(self, board: chess.Board) -> List[dict]:
        if board.fullmove_number > 10:
            return []
        key = board.board_fen() + (" w" if board.turn == WHITE else " b")
        raw = self._get_book().get(key)
        if not raw:
            return []
        legal = {m.uci() for m in board.legal_moves}
        return [dict(e) for e in raw if e["uci"] in legal]

    # ---- style/calibration ----
    @staticmethod
    def _line_player_score(line: dict) -> float:
        """Line score in pawns from the root player's perspective."""
        mate = line.get("mate")
        if mate is not None:
            return 100.0 if mate > 0 else -100.0
        cp = line.get("cp")
        if cp is not None:
            return cp / 100.0
        # Fallback parse evaluation string (White perspective) is ambiguous here; treat 0.
        return 0.0

    @staticmethod
    def _win_pct(score_pawns: float) -> float:
        clamped = max(-15.0, min(15.0, score_pawns))
        return 50.0 + 50.0 * (2.0 / (1.0 + math.exp(-0.368208 * clamped)) - 1.0)

    @classmethod
    def _move_acc(cls, win_loss: float) -> float:
        return max(0.0, min(100.0, 103.1668 * math.exp(-0.04354 * max(0.0, win_loss)) - 3.1669))

    def _preset_for(self, play_style: str, max_depth: int, multi_lines: int) -> Tuple[int, int, int]:
        style = play_style if play_style in STYLE_PRESETS else "Human"
        preset = STYLE_PRESETS[style]
        depth = preset["max_depth"] if (max_depth is None or max_depth <= 0) else min(preset["max_depth"], max(1, int(max_depth)))
        movetime = preset["movetime_ms"]
        if style == "Human":
            search_pv = 5
        elif style == "Strong":
            search_pv = max(4, multi_lines)
        else:
            search_pv = max(3, min(5, multi_lines))
        return depth, movetime, max(1, min(5, search_pv))

    def _calibrate_lines(
        self,
        board: chess.Board,
        tracker,
        analysis: dict,
        play_style: str,
        multi_lines: int,
        forced_loss: bool = False,
        use_book: bool = True,
        rng: Optional[random.Random] = None,
    ) -> Tuple[dict, dict, str, float]:
        """Return (result dict to expose, chosen line, reason, chosen_accuracy)."""
        rng = rng or random.Random()
        lines = analysis["lines"]
        base_lines = lines
        chosen = lines[0]
        reason = "engine"
        chosen_acc = 100.0
        book_move = False
        candidates = self.book_candidates(board) if (use_book and not forced_loss) else []

        if forced_loss:
            worst = lines[-1]
            worst_score = float("inf")
            for line in lines:
                s = self._line_player_score(line)
                if s < worst_score:
                    worst_score = s
                    worst = line
            chosen = worst
            reason = "forced-loss"
            chosen_acc = 20.0
        elif candidates:
            weights = [max(1.0, c["weight"]) for c in candidates]
            uci = rng.choices([c["uci"] for c in candidates], weights=weights, k=1)[0]
            found = next((ln for ln in lines if ln["moves"] and ln["moves"][0] == uci), None)
            if found is not None:
                chosen = found
            else:
                top_ev, top_cp, top_mate = score_to_line(analysis["rootScore"], analysis["turnWhite"])
                chosen = {"moves": [uci], "evaluation": top_ev, "cp": top_cp, "mate": top_mate, "score": analysis["rootScore"]}
            book_move = True
            reason = "book"
        elif play_style == "Human" and not forced_loss and len(lines) > 1:
            style = self.profile.get("style", {})
            try:
                accuracy = max(55.0, min(96.0, float(style.get("human_accuracy", 79))))
            except (TypeError, ValueError):
                accuracy = 79.0
            try:
                max_drop = max(0.2, min(1.4, float(style.get("max_inaccuracy_pawns", 0.85))))
            except (TypeError, ValueError):
                max_drop = 0.85
            slip_rate = max(0.05, min(0.45, (100.0 - accuracy) / 85.0))
            best_score = self._line_player_score(lines[0])
            best_mate = lines[0].get("mate")
            is_mate_soon = best_mate is not None and 0 < best_mate <= 2
            if not is_mate_soon:
                pool = []
                for line in lines[1:]:
                    if line.get("mate") is not None and line["mate"] < 0:
                        continue
                    alt_score = self._line_player_score(line)
                    drop = best_score - alt_score
                    upper = min(max_drop, 0.75 if len(lines) > 2 else max_drop)
                    if 0.1 <= drop <= upper:
                        pool.append((line, drop))
                if pool and rng.random() < slip_rate:
                    pool.sort(key=lambda item: abs(item[1] - 0.32))
                    pick = pool[1] if (len(pool) > 1 and rng.random() < 0.25) else pool[0]
                    chosen = pick[0]
                    drop = pick[1]
                    wloss = max(0.0, self._win_pct(best_score) - self._win_pct(best_score - drop))
                    chosen_acc = self._move_acc(wloss)
                    reason = "human-inaccuracy"
        elif play_style == "Strong" and not forced_loss and len(lines) > 1:
            best_mate = lines[0].get("mate")
            if not (best_mate is not None and 0 < best_mate <= 2):
                best_score = self._line_player_score(lines[0])
                pool = []
                for line in lines[1:]:
                    if line.get("mate") is not None and line["mate"] < 0:
                        continue
                    drop = best_score - self._line_player_score(line)
                    if 0.08 <= drop <= 0.35:
                        pool.append((line, drop))
                if pool and rng.random() < 0.10:
                    pool.sort(key=lambda item: abs(item[1] - 0.2))
                    chosen = pool[0][0]
                    drop = pool[0][1]
                    wloss = max(0.0, self._win_pct(best_score) - self._win_pct(best_score - drop))
                    chosen_acc = self._move_acc(wloss)
                    reason = "strong-inaccuracy"

        rest = [ln for ln in base_lines if ln is not chosen]
        exposed = ([chosen] + rest)[: max(1, int(multi_lines))]
        if tracker is not None:
            fen_key = board.board_fen()
            if getattr(tracker, "acc_last_fen", "") != fen_key:
                tracker.acc_last_fen = fen_key
                tracker.acc_moves += 1
                tracker.acc_total += chosen_acc

        result = dict(analysis)
        result["lines"] = exposed
        result["bestMove"] = chosen["moves"][0] if chosen.get("moves") else analysis["bestMove"]
        result["evaluation"] = chosen.get("evaluation", analysis["evaluation"])
        result["cp"] = chosen.get("cp")
        result["mate"] = chosen.get("mate")
        result["reason"] = reason
        result["book"] = book_move
        return result, chosen, reason, chosen_acc

    def analyze(
        self,
        board: chess.Board,
        my_color: chess.Color,
        tracker,
        play_style: str = "Human",
        multi_lines: int = 1,
        max_depth: int = -1,
    ):
        """Desktop-compatible analysis returning engine.EvalResult."""
        from engine import EngineLine, EvalResult  # local import avoids circular import

        if board.is_game_over():
            return None
        if play_style not in STYLE_PRESETS:
            play_style = "Human"
        depth, movetime, search_pv = self._preset_for(play_style, max_depth, multi_lines)
        analysis = analyze_position(
            board,
            weights=self.profile.get("weights"),
            max_depth=depth,
            movetime_ms=movetime,
            multi_pv=search_pv,
        )
        if analysis is None or not analysis["lines"]:
            return None
        result, chosen, reason, _acc = self._calibrate_lines(
            board, tracker, analysis, play_style, multi_lines=max(1, int(multi_lines)),
            forced_loss=False, use_book=True, rng=random.Random(),
        )
        eval_lines = [
            EngineLine(moves=list(ln["moves"]), evaluation=ln["evaluation"], cp=ln.get("cp"), mate=ln.get("mate"))
            for ln in result["lines"] if ln.get("moves")
        ]
        if not eval_lines:
            return None
        return EvalResult(
            fen=board.fen(),
            turn=board.turn,
            depth=int(result.get("depth") or 0),
            evaluation=eval_lines[0].evaluation,
            lines=eval_lines,
            best_move=eval_lines[0].moves[0],
        )

    def choose_move(
        self,
        board_or_fen,
        play_style: str = "Human",
        forced_loss: bool = False,
        profile: Optional[dict] = None,
        max_depth: Optional[int] = None,
        movetime_ms: Optional[int] = None,
        multi_pv: Optional[int] = None,
        use_book: bool = True,
        rng: Optional[random.Random] = None,
        progress=None,
    ) -> Optional[dict]:
        """Choose a move using Aurelia's trained policy (used by cloud + tests)."""
        if isinstance(board_or_fen, chess.Board):
            board = board_or_fen.copy(stack=False)
        else:
            board = chess.Board(str(board_or_fen))
        if board.is_game_over():
            return None
        if play_style not in STYLE_PRESETS:
            play_style = "Human"
        if profile is not None:
            old_profile, old_book = self.profile, self._book
            self.profile = self._normalise_profile(profile)
            self._book = None
        else:
            old_profile = old_book = None
        try:
            preset = STYLE_PRESETS[play_style]
            depth = int(max_depth) if (max_depth is not None and int(max_depth) > 0) else preset["max_depth"]
            depth = max(1, min(MAX_DEPTH, depth))
            movetime = int(movetime_ms) if (movetime_ms is not None and int(movetime_ms) > 0) else preset["movetime_ms"]
            if forced_loss:
                search_pv = 5
            elif multi_pv is not None:
                search_pv = max(1, min(5, int(multi_pv)))
            else:
                search_pv = 5 if play_style == "Human" else (4 if play_style == "Strong" else 3)
            analysis = analyze_position(
                board,
                weights=self.profile.get("weights"),
                max_depth=depth,
                movetime_ms=movetime,
                multi_pv=search_pv,
                progress=progress,
            )
            if analysis is None or not analysis["lines"]:
                return None
            result, chosen, reason, _acc = self._calibrate_lines(
                board, None, analysis, play_style, multi_lines=search_pv,
                forced_loss=forced_loss, use_book=use_book, rng=rng or random.Random(),
            )
            return {
                "move": chosen["moves"][0],
                "pv": list(chosen["moves"]),
                "bestMove": analysis["bestMove"],
                "lines": result["lines"],
                "evaluation": chosen["evaluation"],
                "bestEvaluation": analysis["evaluation"],
                "cp": chosen.get("cp"),
                "mate": chosen.get("mate"),
                "depth": analysis["depth"],
                "nodes": analysis["nodes"],
                "elapsedMs": analysis["elapsedMs"],
                "style": play_style,
                "reason": reason,
                "book": reason == "book",
                "forcedLoss": bool(forced_loss),
            }
        finally:
            if profile is not None:
                self.profile, self._book = old_profile, old_book


def _default_profile_path() -> Path:
    env_path = os.environ.get("BOARD_ASSIST_PROFILE")
    if env_path:
        return Path(env_path)
    try:
        from paths import profile_path  # type: ignore
        return profile_path()
    except Exception:
        pass
    here = Path(__file__).resolve().parent
    candidates = [
        here / "assist" / "data" / "engine_profile.json",
        here.parent / "assist" / "data" / "engine_profile.json",
        here / "site" / "data" / "engine_profile.json",
        here.parent / "site" / "data" / "engine_profile.json",
        here / "data" / "engine_profile.json",
    ]
    for p in candidates:
        if p.exists():
            return p
    return candidates[-1]


def load_profile_file(path) -> dict:
    p = Path(path)
    if not p.exists():
        return json.loads(json.dumps(DEFAULT_PROFILE))
    return SelfEngine._normalise_profile(json.loads(p.read_text(encoding="utf-8")))


__all__ = [
    "SelfEngine", "ENGINE_NAME", "ENGINE_VERSION", "START_FEN",
    "DEFAULT_PROFILE", "DEFAULT_WEIGHTS", "DEFAULT_OPENING_LINES",
    "STYLE_PRESETS", "analyze_position", "evaluate_white", "score_to_line",
    "format_eval", "weights_of", "load_profile_file",
]
