"""Chess position tracker, evaluation dataclasses, and Aurelia Self Engine bridge.

The Lichess Cloud Eval client and Stockfish UCI solver were removed in the rebuild.
All evaluation/search now comes from the self-created engine in ``self_engine.py``.
"""
import math
import random
from dataclasses import dataclass
from typing import List, Optional, Tuple

import chess
import numpy as np
from chessimg2pos.v2.fen import CLASSES

STARTING_PLACEMENT = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"
CLASS_TO_IDX = {ch: idx for idx, ch in enumerate(CLASSES)}


def infer_castling_fen(placement: str) -> str:
    """Infer plausible castling availability from starting square occupancy."""
    b = chess.Board()
    b.set_board_fen(placement)
    rights = []
    if b.piece_at(chess.E1) == chess.Piece(chess.KING, chess.WHITE):
        if b.piece_at(chess.H1) == chess.Piece(chess.ROOK, chess.WHITE):
            rights.append("K")
        if b.piece_at(chess.A1) == chess.Piece(chess.ROOK, chess.WHITE):
            rights.append("Q")
    if b.piece_at(chess.E8) == chess.Piece(chess.KING, chess.BLACK):
        if b.piece_at(chess.H8) == chess.Piece(chess.ROOK, chess.BLACK):
            rights.append("k")
        if b.piece_at(chess.A8) == chess.Piece(chess.ROOK, chess.BLACK):
            rights.append("q")
    return "".join(rights) or "-"


def format_eval(cp: Optional[int], mate: Optional[int], turn: chess.Color) -> str:
    """Format score from White's perspective (matching Board Assist UI)."""
    sign = 1 if turn == chess.WHITE else -1
    if mate is not None:
        m = mate * sign
        return f"M{m}" if m > 0 else f"M-{abs(m)}"
    if cp is not None:
        val = (cp * sign) / 100.0
        return f"{val:+.2f}"
    return "0.00"


def eval_to_player_pawns(eval_str: str, player_color: chess.Color) -> float:
    if not eval_str:
        return 0.0
    if eval_str.startswith("M-"):
        num = -100.0
    elif eval_str.startswith("M"):
        num = 100.0
    else:
        try:
            num = float(eval_str)
        except ValueError:
            num = 0.0
    return num if player_color == chess.WHITE else -num


def compute_win_pct(score_pawns: float) -> float:
    clamped = max(-15.0, min(15.0, score_pawns))
    return 50.0 + 50.0 * (2.0 / (1.0 + math.exp(-0.368208 * clamped)) - 1.0)


def compute_move_acc(win_loss: float) -> float:
    return max(0.0, min(100.0, 103.1668 * math.exp(-0.04354 * max(0.0, win_loss)) - 3.1669))


@dataclass
class EngineLine:
    moves: List[str]
    evaluation: str
    cp: Optional[int] = None
    mate: Optional[int] = None


@dataclass
class EvalResult:
    fen: str
    turn: chess.Color
    depth: int
    evaluation: str
    lines: List[EngineLine]
    best_move: Optional[str]


