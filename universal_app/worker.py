"""Background screen scanner, board tracker, Aurelia Self Engine evaluation, and auto-play worker."""
import threading
import time
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from typing import Callable, List, Optional

import chess
import mss
import numpy as np
from PIL import Image
from PyQt6.QtCore import QThread, pyqtSignal

from engine import CLASS_TO_IDX, EvalResult, GameStateTracker, SelfEngine
from mouse_control import AutoPlayer
from vision import BoardDetector, DetectedBoard, board_is_obstructed

ARROW_COLORS = ("#7c93ff", "#5ad1c8", "#e9c46a", "#f472b6", "#fb923c")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass
class SolverConfig:
    running: bool = False
    play_style: str = "Human"       # "Human", "Strong", "Max"
    board_orientation: str = "Auto"   # bottom of the visible board
    color_mode: str = "Auto"        # "Auto", "White", "Black"
    turn_mode: str = "Auto"         # "Auto", "White", "Black"
    only_my_turn: bool = True
    multi_lines: int = 3
    max_depth: int = -1             # -1 = auto/unlimited
    monitor_index: int = 0          # 0 = all monitors, 1..N = specific monitor
    auto_play: bool = False          # Auto Mode: click the engine move on screen
    move_method: str = "Click"      # "Click" (click source + dest) or "Drag"


@dataclass
class AutoMoveContext:
    """Cached evaluation details used to (re)try automatic move execution."""

    best_move: str
    fen: str
    board_turn: bool
    my_color: bool
    eval_str: str
    depth_str: str
    conf: float


class AutoMoveGate:
    """Debounces auto-play so one detected move is clicked at most a couple of times.

    A click can be sent successfully but not register (e.g. promotion dialog or a
    missed board focus). Retrying is useful, but endlessly clicking the same stale
    position is dangerous. This gate allows a limited number of attempts per
    (FEN, move) pair and only one attempt per retry window.
    """

    def __init__(self, max_attempts: int = 2, retry_delay: float = 1.35):
        self._max_attempts = max(1, int(max_attempts))
        self._retry_delay = float(retry_delay)
        self._key: Optional[tuple] = None
        self._attempts = 0
        self._last_attempt = -1e9
        self._gave_up = False
        self._exhausted_reported = False

    def reset(self) -> None:
        self._key = None
        self._attempts = 0
        self._last_attempt = -1e9
        self._gave_up = False
        self._exhausted_reported = False

    def _reset_for_key(self, key: tuple) -> None:
        self._key = key
        self._attempts = 0
        self._last_attempt = -1e9
        self._gave_up = False
        self._exhausted_reported = False

    def claim(self, key: tuple, now: float) -> str:
        """Return 'ok', 'wait', 'blocked', or 'exhausted' for an attempted move."""
        if key != self._key:
            self._reset_for_key(key)
        if self._gave_up:
            return "blocked"
        if self._attempts >= self._max_attempts:
            return "exhausted"
        if self._attempts > 0 and (now - self._last_attempt) < self._retry_delay:
            return "wait"
        self._attempts += 1
        self._last_attempt = now
        return "ok"

    def give_up(self) -> None:
        self._gave_up = True

    def take_exhausted_notice(self) -> bool:
        if self._exhausted_reported:
            return False
        self._exhausted_reported = True
        return True


