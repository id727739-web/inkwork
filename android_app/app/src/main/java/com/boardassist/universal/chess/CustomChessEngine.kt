package com.boardassist.universal.chess

import java.util.Locale
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

/**
 * Self-contained Kotlin chess engine with Zobrist transposition table,
 * iterative deepening PVS alpha-beta, LMR, null-move pruning, quiescence search,
 * tapered PeSTO-style evaluation, and configurable PlayStyle personalities.
 */
class CustomChessEngine {

    companion object {
        private const val MAX_PLY = 64
        private const val MAX_MOVES = 256
        private const val INF = 32000
        private const val MATE_SCORE = 30000
        private const val MATE_THRESHOLD = 28500

        private const val TT_BITS = 18
        private const val TT_SIZE = 1 shl TT_BITS
        private const val TT_MASK = TT_SIZE - 1

        private const val TT_NONE = 0
        private const val TT_EXACT = 1
        private const val TT_LOWER = 2
        private const val TT_UPPER = 3

        private const val FLAG_EP = 1 shl 16
        private const val FLAG_CASTLE = 1 shl 17
        private const val FLAG_CAPTURE = 1 shl 18

        private val KNIGHT_OFFSETS = arrayOf(
            intArrayOf(-2, -1), intArrayOf(-2, 1), intArrayOf(-1, -2), intArrayOf(-1, 2),
            intArrayOf(1, -2), intArrayOf(1, 2), intArrayOf(2, -1), intArrayOf(2, 1)
        )
        private val KING_OFFSETS = arrayOf(
            intArrayOf(-1, -1), intArrayOf(-1, 0), intArrayOf(-1, 1),
            intArrayOf(0, -1), intArrayOf(0, 1),
            intArrayOf(1, -1), intArrayOf(1, 0), intArrayOf(1, 1)
        )
        private val BISHOP_DIRS = arrayOf(
            intArrayOf(-1, -1), intArrayOf(-1, 1), intArrayOf(1, -1), intArrayOf(1, 1)
        )
        private val ROOK_DIRS = arrayOf(
            intArrayOf(-1, 0), intArrayOf(1, 0), intArrayOf(0, -1), intArrayOf(0, 1)
        )

        private val PIECE_VAL_MG = intArrayOf(0, 82, 337, 365, 477, 1025, 0, 82, 337, 365, 477, 1025, 0)
        private val PIECE_VAL_EG = intArrayOf(0, 94, 281, 297, 512, 936, 0, 94, 281, 297, 512, 936, 0)
        private val PHASE_WEIGHT = intArrayOf(0, 0, 1, 1, 2, 4, 0, 0, 1, 1, 2, 4, 0)
        private val PASSED_PAWN_BONUS = intArrayOf(0, 10, 18, 30, 52, 86, 134, 0)

        private fun flipRanks(tableRank8Top: IntArray): IntArray {
            val out = IntArray(64)
            for (r in 0..7) {
                val srcRow = (7 - r) * 8
                val dstRow = r * 8
                for (f in 0..7) out[dstRow + f] = tableRank8Top[srcRow + f]
            }
            return out
        }

        private val MG_PAWN_PST = flipRanks(intArrayOf(
              0,   0,   0,   0,   0,   0,   0,   0,
             98, 134,  61,  95,  68, 126,  34, -11,
             -6,   7,  26,  31,  65,  56,  25, -20,
            -14,  13,   6,  21,  23,  12,  17, -23,
            -27,  -2,  -5,  12,  17,   6,  10, -25,
            -26,  -4,  -4, -10,   3,   3,  33, -12,
            -35,  -1, -20, -23, -15,  24,  38, -22,
              0,   0,   0,   0,   0,   0,   0,   0
        ))
        private val EG_PAWN_PST = flipRanks(intArrayOf(
              0,   0,   0,   0,   0,   0,   0,   0,
            178, 173, 158, 134, 147, 132, 165, 187,
             94, 100,  85,  67,  56,  53,  82,  84,
             32,  24,  13,   5,  -2,   4,  17,  17,
             13,   9,  -3,  -7,  -7,  -8,   3,  -1,
              4,   7,  -6,   1,   0,  -5,  -1,  -8,
             13,   8,   8,  10,  13,   0,   2,  -7,
              0,   0,   0,   0,   0,   0,   0,   0
        ))
        private val MG_KNIGHT_PST = flipRanks(intArrayOf(
            -167, -89, -34, -49,  61, -97, -15, -107,
             -73, -41,  72,  36,  23,  62,   7,  -17,
             -47,  60,  37,  65,  84, 129,  73,   44,
              -9,  17,  19,  53,  37,  69,  18,   22,
             -13,   4,  16,  13,  28,  19,  21,   -8,
             -23,  -9,  12,  10,  19,  17,  25,  -16,
             -29, -53, -12,  -3,  -1,  18, -14,  -19,
            -105, -21, -58, -33, -17, -28, -19,  -23
        ))
        private val EG_KNIGHT_PST = flipRanks(intArrayOf(
            -58, -38, -13, -28, -31, -27, -63, -99,
            -25,  -8, -25,  -2,  -9, -25, -24, -52,
            -24, -20,  10,   9,  -1,  -9, -19, -41,
            -17,   3,  22,  22,  22,  11,   8, -18,
            -18,  -6,  16,  25,  16,  17,   4, -18,
            -23,  -3,  -1,  15,  10,  -3, -20, -22,
            -42, -20, -10,  -5,  -2, -20, -23, -44,
            -29, -51, -23, -15, -22, -18, -50, -64
        ))
        private val MG_BISHOP_PST = flipRanks(intArrayOf(
            -29,   4, -82, -37, -25, -42,   7,  -8,
            -26,  16, -18, -13,  30,  59,  18, -47,
            -16,  37,  43,  40,  35,  50,  37,  -2,
             -4,   5,  19,  50,  37,  37,   7,  -2,
             -6,  13,  13,  26,  34,  12,  10,   4,
              0,  15,  15,  15,  14,  27,  18,  10,
              4,  15,  16,   0,   7,  21,  33,   1,
            -33,  -3, -14, -21, -13, -12, -39, -21
        ))
        private val EG_BISHOP_PST = flipRanks(intArrayOf(
            -14, -21, -11,  -8, -7,  -9, -17, -24,
             -8,  -4,   7, -12, -3, -13,  -4, -14,
              2,  -8,   0,  -1, -2,   6,   0,   4,
             -3,   9,  12,   9, 14,  10,   3,   2,
             -6,   3,  13,  19,  7,  10,  -3,  -9,
            -12,  -3,   8,  10, 13,   3,  -7, -15,
            -14, -18,  -7,  -1,  4,  -9, -15, -27,
            -23,  -9, -23,  -5, -9, -16,  -5, -17
        ))
        private val MG_ROOK_PST = flipRanks(intArrayOf(
             32,  42,  32,  51, 63,  9,  31,  43,
             27,  32,  58,  62, 80, 67,  26,  44,
             -5,  19,  26,  36, 17, 45,  61,  16,
            -24, -11,   7,  26, 24, 35,  -8, -20,
            -36, -26, -12,  -1,  9, -7,   6, -23,
            -45, -25, -16, -17,  3,  0,  -5, -33,
            -44, -16, -20,  -9, -1, 11,  -6, -71,
            -19, -13,   1,  17, 16,  7, -37, -26
        ))
        private val EG_ROOK_PST = flipRanks(intArrayOf(
            13, 10, 18, 15, 12,  12,   8,   5,
            11, 13, 13, 11, -3,   3,   8,   3,
             7,  7,  7,  5,  4,  -3,  -5,  -3,
             4,  3, 13,  1,  2,   1,  -1,   2,
             3,  5,  8,  4, -5,  -6,  -8, -11,
            -4,  0, -5, -1, -7, -12,  -8, -16,
            -6, -6,  0,  2, -9,  -9, -11,  -3,
            -9,  2,  3, -1, -5, -13,   4, -20
        ))
        private val MG_QUEEN_PST = flipRanks(intArrayOf(
            -28,   0,  29,  12,  59,  44,  43,  45,
            -24, -39,  -5,   1, -16,  57,  28,  54,
            -13, -17,   7,   8,  29,  56,  47,  57,
            -27, -27, -16, -16,  -1,  17,  -2,   1,
             -9, -26,  -9, -10,  -2,  -4,   3,  -3,
            -14,   2, -11,  -2,  -5,   2,  14,   5,
            -35,  -8,  11,   2,   8,  15,  -3,   1,
             -1, -18,  -9,  10, -15, -25, -31, -50
        ))
        private val EG_QUEEN_PST = flipRanks(intArrayOf(
             -9,  22,  22,  27,  27,  19,  10,  20,
            -17,  20,  32,  41,  58,  25,  30,   0,
            -20,   6,   9,  49,  47,  35,  19,   9,
              3,  22,  24,  45,  57,  40,  57,  36,
            -18,  28,  19,  47,  31,  34,  39,  23,
            -16, -27,  15,   6,   9,  17,  10,   5,
            -22, -23, -30, -16, -16, -23, -36, -32,
            -33, -28, -22, -43,  -5, -32, -20, -41
        ))
        private val MG_KING_PST = flipRanks(intArrayOf(
            -65,  23,  16, -15, -56, -34,   2,  13,
             29,  -1, -20,  -7,  -8,  -4, -38, -29,
             -9,  24,   2, -16, -20,   6,  22, -22,
            -17, -20, -12, -27, -30, -25, -14, -36,
            -49,  -1, -27, -39, -46, -44, -33, -51,
            -14, -14, -22, -46, -44, -30, -15, -27,
              1,   7,  -8, -64, -43, -16,   9,   8,
            -15,  36,  12, -54,   8, -28,  24,  14
        ))
        private val EG_KING_PST = flipRanks(intArrayOf(
            -74, -35, -18, -18, -11,  15,   4, -17,
            -12,  17,  14,  17,  17,  38,  23,  11,
             10,  17,  23,  15,  20,  45,  44,  13,
             -8,  22,  24,  27,  26,  33,  26,   3,
            -18,  -4,  21,  24,  27,  23,   9, -11,
            -19,  -3,  11,  21,  23,  16,   7,  -9,
            -27, -11,   4,  13,  14,   4,  -5, -17,
            -53, -34, -21, -11, -28, -14, -24, -43
        ))

        private val ZOBRIST_PIECE = LongArray(13 * 64)
        private val ZOBRIST_CASTLE = LongArray(16)
        private val ZOBRIST_EP = LongArray(8)
        private val ZOBRIST_SIDE: Long

        init {
            var seed = -0x61c8864680b583ebL
            fun nextRand(): Long {
                seed += -0x61c8864680b583ebL
                var z = seed
                z = (z xor (z ushr 30)) * -0x40a7b892e31b1a47L
                z = (z xor (z ushr 27)) * -0x6b2fb644ecceee15L
                return z xor (z ushr 31)
            }
            for (i in ZOBRIST_PIECE.indices) ZOBRIST_PIECE[i] = nextRand()
            for (i in ZOBRIST_CASTLE.indices) ZOBRIST_CASTLE[i] = nextRand()
            for (i in ZOBRIST_EP.indices) ZOBRIST_EP[i] = nextRand()
            ZOBRIST_SIDE = nextRand()
        }

        private fun packMove(from: Int, to: Int, promo: Int = 0, flags: Int = 0): Int =
            from or (to shl 6) or (promo shl 12) or flags

        private fun moveFrom(mv: Int): Int = mv and 0x3F
        private fun moveTo(mv: Int): Int = (mv ushr 6) and 0x3F
        private fun movePromo(mv: Int): Int = (mv ushr 12) and 0xF
        private fun isMoveEp(mv: Int): Boolean = (mv and FLAG_EP) != 0
        private fun isMoveCastle(mv: Int): Boolean = (mv and FLAG_CASTLE) != 0
        private fun isMoveCapture(mv: Int): Boolean = (mv and FLAG_CAPTURE) != 0

        fun moveToUci(mv: Int): String {
            if (mv == 0) return ""
            val from = moveFrom(mv)
            val to = moveTo(mv)
            val promo = movePromo(mv)
            val base = ChessBoard.squareName(from) + ChessBoard.squareName(to)
            val promoChar = when (promo) {
                ChessBoard.WQ, ChessBoard.BQ -> "q"
                ChessBoard.WR, ChessBoard.BR -> "r"
                ChessBoard.WB, ChessBoard.BB -> "b"
                ChessBoard.WN, ChessBoard.BN -> "n"
                else -> ""
            }
            return base + promoChar
        }

        fun formatEval(cp: Int?, mate: Int?, turnWhite: Boolean): String {
            val sign = if (turnWhite) 1 else -1
            if (mate != null) {
                val m = mate * sign
                return if (m > 0) "M$m" else "M-${abs(m)}"
            }
            if (cp != null) {
                val valPawns = (cp * sign) / 100.0
                return String.format(Locale.US, "%+.2f", valPawns)
            }
            return "0.00"
        }

        fun evalToPlayerPawns(evalStr: String, playerWhite: Boolean): Double {
            val num = when {
                evalStr.startsWith("M-") -> -100.0
                evalStr.startsWith("M") -> 100.0
                else -> evalStr.toDoubleOrNull() ?: 0.0
            }
            return if (playerWhite) num else -num
        }

        fun computeWinPct(scorePawns: Double): Double {
            val clamped = max(-15.0, min(15.0, scorePawns))
            return 50.0 + 50.0 * (2.0 / (1.0 + exp(-0.368208 * clamped)) - 1.0)
        }

        fun computeMoveAcc(winLoss: Double): Double {
            return max(0.0, min(100.0, 103.1668 * exp(-0.04354 * max(0.0, winLoss)) - 3.1669))
        }
    }

