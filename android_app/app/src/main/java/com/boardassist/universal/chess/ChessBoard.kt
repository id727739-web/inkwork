package com.boardassist.universal.chess

import kotlin.math.abs

data class ChessMove(
    val from: Int,
    val to: Int,
    val promotion: Int = ChessBoard.EMPTY,
    val isEnPassant: Boolean = false,
    val isCastle: Boolean = false,
) {
    fun toUci(): String {
        val base = ChessBoard.squareName(from) + ChessBoard.squareName(to)
        val promoChar = when (promotion) {
            ChessBoard.WQ, ChessBoard.BQ -> "q"
            ChessBoard.WR, ChessBoard.BR -> "r"
            ChessBoard.WB, ChessBoard.BB -> "b"
            ChessBoard.WN, ChessBoard.BN -> "n"
            else -> ""
        }
        return base + promoChar
    }
}

class ChessBoard private constructor(
    val squares: IntArray,
    val whiteToMove: Boolean,
    val castling: Int,
    val epSquare: Int,
    val halfMoveClock: Int,
    val fullMoveNumber: Int,
) {
    companion object {
        const val EMPTY = 0
        const val WP = 1
        const val WN = 2
        const val WB = 3
        const val WR = 4
        const val WQ = 5
        const val WK = 6
        const val BP = 7
        const val BN = 8
        const val BB = 9
        const val BR = 10
        const val BQ = 11
        const val BK = 12

        const val CASTLE_WK = 1
        const val CASTLE_WQ = 2
        const val CASTLE_BK = 4
        const val CASTLE_BQ = 8

        const val STARTING_PLACEMENT = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"
        const val STARTING_FEN = "$STARTING_PLACEMENT w KQkq - 0 1"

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

        fun square(file: Int, rank: Int): Int = rank * 8 + file
        fun fileOf(sq: Int): Int = sq and 7
        fun rankOf(sq: Int): Int = sq ushr 3

        fun squareName(sq: Int): String {
            val f = ('a'.code + fileOf(sq)).toChar()
            val r = ('1'.code + rankOf(sq)).toChar()
            return "$f$r"
        }

        fun parseSquare(name: String): Int {
            if (name.length != 2) return -1
            val f = name[0] - 'a'
            val r = name[1] - '1'
            return if (f in 0..7 && r in 0..7) square(f, r) else -1
        }

        fun isWhitePiece(p: Int): Boolean = p in WP..WK
        fun isBlackPiece(p: Int): Boolean = p in BP..BK

        fun pieceChar(p: Int): Char = when (p) {
            WP -> 'P'; WN -> 'N'; WB -> 'B'; WR -> 'R'; WQ -> 'Q'; WK -> 'K'
            BP -> 'p'; BN -> 'n'; BB -> 'b'; BR -> 'r'; BQ -> 'q'; BK -> 'k'
            else -> '1'
        }

        fun charToPiece(ch: Char): Int = when (ch) {
            'P' -> WP; 'N' -> WN; 'B' -> WB; 'R' -> WR; 'Q' -> WQ; 'K' -> WK
            'p' -> BP; 'n' -> BN; 'b' -> BB; 'r' -> BR; 'q' -> BQ; 'k' -> BK
            else -> EMPTY
        }

        fun starting(): ChessBoard = fromFen(STARTING_FEN)

        fun fromFen(fen: String): ChessBoard {
            val parts = fen.trim().split(Regex("\\s+"))
            val placement = parts[0]
            val squares = parsePlacement(placement)
            val turnWhite = if (parts.size > 1) parts[1] != "b" else true
            val castleStr = if (parts.size > 2) parts[2] else inferCastling(squares)
            var castling = 0
            if ('K' in castleStr) castling = castling or CASTLE_WK
            if ('Q' in castleStr) castling = castling or CASTLE_WQ
            if ('k' in castleStr) castling = castling or CASTLE_BK
            if ('q' in castleStr) castling = castling or CASTLE_BQ
            val ep = if (parts.size > 3 && parts[3] != "-") parseSquare(parts[3]) else -1
            val half = parts.getOrNull(4)?.toIntOrNull() ?: 0
            val full = parts.getOrNull(5)?.toIntOrNull() ?: 1
            return ChessBoard(squares, turnWhite, castling, ep, half, full)
        }

        fun fromPlacement(placement: String, turnWhite: Boolean): ChessBoard {
            val squares = parsePlacement(placement)
            val castling = inferCastlingBitmask(squares)
            return ChessBoard(squares, turnWhite, castling, -1, 0, 1)
        }

        private fun parsePlacement(placement: String): IntArray {
            val sq = IntArray(64)
            val ranks = placement.split("/")
            require(ranks.size == 8) { "Invalid FEN placement: $placement" }
            for (rIdx in 0..7) {
                val rank = 7 - rIdx
                var file = 0
                for (ch in ranks[rIdx]) {
                    if (ch in '1'..'8') {
                        file += (ch - '0')
                    } else {
                        require(file < 8) { "Rank overflow in FEN: $placement" }
                        sq[square(file, rank)] = charToPiece(ch)
                        file++
                    }
                }
                require(file == 8) { "Rank width != 8 in FEN: $placement" }
            }
            return sq
        }

        fun inferCastling(squares: IntArray): String {
            val sb = StringBuilder()
            if (squares[square(4, 0)] == WK) {
                if (squares[square(7, 0)] == WR) sb.append('K')
                if (squares[square(0, 0)] == WR) sb.append('Q')
            }
            if (squares[square(4, 7)] == BK) {
                if (squares[square(7, 7)] == BR) sb.append('k')
                if (squares[square(0, 7)] == BR) sb.append('q')
            }
            return if (sb.isEmpty()) "-" else sb.toString()
        }

        fun inferCastlingBitmask(squares: IntArray): Int {
            var c = 0
            if (squares[square(4, 0)] == WK) {
                if (squares[square(7, 0)] == WR) c = c or CASTLE_WK
                if (squares[square(0, 0)] == WR) c = c or CASTLE_WQ
            }
            if (squares[square(4, 7)] == BK) {
                if (squares[square(7, 7)] == BR) c = c or CASTLE_BK
                if (squares[square(0, 7)] == BR) c = c or CASTLE_BQ
            }
            return c
        }
    }

    fun pieceAt(sq: Int): Int = squares[sq]

    fun boardFen(): String {
        val sb = StringBuilder()
        for (rank in 7 downTo 0) {
            var empty = 0
            for (file in 0..7) {
                val p = squares[square(file, rank)]
                if (p == EMPTY) {
                    empty++
                } else {
                    if (empty > 0) {
                        sb.append(empty)
                        empty = 0
                    }
                    sb.append(pieceChar(p))
                }
            }
            if (empty > 0) sb.append(empty)
            if (rank > 0) sb.append('/')
        }
        return sb.toString()
    }

    fun castlingString(): String {
        val sb = StringBuilder()
        if ((castling and CASTLE_WK) != 0) sb.append('K')
        if ((castling and CASTLE_WQ) != 0) sb.append('Q')
        if ((castling and CASTLE_BK) != 0) sb.append('k')
        if ((castling and CASTLE_BQ) != 0) sb.append('q')
        return if (sb.isEmpty()) "-" else sb.toString()
    }

    fun fen(): String {
        val turnStr = if (whiteToMove) "w" else "b"
        val epStr = if (epSquare in 0..63) squareName(epSquare) else "-"
        return "${boardFen()} $turnStr ${castlingString()} $epStr $halfMoveClock $fullMoveNumber"
    }

    fun copyWith(
        whiteToMove: Boolean = this.whiteToMove,
        epSquare: Int = this.epSquare,
        castling: Int = this.castling,
    ): ChessBoard = ChessBoard(
        squares.copyOf(),
        whiteToMove,
        castling,
        epSquare,
        halfMoveClock,
        fullMoveNumber
    )

    fun findKing(whiteSide: Boolean): Int {
        val target = if (whiteSide) WK else BK
        for (i in 0..63) if (squares[i] == target) return i
        return -1
    }

    fun isSquareAttacked(sq: Int, byWhite: Boolean): Boolean {
        val f = fileOf(sq)
        val r = rankOf(sq)

        // Pawn attacks
        val pawn = if (byWhite) WP else BP
        val pawnRank = if (byWhite) r - 1 else r + 1
        if (pawnRank in 0..7) {
            if (f > 0 && squares[square(f - 1, pawnRank)] == pawn) return true
            if (f < 7 && squares[square(f + 1, pawnRank)] == pawn) return true
        }

        // Knight attacks
        val knight = if (byWhite) WN else BN
        for (off in KNIGHT_OFFSETS) {
            val nf = f + off[0]
            val nr = r + off[1]
            if (nf in 0..7 && nr in 0..7 && squares[square(nf, nr)] == knight) return true
        }

        // King attacks
        val king = if (byWhite) WK else BK
        for (off in KING_OFFSETS) {
            val nf = f + off[0]
            val nr = r + off[1]
            if (nf in 0..7 && nr in 0..7 && squares[square(nf, nr)] == king) return true
        }

        // Diagonal sliders (Bishop / Queen)
        val bishop = if (byWhite) WB else BB
        val queen = if (byWhite) WQ else BQ
        for (d in BISHOP_DIRS) {
            var nf = f + d[0]
            var nr = r + d[1]
            while (nf in 0..7 && nr in 0..7) {
                val p = squares[square(nf, nr)]
                if (p != EMPTY) {
                    if (p == bishop || p == queen) return true
                    break
                }
                nf += d[0]
                nr += d[1]
            }
        }

        // Orthogonal sliders (Rook / Queen)
        val rook = if (byWhite) WR else BR
        for (d in ROOK_DIRS) {
            var nf = f + d[0]
            var nr = r + d[1]
            while (nf in 0..7 && nr in 0..7) {
                val p = squares[square(nf, nr)]
                if (p != EMPTY) {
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
        val kSq = findKing(whiteSide)
        return kSq >= 0 && isSquareAttacked(kSq, !whiteSide)
    }

    fun isValid(): Boolean {
        var wk = 0
        var bk = 0
        var wp = 0
        var bp = 0
        var wTotal = 0
        var bTotal = 0
        for (sq in 0..63) {
            val p = squares[sq]
            if (p == EMPTY) continue
            val r = rankOf(sq)
            if ((p == WP || p == BP) && (r == 0 || r == 7)) return false
            if (p == WK) wk++
            if (p == BK) bk++
            if (p == WP) wp++
            if (p == BP) bp++
            if (isWhitePiece(p)) wTotal++ else bTotal++
        }
        if (wk != 1 || bk != 1) return false
        if (wp > 8 || bp > 8 || wTotal > 16 || bTotal > 16) return false
        // Non-side-to-move king must NOT be in check
        if (isInCheck(!whiteToMove)) return false
        return true
    }

    fun isCapture(move: ChessMove): Boolean {
        if (move.isEnPassant) return true
        return squares[move.to] != EMPTY
    }

    fun givesCheck(move: ChessMove): Boolean {
        val next = push(move)
        return next.isInCheck(next.whiteToMove)
    }

    fun isGameOver(): Boolean = legalMoves().isEmpty()

    fun isLegalUci(uci: String): Boolean {
        if (uci.length < 4) return false
        val from = parseSquare(uci.substring(0, 2))
        val to = parseSquare(uci.substring(2, 4))
        if (from < 0 || to < 0) return false
        val promoChar = if (uci.length > 4) uci[4].lowercaseChar() else null
        return legalMoves().any { mv ->
            mv.from == from && mv.to == to && when (promoChar) {
                'q' -> mv.promotion == WQ || mv.promotion == BQ
                'r' -> mv.promotion == WR || mv.promotion == BR
                'b' -> mv.promotion == WB || mv.promotion == BB
                'n' -> mv.promotion == WN || mv.promotion == BN
                null -> mv.promotion == EMPTY
                else -> false
            }
        }
    }

    fun parseUci(uci: String): ChessMove? {
        if (uci.length < 4) return null
        val from = parseSquare(uci.substring(0, 2))
        val to = parseSquare(uci.substring(2, 4))
        if (from < 0 || to < 0) return null
        val promoChar = if (uci.length > 4) uci[4].lowercaseChar() else null
        return legalMoves().firstOrNull { mv ->
            mv.from == from && mv.to == to && when (promoChar) {
                'q' -> mv.promotion == WQ || mv.promotion == BQ
                'r' -> mv.promotion == WR || mv.promotion == BR
                'b' -> mv.promotion == WB || mv.promotion == BB
                'n' -> mv.promotion == WN || mv.promotion == BN
                null -> mv.promotion == EMPTY
                else -> false
            }
        }
    }

    fun legalMoves(): List<ChessMove> {
        val pseudo = ArrayList<ChessMove>(48)
        val usWhite = whiteToMove
        for (sq in 0..63) {
            val p = squares[sq]
            if (p == EMPTY) continue
            if (isWhitePiece(p) != usWhite) continue
            val f = fileOf(sq)
            val r = rankOf(sq)
            when (p) {
                WP, BP -> genPawnMoves(sq, f, r, usWhite, pseudo)
                WN, BN -> genStepMoves(sq, f, r, usWhite, KNIGHT_OFFSETS, pseudo)
                WB, BB -> genSlideMoves(sq, f, r, usWhite, BISHOP_DIRS, pseudo)
                WR, BR -> genSlideMoves(sq, f, r, usWhite, ROOK_DIRS, pseudo)
                WQ, BQ -> {
                    genSlideMoves(sq, f, r, usWhite, BISHOP_DIRS, pseudo)
                    genSlideMoves(sq, f, r, usWhite, ROOK_DIRS, pseudo)
                }
                WK, BK -> {
                    genStepMoves(sq, f, r, usWhite, KING_OFFSETS, pseudo)
                    genCastleMoves(sq, usWhite, pseudo)
                }
            }
        }
        val legal = ArrayList<ChessMove>(pseudo.size)
        for (mv in pseudo) {
            val next = push(mv)
            if (!next.isInCheck(usWhite)) {
                legal.add(mv)
            }
        }
        return legal
    }

    private fun isFriend(p: Int, usWhite: Boolean): Boolean =
        p != EMPTY && isWhitePiece(p) == usWhite

    private fun isEnemy(p: Int, usWhite: Boolean): Boolean =
        p != EMPTY && isWhitePiece(p) != usWhite

    private fun addPawnPush(from: Int, to: Int, promoRank: Boolean, usWhite: Boolean, out: MutableList<ChessMove>) {
        if (promoRank) {
            val promos = if (usWhite) intArrayOf(WQ, WR, WB, WN) else intArrayOf(BQ, BR, BB, BN)
            for (pr in promos) out.add(ChessMove(from, to, promotion = pr))
        } else {
            out.add(ChessMove(from, to))
        }
    }

    private fun genPawnMoves(sq: Int, f: Int, r: Int, usWhite: Boolean, out: MutableList<ChessMove>) {
        val dir = if (usWhite) 1 else -1
        val startRank = if (usWhite) 1 else 6
        val promoRank = if (usWhite) 7 else 0
        val nr = r + dir
        if (nr !in 0..7) return

        val fwd = square(f, nr)
        if (squares[fwd] == EMPTY) {
            addPawnPush(sq, fwd, nr == promoRank, usWhite, out)
            if (r == startRank) {
                val fwd2 = square(f, r + 2 * dir)
                if (squares[fwd2] == EMPTY) {
                    out.add(ChessMove(sq, fwd2))
                }
            }
        }

        for (df in intArrayOf(-1, 1)) {
            val nf = f + df
            if (nf !in 0..7) continue
            val capSq = square(nf, nr)
            if (isEnemy(squares[capSq], usWhite)) {
                addPawnPush(sq, capSq, nr == promoRank, usWhite, out)
            } else if (capSq == epSquare) {
                out.add(ChessMove(sq, capSq, isEnPassant = true))
            }
        }
    }

    private fun genStepMoves(
        sq: Int,
        f: Int,
        r: Int,
        usWhite: Boolean,
        offsets: Array<IntArray>,
        out: MutableList<ChessMove>,
    ) {
        for (off in offsets) {
            val nf = f + off[0]
            val nr = r + off[1]
            if (nf in 0..7 && nr in 0..7) {
                val to = square(nf, nr)
                if (!isFriend(squares[to], usWhite)) {
                    out.add(ChessMove(sq, to))
                }
            }
        }
    }

    private fun genSlideMoves(
        sq: Int,
        f: Int,
        r: Int,
        usWhite: Boolean,
        dirs: Array<IntArray>,
        out: MutableList<ChessMove>,
    ) {
        for (d in dirs) {
            var nf = f + d[0]
            var nr = r + d[1]
            while (nf in 0..7 && nr in 0..7) {
                val to = square(nf, nr)
                val target = squares[to]
                if (target == EMPTY) {
                    out.add(ChessMove(sq, to))
                } else {
                    if (isEnemy(target, usWhite)) out.add(ChessMove(sq, to))
                    break
                }
                nf += d[0]
                nr += d[1]
            }
        }
    }

    private fun genCastleMoves(sq: Int, usWhite: Boolean, out: MutableList<ChessMove>) {
        if (usWhite) {
            if (sq != square(4, 0) || isSquareAttacked(sq, false)) return
            if ((castling and CASTLE_WK) != 0 &&
                squares[square(7, 0)] == WR &&
                squares[square(5, 0)] == EMPTY &&
                squares[square(6, 0)] == EMPTY &&
                !isSquareAttacked(square(5, 0), false) &&
                !isSquareAttacked(square(6, 0), false)
            ) {
                out.add(ChessMove(sq, square(6, 0), isCastle = true))
            }
            if ((castling and CASTLE_WQ) != 0 &&
                squares[square(0, 0)] == WR &&
                squares[square(3, 0)] == EMPTY &&
                squares[square(2, 0)] == EMPTY &&
                squares[square(1, 0)] == EMPTY &&
                !isSquareAttacked(square(3, 0), false) &&
                !isSquareAttacked(square(2, 0), false)
            ) {
                out.add(ChessMove(sq, square(2, 0), isCastle = true))
            }
        } else {
            if (sq != square(4, 7) || isSquareAttacked(sq, true)) return
            if ((castling and CASTLE_BK) != 0 &&
                squares[square(7, 7)] == BR &&
                squares[square(5, 7)] == EMPTY &&
                squares[square(6, 7)] == EMPTY &&
                !isSquareAttacked(square(5, 7), true) &&
                !isSquareAttacked(square(6, 7), true)
            ) {
                out.add(ChessMove(sq, square(6, 7), isCastle = true))
            }
            if ((castling and CASTLE_BQ) != 0 &&
                squares[square(0, 7)] == BR &&
                squares[square(3, 7)] == EMPTY &&
                squares[square(2, 7)] == EMPTY &&
                squares[square(1, 7)] == EMPTY &&
                !isSquareAttacked(square(3, 7), true) &&
                !isSquareAttacked(square(2, 7), true)
            ) {
                out.add(ChessMove(sq, square(2, 7), isCastle = true))
            }
        }
    }

    fun push(move: ChessMove): ChessBoard {
        val nextSq = squares.copyOf()
        val movedPiece = nextSq[move.from]
        val capturedPiece = nextSq[move.to]
        nextSq[move.from] = EMPTY
        nextSq[move.to] = if (move.promotion != EMPTY) move.promotion else movedPiece

        if (move.isEnPassant) {
            val capSq = square(fileOf(move.to), rankOf(move.from))
            nextSq[capSq] = EMPTY
        } else if (move.isCastle) {
            val rank = rankOf(move.from)
            if (fileOf(move.to) == 6) {
                nextSq[square(5, rank)] = nextSq[square(7, rank)]
                nextSq[square(7, rank)] = EMPTY
            } else if (fileOf(move.to) == 2) {
                nextSq[square(3, rank)] = nextSq[square(0, rank)]
                nextSq[square(0, rank)] = EMPTY
            }
        }

        var nextCastle = castling
        if (movedPiece == WK) nextCastle = nextCastle and (CASTLE_WK or CASTLE_WQ).inv()
        if (movedPiece == BK) nextCastle = nextCastle and (CASTLE_BK or CASTLE_BQ).inv()
        if (move.from == square(7, 0) || move.to == square(7, 0)) nextCastle = nextCastle and CASTLE_WK.inv()
        if (move.from == square(0, 0) || move.to == square(0, 0)) nextCastle = nextCastle and CASTLE_WQ.inv()
        if (move.from == square(7, 7) || move.to == square(7, 7)) nextCastle = nextCastle and CASTLE_BK.inv()
        if (move.from == square(0, 7) || move.to == square(0, 7)) nextCastle = nextCastle and CASTLE_BQ.inv()

        var nextEp = -1
        if ((movedPiece == WP || movedPiece == BP) && abs(rankOf(move.to) - rankOf(move.from)) == 2) {
            val midRank = (rankOf(move.from) + rankOf(move.to)) / 2
            nextEp = square(fileOf(move.from), midRank)
        }

        val isPawnOrCap = movedPiece == WP || movedPiece == BP || capturedPiece != EMPTY || move.isEnPassant
        val nextHalf = if (isPawnOrCap) 0 else halfMoveClock + 1
        val nextFull = if (!whiteToMove) fullMoveNumber + 1 else fullMoveNumber

        return ChessBoard(nextSq, !whiteToMove, nextCastle, nextEp, nextHalf, nextFull)
    }
}
