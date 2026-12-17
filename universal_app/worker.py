"""Background screen scanner, board tracker, Aurelia Self Engine evaluation, and auto-play worker."""
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import List, Optional

import chess
import mss
import numpy as np
from PIL import Image
from PyQt6.QtCore import QThread, pyqtSignal

from engine import EngineLine, EvalResult, GameStateTracker, SelfEngine
from mouse_control import AutoPlayer
from vision import BoardDetector, DetectedBoard

ARROW_COLORS = ("#7c93ff", "#5ad1c8", "#e9c46a", "#f472b6", "#fb923c")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass
class SolverConfig:
    running: bool = False
    play_style: str = "Human"       # "Human", "Strong", "Max"
    color_mode: str = "Auto"        # "Auto", "White", "Black"
    turn_mode: str = "Auto"         # "Auto", "White", "Black"
    only_my_turn: bool = True
    multi_lines: int = 3
    max_depth: int = -1             # -1 = auto/unlimited
    monitor_index: int = 0          # 0 = all monitors, 1..N = specific monitor
    auto_play: bool = True          # Auto Mode: click the engine move on screen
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
        self._cfg = SolverConfig()
        self._config_dirty = False
        self._stop_flag = False

        # Locked board state
        self._locked_mon_idx: Optional[int] = None
        self._locked_mon_rect: Optional[dict] = None
        self._locked_corners: Optional[List[List[float]]] = None  # screen-absolute
        self._last_thumb: Optional[np.ndarray] = None
        self._last_relocate_ts: float = 0.0
        self._last_eval_key: Optional[tuple] = None
        self._last_detection: Optional[DetectedBoard] = None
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
        if self._tracker.board is not None:
            return self._tracker.board.copy(stack=False)
        return None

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
                    self._last_detection = det
                    self._missed_frames = 0
                    return det, abs_corners
        return None

    def analyze_for_freefall(self) -> dict:
        """Return best move, evaluation, and lines for the locked or freshly scanned board."""
        cfg = self.get_config()
        corners = self._locked_corners
        det = self._last_detection
        if not corners or det is None:
            found = self._scan_once_sync(cfg)
            if found is None:
                return {"ok": False, "message": "No chessboard detected on screen."}
            det, corners = found

        board, my_color = self._tracker.update(
            det.fen_placement,
            det.orientation,
            color_mode=cfg.color_mode,
            turn_mode=cfg.turn_mode,
            sq_probs=det.sq_probs,
            color_grid=det.color_grid,
            mean_confidence=det.mean_confidence,
            last_mover=det.last_mover,
        )
        res = self._solver.analyze(
            board=board,
            my_color=my_color,
            tracker=self._tracker,
            play_style=cfg.play_style,
            multi_lines=cfg.multi_lines,
            max_depth=cfg.max_depth,
        )
        if res is None or not res.best_move:
            return {"ok": False, "message": "Game over or no legal moves.", "fen": board.fen()}

        self._last_lines = self._lines_payload(res)
        self._last_arrows = self._arrows_payload(self._last_lines)
        self._auto_ctx = AutoMoveContext(
            best_move=res.best_move,
            fen=board.fen(),
            board_turn=bool(board.turn),
            my_color=bool(my_color),
            eval_str=res.evaluation,
            depth_str=str(res.depth),
            conf=det.mean_confidence,
        )
        self.overlay_updated.emit(corners, det.orientation, res.lines)
        turn_label = "White" if board.turn else "Black"
        my_label = "White" if my_color else "Black"
        self._emit_status(
            state=f"Freefall Ready ({my_label})",
            best_move=res.best_move,
            eval_str=res.evaluation,
            depth=str(res.depth),
            fen=board.fen(),
            turn=turn_label,
            orientation=my_label,
            conf=det.mean_confidence,
        )
        mv = chess.Move.from_uci(res.best_move)
        san = board.san(mv) if mv in board.legal_moves else res.best_move
        return {
            "ok": True,
            "best_move": res.best_move,
            "san": san,
            "eval": res.evaluation,
            "depth": res.depth,
            "fen": board.fen(),
            "corners": corners,
            "orientation": det.orientation,
            "message": f"Best: {san} ({res.best_move}) · Eval {res.evaluation} (D{res.depth})",
        }

    def play_uci_on_locked_board(self, uci: str) -> str:
        """Validate and click/drag a requested UCI move on the locked (or scanned) board."""
        cfg = self.get_config()
        if not self._locked_corners or self._last_detection is None:
            found = self._scan_once_sync(cfg)
            if found is None:
                return "No chessboard detected on screen yet."
        corners = self._locked_corners
        det = self._last_detection
        if not corners or det is None:
            return "No chessboard locked on screen yet."

        board = self.current_board()
        move_str = str(uci or "").strip().lower()
        san_label = move_str
        if board is not None:
            try:
                mv = chess.Move.from_uci(move_str)
            except ValueError:
                try:
                    mv = board.parse_san(uci)
                    move_str = mv.uci()
                except ValueError:
                    return f"Invalid move: {uci}"
            if mv not in board.legal_moves:
                return f"Illegal move in current position: {uci}"
            san_label = board.san(mv)

        method = "Drag" if str(cfg.move_method).lower().startswith("d") else "Click"
        res = self._auto_player.play_move(corners, det.orientation, move_str, method=method)
        return f"Played {san_label} ({move_str})" if res.ok else f"Move failed: {res.reason}"

    def play_cached_best_move(self) -> str:
        info = self.analyze_for_freefall()
        if not info.get("ok"):
            return str(info.get("message") or "No best move computed yet.")
        play_msg = self.play_uci_on_locked_board(info["best_move"])
        return f"{play_msg} · {info['eval']}"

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
        self._last_detection = None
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

    def _evaluate_and_emit(self, det: DetectedBoard, abs_corners: List[List[float]], cfg: SolverConfig) -> None:
        board, my_color = self._tracker.update(
            det.fen_placement,
            det.orientation,
            color_mode=cfg.color_mode,
            turn_mode=cfg.turn_mode,
            sq_probs=det.sq_probs,
            color_grid=det.color_grid,
            mean_confidence=det.mean_confidence,
            last_mover=det.last_mover,
        )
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
        )
        if eval_key == self._last_eval_key and not self._config_dirty:
            # Position did not change. Give auto-play a chance to retry a click
            # that apparently did not register, subject to the debounce gate.
            if cfg.auto_play and self._auto_ctx is not None:
                self._try_auto_play(cfg, abs_corners, det.orientation, self._auto_ctx)
            return

        res: Optional[EvalResult] = self._solver.analyze(
            board=board,
            my_color=my_color,
            tracker=self._tracker,
            play_style=cfg.play_style,
            multi_lines=cfg.multi_lines,
            max_depth=cfg.max_depth,
        )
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
                state="Game Over / No Moves",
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
            self._try_auto_play(cfg, abs_corners, det.orientation, ctx)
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
    ) -> None:
        """Execute the engine move with human-like mouse input, with strict debouncing."""
        if not cfg.auto_play:
            return
        # Do not start any new click if the user has paused while we were busy.
        live = self.get_config()
        if self._stop_flag or not live.running or not live.auto_play:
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
                    self._tick(sct)
                except Exception as exc:
                    self._reset_lock()
                    self.overlay_cleared.emit()
                    self._emit_status(state=f"Recovering: {str(exc)[:32]}")
                    time.sleep(0.4)

    def _tick(self, sct: mss.MSS) -> None:
        cfg = self.get_config()
        if not cfg.running:
            self._reset_lock()
            self.overlay_cleared.emit()
            self._emit_status(state="Paused")
            time.sleep(0.15)
            return

        monitors = sct.monitors
        if len(monitors) <= 1:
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
                return

            crop_rect = {"left": gx0, "top": gy0, "width": gx1 - gx0, "height": gy1 - gy0}
            crop_img = self._grab_pil(sct, crop_rect)
            thumb = np.asarray(crop_img.resize((96, 96), Image.BILINEAR), dtype=np.int16)

            need_recheck = self._config_dirty or (now - self._last_relocate_ts > 2.8)
            changed = False
            if self._last_thumb is None or self._last_thumb.shape != thumb.shape:
                changed = True
            else:
                diff = float(np.mean(np.abs(thumb - self._last_thumb)))
                if diff > 1.8:
                    changed = True

            if not changed and not need_recheck:
                time.sleep(0.11)
                return

            if changed:
                # Wait briefly for piece move animations to settle so we don't classify mid-flight pieces
                prev_t = thumb
                for _ in range(3):
                    time.sleep(0.075)
                    if self._stop_flag or not self.get_config().running:
                        return
                    crop_img = self._grab_pil(sct, crop_rect)
                    next_t = np.asarray(crop_img.resize((96, 96), Image.BILINEAR), dtype=np.int16)
                    step_diff = float(np.mean(np.abs(next_t - prev_t)))
                    prev_t = next_t
                    if step_diff < 0.75:
                        break
                thumb = prev_t
            self._last_thumb = thumb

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
                self._last_detection = det
                self._evaluate_and_emit(det, self._locked_corners, cfg)
                time.sleep(0.08)
                return

            reloc_det = self._detector.detect_on_image(crop_img)
            if reloc_det is not None:
                self._missed_frames = 0
                self._locked_corners = [[c[0] + gx0, c[1] + gy0] for c in reloc_det.corners]
                self._last_relocate_ts = time.perf_counter()
                self._last_detection = reloc_det
                self._evaluate_and_emit(reloc_det, self._locked_corners, cfg)
                time.sleep(0.08)
                return

            self._missed_frames += 1
            if self._missed_frames >= 2:
                self._reset_lock()
                self.overlay_cleared.emit()
                self._emit_status(state="Scanning screen...")
            time.sleep(0.15)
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
                self._last_detection = det
                self._missed_frames = 0
                self._evaluate_and_emit(det, abs_corners, cfg)
                found = True
                break

        if not found:
            self.overlay_cleared.emit()
            time.sleep(0.28)