    /**
     * Mutable zero-allocation board state used internally during alpha-beta search.
     */
    internal class FastBoard {
        val squares = IntArray(64)
        var whiteToMove = true
        var castling = 0
        var epSquare = -1
        var halfMoveClock = 0
        var fullMoveNumber = 1
        var wKingSq = -1
        var bKingSq = -1
        var hash = 0L

        private val undoCap = IntArray(MAX_PLY + 16)
        private val undoCastle = IntArray(MAX_PLY + 16)
        private val undoEp = IntArray(MAX_PLY + 16)
        private val undoHalf = IntArray(MAX_PLY + 16)
        private val undoWKing = IntArray(MAX_PLY + 16)
        private val undoBKing = IntArray(MAX_PLY + 16)
        private val undoHash = LongArray(MAX_PLY + 16)
        private var plyPtr = 0

        fun loadFrom(board: ChessBoard) {
            System.arraycopy(board.squares, 0, squares, 0, 64)
            whiteToMove = board.whiteToMove
            castling = board.castling
            epSquare = board.epSquare
            halfMoveClock = board.halfMoveClock
            fullMoveNumber = board.fullMoveNumber
            wKingSq = -1
            bKingSq = -1
            for (sq in 0..63) {
                val p = squares[sq]
                if (p == ChessBoard.WK) wKingSq = sq
                else if (p == ChessBoard.BK) bKingSq = sq
            }
            plyPtr = 0
            hash = computeHash()
        }

        fun computeHash(): Long {
            var h = 0L
            for (sq in 0..63) {
                val p = squares[sq]
                if (p != ChessBoard.EMPTY) {
                    h = h xor ZOBRIST_PIECE[p * 64 + sq]
                }
            }
            if (!whiteToMove) h = h xor ZOBRIST_SIDE
            h = h xor ZOBRIST_CASTLE[castling and 0xF]
            if (epSquare in 0..63) h = h xor ZOBRIST_EP[epSquare and 7]
            return h
        }

        fun isSquareAttacked(sq: Int, byWhite: Boolean): Boolean {
            val f = sq and 7
            val r = sq ushr 3

            val pawn = if (byWhite) ChessBoard.WP else ChessBoard.BP
            val pawnRank = if (byWhite) r - 1 else r + 1
            if (pawnRank in 0..7) {
                val base = pawnRank * 8
                if (f > 0 && squares[base + f - 1] == pawn) return true
                if (f < 7 && squares[base + f + 1] == pawn) return true
            }

            val knight = if (byWhite) ChessBoard.WN else ChessBoard.BN
            for (off in KNIGHT_OFFSETS) {
                val nf = f + off[0]
                val nr = r + off[1]
                if (nf in 0..7 && nr in 0..7 && squares[nr * 8 + nf] == knight) return true
            }

            val king = if (byWhite) ChessBoard.WK else ChessBoard.BK
            for (off in KING_OFFSETS) {
                val nf = f + off[0]
                val nr = r + off[1]
                if (nf in 0..7 && nr in 0..7 && squares[nr * 8 + nf] == king) return true
            }

            val bishop = if (byWhite) ChessBoard.WB else ChessBoard.BB
            val queen = if (byWhite) ChessBoard.WQ else ChessBoard.BQ
            for (d in BISHOP_DIRS) {
                var nf = f + d[0]
                var nr = r + d[1]
                while (nf in 0..7 && nr in 0..7) {
                    val p = squares[nr * 8 + nf]
                    if (p != ChessBoard.EMPTY) {
                        if (p == bishop || p == queen) return true
                        break
                    }
                    nf += d[0]
                    nr += d[1]
                }
            }

            val rook = if (byWhite) ChessBoard.WR else ChessBoard.BR
            for (d in ROOK_DIRS) {
                var nf = f + d[0]
                var nr = r + d[1]
                while (nf in 0..7 && nr in 0..7) {
                    val p = squares[nr * 8 + nf]
                    if (p != ChessBoard.EMPTY) {
                        if (p == rook || p == queen) return true
                        break
                    }
                    nf += d[0]
                    nr += d[1]
                }
            }
            return false
        }

        fun isInCheck(whiteSide: Boolean): Boolean {
            val kSq = if (whiteSide) wKingSq else bKingSq
            return kSq >= 0 && isSquareAttacked(kSq, !whiteSide)
        }

        fun hasNonPawnMaterial(whiteSide: Boolean): Boolean {
            val minP = if (whiteSide) ChessBoard.WN else ChessBoard.BN
            val maxP = if (whiteSide) ChessBoard.WQ else ChessBoard.BQ
            for (sq in 0..63) {
                val p = squares[sq]
                if (p in minP..maxP) return true
            }
            return false
        }

