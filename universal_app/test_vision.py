import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from vision import BoardDetector

import chess
import chess.svg
from PIL import Image, ImageDraw
from PyQt6.QtCore import QByteArray, Qt
from PyQt6.QtGui import QImage, QPainter
from PyQt6.QtSvg import QSvgRenderer
from PyQt6.QtWidgets import QApplication


def render_board(fen: str, size: int, flipped: bool, colors: dict) -> Image.Image:
    b = chess.Board(fen)
    svg = chess.svg.board(b, size=size, flipped=flipped, colors=colors, coordinates=True).encode("utf-8")
    r = QSvgRenderer(QByteArray(svg))
    qi = QImage(size, size, QImage.Format.Format_RGB888)
    qi.fill(Qt.GlobalColor.white)
    p = QPainter(qi)
    r.render(p)
    p.end()
    raw = qi.bits().asstring(size * size * 3)
    return Image.frombytes("RGB", (size, size), raw)


def main():
    _app = QApplication([])
    det = BoardDetector()

    bg = Image.new("RGB", (1920, 1080), (26, 28, 35))
    d = ImageDraw.Draw(bg)
    d.rectangle([50, 50, 900, 950], fill=(40, 44, 52))
    d.rectangle([950, 80, 1850, 1000], fill=(245, 245, 245))
    for x in range(100, 800, 70):
        d.line([(x, 100), (x, 800)], fill=(60, 64, 72), width=2)
    for y in range(100, 800, 70):
        d.line([(100, y), (800, y)], fill=(60, 64, 72), width=2)

    neg = det.detect_on_image(bg)
    print("NEG:", neg)
    assert neg is None, f"Expected None for negative image, got {neg}"

    cases = [
        (
            "lichess_brown",
            "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
            620,
            False,
            (520, 200),
            {"square light": "#f0d9b5", "square dark": "#b58863"},
        ),
        (
            "chesscom_green_black",
            "r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R b - - 3 10",
            480,
            True,
            (1100, 140),
            {"square light": "#eeeed2", "square dark": "#769656"},
        ),
        (
            "dark_slate_small",
            "4r1k1/p4ppp/1p6/8/3P4/4P3/P4PPP/4R1K1 w - - 0 24",
            320,
            False,
            (120, 400),
            {"square light": "#8ca2ad", "square dark": "#4a5568"},
        ),
    ]

    for name, fen, sz, flip, pos, cols in cases:
        sc = bg.copy()
        sc.paste(render_board(fen, sz, flip, cols), pos)
        t0 = time.perf_counter()
        res = det.detect_on_image(sc)
        dt = (time.perf_counter() - t0) * 1000
        expected_p = fen.split()[0]
        expected_ori = "black" if flip else "white"
        ok = res is not None and res.fen_placement == expected_p and res.orientation == expected_ori
        print(f"{name}: ok={ok} ({dt:.1f}ms) -> {res}")
        assert ok, f"{name} failed! expected {expected_p} ({expected_ori}), got {res}"


if __name__ == "__main__":
    main()
