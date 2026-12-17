"""End-to-end verification of vision, move tracking, Aurelia Self Engine, and Qt overlay."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vision import BoardDetector  # noqa: E402

import chess
import chess.svg
from PIL import Image, ImageDraw
from PyQt6.QtCore import QByteArray, QRect, Qt
from PyQt6.QtGui import QImage, QPainter
from PyQt6.QtSvg import QSvgRenderer
from PyQt6.QtWidgets import QApplication

from engine import GameStateTracker, SelfEngine
from overlay import OverlayWindow


def render_board(fen: str, size: int = 560, flipped: bool = False) -> Image.Image:
    b = chess.Board(fen)
    svg = chess.svg.board(b, size=size, flipped=flipped, coordinates=True).encode("utf-8")
    r = QSvgRenderer(QByteArray(svg))
    qi = QImage(size, size, QImage.Format.Format_RGB888)
    qi.fill(Qt.GlobalColor.white)
    p = QPainter(qi)
    r.render(p)
    p.end()
    raw = qi.bits().asstring(size * size * 3)
    return Image.frombytes("RGB", (size, size), raw)


def main():
    det = BoardDetector(threads=2)
    tracker = GameStateTracker()
    solver = SelfEngine(threads=2, hash_mb=32)
    app = QApplication([])

    bg = Image.new("RGB", (1920, 1080), (24, 24, 30))
    d = ImageDraw.Draw(bg)
    d.rectangle([40, 40, 1880, 1040], fill=(35, 39, 48))

    # Simulate a game sequence: start -> 1.e4 -> 1...e5 -> 2.Nf3
    seq = [
        ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", chess.WHITE),
        ("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1", chess.BLACK),
        ("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2", chess.WHITE),
        ("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2", chess.BLACK),
    ]

    last_det = None
    last_res = None
    for idx, (fen, expected_turn) in enumerate(seq):
        sc = bg.copy()
        sc.paste(render_board(fen, 560, flipped=False), (640, 220))
        res_det = det.detect_on_image(sc)
        assert res_det is not None, f"Failed to detect board at step {idx}"
        assert res_det.fen_placement == fen.split()[0], f"Wrong FEN at step {idx}: {res_det.fen_placement}"

        board, my_color = tracker.update(res_det.fen_placement, res_det.orientation)
        assert board.turn == expected_turn, f"Wrong turn at step {idx}: {board.turn} != {expected_turn}"
        assert my_color == chess.WHITE

        ev = solver.analyze(board, my_color, tracker, play_style="Max", multi_lines=2, max_depth=2)
        assert ev is not None and ev.best_move is not None
        mv = chess.Move.from_uci(ev.best_move)
        assert mv in board.legal_moves, f"Illegal move {ev.best_move} for {board.fen()}"
        print(f"Step {idx}: turn={'W' if board.turn else 'B'} best={ev.best_move} eval={ev.evaluation} depth={ev.depth}")
        last_det = res_det
        last_res = ev

    # Smoke test Human & Strong calibrated styles
    for style in ("Strong", "Human"):
        ev_s = solver.analyze(board, chess.WHITE, tracker, play_style=style, multi_lines=3, max_depth=2)
        assert ev_s is not None and ev_s.best_move is not None
        print(f"Style {style}: best={ev_s.best_move} eval={ev_s.evaluation} lines={len(ev_s.lines)}")

    # Smoke test OverlayWindow live paintEvent (actually exercise _draw_arrow & QPen!)
    ov = OverlayWindow(QRect(0, 0, 1920, 1080))
    ov.show()
    ov.update_overlay(last_det.corners, last_det.orientation, last_res.lines)
    ov.repaint()
    app.processEvents()
    ov.clear_overlay()
    app.processEvents()
    ov.close()
    solver.close()
    print("ALL E2E CHECKS PASSED")


if __name__ == "__main__":
    main()