        fun makeMove(mv: Int): Boolean {
            val idx = plyPtr
            val from = moveFrom(mv)
            val to = moveTo(mv)
            val promo = movePromo(mv)
            val moved = squares[from]
            val cap = squares[to]
            val usWhite = whiteToMove

            undoCap[idx] = cap
            undoCastle[idx] = castling
            undoEp[idx] = epSquare
            undoHalf[idx] = halfMoveClock
            undoWKing[idx] = wKingSq
            undoBKing[idx] = bKingSq
            undoHash[idx] = hash
            plyPtr = idx + 1

            var h = hash
            if (epSquare in 0..63) h = h xor ZOBRIST_EP[epSquare and 7]
            h = h xor ZOBRIST_CASTLE[castling and 0xF]

            // Remove moved piece from `from`
            h = h xor ZOBRIST_PIECE[moved * 64 + from]
            squares[from] = ChessBoard.EMPTY

            if (isMoveEp(mv)) {
                val capSq = (from and 56) or (to and 7)
                val epPawn = squares[capSq]
                undoCap[idx] = epPawn
                h = h xor ZOBRIST_PIECE[epPawn * 64 + capSq]
                squares[capSq] = ChessBoard.EMPTY
            } else if (cap != ChessBoard.EMPTY) {
                h = h xor ZOBRIST_PIECE[cap * 64 + to]
            }

            val placed = if (promo != 0) promo else moved
            squares[to] = placed
            h = h xor ZOBRIST_PIECE[placed * 64 + to]

            if (moved == ChessBoard.WK) wKingSq = to
            else if (moved == ChessBoard.BK) bKingSq = to

            if (isMoveCastle(mv)) {
                val rankBase = from and 56
                if ((to and 7) == 6) {
                    val rFrom = rankBase + 7
                    val rTo = rankBase + 5
                    val rook = squares[rFrom]
                    squares[rFrom] = ChessBoard.EMPTY
                    squares[rTo] = rook
                    h = h xor ZOBRIST_PIECE[rook * 64 + rFrom] xor ZOBRIST_PIECE[rook * 64 + rTo]
                } else {
                    val rFrom = rankBase
                    val rTo = rankBase + 3
                    val rook = squares[rFrom]
                    squares[rFrom] = ChessBoard.EMPTY
                    squares[rTo] = rook
                    h = h xor ZOBRIST_PIECE[rook * 64 + rFrom] xor ZOBRIST_PIECE[rook * 64 + rTo]
                }
            }

            var nextCastle = castling
            if (moved == ChessBoard.WK) nextCastle = nextCastle and (ChessBoard.CASTLE_WK or ChessBoard.CASTLE_WQ).inv()
            else if (moved == ChessBoard.BK) nextCastle = nextCastle and (ChessBoard.CASTLE_BK or ChessBoard.CASTLE_BQ).inv()
            if (from == 7 || to == 7) nextCastle = nextCastle and ChessBoard.CASTLE_WK.inv()
            if (from == 0 || to == 0) nextCastle = nextCastle and ChessBoard.CASTLE_WQ.inv()
            if (from == 63 || to == 63) nextCastle = nextCastle and ChessBoard.CASTLE_BK.inv()
            if (from == 56 || to == 56) nextCastle = nextCastle and ChessBoard.CASTLE_BQ.inv()
            castling = nextCastle
            h = h xor ZOBRIST_CASTLE[nextCastle and 0xF]

            var nextEp = -1
            if ((moved == ChessBoard.WP || moved == ChessBoard.BP) && abs((to ushr 3) - (from ushr 3)) == 2) {
                nextEp = (from + to) ushr 1
                h = h xor ZOBRIST_EP[nextEp and 7]
            }
            epSquare = nextEp

            val isPawnOrCap = moved == ChessBoard.WP || moved == ChessBoard.BP || cap != ChessBoard.EMPTY || isMoveEp(mv)
            halfMoveClock = if (isPawnOrCap) 0 else halfMoveClock + 1
            if (!usWhite) fullMoveNumber++

            whiteToMove = !usWhite
            hash = h xor ZOBRIST_SIDE

            if (isInCheck(usWhite)) {
                unmakeMove(mv)
                return false
            }
            return true
        }

        fun unmakeMove(mv: Int) {
            val idx = plyPtr - 1
            plyPtr = idx
            val from = moveFrom(mv)
            val to = moveTo(mv)
            val promo = movePromo(mv)

            if (whiteToMove) fullMoveNumber-- // reverting black's move
            whiteToMove = !whiteToMove

            val moved = if (promo != 0) {
                if (whiteToMove) ChessBoard.WP else ChessBoard.BP
            } else {
                squares[to]
            }
            squares[from] = moved

            if (isMoveEp(mv)) {
                val capSq = (from and 56) or (to and 7)
                squares[to] = ChessBoard.EMPTY
                squares[capSq] = undoCap[idx]
            } else {
                squares[to] = undoCap[idx]
            }

            if (isMoveCastle(mv)) {
                val rankBase = from and 56
                if ((to and 7) == 6) {
                    val rFrom = rankBase + 7
                    val rTo = rankBase + 5
                    squares[rFrom] = squares[rTo]
                    squares[rTo] = ChessBoard.EMPTY
                } else {
                    val rFrom = rankBase
                    val rTo = rankBase + 3
                    squares[rFrom] = squares[rTo]
                    squares[rTo] = ChessBoard.EMPTY
                }
            }

            castling = undoCastle[idx]
            epSquare = undoEp[idx]
            halfMoveClock = undoHalf[idx]
            wKingSq = undoWKing[idx]
            bKingSq = undoBKing[idx]
            hash = undoHash[idx]
        }

        fun makeNullMove() {
            val idx = plyPtr
            undoCap[idx] = 0
            undoCastle[idx] = castling
            undoEp[idx] = epSquare
            undoHalf[idx] = halfMoveClock
            undoWKing[idx] = wKingSq
            undoBKing[idx] = bKingSq
            undoHash[idx] = hash
            plyPtr = idx + 1

            if (epSquare in 0..63) hash = hash xor ZOBRIST_EP[epSquare and 7]
            epSquare = -1
            halfMoveClock++
            whiteToMove = !whiteToMove
            hash = hash xor ZOBRIST_SIDE
        }

        fun unmakeNullMove() {
            val idx = plyPtr - 1
            plyPtr = idx
            whiteToMove = !whiteToMove
            castling = undoCastle[idx]
            epSquare = undoEp[idx]
            halfMoveClock = undoHalf[idx]
            wKingSq = undoWKing[idx]
            bKingSq = undoBKing[idx]
            hash = undoHash[idx]
        }

        fun genPseudoMoves(out: IntArray, capturesOnly: Boolean): Int {
            var count = 0
            val usWhite = whiteToMove
            val pDir = if (usWhite) 8 else -8
            val pStartRank = if (usWhite) 1 else 6
            val pPromoRank = if (usWhite) 7 else 0

            for (sq in 0..63) {
                val p = squares[sq]
                if (p == ChessBoard.EMPTY) continue
                val isW = p <= ChessBoard.WK
                if (isW != usWhite) continue

                val f = sq and 7
                val r = sq ushr 3

                when (p) {
                    ChessBoard.WP, ChessBoard.BP -> {
                        val nr = r + (if (usWhite) 1 else -1)
                        if (nr in 0..7) {
                            val fwd = sq + pDir
                            if (squares[fwd] == ChessBoard.EMPTY) {
                                if (nr == pPromoRank) {
                                    if (usWhite) {
                                        out[count++] = packMove(sq, fwd, ChessBoard.WQ)
                                        if (!capturesOnly) {
                                            out[count++] = packMove(sq, fwd, ChessBoard.WR)
                                            out[count++] = packMove(sq, fwd, ChessBoard.WB)
                                            out[count++] = packMove(sq, fwd, ChessBoard.WN)
                                        }
                                    } else {
                                        out[count++] = packMove(sq, fwd, ChessBoard.BQ)
                                        if (!capturesOnly) {
                                            out[count++] = packMove(sq, fwd, ChessBoard.BR)
                                            out[count++] = packMove(sq, fwd, ChessBoard.BB)
                                            out[count++] = packMove(sq, fwd, ChessBoard.BN)
                                        }
                                    }
                                } else if (!capturesOnly) {
                                    out[count++] = packMove(sq, fwd)
                                    if (r == pStartRank) {
                                        val fwd2 = fwd + pDir
                                        if (squares[fwd2] == ChessBoard.EMPTY) {
                                            out[count++] = packMove(sq, fwd2)
                                        }
                                    }
                                }
                            }

                            // Pawn captures
                            if (f > 0) {
                                val capSq = fwd - 1
                                val target = squares[capSq]
                                if (target != ChessBoard.EMPTY && (target <= ChessBoard.WK) != usWhite) {
                                    if (nr == pPromoRank) {
                                        val promos = if (usWhite) {
                                            intArrayOf(ChessBoard.WQ, ChessBoard.WR, ChessBoard.WB, ChessBoard.WN)
                                        } else {
                                            intArrayOf(ChessBoard.BQ, ChessBoard.BR, ChessBoard.BB, ChessBoard.BN)
                                        }
                                        for (pr in promos) {
                                            if (!capturesOnly || pr == ChessBoard.WQ || pr == ChessBoard.BQ) {
                                                out[count++] = packMove(sq, capSq, pr, FLAG_CAPTURE)
                                            }
                                        }
                                    } else {
                                        out[count++] = packMove(sq, capSq, 0, FLAG_CAPTURE)
                                    }
                                } else if (capSq == epSquare) {
                                    out[count++] = packMove(sq, capSq, 0, FLAG_EP or FLAG_CAPTURE)
                                }
                            }
                            if (f < 7) {
                                val capSq = fwd + 1
                                val target = squares[capSq]
                                if (target != ChessBoard.EMPTY && (target <= ChessBoard.WK) != usWhite) {
                                    if (nr == pPromoRank) {
                                        val promos = if (usWhite) {
                                            intArrayOf(ChessBoard.WQ, ChessBoard.WR, ChessBoard.WB, ChessBoard.WN)
                                        } else {
                                            intArrayOf(ChessBoard.BQ, ChessBoard.BR, ChessBoard.BB, ChessBoard.BN)
                                        }
                                        for (pr in promos) {
                                            if (!capturesOnly || pr == ChessBoard.WQ || pr == ChessBoard.BQ) {
                                                out[count++] = packMove(sq, capSq, pr, FLAG_CAPTURE)
                                            }
                                        }
                                    } else {
                                        out[count++] = packMove(sq, capSq, 0, FLAG_CAPTURE)
                                    }
                                } else if (capSq == epSquare) {
                                    out[count++] = packMove(sq, capSq, 0, FLAG_EP or FLAG_CAPTURE)
                                }
                            }
                        }
                    }

                    ChessBoard.WN, ChessBoard.BN -> {
                        for (off in KNIGHT_OFFSETS) {
                            val nf = f + off[0]
                            val nr = r + off[1]
                            if (nf in 0..7 && nr in 0..7) {
                                val to = nr * 8 + nf
                                val target = squares[to]
                                if (target == ChessBoard.EMPTY) {
                                    if (!capturesOnly) out[count++] = packMove(sq, to)
                                } else if ((target <= ChessBoard.WK) != usWhite) {
                                    out[count++] = packMove(sq, to, 0, FLAG_CAPTURE)
                                }
                            }
                        }
                    }

                    ChessBoard.WB, ChessBoard.BB -> {
                        count = genSlide(sq, f, r, usWhite, BISHOP_DIRS, out, count, capturesOnly)
                    }

                    ChessBoard.WR, ChessBoard.BR -> {
                        count = genSlide(sq, f, r, usWhite, ROOK_DIRS, out, count, capturesOnly)
                    }

                    ChessBoard.WQ, ChessBoard.BQ -> {
                        count = genSlide(sq, f, r, usWhite, BISHOP_DIRS, out, count, capturesOnly)
                        count = genSlide(sq, f, r, usWhite, ROOK_DIRS, out, count, capturesOnly)
                    }

                    ChessBoard.WK, ChessBoard.BK -> {
                        for (off in KING_OFFSETS) {
                            val nf = f + off[0]
                            val nr = r + off[1]
                            if (nf in 0..7 && nr in 0..7) {
                                val to = nr * 8 + nf
                                val target = squares[to]
                                if (target == ChessBoard.EMPTY) {
                                    if (!capturesOnly) out[count++] = packMove(sq, to)
                                } else if ((target <= ChessBoard.WK) != usWhite) {
                                    out[count++] = packMove(sq, to, 0, FLAG_CAPTURE)
                                }
                            }
                        }
                        if (!capturesOnly) {
                            count = genCastles(sq, usWhite, out, count)
                        }
                    }
                }
            }
            return count
        }

