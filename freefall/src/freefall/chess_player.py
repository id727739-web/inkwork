"""Smart chess understanding, screen board detection, and Aurelia Self Engine integration for Freefall.

Gives Freefall native chess intelligence:
* Parses natural-language chess commands (UCI, SAN, spoken piece/square moves,
  castling, captures, promotions, analysis, hints, and control commands).
* Detects 2D chessboards on screen via Universal Board Assist's ONNX models
  (when available) and maps algebraic squares (e2 -> e4) to exact pixel coordinates.
* Computes MultiPV best moves and human-calibrated play via Aurelia Self Engine
  with strict move legality verification (never emits illegal moves).
"""
from __future__ import annotations

import math
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

try:
    import chess
except ImportError:  # pragma: no cover - optional when python-chess isn't installed
    chess = None  # type: ignore[assignment]


_PIECE_WORDS = {
    "pawn": "P",
    "knight": "N",
    "horse": "N",
    "horsey": "N",
    "bishop": "B",
    "rook": "R",
    "castle": "R",
    "tower": "R",
    "queen": "Q",
    "king": "K",
}

_PROMO_WORDS = {
    "queen": "q",
    "rook": "r",
    "bishop": "b",
    "knight": "n",
    "horse": "n",
}

_SPOKEN_FILES = {
    "alpha": "a", "alfa": "a",
    "bravo": "b", "beta": "b",
    "charlie": "c",
    "delta": "d",
    "echo": "e",
    "foxtrot": "f",
    "golf": "g",
    "hotel": "h",
}

_SPOKEN_RANKS = {
    "one": "1", "two": "2", "three": "3", "four": "4",
    "five": "5", "six": "6", "seven": "7", "eight": "8",
}

_SQUARE_RE = re.compile(r"\b([a-h])\s*([1-8])\b", re.I)
_UCI_RE = re.compile(r"\b([a-h][1-8])\s*(?:to|->|-|\s)?\s*([a-h][1-8])\s*([qrbn])?\b", re.I)
_SAN_RE = re.compile(
    r"^(?:O-O-O|O-O|0-0-0|0-0|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)$"
)


@dataclass(frozen=True)
class ChessIntent:
    """Structured chess action parsed from voice or text."""

    kind: str  # "move" | "play_best" | "analyze" | "control"
    uci: str = ""
    san: str = ""
    cmd: str = ""
    label: str = ""
    from_sq: str = ""
    to_sq: str = ""
    promotion: str = ""


def _normalize_spoken_squares(text: str) -> str:
    """Normalize spoken NATO/number squares (e.g. 'echo four' -> 'e4', 'e 4' -> 'e4')."""
    tokens = text.split()
    out: List[str] = []
    i = 0
    while i < len(tokens):
        raw = tokens[i].strip(",.!?")
        low = raw.lower()
        mapped_file = _SPOKEN_FILES.get(low)
        if mapped_file and i + 1 < len(tokens):
            nxt = tokens[i + 1].strip(",.!?").lower()
            mapped_rank = _SPOKEN_RANKS.get(nxt, nxt)
            if mapped_rank in "12345678":
                out.append(mapped_file + mapped_rank)
                i += 2
                continue
        if len(low) == 1 and low in "abcdefgh" and i + 1 < len(tokens):
            nxt = tokens[i + 1].strip(",.!?").lower()
            mapped_rank = _SPOKEN_RANKS.get(nxt, nxt)
            if mapped_rank in "12345678":
                out.append(low + mapped_rank)
                i += 2
                continue
        out.append(tokens[i])
        i += 1
    return " ".join(out)