class GameStateTracker:
    """Tracks board transitions across frames to maintain turn, castling, and en passant."""

    def __init__(self):
        self.board: Optional[chess.Board] = None
        self.turn_known = False
        self.last_placement: str = ""
        self.acc_moves: int = 0
        self.acc_total: float = 0.0
        self.acc_last_fen: str = ""
        self.game_target_acc: float = self._roll_target_acc()
        self._pending_placement: str = ""
        self._pending_count: int = 0

    @staticmethod
    def _roll_target_acc() -> float:
        r = random.random()
        if r < 0.15:
            return round(70 + random.random() * 4)
        if r > 0.82:
            return round(81 + random.random() * 4)
        return round(74 + random.random() * 7)

    def reset_acc(self) -> None:
        self.acc_moves = 0
        self.acc_total = 0.0
        self.acc_last_fen = ""
        self.game_target_acc = self._roll_target_acc()

    def update(
        self,
        placement: str,
        orientation: str,
        color_mode: str = "Auto",
        turn_mode: str = "Auto",
        sq_probs: Optional[np.ndarray] = None,
        color_grid: str = "",
        mean_confidence: float = 1.0,
        last_mover: Optional[str] = None,
    ) -> Tuple[chess.Board, chess.Color]:
        """Update tracked chess.Board from detected placement + probability likelihood."""
        my_color = (
            chess.WHITE
            if color_mode == "White"
            else chess.BLACK
            if color_mode == "Black"
            else (chess.BLACK if orientation == "black" else chess.WHITE)
        )

        if placement == STARTING_PLACEMENT:
            self.turn_known = True
            self._pending_placement = ""
            self._pending_count = 0
            if self.last_placement != STARTING_PLACEMENT or self.board is None:
                self.board = chess.Board()
                self.last_placement = placement
                self.reset_acc()
        elif self.board is not None and placement == self.last_placement:
            if not self.turn_known and last_mover in ("w", "b"):
                candidate = self.board.copy(stack=False)
                candidate.turn = last_mover == "b"
                if candidate.is_valid():
                    self.board = candidate
                    self.turn_known = True
            self._pending_placement = ""
            self._pending_count = 0
        elif self.board is not None:
            matched_move = self._find_transition_move(self.board, placement)
            if matched_move is not None:
                self.board.push(matched_move)
                self.turn_known = True
                self.last_placement = self.board.board_fen()
                self._pending_placement = ""
                self._pending_count = 0
            else:
                flipped = self.board.copy(stack=False)
                flipped.turn = not flipped.turn
                flipped.ep_square = None
                matched_alt = self._find_transition_move(flipped, placement)
                if matched_alt is not None:
                    flipped.push(matched_alt)
                    self.board = flipped
                    self.turn_known = True
                    self.last_placement = self.board.board_fen()
                    self._pending_placement = ""
                    self._pending_count = 0
                elif sq_probs is not None and color_grid:
                    # 3D / occluded board fallback: match legal move by occupancy-color + sq_probs likelihood
                    prob_mv = self._match_move_by_probs(self.board, sq_probs, color_grid)
                    if prob_mv is not None:
                        self.board.push(prob_mv)
                        self.turn_known = True
                        self.last_placement = self.board.board_fen()
                        self._pending_placement = ""
                        self._pending_count = 0
                    else:
                        if placement == self._pending_placement:
                            self._pending_count += 1
                        else:
                            self._pending_placement = placement
                            self._pending_count = 1
                        if mean_confidence >= 0.94 or self._pending_count >= 2:
                            self._init_arbitrary(placement, my_color, turn_mode, last_mover=last_mover)
                            self._pending_placement = ""
                            self._pending_count = 0
                else:
                    if placement == self._pending_placement:
                        self._pending_count += 1
                    else:
                        self._pending_placement = placement
                        self._pending_count = 1
                    if mean_confidence >= 0.94 or self._pending_count >= 2:
                        self._init_arbitrary(placement, my_color, turn_mode, last_mover=last_mover)
                        self._pending_placement = ""
                        self._pending_count = 0
        else:
            self._init_arbitrary(placement, my_color, turn_mode, last_mover=last_mover)
            self._pending_placement = ""
            self._pending_count = 0

        # Apply explicit turn override if requested
        out_board = self.board.copy(stack=False)
        if turn_mode == "White":
            out_board.turn = chess.WHITE
            out_board.ep_square = None
            self.board = out_board.copy(stack=False)
        elif turn_mode == "Black":
            out_board.turn = chess.BLACK
            out_board.ep_square = None
            self.board = out_board.copy(stack=False)

        # Ensure turn is consistent if the non-side-to-move king is in check
        if turn_mode == "Auto" and not out_board.is_valid():
            alt = out_board.copy(stack=False)
            alt.turn = not alt.turn
            alt.ep_square = None
            if alt.is_valid():
                out_board = alt
                self.board = alt.copy(stack=False)
                self.turn_known = True
        if turn_mode != "Auto":
            self.turn_known = out_board.is_valid()

        return out_board, my_color

    @staticmethod
    def _find_transition_move(board: chess.Board, target_placement: str) -> Optional[chess.Move]:
        for mv in board.legal_moves:
            board.push(mv)
            p = board.board_fen()
            board.pop()
            if p == target_placement:
                return mv
        return None

    @staticmethod
    def _board_to_color_grid(board: chess.Board) -> str:
        chars = []
        for rank in range(7, -1, -1):
            for file in range(8):
                pc = board.piece_at(chess.square(file, rank))
                if pc is None:
                    chars.append(".")
                elif pc.color == chess.WHITE:
                    chars.append("W")
                else:
                    chars.append("B")
        return "".join(chars)

    @staticmethod
    def _score_board_against_probs(board: chess.Board, sq_probs: np.ndarray, obs_colors: str) -> float:
        score = 0.0
        for rank in range(7, -1, -1):
            row = 7 - rank
            for file in range(8):
                idx64 = row * 8 + file
                pc = board.piece_at(chess.square(file, rank))
                sym = "1" if pc is None else pc.symbol()
                c_idx = CLASS_TO_IDX.get(sym, 0)
                score += math.log(max(1e-4, float(sq_probs[idx64, c_idx])))
                exp_col = "." if pc is None else ("W" if pc.color == chess.WHITE else "B")
                if exp_col == obs_colors[idx64]:
                    score += 0.85
        return score

    @classmethod
    def _match_move_by_probs(
        cls, board: chess.Board, sq_probs: np.ndarray, obs_colors: str
    ) -> Optional[chess.Move]:
        """Match a legal move on 3D boards where piece identity is noisy but occupancy changed."""
        cur_colors = cls._board_to_color_grid(board)
        # Only attempt transition if at least one square changed color/occupancy
        diffs = sum(1 for a, b in zip(cur_colors, obs_colors) if a != b)
        if diffs == 0:
            return None

        stay_score = cls._score_board_against_probs(board, sq_probs, obs_colors)
        best_mv: Optional[chess.Move] = None
        best_score = stay_score

        for mv in board.legal_moves:
            board.push(mv)
            cand_colors = cls._board_to_color_grid(board)
            # Require the destination square to match observed moving side (or board score gain)
            sc = cls._score_board_against_probs(board, sq_probs, obs_colors)
            board.pop()
            if sc > best_score and cand_colors == obs_colors:
                best_score = sc
                best_mv = mv

        # Require a clear margin over staying in place so hand hover noise doesn't advance state
        if best_mv is not None and (best_score - stay_score) >= 1.4:
            return best_mv
        return None

    def _init_arbitrary(
        self,
        placement: str,
        my_color: chess.Color,
        turn_mode: str,
        last_mover: Optional[str] = None,
    ) -> None:
        b = chess.Board()
        b.set_board_fen(placement)
        b.castling_rights = chess.BB_EMPTY
        b.ep_square = None

        self.turn_known = True
        if turn_mode == "White":
            b.turn = chess.WHITE
        elif turn_mode == "Black":
            b.turn = chess.BLACK
        else:
            # Check which side is in check first; only the side in check can be to move
            b.turn = chess.WHITE
            w_valid = b.is_valid()
            b.turn = chess.BLACK
            b_valid = b.is_valid()
            if w_valid and not b_valid:
                b.turn = chess.WHITE
            elif b_valid and not w_valid:
                b.turn = chess.BLACK
            elif last_mover == "w":
                b.turn = chess.BLACK
            elif last_mover == "b":
                b.turn = chess.WHITE
            else:
                b.turn = my_color
                self.turn_known = False

        self.board = b
        self.last_placement = placement
        self.reset_acc()


from self_engine import ENGINE_NAME, ENGINE_VERSION, SelfEngine  # noqa: E402,F401

__all__ = [
    "STARTING_PLACEMENT", "CLASS_TO_IDX", "infer_castling_fen", "format_eval",
    "eval_to_player_pawns", "compute_win_pct", "compute_move_acc", "EngineLine",
    "EvalResult", "GameStateTracker", "SelfEngine", "ENGINE_NAME", "ENGINE_VERSION",
]