class ScreenWorker(QThread):
    """Continuously monitors screens for any 2D chessboard and computes/plays moves."""

    overlay_updated = pyqtSignal(object, str, object)  # corners, orientation, lines
    overlay_cleared = pyqtSignal()
    status_updated = pyqtSignal(dict)

    def __init__(self, detector: BoardDetector, auto_player: Optional[AutoPlayer] = None):
        super().__init__()
        self._detector = detector
        self._tracker = GameStateTracker()
        self._solver = SelfEngine()
        self._auto_player = auto_player if auto_player is not None else AutoPlayer()
        self._cfg_lock = threading.Lock()
        self._position_lock = threading.RLock()
        self._cfg = SolverConfig()
        self._config_dirty = False
        self._stop_flag = False

        # Locked board state
        self._locked_mon_idx: Optional[int] = None
        self._locked_mon_rect: Optional[dict] = None
        self._locked_corners: Optional[List[List[float]]] = None  # screen-absolute
        self._last_thumb: Optional[np.ndarray] = None
        self._last_relocate_ts: float = 0.0
        self._last_classify_ts: float = 0.0
        self._last_eval_key: Optional[tuple] = None
        self._visible_position: Optional[chess.Board] = None
        self._locked_orientation: Optional[str] = None
        self._ema_probs: Optional[np.ndarray] = None
        self._missed_frames: int = 0

        # Latest analysis / move history (streamed to the embedded site dashboard)
        self._last_lines: List[dict] = []
        self._last_arrows: List[dict] = []
        self._move_history: List[str] = []
        self._last_move_uci: str = ""
        self._prev_board: Optional[chess.Board] = None

        # Auto-play debounce state
        self._auto_gate = AutoMoveGate()
        self._auto_ctx: Optional[AutoMoveContext] = None

        # Status dedupe/heartbeat throttle (prevents flooding the dashboard bridge)
        self._last_status_sig = None
        self._last_status_time = 0.0
        self._freefall_note: str = "Ready"

    def set_freefall_note(self, note: str) -> None:
        self._freefall_note = str(note or "Ready")

    def current_board(self) -> Optional[chess.Board]:
        position = self._visible_position
        return position.copy(stack=False) if position is not None else None

    def _clear_suggestion(self, state: str) -> None:
        self._last_eval_key = None
        self._visible_position = None
        self._last_lines = []
        self._last_arrows = []
        self._auto_ctx = None
        self.overlay_cleared.emit()
        self._emit_status(state=state, moves=[])

    @staticmethod
    def _reorient(det: DetectedBoard) -> DetectedBoard:
        placement = "/".join(row[::-1] for row in reversed(det.fen_placement.split("/")))
        return replace(
            det, fen_placement=placement, orientation="black" if det.orientation == "white" else "white",
            sq_probs=det.sq_probs[::-1] if det.sq_probs is not None else None,
            color_grid=det.color_grid[::-1], visible_squares=det.visible_squares[::-1],
        )

    @staticmethod
    def _placement_matches_visible(board: chess.Board, det: DetectedBoard) -> bool:
        """Check that every visible square agrees with ``board``."""
        if det.sq_probs is None or len(det.visible_squares) != 64:
            return False
        for index in range(64):
            if not det.visible_squares[index]:
                continue
            square = chess.square(index % 8, 7 - index // 8)
            piece = board.piece_at(square)
            sym = piece.symbol() if piece else "1"
            prob = float(det.sq_probs[index, CLASS_TO_IDX[sym]])
            if prob < 0.48 and (len(det.color_grid) != 64 or det.color_grid[index] != ("." if piece is None else ("W" if piece.color else "B"))):
                return False
        return True

    def _recover_occluded_placement(self, det: DetectedBoard) -> Optional[str]:
        """Recover exact placement from visible squares when a tracked board is slightly covered."""
        tracked = self._tracker.board
        if tracked is None or len(det.visible_squares) != 64:
            return None
        if sum(1 for v in det.visible_squares if v) < 48:
            return None
        if self._placement_matches_visible(tracked, det):
            return tracked.board_fen()

        matches = []
        trial = tracked.copy(stack=False)
        for mv in tracked.legal_moves:
            from_idx = (7 - chess.square_rank(mv.from_square)) * 8 + chess.square_file(mv.from_square)
            to_idx = (7 - chess.square_rank(mv.to_square)) * 8 + chess.square_file(mv.to_square)
            if not (det.visible_squares[from_idx] and det.visible_squares[to_idx]):
                continue
            trial.push(mv)
            if self._placement_matches_visible(trial, det):
                matches.append(trial.board_fen())
            trial.pop()
            if len(matches) > 1:
                return None
        return matches[0] if len(matches) == 1 else None

    def _orient_board(self, det: DetectedBoard, cfg: SolverConfig) -> DetectedBoard:
        if det.orientation not in ("white", "black"):
            return det
        if cfg.board_orientation in ("White", "Black"):
            choice = det if cfg.board_orientation.lower() == det.orientation else self._reorient(det)
            return replace(choice, ori_confidence=1.0)

        alternative = self._reorient(det)
        current = self._tracker.board

        def evidence(candidate: DetectedBoard) -> int:
            placement = candidate.fen_placement
            if placement == chess.STARTING_BOARD_FEN:
                return 3
            if current is None:
                return 0
            if placement == current.board_fen():
                return 2
            # At a board flip, the recognized piece placement still has to be either
            # the last confirmed board or an exact legal transition from it.
            trial = current.copy(stack=False)
            return int(GameStateTracker._find_transition_move(trial, placement) is not None)

        first, second = evidence(det), evidence(alternative)
        if first == second:
            if current is not None and self._locked_orientation in ("white", "black"):
                choice = det if det.orientation == self._locked_orientation else alternative
                return replace(choice, ori_confidence=max(choice.ori_confidence, 0.90))
            if det.ori_confidence < 0.90 and det.sq_probs is not None:
                from vision import _orientation_spatial_score
                sc_det = _orientation_spatial_score(det.sq_probs, "white")
                sc_alt = _orientation_spatial_score(alternative.sq_probs, "white")
                if sc_alt - sc_det >= 5.0:
                    return replace(alternative, ori_confidence=0.90)
            return det
        choice = det if first > second else alternative
        return replace(choice, ori_confidence=max(choice.ori_confidence, 0.94))

    def _verify_position(self, det: DetectedBoard, cfg: SolverConfig):
        placement = det.fen_placement
        occluded = board_is_obstructed(det.visible_squares)
        if occluded:
            recovered = self._recover_occluded_placement(det)
            if recovered is None:
                return None, None, "Board partly covered. Clear the board view."
            placement = recovered
        if det.orientation not in ("white", "black") or det.ori_confidence < 0.60:
            return None, None, "Board direction uncertain. Select who is at the bottom under Board."
        raw = chess.Board(None)
        try:
            raw.set_board_fen(placement)
        except ValueError:
            return None, None, "Board position unreadable"

        if not occluded and det.sq_probs is not None and len(det.color_grid) == 64:
            observed = GameStateTracker._board_to_color_grid(raw)
            for index, (expected, candidate) in enumerate(zip(observed, det.color_grid)):
                if expected == candidate:
                    continue
                square = chess.square(index % 8, 7 - index // 8)
                piece = raw.piece_at(square)
                expected_prob = det.sq_probs[index, CLASS_TO_IDX[piece.symbol() if piece else "1"]]
                if expected_prob < 0.22:
                    return None, None, "Visible pieces disagree with the position"

        board, my_color = self._tracker.update(
            placement, det.orientation, color_mode=cfg.color_mode, turn_mode=cfg.turn_mode,
            mean_confidence=det.mean_confidence, last_mover=det.last_mover,
        )
        if board.board_fen() != placement or not board.is_valid():
            return None, my_color, "Checking the visible position"
        if not self._tracker.turn_known:
            return None, my_color, "Turn unconfirmed. Select White or Black in Turn."
        self._visible_position = board.copy(stack=False)
        self._locked_orientation = det.orientation
        return board, my_color, ""

    @staticmethod
    def _visible_move(board: chess.Board, det: DetectedBoard, move: chess.Move) -> bool:
        if move not in board.legal_moves:
            return False
        for square in (move.from_square, move.to_square):
            rank, file = chess.square_rank(square), chess.square_file(square)
            index = (7 - rank) * 8 + file
            if det.visible_squares and not det.visible_squares[index]:
                return False
            if det.sq_probs is not None:
                piece = board.piece_at(square)
                probability = det.sq_probs[index, CLASS_TO_IDX[piece.symbol() if piece else "1"]]
                if probability < 0.52:
                    return False
        return True

    def _confirmed_result(self, board: chess.Board, det: DetectedBoard, result: Optional[EvalResult]):
        if result is None or result.fen != board.fen():
            return None
        lines = []
        for line in result.lines:
            verified = []
            position = board.copy(stack=False)
            for uci in line.moves:
                try:
                    move = chess.Move.from_uci(uci)
                except (TypeError, ValueError):
                    break
                if move not in position.legal_moves or not verified and not self._visible_move(board, det, move):
                    break
                verified.append(move.uci())
                position.push(move)
            if verified:
                lines.append(replace(line, moves=verified))
        if not lines:
            return None
        return replace(result, lines=lines, best_move=lines[0].moves[0], evaluation=lines[0].evaluation)

    @staticmethod
    def _thumbnail(image: Image.Image) -> np.ndarray:
        return np.asarray(image.resize((96, 96), Image.BILINEAR), dtype=np.int16)

    @staticmethod
    def _picture_changed(before: np.ndarray, after: np.ndarray) -> bool:
        delta = np.abs(before - after)
        tiles = delta.reshape(8, 12, 8, 12, 3).mean(axis=(1, 3, 4))
        return float(delta.mean()) > 1.5 or float(tiles.max()) > 6.0

    def _frame_reference(self, image: Image.Image, origin: dict, corners):
        xs, ys = zip(*corners)
        x0 = max(origin["left"], int(min(xs)))
        y0 = max(origin["top"], int(min(ys)))
        x1 = min(origin["left"] + image.width, int(max(xs)))
        y1 = min(origin["top"] + image.height, int(max(ys)))
        rect = {"left": x0, "top": y0, "width": x1 - x0, "height": y1 - y0}
        tile = image.crop((x0 - origin["left"], y0 - origin["top"], x1 - origin["left"], y1 - origin["top"]))
        return rect, self._thumbnail(tile)

    def _frame_current(self, reference, sct: Optional[mss.MSS] = None) -> bool:
        rect, before = reference
        if sct is None:
            with mss.MSS() as capture:
                return self._frame_current(reference, capture)
        return not self._picture_changed(before, self._thumbnail(self._grab_pil(sct, rect)))

    def _scan_once_sync(self, cfg: SolverConfig) -> Optional[tuple]:
        """Synchronously capture screen, lock onto a board, and evaluate it."""
        with mss.MSS() as sct:
            monitors = sct.monitors
            if len(monitors) <= 1:
                return None
            if 1 <= cfg.monitor_index < len(monitors):
                targets = [(cfg.monitor_index, monitors[cfg.monitor_index])]
            else:
                targets = list(enumerate(monitors[1:], start=1))
            for mon_idx, mon in targets:
                screen_img = self._grab_pil(sct, mon)
                det = self._detector.detect_on_image(screen_img)
                if det is not None:
                    abs_corners = [[c[0] + mon["left"], c[1] + mon["top"]] for c in det.corners]
                    self._locked_mon_idx = mon_idx
                    self._locked_mon_rect = mon
                    self._locked_corners = abs_corners
                    self._last_relocate_ts = time.perf_counter()
                    self._last_thumb = None
                    self._missed_frames = 0
                    return det, abs_corners, self._frame_reference(screen_img, mon, abs_corners)
        return None

    def _fresh_position(self, cfg: SolverConfig):
        found = self._scan_once_sync(cfg)
        if found is None:
            self._reset_lock()
            self._clear_suggestion("No chessboard visible")
            return None, "No chessboard visible."
        det, corners, reference = found
        det = self._orient_board(det, cfg)
        board, my_color, error = self._verify_position(det, cfg)
        if board is None or not self._frame_current(reference):
            error = error or "Board changed. Wait for it to settle."
            self._clear_suggestion(error)
            return None, error
        return (det, corners, reference, board, my_color), ""

    def analyze_for_freefall(self) -> dict:
        """Analyze a freshly captured board and publish only moves that still match it."""
        with self._position_lock:
            return self._analyze_for_freefall()

    def _analyze_for_freefall(self) -> dict:
        cfg = self.get_config()
        snapshot, error = self._fresh_position(cfg)
        if snapshot is None:
            return {"ok": False, "message": error}
        result, error = self._analyze_snapshot(cfg, snapshot)
        if result is None:
            return {"ok": False, "message": error}
        return result

    def _analyze_snapshot(self, cfg, snapshot):
        det, corners, reference, board, my_color = snapshot
        result = self._confirmed_result(board, det, self._solver.analyze(
            board=board, my_color=my_color, tracker=self._tracker,
            play_style=cfg.play_style, multi_lines=cfg.multi_lines, max_depth=cfg.max_depth,
        ))
        if not self._frame_current(reference):
            self._clear_suggestion("Board changed. Checking again.")
            return None, "Board changed. Wait for it to settle."
        if result is None:
            message = "Game over." if board.is_game_over() else "No move could be verified on the visible board."
            self._clear_suggestion(message)
            return None, message
        self._last_lines = self._lines_payload(result)
        self._last_arrows = self._arrows_payload(self._last_lines)
        best = result.best_move
        san = board.san(chess.Move.from_uci(best))
        turn = "White" if board.turn else "Black"
        side = "White" if my_color else "Black"
        self.overlay_updated.emit(corners, det.orientation, result.lines)
        self._emit_status(state=f"Freefall Ready ({side})", best_move=best, eval_str=result.evaluation,
                          depth=str(result.depth), fen=board.fen(), turn=turn, orientation=side, conf=det.mean_confidence)
        return {"ok": True, "best_move": best, "san": san, "eval": result.evaluation, "depth": result.depth,
                "fen": board.fen(), "corners": corners, "orientation": det.orientation,
                "message": f"Best: {san} ({best}) | Eval {result.evaluation} (D{result.depth})"}, ""

    def _play_snapshot(self, cfg, snapshot, uci: str) -> str:
        det, corners, reference, board, my_color = snapshot
        if board.turn != my_color:
            return "Waiting for your turn."
        text = str(uci or "").strip()
        try:
            move = chess.Move.from_uci(text.lower())
        except ValueError:
            try:
                move = board.parse_san(text)
            except ValueError:
                return f"Invalid or illegal move: {uci}"
        if not self._visible_move(board, det, move):
            return f"Cannot verify {uci} on the visible board."
        if not self._frame_current(reference):
            self._clear_suggestion("Board changed. Checking again.")
            return "Board changed. Wait for it to settle."
        method = "Drag" if str(cfg.move_method).lower().startswith("d") else "Click"
        result = self._auto_player.play_move(corners, det.orientation, move.uci(), method=method)
        return f"Played {board.san(move)} ({move.uci()})" if result.ok else f"Move failed: {result.reason}"

    def play_uci_on_locked_board(self, uci: str) -> str:
        with self._position_lock:
            cfg = self.get_config()
            snapshot, error = self._fresh_position(cfg)
            return self._play_snapshot(cfg, snapshot, uci) if snapshot is not None else error

    def play_cached_best_move(self) -> str:
        with self._position_lock:
            cfg = self.get_config()
            snapshot, error = self._fresh_position(cfg)
            if snapshot is None:
                return error
            if snapshot[3].turn != snapshot[4]:
                return "Waiting for your turn."
            result, error = self._analyze_snapshot(cfg, snapshot)
            return self._play_snapshot(cfg, snapshot, result["best_move"]) if result is not None else error

    def update_config(self, **kwargs) -> None:
        with self._cfg_lock:
            for k, v in kwargs.items():
                if hasattr(self._cfg, k):
                    setattr(self._cfg, k, v)
            self._config_dirty = True

    def get_config(self) -> SolverConfig:
        with self._cfg_lock:
            return SolverConfig(**self._cfg.__dict__)

    def stop_worker(self) -> None:
        self._stop_flag = True
        self.wait(6000)
        self._solver.close()

    def _reset_lock(self) -> None:
        self._locked_mon_idx = None
        self._locked_mon_rect = None
        self._locked_corners = None
        self._last_thumb = None
        self._last_eval_key = None
        self._visible_position = None
        self._locked_orientation = None
        self._ema_probs = None
        self._tracker = GameStateTracker()
        self._missed_frames = 0
        self._last_lines = []
        self._last_arrows = []
        self._move_history = []
        self._last_move_uci = ""
        self._prev_board = None
        self._auto_gate.reset()
        self._auto_ctx = None

    def _interruptible_sleep(self, seconds: float) -> None:
        end = time.perf_counter() + max(0.0, seconds)
        while not self._stop_flag:
            remaining = end - time.perf_counter()
            if remaining <= 0:
                break
            time.sleep(min(0.04, remaining))

    @staticmethod
    def _grab_pil(sct: mss.MSS, rect: dict) -> Image.Image:
        shot = sct.grab(rect)
        return Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")

    def _emit_status(
        self,
        state: str,
        best_move: str = "-",
        eval_str: str = "-",
        depth: str = "-",
        fen: str = "",
        turn: str = "-",
        orientation: str = "-",
        conf: float = 0.0,
        lines: Optional[List[dict]] = None,
        preview_arrows: Optional[List[dict]] = None,
        moves: Optional[List[str]] = None,
    ) -> None:
        cfg = self.get_config()
        lines_list = list(self._last_lines if lines is None else lines)
        arrows_list = list(self._last_arrows if preview_arrows is None else preview_arrows)
        moves_list = list(self._move_history if moves is None else moves)
        payload = {
            "state": state,
            "best_move": best_move,
            "eval": eval_str,
            "depth": depth,
            "fen": fen,
            "turn": turn,
            "orientation": orientation,
            "conf": conf,
            "running": bool(cfg.running),
            "auto": bool(cfg.auto_play),
            "style": cfg.play_style,
            "lines": lines_list,
            "preview_arrows": arrows_list,
            "moves": moves_list,
            "last_move": self._last_move_uci,
            "freefall": self._freefall_note,
            "updated_at": _now_iso(),
        }
        sig = (
            state, best_move, eval_str, depth, fen, turn, orientation,
            round(float(conf or 0.0), 3), bool(cfg.running), bool(cfg.auto_play), cfg.play_style,
            self._last_move_uci,
            tuple((tuple(l.get("moves") or ()), l.get("evaluation")) for l in lines_list),
            tuple((a.get("uci"), a.get("color")) for a in arrows_list),
            tuple(moves_list),
        )
        now = time.perf_counter()
        if sig == self._last_status_sig and (now - self._last_status_time) < 2.0:
            return
        self._last_status_sig = sig
        self._last_status_time = now
        self.status_updated.emit(payload)

    @staticmethod
    def _lines_payload(res: EvalResult) -> List[dict]:
        out = []
        for line in res.lines or []:
            out.append({"moves": list(line.moves), "evaluation": line.evaluation})
        return out

    @staticmethod
    def _arrows_payload(lines: List[dict]) -> List[dict]:
        arrows = []
        for idx, line in enumerate(lines[:3]):
            moves = line.get("moves") or []
            if not moves:
                continue
            arrows.append(
                {
                    "uci": moves[0],
                    "color": ARROW_COLORS[idx % len(ARROW_COLORS)],
                    "width": 16 if idx == 0 else 11,
                    "opacity": 0.88 if idx == 0 else 0.66,
                }
            )
        return arrows

    def _track_move_history(self, placement: str, board: chess.Board) -> None:
        """Append the transition move when the scanner observes a new board placement."""
        prev = self._prev_board
        if prev is not None and prev.board_fen() != placement:
            mv = GameStateTracker._find_transition_move(prev, placement)
            if mv is not None:
                uci = mv.uci()
                self._move_history.append(uci)
                self._last_move_uci = uci
            else:
                # Board jumped (new game, re-sync, or piece edit): restart the move list.
                self._move_history = []
                self._last_move_uci = ""
        self._prev_board = board.copy(stack=False)

    def _evaluate_and_emit(self, det: DetectedBoard, abs_corners: List[List[float]], cfg: SolverConfig,
                           fresh: Optional[Callable[[], bool]] = None) -> None:
        det = self._orient_board(det, cfg)
        board, my_color, error = self._verify_position(det, cfg)
        if board is None:
            self._clear_suggestion(error)
            return
        if fresh is not None and not fresh():
            self._clear_suggestion("Board changed. Checking again.")
            return
        self._track_move_history(det.fen_placement, board)
        turn_label = "White" if board.turn else "Black"
        my_label = "White" if my_color else "Black"
        fen = board.fen()

        if not cfg.auto_play:
            self._auto_gate.reset()
            self._auto_ctx = None

        if cfg.only_my_turn and board.turn != my_color:
            self._last_eval_key = None
            self._config_dirty = False
            self._last_lines = []
            self._last_arrows = []
            self._auto_gate.reset()
            self._auto_ctx = None
            self.overlay_cleared.emit()
            self._emit_status(
                state=f"Waiting ({turn_label}'s turn · You: {my_label})",
                fen=fen,
                turn=turn_label,
                orientation=my_label,
                conf=det.mean_confidence,
            )
            return

        eval_key = (
            fen,
            cfg.play_style,
            cfg.multi_lines,
            cfg.max_depth,
            cfg.only_my_turn,
            my_color,
            det.orientation,
            tuple(tuple(point) for point in abs_corners),
        )
        if eval_key == self._last_eval_key and not self._config_dirty:
            # Position did not change. Give auto-play a chance to retry a click
            # that apparently did not register, subject to the debounce gate.
            if cfg.auto_play and self._auto_ctx is not None:
                self._try_auto_play(cfg, abs_corners, det.orientation, self._auto_ctx, fresh)
            return

        res = self._confirmed_result(board, det, self._solver.analyze(
            board=board,
            my_color=my_color,
            tracker=self._tracker,
            play_style=cfg.play_style,
            multi_lines=cfg.multi_lines,
            max_depth=cfg.max_depth,
        ))
        if self.get_config() != cfg or fresh is not None and not fresh():
            self._clear_suggestion("Board or settings changed. Checking again.")
            return
        self._last_eval_key = eval_key
        self._config_dirty = False

        if res is None or not res.lines or not self.get_config().running:
            if not self.get_config().running:
                return
            self._last_lines = []
            self._last_arrows = []
            self._auto_gate.reset()
            self._auto_ctx = None
            self.overlay_cleared.emit()
            self._emit_status(
                state="Game over" if board.is_game_over() else "No move verified on the visible board",
                fen=fen,
                turn=turn_label,
                orientation=det.orientation.capitalize(),
                conf=det.confidence,
            )
            return

        if not self.get_config().running:
            return
        self._last_lines = self._lines_payload(res)
        self._last_arrows = self._arrows_payload(self._last_lines)
        depth_str = str(res.depth)
        self.overlay_updated.emit(abs_corners, det.orientation, res.lines)
        self._emit_status(
            state=f"Your Move ({my_label})",
            best_move=res.best_move or "-",
            eval_str=res.evaluation,
            depth=depth_str,
            fen=fen,
            turn=turn_label,
            orientation=my_label,
            conf=det.mean_confidence,
        )

        if cfg.auto_play and board.turn == my_color and res.best_move:
            ctx = AutoMoveContext(
                best_move=res.best_move,
                fen=fen,
                board_turn=bool(board.turn),
                my_color=bool(my_color),
                eval_str=res.evaluation,
                depth_str=depth_str,
                conf=det.mean_confidence,
            )
            self._auto_ctx = ctx
            self._try_auto_play(cfg, abs_corners, det.orientation, ctx, fresh)
        else:
            self._auto_gate.reset()
            self._auto_ctx = None

    @staticmethod
    def _auto_status_kwargs(ctx: AutoMoveContext) -> dict:
        return {
            "best_move": ctx.best_move,
            "eval_str": ctx.eval_str,
            "depth": ctx.depth_str,
            "fen": ctx.fen,
            "turn": "White" if ctx.board_turn else "Black",
            "orientation": "White" if ctx.my_color else "Black",
            "conf": ctx.conf,
        }

    def _notify_auto(self, state: str, ctx: AutoMoveContext) -> None:
        self._emit_status(state=state, **self._auto_status_kwargs(ctx))

    def _try_auto_play(
        self,
        cfg: SolverConfig,
        corners: List[List[float]],
        orientation: str,
        ctx: AutoMoveContext,
        fresh: Optional[Callable[[], bool]] = None,
    ) -> None:
        """Execute the engine move with human-like mouse input, with strict debouncing."""
        if not cfg.auto_play:
            return
        # Do not start any new click if the user has paused while we were busy.
        live = self.get_config()
        if self._stop_flag or not live.running or not live.auto_play:
            return

        if fresh is not None and not fresh():
            self._clear_suggestion("Board changed. Checking again.")
            return
        method = "Drag" if str(live.move_method).lower().startswith("d") else "Click"
        verdict = self._auto_gate.claim((ctx.fen, ctx.best_move, method), time.perf_counter())
        if verdict == "exhausted":
            if self._auto_gate.take_exhausted_notice():
                self._notify_auto(
                    f"Auto: {ctx.best_move} not confirmed — finish manually", ctx
                )
            return
        if verdict != "ok":
            return

        method_label = "drag" if method == "Drag" else "clicks"
        self._notify_auto(f"Auto: playing {ctx.best_move} ({method_label})", ctx)

        def should_abort() -> bool:
            current = self.get_config()
            return self._stop_flag or (not current.running) or (not current.auto_play)

        try:
            result = self._auto_player.play_move(
                corners,
                orientation,
                ctx.best_move,
                method=method,
                abort=should_abort,
            )
        except Exception as exc:
            self._notify_auto(f"Auto error: {str(exc)[:30]}", ctx)
            return

        if result.reason == "aborted":
            # A pause/toggle resets the gate on the next evaluation; do not click.
            self._notify_auto(f"Auto paused before {ctx.best_move}", ctx)
            return
        if result.reason == "underpromotion":
            self._auto_gate.give_up()
            piece = ctx.best_move[4:5].upper() or "?"
            self._notify_auto(f"Auto: choose {piece} promotion manually", ctx)
            return
        if not result.ok:
            self._notify_auto(f"Auto retry queued: {result.reason[:26]}", ctx)
            return

        # Let the UI/game register and animate the move before scanning resumes.
        self._interruptible_sleep(0.32)
        self._notify_auto(f"Auto: played {ctx.best_move} — syncing board", ctx)

    def run(self) -> None:
        with mss.MSS() as sct:
            while not self._stop_flag:
                try:
                    with self._position_lock:
                        self._tick(sct)
                except Exception as exc:
                    self._reset_lock()
                    self._clear_suggestion(f"Recovering: {str(exc)[:32]}")
                    time.sleep(0.4)

    def _tick(self, sct: mss.MSS) -> None:
        cfg = self.get_config()
        if not cfg.running:
            self._reset_lock()
            self._clear_suggestion("Paused")
            time.sleep(0.15)
            return

        monitors = sct.monitors
        if len(monitors) <= 1:
            self._reset_lock()
            self._clear_suggestion("Screen unavailable")
            time.sleep(0.3)
            return

        # Case 1: Locked onto a board -> fast crop diff & local classification
        if self._locked_corners is not None and self._locked_mon_rect is not None:
            now = time.perf_counter()
            xs = [c[0] for c in self._locked_corners]
            ys = [c[1] for c in self._locked_corners]
            pad = max(24.0, 0.14 * (max(xs) - min(xs)))
            mon = self._locked_mon_rect
            gx0 = max(mon["left"], int(min(xs) - pad))
            gy0 = max(mon["top"], int(min(ys) - pad))
            gx1 = min(mon["left"] + mon["width"], int(max(xs) + pad))
            gy1 = min(mon["top"] + mon["height"], int(max(ys) + pad))

            if gx1 - gx0 < 100 or gy1 - gy0 < 100:
                self._reset_lock()
                self._clear_suggestion("Board left the screen")
                return

            crop_rect = {"left": gx0, "top": gy0, "width": gx1 - gx0, "height": gy1 - gy0}
            crop_img = self._grab_pil(sct, crop_rect)
            thumb = self._thumbnail(crop_img)

            need_recheck = (self._config_dirty or now - self._last_relocate_ts > 2.8
                            or self._visible_position is None and now - self._last_classify_ts >= 0.25)
            changed = False
            if self._last_thumb is None or self._last_thumb.shape != thumb.shape:
                changed = True
            else:
                changed = self._picture_changed(self._last_thumb, thumb)

            if not changed and not need_recheck:
                time.sleep(0.045)
                return

            if changed:
                prev_t = thumb
                for _ in range(4):
                    time.sleep(0.028)
                    if self._stop_flag or not self.get_config().running:
                        return
                    crop_img = self._grab_pil(sct, crop_rect)
                    next_t = self._thumbnail(crop_img)
                    still = not self._picture_changed(prev_t, next_t)
                    prev_t = next_t
                    if still:
                        break
                else:
                    self._last_thumb = None
                    return
                thumb = prev_t
            self._last_thumb = thumb

            self._last_classify_ts = now
            local_corners = [[c[0] - gx0, c[1] - gy0] for c in self._locked_corners]

            det: Optional[DetectedBoard] = None
            if now - self._last_relocate_ts > 2.8:
                self._last_relocate_ts = now
                reloc = self._detector.locate_corners(crop_img)
                if reloc is not None:
                    candidate = self._detector.classify_with_corners(crop_img, reloc)
                    if candidate is not None:
                        det = candidate
                        self._locked_corners = [[c[0] + gx0, c[1] + gy0] for c in candidate.corners]
            if det is None:
                det = self._detector.classify_with_corners(crop_img, local_corners)

            if det is not None:
                self._missed_frames = 0
                reference = self._frame_reference(crop_img, crop_rect, self._locked_corners)
                self._evaluate_and_emit(det, self._locked_corners, cfg, lambda: self._frame_current(reference, sct))
                time.sleep(0.03)
                return

            reloc_det = self._detector.detect_on_image(crop_img)
            if reloc_det is not None:
                self._missed_frames = 0
                self._locked_corners = [[c[0] + gx0, c[1] + gy0] for c in reloc_det.corners]
                self._last_relocate_ts = time.perf_counter()
                reference = self._frame_reference(crop_img, crop_rect, self._locked_corners)
                self._evaluate_and_emit(reloc_det, self._locked_corners, cfg, lambda: self._frame_current(reference, sct))
                time.sleep(0.03)
                return

            self._missed_frames += 1
            self._last_thumb = None
            self._clear_suggestion("Board temporarily unreadable")
            if self._missed_frames >= 2:
                self._reset_lock()
                self._clear_suggestion("Scanning screen...")
            time.sleep(0.08)
            return

        # Case 2: Scanning monitors for any chessboard
        self._emit_status(state="Scanning screen...")
        if 1 <= cfg.monitor_index < len(monitors):
            targets = [(cfg.monitor_index, monitors[cfg.monitor_index])]
        else:
            targets = list(enumerate(monitors[1:], start=1))

        found = False
        for mon_idx, mon in targets:
            if self._stop_flag or not self.get_config().running:
                break
            screen_img = self._grab_pil(sct, mon)
            det = self._detector.detect_on_image(screen_img)
            if det is not None:
                abs_corners = [[c[0] + mon["left"], c[1] + mon["top"]] for c in det.corners]
                self._locked_mon_idx = mon_idx
                self._locked_mon_rect = mon
                self._locked_corners = abs_corners
                self._last_relocate_ts = time.perf_counter()
                self._last_thumb = None
                self._missed_frames = 0
                reference = self._frame_reference(screen_img, mon, abs_corners)
                self._evaluate_and_emit(det, abs_corners, cfg, lambda: self._frame_current(reference, sct))
                found = True
                break

        if not found:
            self.overlay_cleared.emit()
            time.sleep(0.12)