def _match_legal_move(
    board: Any,
    *,
    piece_letter: Optional[str] = None,
    to_sq_name: Optional[str] = None,
    from_hint: str = "",
    capture_only: bool = False,
    promotion: str = "",
) -> Optional[Any]:
    """Find a unique or highest-priority legal move on ``board`` matching constraints."""
    if chess is None or board is None:
        return None
    target_sq = chess.parse_square(to_sq_name) if to_sq_name else None
    promo_piece = {"q": chess.QUEEN, "r": chess.ROOK, "b": chess.BISHOP, "n": chess.KNIGHT}.get(
        promotion.lower()
    ) if promotion else None
    piece_type = {
        "P": chess.PAWN, "N": chess.KNIGHT, "B": chess.BISHOP,
        "R": chess.ROOK, "Q": chess.QUEEN, "K": chess.KING,
    }.get(piece_letter) if piece_letter else None

    matches: List[Any] = []
    for mv in board.legal_moves:
        if target_sq is not None and mv.to_square != target_sq:
            continue
        if capture_only and not board.is_capture(mv):
            continue
        pc = board.piece_at(mv.from_square)
        if piece_type is not None and (pc is None or pc.piece_type != piece_type):
            continue
        if from_hint:
            sq_str = chess.square_name(mv.from_square)
            if from_hint not in sq_str:
                continue
        if promo_piece is not None:
            if mv.promotion != promo_piece:
                continue
        elif mv.promotion is not None and mv.promotion != chess.QUEEN:
            continue
        matches.append(mv)

    if not matches:
        return None
    if len(matches) == 1:
        return matches[0]
    # Prefer queen promotion, captures, or central/castling moves deterministically.
    matches.sort(key=lambda m: (0 if m.promotion in (None, chess.QUEEN) else 1, 0 if board.is_capture(m) else 1, m.uci()))
    return matches[0]