        private fun genSlide(
            sq: Int,
            f: Int,
            r: Int,
            usWhite: Boolean,
            dirs: Array<IntArray>,
            out: IntArray,
            startCount: Int,
            capturesOnly: Boolean,
        ): Int {
            var count = startCount
            for (d in dirs) {
                var nf = f + d[0]
                var nr = r + d[1]
                while (nf in 0..7 && nr in 0..7) {
                    val to = nr * 8 + nf
                    val target = squares[to]
                    if (target == ChessBoard.EMPTY) {
                        if (!capturesOnly) out[count++] = packMove(sq, to)
                    } else {
                        if ((target <= ChessBoard.WK) != usWhite) {
                            out[count++] = packMove(sq, to, 0, FLAG_CAPTURE)
                        }
                        break
                    }
                    nf += d[0]
                    nr += d[1]
                }
            }
            return count
        }

        private fun genCastles(sq: Int, usWhite: Boolean, out: IntArray, startCount: Int): Int {
            var count = startCount
            if (usWhite) {
                if (sq != 4 || isSquareAttacked(4, false)) return count
                if ((castling and ChessBoard.CASTLE_WK) != 0 &&
                    squares[7] == ChessBoard.WR &&
                    squares[5] == ChessBoard.EMPTY &&
                    squares[6] == ChessBoard.EMPTY &&
                    !isSquareAttacked(5, false) &&
                    !isSquareAttacked(6, false)
                ) {
                    out[count++] = packMove(4, 6, 0, FLAG_CASTLE)
                }
                if ((castling and ChessBoard.CASTLE_WQ) != 0 &&
                    squares[0] == ChessBoard.WR &&
                    squares[3] == ChessBoard.EMPTY &&
                    squares[2] == ChessBoard.EMPTY &&
                    squares[1] == ChessBoard.EMPTY &&
                    !isSquareAttacked(3, false) &&
                    !isSquareAttacked(2, false)
                ) {
                    out[count++] = packMove(4, 2, 0, FLAG_CASTLE)
                }
            } else {
                if (sq != 60 || isSquareAttacked(60, true)) return count
                if ((castling and ChessBoard.CASTLE_BK) != 0 &&
                    squares[63] == ChessBoard.BR &&
                    squares[61] == ChessBoard.EMPTY &&
                    squares[62] == ChessBoard.EMPTY &&
                    !isSquareAttacked(61, true) &&
                    !isSquareAttacked(62, true)
                ) {
                    out[count++] = packMove(60, 62, 0, FLAG_CASTLE)
                }
                if ((castling and ChessBoard.CASTLE_BQ) != 0 &&
                    squares[56] == ChessBoard.BR &&
                    squares[59] == ChessBoard.EMPTY &&
                    squares[58] == ChessBoard.EMPTY &&
                    squares[57] == ChessBoard.EMPTY &&
                    !isSquareAttacked(59, true) &&
                    !isSquareAttacked(58, true)
                ) {
                    out[count++] = packMove(60, 58, 0, FLAG_CASTLE)
                }
            }
            return count
        }

        fun perft(depth: Int): Long {
            if (depth == 0) return 1L
            val moves = IntArray(MAX_MOVES)
            val n = genPseudoMoves(moves, false)
            var nodes = 0L
            for (i in 0 until n) {
                val mv = moves[i]
                if (!makeMove(mv)) continue
                nodes += if (depth == 1) 1L else perft(depth - 1)
                unmakeMove(mv)
            }
            return nodes
        }
    }

    private val lock = Any()
    private val fb = FastBoard()

    // Transposition Table
    private val ttKeys = LongArray(TT_SIZE)
    private val ttMeta = LongArray(TT_SIZE) // bits 0..18: move, 19..20: flag, 21..28: depth, 32..47: score+32768

    // Preallocated per-ply search buffers
    private val moveBuf = Array(MAX_PLY) { IntArray(MAX_MOVES) }
    private val scoreBuf = Array(MAX_PLY) { IntArray(MAX_MOVES) }
    private val killers = Array(MAX_PLY) { IntArray(2) }
    private val history = Array(2) { Array(64) { IntArray(64) } }
    private val pvTable = Array(MAX_PLY) { IntArray(MAX_PLY) }
    private val pvLen = IntArray(MAX_PLY)
    private val pathHashes = LongArray(MAX_PLY + 8)

    // Reusable evaluation scratch arrays
    private val wPawnFiles = IntArray(8)
    private val bPawnFiles = IntArray(8)
    private val wPawnMinRank = IntArray(8)
    private val wPawnMaxRank = IntArray(8)
    private val bPawnMinRank = IntArray(8)
    private val bPawnMaxRank = IntArray(8)

    private var activeStyle = PlayStyle.HUMAN
    private var rootSideWhite = true
    private var currentIterDepth = 1
    private var nodesSearched = 0L
    private var deadlineNs = 0L
    private var timeStopped = false

    fun close() {
        // Pure in-memory Kotlin engine; nothing external to terminate.
    }

    fun clearTables() {
        synchronized(lock) {
            ttKeys.fill(0L)
            ttMeta.fill(0L)
            for (k in killers) k.fill(0)
            for (s in history) for (row in s) row.fill(0)
        }
    }

    fun analyze(
        board: ChessBoard,
        myColorWhite: Boolean,
        tracker: GameStateTracker,
        playStyle: String = "Human",
        multiLines: Int = 1,
        maxDepth: Int = -1,
    ): EvalResult? {
        if (board.isGameOver()) return null
        val style = PlayStyle.fromId(playStyle)
        val requestedLines = max(1, min(5, multiLines))

        // Check opening book for natural varied openings
        val bookCandidates = OpeningBook.getStyleCandidates(board, style)
        val bookPick = OpeningBook.pickWeighted(bookCandidates, style)

        val searchDepthCap = if (maxDepth <= 0) {
            style.defaultDepth
        } else {
            min(MAX_PLY - 4, maxDepth)
        }
        val budgetMs = if (maxDepth <= 0) {
            style.movetimeMs
        } else {
            max(style.movetimeMs, min(2200L, maxDepth * 130L))
        }
        val effectiveMultiPv = max(requestedLines, style.searchMultiPv)

        val rawLines = synchronized(lock) {
            searchPosition(
                board = board,
                style = style,
                depthCap = searchDepthCap,
                movetimeMs = if (bookPick != null) min(240L, budgetMs) else budgetMs,
                multiPv = effectiveMultiPv,
            )
        }

        if (rawLines.lines.isEmpty()) return null

        val mergedLines = if (bookPick != null && board.isLegalUci(bookPick)) {
            promoteBookMoveIfSound(board, rawLines.lines, bookPick, style)
        } else {
            rawLines.lines
        }

        val selected = selectByPlayStyle(
            board = board,
            tracker = tracker,
            lines = mergedLines,
            style = style,
            multiLines = requestedLines,
        )

        return EvalResult(
            fen = board.fen(),
            turnWhite = board.whiteToMove,
            depth = rawLines.depth,
            evaluation = selected[0].evaluation,
            lines = selected,
            bestMove = selected[0].moves[0],
        )
    }

    private data class RawSearchOutput(
        val depth: Int,
        val lines: List<EngineLine>,
    )

