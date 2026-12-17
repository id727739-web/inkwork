"""Tests for Freefall smart chess understanding, board coordinate mapping, and Aurelia analysis."""
from __future__ import annotations

import sys
from pathlib import Path

import chess
from PIL import Image, ImageDraw

from freefall import chess_player


def test_parse_uci_and_spoken_chess_moves():
    board = chess.Board()
    assert chess_player.parse_chess_command("e2e4", board=board).uci == "e2e4"
    assert chess_player.parse_chess_command("play e2 to e4", board=board).uci == "e2e4"
    assert chess_player.parse_chess_command("Nf3", board=board).uci == "g1f3"
    assert chess_player.parse_chess_command("knight to f3", board=board).uci == "g1f3"
    assert chess_player.parse_chess_command("pawn to echo four", board=board).uci == "e2e4"


def test_parse_castling_and_promotions():
    castle_board = chess.Board("r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4")
    c_intent = chess_player.parse_chess_command("castle kingside", board=castle_board)
    assert c_intent is not None and c_intent.uci == "e1g1"

    promo_board = chess.Board("8/4P3/8/8/8/8/k7/4K3 w - - 0 1")
    p_intent = chess_player.parse_chess_command("move e7 to e8 knight", board=promo_board)
    assert p_intent is not None and p_intent.uci == "e7e8n"


def test_parse_controls_and_analysis():
    assert chess_player.parse_chess_command("play best move").kind == "play_best"
    assert chess_player.parse_chess_command("what's the best move").kind == "analyze"
    assert chess_player.parse_chess_command("analyze this board").kind == "analyze"
    assert chess_player.parse_chess_command("play as black").cmd == "side_black"
    assert chess_player.parse_chess_command("style max").cmd == "style_max"
    assert chess_player.parse_chess_command("use drag").cmd == "method_drag"
    assert chess_player.parse_chess_command("scroll down") is None
    assert chess_player.parse_chess_command("open Safari") is None


def test_square_to_screen_xy_white_and_black():
    corners = [[100.0, 100.0], [900.0, 100.0], [900.0, 900.0], [100.0, 900.0]]
    assert chess_player.square_to_screen_xy(corners, "e2", "white") == (550, 750)
    assert chess_player.square_to_screen_xy(corners, "e4", "white") == (550, 550)
    assert chess_player.square_to_screen_xy(corners, "e2", "black") == (450, 250)


def test_screen_chess_controller_detects_and_solves_rendered_board():
    import chess.svg
    from PyQt6.QtCore import QByteArray, Qt
    from PyQt6.QtGui import QImage, QPainter
    from PyQt6.QtSvg import QSvgRenderer
    from PyQt6.QtWidgets import QApplication

    _app = QApplication.instance() or QApplication([])
    fen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"
    b = chess.Board(fen)
    svg = chess.svg.board(b, size=560, coordinates=True).encode("utf-8")
    r = QSvgRenderer(QByteArray(svg))
    qi = QImage(560, 560, QImage.Format.Format_RGB888)
    qi.fill(Qt.GlobalColor.white)
    p = QPainter(qi)
    r.render(p)
    p.end()
    board_img = Image.frombytes("RGB", (560, 560), qi.bits().asstring(560 * 560 * 3))

    screen = Image.new("RGB", (1400, 900), (20, 24, 34))
    ImageDraw.Draw(screen).rectangle([20, 20, 1380, 880], fill=(32, 36, 46))
    screen.paste(board_img, (400, 160))

    ctrl = chess_player.ScreenChessController(style="Max")
    try:
        res = ctrl.detect_and_analyze(screen)
        assert res is not None
        assert res["best_move"] == "a1a8"
        lines = ctrl.command_lines_for_move(res["corners"], res["orientation"], res["best_move"])
        assert any(ln.startswith("arrow ") for ln in lines)
        assert sum(1 for ln in lines if ln.startswith("click ")) == 2
    finally:
        ctrl.close()


def test_universal_app_freefall_agent_chess_integration():
    ua_dir = Path(__file__).resolve().parents[2] / "universal_app"
    if str(ua_dir) not in sys.path:
        sys.path.insert(0, str(ua_dir))
    from freefall_agent import FreefallAgent

    board = chess.Board()
    captured = []
    agent = FreefallAgent(
        board_provider=lambda: board,
        on_chess_action=lambda act, arg: captured.append((act, arg)) or f"{act}:{arg}",
    )
    r1 = agent.execute_command("knight to f3", provider="local", dry_run=False)
    assert r1.ok and captured[-1] == ("chess_move", "g1f3")

    r2 = agent.execute_command("what's the best move", provider="local", dry_run=False)
    assert r2.ok and captured[-1] == ("chess_control", "analyze")

    r3 = agent.execute_command("play best move", provider="local", dry_run=True)
    assert r3.ok and captured[-1] == ("chess_control", "analyze")