def parse_chess_command(command: str, board: Any = None) -> Optional[ChessIntent]:
    """Parse natural-language, SAN, or UCI chess commands.

    Returns ``None`` for general non-chess commands so normal Freefall routing is preserved.
    """
    raw = str(command or "").strip()
    if not raw:
        return None

    low = re.sub(r"[.!?]+$", "", raw).strip().lower()
    low = re.sub(r"^(?:please\s+|hey\s+freefall[,\s]+|freefall[,\s]+|can\s+you\s+)+", "", low).strip()
    if not low:
        return None

    # 1. Control & configuration commands
    if any(p in low for p in (
        "auto on", "enable auto", "auto play on", "autoplay on", "auto mode on",
        "play chess automatically", "play automatically", "turn on auto",
    )):
        return ChessIntent(kind="control", cmd="auto_on", label="Auto Mode ON")

    if any(p in low for p in (
        "auto off", "disable auto", "auto play off", "autoplay off", "auto mode off",
        "stop auto", "turn off auto",
    )):
        return ChessIntent(kind="control", cmd="auto_off", label="Auto Mode OFF")

    if "toggle auto" in low:
        return ChessIntent(kind="control", cmd="toggle_auto", label="Toggle Auto Mode")

    if low in ("start", "scan", "start scanning", "scan board", "watch board", "resume", "resume scanning"):
        return ChessIntent(kind="control", cmd="start", label="Start Scanning")

    if low in ("stop", "pause", "stop scanning", "pause scanning"):
        return ChessIntent(kind="control", cmd="stop", label="Pause Scanning")

    # 2. Analysis / hint / evaluation queries (do not move pieces)
    if any(p in low for p in (
        "analyze", "analyse", "hint", "suggest a move", "suggest move",
        "what is the best move", "what's the best move", "whats the best move",
        "check evaluation", "check eval", "eval", "evaluation",
        "find checkmate", "checkmate", "mate in", "who is winning", "who's winning",
    )):
        return ChessIntent(kind="analyze", label="Analyze chess position")

    # 3. Play best move / play chess (check before style matching so "play best move" isn't read as "style best")
    if any(p in low for p in (
        "best move", "play move", "make the move", "make a move", "make move",
        "your move", "play chess", "play the best", "find and play", "play for me",
    )):
        return ChessIntent(kind="play_best", label="Play best move")

    if re.search(r"\b(?:play\s+as|i\s+am|i'm|switch\s+to|side)\s+white\b", low):
        return ChessIntent(kind="control", cmd="side_white", label="Set side: White")
    if re.search(r"\b(?:play\s+as|i\s+am|i'm|switch\s+to|side)\s+black\b", low):
        return ChessIntent(kind="control", cmd="side_black", label="Set side: Black")
    if re.search(r"\b(?:side|color)\s+auto\b", low):
        return ChessIntent(kind="control", cmd="side_auto", label="Set side: Auto")

    m_st = re.search(r"\b(?:set\s+)?style\s+(human|strong|max|strongest|best)\b|\bplay\s+(human|strong|max|strongest)\b", low)
    if m_st:
        st = (m_st.group(1) or m_st.group(2) or "human").lower()
        style_name = "Max" if st in ("max", "strongest", "best") else st.capitalize()
        return ChessIntent(kind="control", cmd=f"style_{style_name.lower()}", label=f"Set style: {style_name}")

    m_md = re.search(r"\b(?:use|move\s+method|method)\s+(drag|click|clicks)\b", low)
    if m_md:
        method_name = "drag" if m_md.group(1) == "drag" else "click"
        return ChessIntent(kind="control", cmd=f"method_{method_name}", label=f"Move method: {method_name.title()}")

    # 4. Castling (spoken or SAN)
    norm_text = _normalize_spoken_squares(raw)
    norm_low = norm_text.lower()
    if any(p in norm_low for p in ("castle queenside", "castle queen side", "castle long", "long castle")) or re.search(
        r"(?:^|\s)(?:O-O-O|0-0-0)(?:\s|$)", norm_text
    ):
        if board is not None and chess is not None:
            for mv in board.legal_moves:
                if board.is_queenside_castling(mv):
                    return ChessIntent(
                        kind="move", uci=mv.uci(), san="O-O-O",
                        from_sq=chess.square_name(mv.from_square), to_sq=chess.square_name(mv.to_square),
                        label="Castle queenside (O-O-O)",
                    )
        return ChessIntent(kind="move", san="O-O-O", label="Castle queenside (O-O-O)")

    if any(p in norm_low for p in ("castle kingside", "castle king side", "castle short", "short castle")) or re.search(
        r"(?:^|\s)(?:O-O|0-0)(?:\s|$)", norm_text
    ) or norm_low.strip() in ("castle", "play castle"):
        if board is not None and chess is not None:
            for mv in board.legal_moves:
                if board.is_kingside_castling(mv):
                    return ChessIntent(
                        kind="move", uci=mv.uci(), san="O-O",
                        from_sq=chess.square_name(mv.from_square), to_sq=chess.square_name(mv.to_square),
                        label="Castle kingside (O-O)",
                    )
        return ChessIntent(kind="move", san="O-O", label="Castle kingside (O-O)")

    # 5. Explicit UCI move (e.g. "e2e4", "play e2 to e4", "move e7e8q", "promote e7 to e8 knight")
    m_uci = _UCI_RE.search(norm_low)
    if m_uci and (
        len(norm_low.strip()) in (4, 5)
        or any(k in norm_low for k in ("play", "move", "chess", "click", "drag", "to", "->"))
    ):
        from_sq = m_uci.group(1).lower()
        to_sq = m_uci.group(2).lower()
        promo = (m_uci.group(3) or "").lower()
        if not promo:
            tail = norm_low[m_uci.end(2):]
            for w, code in _PROMO_WORDS.items():
                if re.search(rf"\b{w}\b", tail) or f"to {w}" in norm_low or f"promote {w}" in norm_low or f"={w}" in norm_low:
                    promo = code
                    break
        if from_sq != to_sq:
            uci = from_sq + to_sq + promo
            if board is not None and chess is not None:
                try:
                    mv = chess.Move.from_uci(uci)
                    if mv not in board.legal_moves and not promo:
                        q_mv = chess.Move.from_uci(uci + "q")
                        if q_mv in board.legal_moves:
                            uci = q_mv.uci()
                            promo = "q"
                except ValueError:
                    pass
            return ChessIntent(
                kind="move", uci=uci, from_sq=from_sq, to_sq=to_sq, promotion=promo,
                label=f"Play {uci}",
            )

    # 6. Exact SAN token (only when no natural-language piece word precedes it)
    has_piece_word = any(re.search(rf"\b{w}\b", norm_low) for w in _PIECE_WORDS)
    cleaned_for_san = re.sub(r"^(?:play|move|chess)\s+", "", norm_text.strip(), flags=re.I).strip(" .!?")
    if not has_piece_word and _SAN_RE.match(cleaned_for_san):
        if board is not None and chess is not None:
            try:
                mv = board.parse_san(cleaned_for_san)
                return ChessIntent(
                    kind="move",
                    uci=mv.uci(),
                    san=board.san(mv),
                    from_sq=chess.square_name(mv.from_square),
                    to_sq=chess.square_name(mv.to_square),
                    promotion=chess.piece_symbol(mv.promotion) if mv.promotion else "",
                    label=f"Play {board.san(mv)} ({mv.uci()})",
                )
            except ValueError:
                pass
        elif len(cleaned_for_san) >= 2 and cleaned_for_san[0] in "KQRBN":
            return ChessIntent(kind="move", san=cleaned_for_san, label=f"Play {cleaned_for_san}")

    # 7. Natural-language piece + target square ("knight to f3", "queen takes d5", "take on e4", "pawn e4")
    squares = [f"{m.group(1).lower()}{m.group(2)}" for m in _SQUARE_RE.finditer(norm_low)]
    if squares:
        has_chess_cue = (
            any(w in norm_low for w in _PIECE_WORDS)
            or any(w in norm_low for w in ("take", "takes", "capture", "captures", "check", "promote", "chess"))
            or re.match(r"^(?:play|move)\s+[a-h][1-8]$", norm_low) is not None
        )
        if has_chess_cue:
            piece_letter: Optional[str] = None
            for word, letter in _PIECE_WORDS.items():
                if re.search(rf"\b{word}\b", norm_low):
                    piece_letter = letter
                    break
            capture_only = any(w in norm_low for w in ("take", "takes", "capture", "captures", " x "))
            promo = ""
            for w, code in _PROMO_WORDS.items():
                if f"promote to {w}" in norm_low or f"to a {w}" in norm_low or f"into {w}" in norm_low or f"for a {w}" in norm_low:
                    promo = code
                    break
            if len(squares) >= 2:
                from_sq, to_sq = squares[0], squares[-1]
                uci = from_sq + to_sq + promo
                return ChessIntent(
                    kind="move", uci=uci, from_sq=from_sq, to_sq=to_sq, promotion=promo,
                    label=f"Play {uci}",
                )
            target_sq = squares[-1]
            if board is not None and chess is not None:
                mv = _match_legal_move(
                    board,
                    piece_letter=piece_letter,
                    to_sq_name=target_sq,
                    capture_only=capture_only,
                    promotion=promo,
                )
                if mv is not None:
                    return ChessIntent(
                        kind="move",
                        uci=mv.uci(),
                        san=board.san(mv),
                        from_sq=chess.square_name(mv.from_square),
                        to_sq=chess.square_name(mv.to_square),
                        promotion=chess.piece_symbol(mv.promotion) if mv.promotion else "",
                        label=f"Play {board.san(mv)} ({mv.uci()})",
                    )
            return ChessIntent(
                kind="move",
                san=(piece_letter or "") + ("x" if capture_only else "") + target_sq + (f"={promo.upper()}" if promo else ""),
                to_sq=target_sq,
                promotion=promo,
                label=f"Play {(piece_letter or 'piece')} -> {target_sq}",
            )

    return None