    private fun promoteBookMoveIfSound(
        board: ChessBoard,
        searchedLines: List<EngineLine>,
        bookUci: String,
        style: PlayStyle,
    ): List<EngineLine> {
        val existingIdx = searchedLines.indexOfFirst { it.moves.firstOrNull() == bookUci }
        val topScore = evalToPlayerPawns(searchedLines[0].evaluation, board.whiteToMove)
        if (existingIdx == 0) return searchedLines
        if (existingIdx > 0) {
            val bookLine = searchedLines[existingIdx]
            val bookScore = evalToPlayerPawns(bookLine.evaluation, board.whiteToMove)
            // Keep book variety unless the book move walks into a severe blunder (> 0.65 pawn drop)
            if (topScore - bookScore <= 0.65) {
                val reordered = ArrayList<EngineLine>(searchedLines.size)
                reordered.add(bookLine)
                for (i in searchedLines.indices) if (i != existingIdx) reordered.add(searchedLines[i])
                return reordered
            }
            return searchedLines
        }
        // Book move wasn't in MultiPV top K; evaluate it cleanly with a quick 3-ply check
        val mv = board.parseUci(bookUci) ?: return searchedLines
        val nextBoard = board.push(mv)
        if (nextBoard.isGameOver()) {
            // Instant checkmate or stalemate in book
            return searchedLines
        }
        val quickReply = synchronized(lock) {
            searchPosition(nextBoard, style, depthCap = 3, movetimeMs = 90L, multiPv = 1)
        }
        val replyLine = quickReply.lines.firstOrNull() ?: return searchedLines
        if (replyLine.mate != null && replyLine.mate > 0) {
            return searchedLines
        }
        val bookCpFromSide = if (replyLine.mate != null && replyLine.mate < 0) {
            MATE_SCORE
        } else {
            -(replyLine.cp ?: 0)
        }
        val bookPlayerPawns = bookCpFromSide / 100.0
        if (topScore - bookPlayerPawns > 0.65) {
            return searchedLines
        }
        val ev = formatEval(
            if (replyLine.mate != null) null else bookCpFromSide,
            replyLine.mate?.let { -it },
            board.whiteToMove,
        )
        val bookLine = EngineLine(
            moves = listOf(bookUci) + replyLine.moves,
            evaluation = ev,
            cp = if (replyLine.mate != null) null else bookCpFromSide,
            mate = replyLine.mate?.let { -it },
        )
        return listOf(bookLine) + searchedLines
    }

    private fun searchPosition(
        board: ChessBoard,
        style: PlayStyle,
        depthCap: Int,
        movetimeMs: Long,
        multiPv: Int,
    ): RawSearchOutput {
        activeStyle = style
        rootSideWhite = board.whiteToMove
        fb.loadFrom(board)

        for (k in killers) k.fill(0)
        // Age history rather than clearing completely so move ordering persists across turns
        for (s in 0..1) {
            for (f in 0..63) {
                val row = history[s][f]
                for (t in 0..63) row[t] = row[t] ushr 2
            }
        }

        // Generate legal root moves
        val pseudoRoot = IntArray(MAX_MOVES)
        val pseudoCount = fb.genPseudoMoves(pseudoRoot, false)
        val rootMoves = IntArray(pseudoCount)
        var rootCount = 0
        for (i in 0 until pseudoCount) {
            val mv = pseudoRoot[i]
            if (fb.makeMove(mv)) {
                rootMoves[rootCount++] = mv
                fb.unmakeMove(mv)
            }
        }
        if (rootCount == 0) return RawSearchOutput(0, emptyList())

        val numPv = min(multiPv, rootCount)
        val rootScores = IntArray(rootCount)
        val rootPvs = Array(rootCount) { IntArray(MAX_PLY) }
        val rootPvLens = IntArray(rootCount)

        nodesSearched = 0L
        timeStopped = false
        deadlineNs = System.nanoTime() + movetimeMs * 1_000_000L

        var completedDepth = 0
        val bestResults = ArrayList<EngineLine>(numPv)

        for (depth in 1..depthCap) {
            currentIterDepth = depth
            if (depth > 1 && System.nanoTime() >= deadlineNs) break
            var iterationAborted = false

            // MultiPV loop: find the k-th best move among rootMoves[k until rootCount]
            for (pvIdx in 0 until numPv) {
                var bestIdx = pvIdx
                var bestScore = -INF
                var alpha = -INF
                val beta = INF

                for (i in pvIdx until rootCount) {
                    val mv = rootMoves[i]
                    fb.makeMove(mv)
                    pathHashes[0] = fb.hash
                    val score: Int
                    if (i == pvIdx) {
                        score = -alphaBeta(depth - 1, 1, -beta, -alpha, allowNull = true)
                    } else {
                        var s = -alphaBeta(depth - 1, 1, -alpha - 1, -alpha, allowNull = true)
                        if (!timeStopped && s > alpha) {
                            s = -alphaBeta(depth - 1, 1, -beta, -alpha, allowNull = true)
                        }
                        score = s
                    }
                    fb.unmakeMove(mv)

                    if (timeStopped && depth > 1) {
                        iterationAborted = true
                        break
                    }

                    if (score > bestScore) {
                        bestScore = score
                        bestIdx = i
                        if (score > alpha) alpha = score

                        // Capture PV line for this root move
                        val childLen = pvLen[1]
                        rootPvs[i][0] = mv
                        for (p in 0 until childLen) {
                            rootPvs[i][p + 1] = pvTable[1][p]
                        }
                        rootPvLens[i] = childLen + 1
                    }
                }

                if (iterationAborted) break

                // Swap bestIdx into pvIdx
                if (bestIdx != pvIdx) {
                    val tmpMv = rootMoves[pvIdx]
                    rootMoves[pvIdx] = rootMoves[bestIdx]
                    rootMoves[bestIdx] = tmpMv

                    val tmpPv = rootPvs[pvIdx]
                    rootPvs[pvIdx] = rootPvs[bestIdx]
                    rootPvs[bestIdx] = tmpPv

                    val tmpLen = rootPvLens[pvIdx]
                    rootPvLens[pvIdx] = rootPvLens[bestIdx]
                    rootPvLens[bestIdx] = tmpLen
                }
                rootScores[pvIdx] = bestScore
            }

            if (iterationAborted) break

            completedDepth = depth
            bestResults.clear()
            for (k in 0 until numPv) {
                val len = rootPvLens[k]
                val uciMoves = ArrayList<String>(max(1, len))
                if (len > 0) {
                    for (p in 0 until len) uciMoves.add(moveToUci(rootPvs[k][p]))
                } else {
                    uciMoves.add(moveToUci(rootMoves[k]))
                }

                val sc = rootScores[k]
                val isMate = abs(sc) >= MATE_THRESHOLD
                val matePlies = if (isMate) max(1, MATE_SCORE - abs(sc)) else null
                val mateMoves = matePlies?.let {
                    val full = (it + 1) / 2
                    if (sc > 0) full else -full
                }
                val cpVal = if (isMate) null else sc
                bestResults.add(
                    EngineLine(
                        moves = uciMoves,
                        evaluation = formatEval(cpVal, mateMoves, board.whiteToMove),
                        cp = cpVal,
                        mate = mateMoves,
                    )
                )
            }

            // Early exit if forced mate in 1 found on depth >= 3 and single PV, or all moves are mate
            if (numPv == 1 && abs(rootScores[0]) >= MATE_THRESHOLD && depth >= 4) break
        }

        return RawSearchOutput(completedDepth, bestResults)
    }

    private fun checkTime() {
        if (currentIterDepth > 1 && (nodesSearched and 1023L) == 0L && System.nanoTime() >= deadlineNs) {
            timeStopped = true
        }
    }

