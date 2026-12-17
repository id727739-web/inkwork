package com.boardassist.universal

import com.boardassist.universal.chess.ChessBoard
import com.boardassist.universal.chess.CustomChessEngine
import com.boardassist.universal.chess.GameStateTracker
import com.boardassist.universal.chess.OpeningBook
import com.boardassist.universal.chess.PlayStyle
import com.boardassist.universal.vision.Point2D
import com.boardassist.universal.vision.ProjectiveTransform
import com.boardassist.universal.vision.VisionMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class BoardAssistTest {

    private fun perft(board: ChessBoard, depth: Int): Long {
        if (depth == 0) return 1L
        val moves = board.legalMoves()
        if (depth == 1) return moves.size.toLong()
        var nodes = 0L
        for (mv in moves) nodes += perft(board.push(mv), depth - 1)
        return nodes
    }

    @Test
    fun chessBoardPerftStartingPosition() {
        val start = ChessBoard.starting()
        assertEquals(20L, perft(start, 1))
        assertEquals(400L, perft(start, 2))
        assertEquals(8902L, perft(start, 3))
    }

    @Test
    fun chessBoardCastlingAndEnPassantAndValidity() {
        // Kiwipete position tests castling, en passant, promotions, pins
        val kiwi = ChessBoard.fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1")
        assertEquals(48L, perft(kiwi, 1))
        assertEquals(2039L, perft(kiwi, 2))

        // Invalid position: White to move, Black king in check
        val badCheck = ChessBoard.fromPlacement("4k3/4Q3/8/8/8/8/8/4K3", true)
        assertFalse(badCheck.isValid())
        val goodCheck = ChessBoard.fromPlacement("4k3/4Q3/8/8/8/8/8/4K3", false)
        assertTrue(goodCheck.isValid())
        assertTrue(goodCheck.isLegalUci("e8e7"))
        assertFalse(goodCheck.isLegalUci("e8f8"))

        val distCheck = ChessBoard.fromPlacement("4k3/8/4Q3/8/8/8/8/4K3", false)
        assertTrue(distCheck.isValid())
        assertTrue(distCheck.isLegalUci("e8f8") && distCheck.isLegalUci("e8d8"))
    }

    @Test
    fun gameStateTrackerTracksMoveSequence() {
        val tracker = GameStateTracker()
        val (b0, c0) = tracker.update(ChessBoard.STARTING_PLACEMENT, "white")
        assertTrue(b0.whiteToMove)
        assertTrue(c0)

        val (b1, _) = tracker.update("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR", "white")
        assertFalse(b1.whiteToMove)
        assertEquals("e3", ChessBoard.squareName(b1.epSquare))

        val (b2, _) = tracker.update("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR", "white")
        assertTrue(b2.whiteToMove)

        val (b3, _) = tracker.update("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R", "white")
        assertFalse(b3.whiteToMove)
    }

    @Test
    fun projectiveTransformAndSquareOrientation() {
        val corners = listOf(
            Point2D(100f, 300f),
            Point2D(900f, 300f),
            Point2D(900f, 1100f),
            Point2D(100f, 1100f),
        )
        val tr = ProjectiveTransform.fromUnitSquareToQuad(corners)

        val (uE4w, vE4w) = ProjectiveTransform.squareToUv("e4", "white")
        val pE4w = tr.map(uE4w, vE4w)
        // e4 in white view: file=4 -> 4.5/8 = 0.5625 -> 100 + 450 = 550; rank=4 -> 4.5/8 = 0.5625 -> 300 + 450 = 750
        assertEquals(550f, pE4w.x, 0.5f)
        assertEquals(750f, pE4w.y, 0.5f)

        val (uE4b, vE4b) = ProjectiveTransform.squareToUv("e4", "black")
        val pE4b = tr.map(uE4b, vE4b)
        // e4 in black view: mirrored -> 100 + 350 = 450; 300 + 350 = 650
        assertEquals(450f, pE4b.x, 0.5f)
        assertEquals(650f, pE4b.y, 0.5f)
    }

    @Test
    fun gridSnapperCorrectsNoisyLocatorCornersToSubPixelPrecision() {
        val w = 1080
        val h = 1920
        val pixels = IntArray(w * h) { 0xFF181A20.toInt() }
        val bx0 = 100
        val by0 = 300
        val side = 880 // 110 px per square
        val sq = side / 8
        val light = 0xFFEEEED2.toInt()
        val dark = 0xFF769656.toInt()

        for (r in 0..7) {
            for (c in 0..7) {
                val col = if ((r + c) % 2 == 0) light else dark
                val sy0 = by0 + r * sq
                val sx0 = bx0 + c * sq
                for (yy in sy0 until sy0 + sq) {
                    val rowOff = yy * w
                    for (xx in sx0 until sx0 + sq) {
                        pixels[rowOff + xx] = col
                    }
                }
            }
        }

        // Verify findBoardBoxes detects it
        val boxes = VisionMath.findBoardBoxes(pixels, w, h)
        assertTrue(boxes.isNotEmpty())

        // Intentionally perturb corners by up to 14px (simulating locator 320px quantization)
        val noisy = listOf(
            Point2D(bx0 + 12f, by0 - 10f),
            Point2D(bx0 + side - 11f, by0 - 10f),
            Point2D(bx0 + side - 11f, by0 + side + 13f),
            Point2D(bx0 + 12f, by0 + side + 13f),
        )
        val snapped = VisionMath.snapAxisAlignedCorners(pixels, w, h, noisy)
        assertTrue(abs(snapped[0].x - bx0) <= 2.5f)
        assertTrue(abs(snapped[0].y - by0) <= 2.5f)
        assertTrue(abs(snapped[2].x - (bx0 + side)) <= 2.5f)
        assertTrue(abs(snapped[2].y - (by0 + side)) <= 2.5f)

        val warped = VisionMath.warpBoardArgb(pixels, w, h, snapped)
        val gridScore = VisionMath.chessboardGridScore(warped)
        assertTrue("Expected high grid score, got $gridScore", gridScore > 0.70f)

        // Also verify highlight detector runs cleanly without buffer overflow
        val colorGrid = ".".repeat(64)
        assertEquals(null, VisionMath.inferLastMoverFromHighlights(warped, colorGrid))
    }

    @Test
    fun legalityFixRemovesBackRankPawnsAndExtraKings() {
        val logits = FloatArray(64 * 13) { -10f }
        // Set all empty by default
        for (s in 0 until 64) logits[s * 13 + 0] = 5f
        // Illegal white pawn on square 0 (a8) with moderate prob, empty is second best
        logits[0 * 13 + VisionMath.CLASSES.indexOf('P')] = 5.2f
        logits[0 * 13 + 0] = 4.9f
        // Two white kings (e1=60 strong, d1=59 weaker)
        logits[60 * 13 + VisionMath.CLASSES.indexOf('K')] = 10f
        logits[59 * 13 + VisionMath.CLASSES.indexOf('K')] = 5.2f
        logits[59 * 13 + VisionMath.CLASSES.indexOf('Q')] = 5.0f
        // One black king (e8=4)
        logits[4 * 13 + VisionMath.CLASSES.indexOf('k')] = 10f

        val probs = VisionMath.softmaxRows(logits, 64, 13)
        val res = VisionMath.decodeBoard(probs, floatArrayOf(0.99f, 0.01f), legality = true)
        assertNotNull(res)
        assertTrue(res.legalityChanges >= 2)
        assertTrue(VisionMath.isValidFenPlacement(res.fen))
    }

    @Test
    fun fastBoardPerftMatchesChessBoardExactly() {
        val fb = CustomChessEngine.FastBoard()

        fb.loadFrom(ChessBoard.starting())
        assertEquals(20L, fb.perft(1))
        assertEquals(400L, fb.perft(2))
        assertEquals(8902L, fb.perft(3))
        assertEquals(197281L, fb.perft(4))

        val kiwi = ChessBoard.fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1")
        fb.loadFrom(kiwi)
        assertEquals(48L, fb.perft(1))
        assertEquals(2039L, fb.perft(2))
        assertEquals(97862L, fb.perft(3))

        // En passant horizontal discovered check edge case
        val epPin = ChessBoard.fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1")
        fb.loadFrom(epPin)
        assertEquals(14L, fb.perft(1))
        assertEquals(191L, fb.perft(2))
        assertEquals(2812L, fb.perft(3))
    }

    @Test
    fun customEngineFindsMatesAndTacticsWithoutExternalEngines() {
        val engine = CustomChessEngine()
        val tracker = GameStateTracker()

        // Mate in 1
        val m1Board = ChessBoard.fromFen("6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1")
        val m1Res = engine.analyze(m1Board, true, tracker, playStyle = "Max", multiLines = 1, maxDepth = 6)
        assertNotNull(m1Res)
        assertEquals("e1e8", m1Res!!.bestMove)
        assertEquals("M1", m1Res.evaluation)

        // Morphy Mate in 2: Qb8+ Nxb8 Rd8#
        val m2Board = ChessBoard.fromFen("4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 1")
        val m2Res = engine.analyze(m2Board, true, tracker, playStyle = "Max", multiLines = 1, maxDepth = 6)
        assertNotNull(m2Res)
        assertEquals("b3b8", m2Res!!.bestMove)
        assertEquals("M2", m2Res.evaluation)

        // Free queen capture
        val freeQ = ChessBoard.fromFen("4k3/8/8/3q4/8/3R4/8/4K3 w - - 0 1")
        val freeQRes = engine.analyze(freeQ, true, tracker, playStyle = "Strong", multiLines = 1, maxDepth = 6)
        assertNotNull(freeQRes)
        assertEquals("d3d5", freeQRes!!.bestMove)

        // Royal knight fork: Nb5-c7+ winning rook on a8
        val forkBoard = ChessBoard.fromFen("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1")
        val forkRes = engine.analyze(forkBoard, true, tracker, playStyle = "Aggressive", multiLines = 1, maxDepth = 6)
        assertNotNull(forkRes)
        assertEquals("b5c7", forkRes!!.bestMove)
    }

    @Test
    fun allPlayStylesAndOpeningBookProduceLegalMultiLines() {
        val engine = CustomChessEngine()
        val start = ChessBoard.starting()
        val midgame = ChessBoard.fromFen("r1bq1rk1/pp2bppp/2n1pn2/2pp4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8")

        for (style in PlayStyle.entries) {
            val bookMoves = OpeningBook.getStyleCandidates(start, style)
            assertTrue("Expected book moves for ${style.id}", bookMoves.isNotEmpty())
            for (bm in bookMoves) {
                assertTrue("Illegal book move ${bm.uci}", start.isLegalUci(bm.uci))
            }

            val tracker = GameStateTracker()
            val openRes = engine.analyze(start, true, tracker, playStyle = style.id, multiLines = 3, maxDepth = 5)
            assertNotNull(openRes)
            assertTrue(openRes!!.lines.isNotEmpty())
            assertTrue(start.isLegalUci(openRes.bestMove!!))

            val midRes = engine.analyze(midgame, true, tracker, playStyle = style.id, multiLines = 3, maxDepth = 5)
            assertNotNull(midRes)
            assertEquals(3, midRes!!.lines.size)
            for (line in midRes.lines) {
                assertTrue(line.moves.isNotEmpty())
                assertTrue("Illegal move ${line.moves[0]} for ${style.id}", midgame.isLegalUci(line.moves[0]))
            }
        }
    }
}