def resolve_intent_on_board(intent: ChessIntent, board: Any) -> ChessIntent:
    """Resolve a SAN/natural-language ``ChessIntent`` against a live ``chess.Board``."""
    if chess is None or board is None or intent.kind != "move":
        return intent
    if intent.uci:
        try:
            mv = chess.Move.from_uci(intent.uci)
            if mv in board.legal_moves:
                return ChessIntent(
                    kind="move",
                    uci=mv.uci(),
                    san=board.san(mv),
                    from_sq=chess.square_name(mv.from_square),
                    to_sq=chess.square_name(mv.to_square),
                    promotion=chess.piece_symbol(mv.promotion) if mv.promotion else "",
                    label=f"Play {board.san(mv)} ({mv.uci()})",
                )
        except ValueError:
            pass
    if intent.san:
        try:
            mv = board.parse_san(intent.san)
            return ChessIntent(
                kind="move",
                uci=mv.uci(),
                san=board.san(mv),
                from_sq=chess.square_name(mv.from_square),
                to_sq=chess.square_name(mv.to_square),
                promotion=chess.piece_symbol(mv.promotion) if mv.promotion else "",
                label=f"Play {board.san(mv)} ({mv.uci()})",
            )
        except ValueError:
            pass
    if intent.to_sq:
        piece_letter = intent.san[0] if intent.san and intent.san[0] in "KQRBN" else None
        mv = _match_legal_move(
            board,
            piece_letter=piece_letter,
            to_sq_name=intent.to_sq,
            capture_only=("x" in intent.san),
            promotion=intent.promotion,
        )
        if mv is not None:
            return ChessIntent(
                kind="move",
                uci=mv.uci(),
                san=board.san(mv),
                from_sq=chess.square_name(mv.from_square),
                to_sq=chess.square_name(mv.to_square),
                promotion=chess.piece_symbol(mv.promotion) if mv.promotion else "",
                label=f"Play {board.san(mv)} ({mv.uci()})",
            )
    return intent