    private fun alphaBeta(
        depthInput: Int,
        ply: Int,
        alphaInput: Int,
        beta: Int,
        allowNull: Boolean,
    ): Int {
        if (ply >= MAX_PLY - 1) return evaluate(fb, activeStyle)

        pvLen[ply] = 0
        nodesSearched++
        checkTime()
        if (timeStopped) return 0

        var alpha = alphaInput
        val isPv = beta - alpha > 1

        // 50-move and search-path repetition detection
        if (fb.halfMoveClock >= 100) return drawScore()
        val curHash = fb.hash
        for (i in ply - 2 downTo max(0, ply - fb.halfMoveClock) step 2) {
            if (pathHashes[i] == curHash) return drawScore()
        }

        // Mate distance pruning
        val mateAlpha = max(alpha, -MATE_SCORE + ply)
        val mateBeta = min(beta, MATE_SCORE - ply - 1)
        if (mateAlpha >= mateBeta) return mateAlpha

        val inCheck = fb.isInCheck(fb.whiteToMove)
        var depth = depthInput
        if (inCheck && depth < MAX_PLY - 4) depth++

        if (depth <= 0) {
            return quiescence(ply, alpha, beta, 0)
        }

        // Transposition Table probe
        val ttIdx = (curHash.toInt()) and TT_MASK
        var ttMove = 0
        if (ttKeys[ttIdx] == curHash && ttMeta[ttIdx] != 0L) {
            val meta = ttMeta[ttIdx]
            ttMove = (meta and 0x7FFFFL).toInt()
            val ttFlag = ((meta ushr 19) and 3L).toInt()
            val ttDepth = ((meta ushr 21) and 0xFFL).toInt()
            var ttScore = (((meta ushr 32) and 0xFFFFL).toInt()) - 32768
            if (ttScore > MATE_THRESHOLD) ttScore -= ply
            else if (ttScore < -MATE_THRESHOLD) ttScore += ply

            if (ttDepth >= depth && !isPv) {
                when (ttFlag) {
                    TT_EXACT -> return ttScore
                    TT_LOWER -> if (ttScore >= beta) return ttScore
                    TT_UPPER -> if (ttScore <= alpha) return ttScore
                }
            }
        }

        // Null Move Pruning
        if (allowNull && !isPv && !inCheck && depth >= 3 && fb.hasNonPawnMaterial(fb.whiteToMove)) {
            val r = 2 + depth / 4
            fb.makeNullMove()
            pathHashes[ply] = fb.hash
            val nullScore = -alphaBeta(depth - 1 - r, ply + 1, -beta, -beta + 1, allowNull = false)
            fb.unmakeNullMove()
            if (timeStopped) return 0
            if (nullScore >= beta) return beta
        }

        // Static eval for futility pruning
        val staticEval = if (!inCheck && !isPv && depth <= 2) evaluate(fb, activeStyle) else 0
        if (!inCheck && !isPv && depth == 1 && staticEval + 180 <= alpha) {
            return quiescence(ply, alpha, beta, 0)
        }

        val moves = moveBuf[ply]
        val scores = scoreBuf[ply]
        val pseudoCount = fb.genPseudoMoves(moves, false)
        scoreMoves(moves, scores, pseudoCount, ply, ttMove)

        var legalCount = 0
        var bestScore = -INF
        var bestMove = 0
        val origAlpha = alpha
        val sideIdx = if (fb.whiteToMove) 0 else 1

        for (i in 0 until pseudoCount) {
            pickBestMove(moves, scores, i, pseudoCount)
            val mv = moves[i]
            val isCaptureOrPromo = isMoveCapture(mv) || movePromo(mv) != 0

            if (!fb.makeMove(mv)) continue
            legalCount++
            pathHashes[ply] = fb.hash

            val givesCheck = fb.isInCheck(fb.whiteToMove)

            // Futility pruning at depth <= 2 for quiet non-checking moves
            if (!inCheck && !isPv && !isCaptureOrPromo && !givesCheck && depth <= 2 && legalCount > 1) {
                val margin = if (depth == 1) 160 else 340
                if (staticEval + margin <= alpha) {
                    fb.unmakeMove(mv)
                    continue
                }
            }

            var score: Int
            if (legalCount == 1) {
                score = -alphaBeta(depth - 1, ply + 1, -beta, -alpha, allowNull = true)
            } else {
                // Late Move Reductions (LMR)
                var reduction = 0
                if (depth >= 3 && legalCount >= 4 && !inCheck && !isCaptureOrPromo && !givesCheck) {
                    reduction = if (legalCount >= 10 && depth >= 5) 2 else 1
                    if (!isPv && mv != killers[ply][0] && mv != killers[ply][1]) {
                        reduction++
                    }
                    reduction = min(reduction, depth - 2)
                }

                score = -alphaBeta(depth - 1 - reduction, ply + 1, -alpha - 1, -alpha, allowNull = true)
                if (!timeStopped && reduction > 0 && score > alpha) {
                    score = -alphaBeta(depth - 1, ply + 1, -alpha - 1, -alpha, allowNull = true)
                }
                if (!timeStopped && score > alpha && score < beta) {
                    score = -alphaBeta(depth - 1, ply + 1, -beta, -alpha, allowNull = true)
                }
            }

            fb.unmakeMove(mv)
            if (timeStopped) return 0

            if (score > bestScore) {
                bestScore = score
                bestMove = mv
                if (score > alpha) {
                    alpha = score
                    // Update triangular PV
                    val childLen = pvLen[ply + 1]
                    pvTable[ply][0] = mv
                    val copyLen = min(childLen, MAX_PLY - ply - 2)
                    for (p in 0 until copyLen) {
                        pvTable[ply][p + 1] = pvTable[ply + 1][p]
                    }
                    pvLen[ply] = copyLen + 1

                    if (alpha >= beta) {
                        if (!isCaptureOrPromo) {
                            if (killers[ply][0] != mv) {
                                killers[ply][1] = killers[ply][0]
                                killers[ply][0] = mv
                            }
                            val from = moveFrom(mv)
                            val to = moveTo(mv)
                            val bonus = depth * depth
                            history[sideIdx][from][to] = min(16000, history[sideIdx][from][to] + bonus)
                        }
                        break
                    }
                }
            }
        }

        if (legalCount == 0) {
            return if (inCheck) -MATE_SCORE + ply else 0
        }

        // Store in Transposition Table
        val flag = when {
            bestScore <= origAlpha -> TT_UPPER
            bestScore >= beta -> TT_LOWER
            else -> TT_EXACT
        }
        var storedScore = bestScore
        if (storedScore > MATE_THRESHOLD) storedScore += ply
        else if (storedScore < -MATE_THRESHOLD) storedScore -= ply

        val packedMeta = (bestMove.toLong() and 0x7FFFFL) or
            ((flag.toLong() and 3L) shl 19) or
            ((depth.toLong() and 0xFFL) shl 21) or
            (((storedScore + 32768).toLong() and 0xFFFFL) shl 32)
        ttKeys[ttIdx] = curHash
        ttMeta[ttIdx] = packedMeta

        return bestScore
    }

    private fun quiescence(ply: Int, alphaInput: Int, beta: Int, qDepth: Int): Int {
        nodesSearched++
        checkTime()
        if (timeStopped) return 0

        val standPat = evaluate(fb, activeStyle)
        if (ply >= MAX_PLY - 1 || qDepth >= 8) return standPat
        if (standPat >= beta) return beta

        var alpha = alphaInput
        if (standPat > alpha) alpha = standPat

        // Delta pruning: if even capturing a queen cannot reach alpha
        if (standPat + 1100 < alpha) return alpha

        val moves = moveBuf[ply]
        val scores = scoreBuf[ply]
        val capCount = fb.genPseudoMoves(moves, capturesOnly = true)
        scoreMoves(moves, scores, capCount, ply, ttMove = 0)

        for (i in 0 until capCount) {
            pickBestMove(moves, scores, i, capCount)
            val mv = moves[i]

            // Delta prune individual hopeless captures
            val capPiece = fb.squares[moveTo(mv)]
            val promo = movePromo(mv)
            if (promo == 0 && !isMoveEp(mv)) {
                val gain = PIECE_VAL_MG[capPiece] + 220
                if (standPat + gain < alpha) continue
            }

            if (!fb.makeMove(mv)) continue
            val score = -quiescence(ply + 1, -beta, -alpha, qDepth + 1)
            fb.unmakeMove(mv)
            if (timeStopped) return 0

            if (score >= beta) return beta
            if (score > alpha) alpha = score
        }

        return alpha
    }

    private fun drawScore(): Int {
        return if (fb.whiteToMove == rootSideWhite) -activeStyle.contemptCp else activeStyle.contemptCp
    }

    private fun scoreMoves(moves: IntArray, scores: IntArray, count: Int, ply: Int, ttMove: Int) {
        val sideIdx = if (fb.whiteToMove) 0 else 1
        val k1 = killers[ply][0]
        val k2 = killers[ply][1]

        for (i in 0 until count) {
            val mv = moves[i]
            if (mv == ttMove) {
                scores[i] = 1_000_000
                continue
            }
            val promo = movePromo(mv)
            if (isMoveCapture(mv)) {
                val victim = if (isMoveEp(mv)) ChessBoard.WP else fb.squares[moveTo(mv)]
                val attacker = fb.squares[moveFrom(mv)]
                var s = 100_000 + PIECE_VAL_MG[victim] * 16 - PIECE_VAL_MG[attacker]
                if (promo == ChessBoard.WQ || promo == ChessBoard.BQ) s += 9000
                scores[i] = s
            } else if (promo != 0) {
                scores[i] = if (promo == ChessBoard.WQ || promo == ChessBoard.BQ) 95_000 else 60_000
            } else if (mv == k1) {
                scores[i] = 80_000
            } else if (mv == k2) {
                scores[i] = 75_000
            } else {
                scores[i] = history[sideIdx][moveFrom(mv)][moveTo(mv)]
            }
        }
    }

    private fun pickBestMove(moves: IntArray, scores: IntArray, start: Int, count: Int) {
        var bestIdx = start
        var bestSc = scores[start]
        for (j in start + 1 until count) {
            if (scores[j] > bestSc) {
                bestSc = scores[j]
                bestIdx = j
            }
        }
        if (bestIdx != start) {
            val tm = moves[start]
            moves[start] = moves[bestIdx]
            moves[bestIdx] = tm
            val ts = scores[start]
            scores[start] = scores[bestIdx]
            scores[bestIdx] = ts
        }
    }