def square_to_screen_xy(
    corners: Sequence[Sequence[float]],
    square: str,
    orientation: str = "white",
) -> Tuple[int, int]:
    """Convert algebraic square (e.g. 'e4') + 4 board corners (TL, TR, BR, BL) to pixels."""
    file_idx = ord(square[0].lower()) - ord("a")
    rank_idx = int(square[1])
    u = (file_idx + 0.5) / 8.0
    v = (8.0 - rank_idx + 0.5) / 8.0
    if str(orientation).lower() == "black":
        u = 1.0 - u
        v = 1.0 - v
    tl, tr, br, bl = corners
    top_x = tl[0] * (1.0 - u) + tr[0] * u
    top_y = tl[1] * (1.0 - u) + tr[1] * u
    bot_x = bl[0] * (1.0 - u) + br[0] * u
    bot_y = bl[1] * (1.0 - u) + br[1] * u
    x = top_x * (1.0 - v) + bot_x * v
    y = top_y * (1.0 - v) + bot_y * v
    return int(round(x)), int(round(y))


def _ensure_universal_app_on_path() -> Optional[Path]:
    """Locate Inkwork's ``universal_app`` directory if present alongside ``freefall``."""
    here = Path(__file__).resolve()
    for parent in here.parents:
        cand = parent / "universal_app"
        if cand.is_dir() and (cand / "self_engine.py").is_file():
            if str(cand) not in sys.path:
                sys.path.insert(0, str(cand))
            return cand
    return None


class ScreenChessController:
    """Detects chessboards on screen, evaluates with Aurelia Self Engine, and plans Freefall lines."""

    def __init__(self, style: str = "Human", move_method: str = "Click"):
        self.style = style
        self.move_method = move_method
        self._detector = None
        self._engine = None
        self._tracker = None

    def _init_modules(self) -> None:
        _ensure_universal_app_on_path()
        if self._detector is None:
            from vision import BoardDetector
            self._detector = BoardDetector(threads=2)
        if self._engine is None or self._tracker is None:
            from engine import GameStateTracker, SelfEngine
            self._tracker = GameStateTracker()
            self._engine = SelfEngine()

    def close(self) -> None:
        if self._engine is not None:
            try:
                self._engine.close()
            except Exception:
                pass
            self._engine = None

    def detect_and_analyze(
        self,
        image: Any,
        *,
        color_mode: str = "Auto",
        turn_mode: str = "Auto",
        multi_lines: int = 3,
        max_depth: int = -1,
    ) -> Optional[Dict[str, Any]]:
        """Detect a chessboard in a PIL Image and analyze it with Aurelia Self Engine."""
        self._init_modules()
        det = self._detector.detect_on_image(image)
        if det is None:
            return None
        board, my_color = self._tracker.update(
            det.fen_placement,
            det.orientation,
            color_mode=color_mode,
            turn_mode=turn_mode,
            sq_probs=det.sq_probs,
            color_grid=det.color_grid,
            mean_confidence=det.mean_confidence,
            last_mover=det.last_mover,
        )
        res = self._engine.analyze(
            board=board,
            my_color=my_color,
            tracker=self._tracker,
            play_style=self.style,
            multi_lines=multi_lines,
            max_depth=max_depth,
        )
        return {
            "detection": det,
            "board": board,
            "my_color": my_color,
            "orientation": det.orientation,
            "corners": det.corners,
            "fen": board.fen(),
            "eval_result": res,
            "best_move": res.best_move if res else None,
            "evaluation": res.evaluation if res else "-",
            "depth": res.depth if res else 0,
            "lines": res.lines if res else [],
        }

    def command_lines_for_move(
        self,
        corners: Sequence[Sequence[float]],
        orientation: str,
        uci: str,
        *,
        method: Optional[str] = None,
        draw_arrow: bool = True,
        label: str = "",
    ) -> List[str]:
        """Convert a chess move + corners into Freefall line-command grammar."""
        move_str = str(uci or "").strip().lower()
        if len(move_str) < 4:
            return []
        from_sq, to_sq = move_str[:2], move_str[2:4]
        x1, y1 = square_to_screen_xy(corners, from_sq, orientation)
        x2, y2 = square_to_screen_xy(corners, to_sq, orientation)
        lines: List[str] = []
        if draw_arrow:
            tag = (label or f"{from_sq}->{to_sq}").replace('"', "'")[:40]
            lines.append(f'arrow {x1} {y1} {x2} {y2} "{tag}"')
        use_method = (method or self.move_method or "Click").strip().lower()
        if use_method.startswith("d"):
            lines.append(f"drag {x1} {y1} {x2} {y2}")
        else:
            lines.append(f"click {x1} {y1}")
            lines.append("wait 90")
            lines.append(f"click {x2} {y2}")
        if len(move_str) == 5 and move_str[4] == "q":
            lines.append("wait 280")
            lines.append(f"click {x2} {y2}")
        return lines

    def run_on_screen(
        self,
        command: str,
        *,
        monitor_index: int = 1,
        dry_run: bool = True,
        execute_lines: Optional[Callable[[List[str]], None]] = None,
    ) -> Dict[str, Any]:
        """Capture the screen, understand the chess command, and plan/execute Freefall lines."""
        import mss
        from PIL import Image

        with mss.MSS() as sct:
            mons = list(sct.monitors)
            idx = monitor_index if 0 <= monitor_index < len(mons) else (1 if len(mons) > 1 else 0)
            rect = dict(mons[idx])
            shot = sct.grab(rect)
            img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")

        analysis = self.detect_and_analyze(img)
        if analysis is None:
            return {"ok": False, "message": "No chessboard detected on screen.", "lines": []}

        abs_corners = [[c[0] + rect["left"], c[1] + rect["top"]] for c in analysis["corners"]]
        board = analysis["board"]
        intent = parse_chess_command(command, board=board)
        if intent is None:
            intent = ChessIntent(kind="play_best", label="Play best move")
        intent = resolve_intent_on_board(intent, board)

        if intent.kind == "analyze":
            best = analysis["best_move"]
            ev = analysis["evaluation"]
            depth = analysis["depth"]
            if not best:
                return {"ok": True, "message": "Game over / no legal moves.", "analysis": analysis, "lines": []}
            x1, y1 = square_to_screen_xy(abs_corners, best[:2], analysis["orientation"])
            x2, y2 = square_to_screen_xy(abs_corners, best[2:4], analysis["orientation"])
            pv_txt = " ".join(analysis["lines"][0].moves[:4]) if analysis["lines"] else best
            lines = [
                f'arrow {x1} {y1} {x2} {y2} "{best} ({ev})"',
                f'answer "Best: {best} | Eval: {ev} | Depth: {depth}\\nLine: {pv_txt}"',
                f'say "Best move is {best}, eval {ev}."',
            ]
            return {
                "ok": True,
                "message": f"Best: {best} ({ev}, depth {depth})",
                "best_move": best,
                "eval": ev,
                "fen": analysis["fen"],
                "lines": lines,
            }

        target_uci = intent.uci if intent.kind == "move" and intent.uci else analysis["best_move"]
        if not target_uci:
            return {"ok": False, "message": "No legal move available.", "lines": []}

        if chess is not None:
            try:
                mv = chess.Move.from_uci(target_uci)
                if mv not in board.legal_moves:
                    return {"ok": False, "message": f"Illegal move in current position: {target_uci}", "lines": []}
                san_label = board.san(mv)
            except ValueError:
                return {"ok": False, "message": f"Invalid move: {target_uci}", "lines": []}
        else:
            san_label = target_uci

        lines = self.command_lines_for_move(
            abs_corners,
            analysis["orientation"],
            target_uci,
            draw_arrow=True,
            label=f"{san_label} ({analysis['evaluation']})",
        )
        if not dry_run and execute_lines is not None:
            execute_lines(lines)
        return {
            "ok": True,
            "message": f"{'Dry-run' if dry_run else 'Played'} {san_label} ({target_uci}) · Eval {analysis['evaluation']}",
            "move": target_uci,
            "san": san_label,
            "eval": analysis["evaluation"],
            "fen": analysis["fen"],
            "lines": lines,
        }