    /**
     * Tapered MG/EG evaluation modulated by active PlayStyle weights.
     * Positive = good for side to move.
     */
    private fun evaluate(b: FastBoard, style: PlayStyle): Int {
        var mgW = 0
        var egW = 0
        var mgB = 0
        var egB = 0
        var phase = 0

        var wBishops = 0
        var bBishops = 0
        var wKnights = 0
        var bKnights = 0

        wPawnFiles.fill(0)
        bPawnFiles.fill(0)
        wPawnMinRank.fill(8)
        wPawnMaxRank.fill(-1)
        bPawnMinRank.fill(8)
        bPawnMaxRank.fill(-1)

        val sqs = b.squares
        for (sq in 0..63) {
            val p = sqs[sq]
            if (p == ChessBoard.EMPTY) continue
            phase += PHASE_WEIGHT[p]
            val f = sq and 7
            val r = sq ushr 3

            when (p) {
                ChessBoard.WP -> {
                    mgW += PIECE_VAL_MG[p] + MG_PAWN_PST[sq]
                    egW += PIECE_VAL_EG[p] + EG_PAWN_PST[sq]
                    wPawnFiles[f]++
                    if (r < wPawnMinRank[f]) wPawnMinRank[f] = r
                    if (r > wPawnMaxRank[f]) wPawnMaxRank[f] = r
                }
                ChessBoard.WN -> {
                    wKnights++
                    mgW += PIECE_VAL_MG[p] + MG_KNIGHT_PST[sq]
                    egW += PIECE_VAL_EG[p] + EG_KNIGHT_PST[sq]
                }
                ChessBoard.WB -> {
                    wBishops++
                    mgW += PIECE_VAL_MG[p] + MG_BISHOP_PST[sq]
                    egW += PIECE_VAL_EG[p] + EG_BISHOP_PST[sq]
                }
                ChessBoard.WR -> {
                    mgW += PIECE_VAL_MG[p] + MG_ROOK_PST[sq]
                    egW += PIECE_VAL_EG[p] + EG_ROOK_PST[sq]
                }
                ChessBoard.WQ -> {
                    mgW += PIECE_VAL_MG[p] + MG_QUEEN_PST[sq]
                    egW += PIECE_VAL_EG[p] + EG_QUEEN_PST[sq]
                }
                ChessBoard.WK -> {
                    mgW += MG_KING_PST[sq]
                    egW += EG_KING_PST[sq]
                }
                ChessBoard.BP -> {
                    val msq = sq xor 56
                    mgB += PIECE_VAL_MG[p] + MG_PAWN_PST[msq]
                    egB += PIECE_VAL_EG[p] + EG_PAWN_PST[msq]
                    bPawnFiles[f]++
                    if (r < bPawnMinRank[f]) bPawnMinRank[f] = r
                    if (r > bPawnMaxRank[f]) bPawnMaxRank[f] = r
                }
                ChessBoard.BN -> {
                    bKnights++
                    val msq = sq xor 56
                    mgB += PIECE_VAL_MG[p] + MG_KNIGHT_PST[msq]
                    egB += PIECE_VAL_EG[p] + EG_KNIGHT_PST[msq]
                }
                ChessBoard.BB -> {
                    bBishops++
                    val msq = sq xor 56
                    mgB += PIECE_VAL_MG[p] + MG_BISHOP_PST[msq]
                    egB += PIECE_VAL_EG[p] + EG_BISHOP_PST[msq]
                }
                ChessBoard.BR -> {
                    val msq = sq xor 56
                    mgB += PIECE_VAL_MG[p] + MG_ROOK_PST[msq]
                    egB += PIECE_VAL_EG[p] + EG_ROOK_PST[msq]
                }
                ChessBoard.BQ -> {
                    val msq = sq xor 56
                    mgB += PIECE_VAL_MG[p] + MG_QUEEN_PST[msq]
                    egB += PIECE_VAL_EG[p] + EG_QUEEN_PST[msq]
                }
                ChessBoard.BK -> {
                    val msq = sq xor 56
                    mgB += MG_KING_PST[msq]
                    egB += EG_KING_PST[msq]
                }
            }
        }

        // Bishop pair & knight preference
        if (wBishops >= 2) {
            mgW += style.bishopPairBonus
            egW += style.bishopPairBonus + 12
        }
        if (bBishops >= 2) {
            mgB += style.bishopPairBonus
            egB += style.bishopPairBonus + 12
        }
        if (style.knightImbalanceBonus != 0) {
            mgW += wKnights * style.knightImbalanceBonus
            mgB += bKnights * style.knightImbalanceBonus
        }

        // Pawn structure & passed pawns
        var structW = 0
        var structB = 0
        var passedMgW = 0
        var passedEgW = 0
        var passedMgB = 0
        var passedEgB = 0

        for (f in 0..7) {
            val wc = wPawnFiles[f]
            if (wc > 0) {
                if (wc > 1) structW -= (wc - 1) * 14
                val hasAdj = (f > 0 && wPawnFiles[f - 1] > 0) || (f < 7 && wPawnFiles[f + 1] > 0)
                if (!hasAdj) structW -= 14

                val maxR = wPawnMaxRank[f]
                val bFront = min(
                    bPawnMaxRank[f],
                    min(
                        if (f > 0) bPawnMaxRank[f - 1] else -1,
                        if (f < 7) bPawnMaxRank[f + 1] else -1
                    )
                )
                // Check if any black pawn on f-1..f+1 is ahead of maxR
                val blockedByEnemyPawn = (bPawnMaxRank[f] > maxR) ||
                    (f > 0 && bPawnMaxRank[f - 1] > maxR) ||
                    (f < 7 && bPawnMaxRank[f + 1] > maxR)
                if (!blockedByEnemyPawn) {
                    val bonus = PASSED_PAWN_BONUS[maxR]
                    passedMgW += bonus / 2
                    passedEgW += bonus
                }
                if (bFront < 0 && hasAdj) structW += 4
            }

            val bc = bPawnFiles[f]
            if (bc > 0) {
                if (bc > 1) structB -= (bc - 1) * 14
                val hasAdj = (f > 0 && bPawnFiles[f - 1] > 0) || (f < 7 && bPawnFiles[f + 1] > 0)
                if (!hasAdj) structB -= 14

                val minR = bPawnMinRank[f]
                val blockedByEnemyPawn = (wPawnMinRank[f] < minR) ||
                    (f > 0 && wPawnMinRank[f - 1] < minR) ||
                    (f < 7 && wPawnMinRank[f + 1] < minR)
                if (!blockedByEnemyPawn) {
                    val bonus = PASSED_PAWN_BONUS[7 - minR]
                    passedMgB += bonus / 2
                    passedEgB += bonus
                }
            }
        }

        mgW += (structW * style.pawnStructurePct) / 100 + (passedMgW * style.passedPawnPct) / 100
        egW += (structW * style.pawnStructurePct) / 100 + (passedEgW * style.passedPawnPct) / 100
        mgB += (structB * style.pawnStructurePct) / 100 + (passedMgB * style.passedPawnPct) / 100
        egB += (structB * style.pawnStructurePct) / 100 + (passedEgB * style.passedPawnPct) / 100

        // King pawn shield
        val wKf = b.wKingSq and 7
        val wKr = b.wKingSq ushr 3
        val bKf = b.bKingSq and 7
        val bKr = b.bKingSq ushr 3
        var shieldW = 0
        if (wKr <= 1) {
            for (df in -1..1) {
                val ff = wKf + df
                if (ff in 0..7) {
                    if (sqs[(wKr + 1) * 8 + ff] == ChessBoard.WP) shieldW += 14
                    else if (wKr == 0 && sqs[2 * 8 + ff] == ChessBoard.WP) shieldW += 7
                    if (wPawnFiles[ff] == 0) shieldW -= 12
                }
            }
        }
        var shieldB = 0
        if (bKr >= 6) {
            for (df in -1..1) {
                val ff = bKf + df
                if (ff in 0..7) {
                    if (sqs[(bKr - 1) * 8 + ff] == ChessBoard.BP) shieldB += 14
                    else if (bKr == 7 && sqs[5 * 8 + ff] == ChessBoard.BP) shieldB += 7
                    if (bPawnFiles[ff] == 0) shieldB -= 12
                }
            }
        }
        mgW += (shieldW * style.kingShieldPct) / 100
        mgB += (shieldB * style.kingShieldPct) / 100

        // Mobility, outposts, rooks on open files, and king-zone attack pressure
        var mobW = 0
        var mobB = 0
        var atkW = 0
        var atkB = 0
        var outW = 0
        var outB = 0

        for (sq in 0..63) {
            val p = sqs[sq]
            if (p == ChessBoard.EMPTY || p == ChessBoard.WP || p == ChessBoard.BP || p == ChessBoard.WK || p == ChessBoard.BK) continue
            val f = sq and 7
            val r = sq ushr 3

            when (p) {
                ChessBoard.WN -> {
                    var cnt = 0
                    for (off in KNIGHT_OFFSETS) {
                        val nf = f + off[0]
                        val nr = r + off[1]
                        if (nf in 0..7 && nr in 0..7) {
                            val target = sqs[nr * 8 + nf]
                            if (target == ChessBoard.EMPTY || target >= ChessBoard.BP) cnt++
                            if (abs(nf - bKf) <= 1 && abs(nr - bKr) <= 1) atkW += 12
                        }
                    }
                    mobW += cnt * 4
                    if (r in 3..5 && isOutpostForWhite(sqs, f, r)) outW += 22
                    if (r >= 4) mgW += (6 * style.aggressionPushPct) / 100
                }
                ChessBoard.BN -> {
                    var cnt = 0
                    for (off in KNIGHT_OFFSETS) {
                        val nf = f + off[0]
                        val nr = r + off[1]
                        if (nf in 0..7 && nr in 0..7) {
                            val target = sqs[nr * 8 + nf]
                            if (target == ChessBoard.EMPTY || target <= ChessBoard.WK) cnt++
                            if (abs(nf - wKf) <= 1 && abs(nr - wKr) <= 1) atkB += 12
                        }
                    }
                    mobB += cnt * 4
                    if (r in 2..4 && isOutpostForBlack(sqs, f, r)) outB += 22
                    if (r <= 3) mgB += (6 * style.aggressionPushPct) / 100
                }
                ChessBoard.WB -> {
                    var cnt = 0
                    var kHits = 0
                    for (d in BISHOP_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - bKf) <= 1 && abs(nr - bKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    mobW += cnt * 3
                    atkW += kHits * 11
                }
                ChessBoard.BB -> {
                    var cnt = 0
                    var kHits = 0
                    for (d in BISHOP_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - wKf) <= 1 && abs(nr - wKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    mobB += cnt * 3
                    atkB += kHits * 11
                }
                ChessBoard.WR -> {
                    if (wPawnFiles[f] == 0) {
                        if (bPawnFiles[f] == 0) {
                            mgW += 24; egW += 14
                        } else {
                            mgW += 12; egW += 8
                        }
                    }
                    if (r == 6) { mgW += 20; egW += 26 }
                    var cnt = 0
                    var kHits = 0
                    for (d in ROOK_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - bKf) <= 1 && abs(nr - bKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    mobW += cnt * 2
                    atkW += kHits * 14
                }
                ChessBoard.BR -> {
                    if (bPawnFiles[f] == 0) {
                        if (wPawnFiles[f] == 0) {
                            mgB += 24; egB += 14
                        } else {
                            mgB += 12; egB += 8
                        }
                    }
                    if (r == 1) { mgB += 20; egB += 26 }
                    var cnt = 0
                    var kHits = 0
                    for (d in ROOK_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - wKf) <= 1 && abs(nr - wKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    mobB += cnt * 2
                    atkB += kHits * 14
                }
                ChessBoard.WQ -> {
                    var cnt = 0
                    var kHits = 0
                    for (d in BISHOP_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - bKf) <= 1 && abs(nr - bKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    for (d in ROOK_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - bKf) <= 1 && abs(nr - bKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    mobW += cnt
                    atkW += kHits * 16
                }
                ChessBoard.BQ -> {
                    var cnt = 0
                    var kHits = 0
                    for (d in BISHOP_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - wKf) <= 1 && abs(nr - wKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    for (d in ROOK_DIRS) {
                        var nf = f + d[0]
                        var nr = r + d[1]
                        while (nf in 0..7 && nr in 0..7) {
                            cnt++
                            if (abs(nf - wKf) <= 1 && abs(nr - wKr) <= 1) kHits++
                            if (sqs[nr * 8 + nf] != ChessBoard.EMPTY) break
                            nf += d[0]
                            nr += d[1]
                        }
                    }
                    mobB += cnt
                    atkB += kHits * 16
                }
            }
        }

        mgW += (mobW * style.mobilityPct) / 100 + (atkW * style.kingAttackPct) / 100 + (outW * style.outpostPct) / 100
        egW += (mobW * style.mobilityPct) / 100 + (outW * style.outpostPct) / 150
        mgB += (mobB * style.mobilityPct) / 100 + (atkB * style.kingAttackPct) / 100 + (outB * style.outpostPct) / 100
        egB += (mobB * style.mobilityPct) / 100 + (outB * style.outpostPct) / 150

        val clampedPhase = min(24, phase)
        val mgDiff = mgW - mgB
        val egDiff = egW - egB
        val whiteScore = (mgDiff * clampedPhase + egDiff * (24 - clampedPhase)) / 24
        val tempo = 10
        return if (b.whiteToMove) whiteScore + tempo else -whiteScore + tempo
    }

    private fun isOutpostForWhite(sqs: IntArray, f: Int, r: Int): Boolean {
        val supported = (f > 0 && sqs[(r - 1) * 8 + f - 1] == ChessBoard.WP) ||
            (f < 7 && sqs[(r - 1) * 8 + f + 1] == ChessBoard.WP)
        if (!supported) return false
        for (rr in (r + 1)..6) {
            if (f > 0 && sqs[rr * 8 + f - 1] == ChessBoard.BP) return false
            if (f < 7 && sqs[rr * 8 + f + 1] == ChessBoard.BP) return false
        }
        return true
    }

    private fun isOutpostForBlack(sqs: IntArray, f: Int, r: Int): Boolean {
        val supported = (f > 0 && sqs[(r + 1) * 8 + f - 1] == ChessBoard.BP) ||
            (f < 7 && sqs[(r + 1) * 8 + f + 1] == ChessBoard.BP)
        if (!supported) return false
        for (rr in 1 until r) {
            if (f > 0 && sqs[rr * 8 + f - 1] == ChessBoard.WP) return false
            if (f < 7 && sqs[rr * 8 + f + 1] == ChessBoard.WP) return false
        }
        return true
    }

    private fun isQuietFlankPawn(board: ChessBoard, uci: String): Boolean {
        val mv = board.parseUci(uci) ?: return false
        val piece = board.pieceAt(mv.from)
        if (piece != ChessBoard.WP && piece != ChessBoard.BP) return false
        if (board.isCapture(mv) || board.givesCheck(mv)) return false
        val f = ChessBoard.fileOf(mv.to)
        return f == 0 || f == 6 || f == 7
    }

    /**
     * Style-aware move selection over MultiPV lines so every PlayStyle
     * produces genuinely distinct move patterns and human-like variety.
     */
    fun selectByPlayStyle(
        board: ChessBoard,
        tracker: GameStateTracker,
        lines: List<EngineLine>,
        style: PlayStyle,
        multiLines: Int,
    ): List<EngineLine> {
        if (lines.size <= 1) {
            val fenKey = board.boardFen()
            if (tracker.accLastFen != fenKey) {
                tracker.accLastFen = fenKey
                tracker.accMoves++
                tracker.accTotal += 100.0
            }
            return lines.take(multiLines)
        }

        val sideWhite = board.whiteToMove
        val best = lines[0]
        val bestScore = evalToPlayerPawns(best.evaluation, sideWhite)
        val bestWin = computeWinPct(bestScore)

        val isForcedMate = (best.mate != null && best.mate > 0) ||
            (best.evaluation.startsWith("M") &&
                !best.evaluation.startsWith("M-") &&
                best.evaluation.drop(1).toIntOrNull()?.let { style == PlayStyle.MAX || it in 1..3 } == true)

        var picked = best
        var chosenAcc = 100.0

        if (!isForcedMate && style != PlayStyle.MAX) {
            when (style) {
                PlayStyle.STRONG -> {
                    val alt = lines[1]
                    if (alt.mate == null || alt.mate > 0) {
                        val altScore = evalToPlayerPawns(alt.evaluation, sideWhite)
                        val drop = max(0.0, bestScore - altScore)
                        if (drop <= 0.16 && Random.nextDouble() < 0.25) {
                            picked = alt
                            chosenAcc = computeMoveAcc(max(0.0, bestWin - computeWinPct(altScore)))
                        }
                    }
                }
                PlayStyle.AGGRESSIVE -> {
                    val cands = lines.filter { l ->
                        (l.mate == null || l.mate > 0) &&
                            max(0.0, bestScore - evalToPlayerPawns(l.evaluation, sideWhite)) <= 0.30
                    }
                    val forcing = cands.filter { l ->
                        val mv = board.parseUci(l.moves[0])
                        mv != null && (board.givesCheck(mv) || board.isCapture(mv) || isForwardAttackMove(board, mv))
                    }
                    val pool = forcing.ifEmpty { cands }
                    if (pool.size > 1 && Random.nextDouble() < 0.48) {
                        picked = pool[Random.nextInt(min(pool.size, 3))]
                        val sc = evalToPlayerPawns(picked.evaluation, sideWhite)
                        chosenAcc = computeMoveAcc(max(0.0, bestWin - computeWinPct(sc)))
                    }
                }
                PlayStyle.POSITIONAL -> {
                    val cands = lines.filter { l ->
                        (l.mate == null || l.mate > 0) &&
                            max(0.0, bestScore - evalToPlayerPawns(l.evaluation, sideWhite)) <= 0.22 &&
                            !isQuietFlankPawn(board, l.moves[0])
                    }
                    if (cands.size > 1 && Random.nextDouble() < 0.28) {
                        picked = cands[Random.nextInt(min(cands.size, 2))]
                        val sc = evalToPlayerPawns(picked.evaluation, sideWhite)
                        chosenAcc = computeMoveAcc(max(0.0, bestWin - computeWinPct(sc)))
                    }
                }
                PlayStyle.TRICKY -> {
                    val cands = lines.filter { l ->
                        (l.mate == null || l.mate > 0) &&
                            max(0.0, bestScore - evalToPlayerPawns(l.evaluation, sideWhite)) <= 0.45
                    }
                    if (cands.size > 1 && Random.nextDouble() < 0.58) {
                        val nonBest = cands.drop(1)
                        picked = nonBest[Random.nextInt(nonBest.size)]
                        val sc = evalToPlayerPawns(picked.evaluation, sideWhite)
                        chosenAcc = computeMoveAcc(max(0.0, bestWin - computeWinPct(sc)))
                    }
                }
                PlayStyle.HUMAN -> {
                    val targetAcc = tracker.gameTargetAcc
                    val minInacc = 0.08
                    val maxDrop = if (bestScore <= -0.8) 0.45 else 0.90
                    val maxWloss = 11.0
                    val blunderChance = 0.035

                    data class Cand(val line: EngineLine, val drop: Double, val acc: Double, val flank: Boolean)
                    val safeInacc = ArrayList<Cand>()
                    for (alt in lines.drop(1)) {
                        if (alt.mate != null && alt.mate < 0) continue
                        val altScore = evalToPlayerPawns(alt.evaluation, sideWhite)
                        val drop = max(0.0, bestScore - altScore)
                        val wloss = max(0.0, bestWin - computeWinPct(altScore))
                        val acc = computeMoveAcc(wloss)
                        if (drop in minInacc..maxDrop && wloss <= maxWloss && !(bestScore >= 1.6 && altScore < 0.8)) {
                            safeInacc.add(Cand(alt, drop, acc, isQuietFlankPawn(board, alt.moves[0])))
                        }
                    }

                    val nonFlank = safeInacc.filter { !it.flank }
                    val pool = nonFlank.ifEmpty { safeInacc }
                    val curAcc = if (tracker.accMoves > 0) tracker.accTotal / tracker.accMoves else targetAcc

                    val wantInacc = if (pool.isNotEmpty()) {
                        when {
                            curAcc > targetAcc + 2.0 -> Random.nextDouble() < 0.80
                            curAcc < targetAcc - 2.0 -> Random.nextDouble() < 0.16
                            else -> Random.nextDouble() < 0.48
                        }
                    } else false

                    if (wantInacc && pool.isNotEmpty()) {
                        val wantSlip = blunderChance > 0.0 && curAcc > targetAcc && Random.nextDouble() < blunderChance
                        val ideal = when {
                            wantSlip -> 60.0
                            curAcc > targetAcc -> max(62.0, targetAcc - 9.0)
                            else -> max(70.0, targetAcc - 3.0)
                        }
                        val sortedPool = pool.sortedBy { abs(it.acc - ideal) }
                        val idx = if (sortedPool.size > 1 && Random.nextDouble() < 0.30) 1 else 0
                        picked = sortedPool[idx].line
                        chosenAcc = sortedPool[idx].acc
                    } else if (isQuietFlankPawn(board, best.moves[0]) && pool.isNotEmpty() && pool[0].drop <= 0.35) {
                        picked = pool[0].line
                        chosenAcc = pool[0].acc
                    }
                }
                PlayStyle.MAX -> Unit
            }
        }

        val fenKey = board.boardFen()
        if (tracker.accLastFen != fenKey) {
            tracker.accLastFen = fenKey
            tracker.accMoves++
            tracker.accTotal += chosenAcc
        }

        val rest = lines.filter { it !== picked }
        return (listOf(picked) + rest).take(multiLines)
    }

    private fun isForwardAttackMove(board: ChessBoard, mv: ChessMove): Boolean {
        val usWhite = board.whiteToMove
        val fromRank = ChessBoard.rankOf(mv.from)
        val toRank = ChessBoard.rankOf(mv.to)
        return if (usWhite) toRank > fromRank && toRank >= 4 else toRank < fromRank && toRank <= 3
    }
}
