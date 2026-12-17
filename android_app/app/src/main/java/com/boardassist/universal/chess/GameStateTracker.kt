package com.boardassist.universal.chess

import kotlin.math.ln
import kotlin.math.max
import kotlin.random.Random

data class EngineLine(
    val moves: List<String>,
    val evaluation: String,
    val cp: Int? = null,
    val mate: Int? = null,
)

data class EvalResult(
    val fen: String,
    val turnWhite: Boolean,
    val depth: Int,
    val evaluation: String,
    val lines: List<EngineLine>,
    val bestMove: String?,
)

class GameStateTracker {
    companion object {
        const val CLASSES = "1KQRBNPkqrbnp"
        private val PIECE_TO_CLASS_IDX = HashMap<Int, Int>().apply {
            put(ChessBoard.EMPTY, 0)
            put(ChessBoard.WK, CLASSES.indexOf('K'))
            put(ChessBoard.WQ, CLASSES.indexOf('Q'))
            put(ChessBoard.WR, CLASSES.indexOf('R'))
            put(ChessBoard.WB, CLASSES.indexOf('B'))
            put(ChessBoard.WN, CLASSES.indexOf('N'))
            put(ChessBoard.WP, CLASSES.indexOf('P'))
            put(ChessBoard.BK, CLASSES.indexOf('k'))
            put(ChessBoard.BQ, CLASSES.indexOf('q'))
            put(ChessBoard.BR, CLASSES.indexOf('r'))
            put(ChessBoard.BB, CLASSES.indexOf('b'))
            put(ChessBoard.BN, CLASSES.indexOf('n'))
            put(ChessBoard.BP, CLASSES.indexOf('p'))
        }

        fun inferCastlingFen(placement: String): String {
            val b = ChessBoard.fromPlacement(placement, true)
            return ChessBoard.inferCastling(b.squares)
        }
    }

    var board: ChessBoard? = null
        private set
    var lastPlacement: String = ""
        private set
    var accMoves: Int = 0
    var accTotal: Double = 0.0
    var accLastFen: String = ""
    var gameTargetAcc: Double = rollTargetAcc()
        private set

    private var pendingPlacement: String = ""
    private var pendingCount: Int = 0

    private fun rollTargetAcc(): Double {
        val r = Random.nextDouble()
        return when {
            r < 0.15 -> kotlin.math.round(70.0 + Random.nextDouble() * 4.0)
            r > 0.82 -> kotlin.math.round(81.0 + Random.nextDouble() * 4.0)
            else -> kotlin.math.round(74.0 + Random.nextDouble() * 7.0)
        }
    }

    fun resetAcc() {
        accMoves = 0
        accTotal = 0.0
        accLastFen = ""
        gameTargetAcc = rollTargetAcc()
    }

    fun resetAll() {
        board = null
        lastPlacement = ""
        pendingPlacement = ""
        pendingCount = 0
        resetAcc()
    }

    /**
     * Update tracked ChessBoard from detected placement + square probability likelihood.
     * Returns Pair(board, myColorIsWhite).
     */
    fun update(
        placement: String,
        orientation: String,
        colorMode: String = "Auto",
        turnMode: String = "Auto",
        sqProbsWhite: FloatArray? = null, // length 64*13
        colorGridWhite: String = "",
        meanConfidence: Float = 1.0f,
        lastMover: String? = null,
    ): Pair<ChessBoard, Boolean> {
        val myColorWhite = when (colorMode) {
            "White" -> true
            "Black" -> false
            else -> orientation != "black"
        }

        if (placement == ChessBoard.STARTING_PLACEMENT) {
            pendingPlacement = ""
            pendingCount = 0
            if (lastPlacement != ChessBoard.STARTING_PLACEMENT || board == null) {
                board = ChessBoard.starting()
                lastPlacement = placement
                resetAcc()
            }
        } else if (board != null && placement == lastPlacement) {
            pendingPlacement = ""
            pendingCount = 0
        } else if (board != null) {
            val cur = board!!
            val matchedMove = findTransitionMove(cur, placement)
            if (matchedMove != null) {
                val next = cur.push(matchedMove)
                board = next
                lastPlacement = next.boardFen()
                pendingPlacement = ""
                pendingCount = 0
            } else {
                val flipped = cur.copyWith(whiteToMove = !cur.whiteToMove, epSquare = -1)
                val matchedAlt = findTransitionMove(flipped, placement)
                if (matchedAlt != null) {
                    val next = flipped.push(matchedAlt)
                    board = next
                    lastPlacement = next.boardFen()
                    pendingPlacement = ""
                    pendingCount = 0
                } else if (sqProbsWhite != null && colorGridWhite.length == 64) {
                    val probMove = matchMoveByProbs(cur, sqProbsWhite, colorGridWhite)
                    if (probMove != null) {
                        val next = cur.push(probMove)
                        board = next
                        lastPlacement = next.boardFen()
                        pendingPlacement = ""
                        pendingCount = 0
                    } else {
                        acceptPendingOrReinit(placement, myColorWhite, turnMode, meanConfidence, lastMover)
                    }
                } else {
                    acceptPendingOrReinit(placement, myColorWhite, turnMode, meanConfidence, lastMover)
                }
            }
        } else {
            initArbitrary(placement, myColorWhite, turnMode, lastMover)
            pendingPlacement = ""
            pendingCount = 0
        }

        var outBoard = board!!
        if (turnMode == "White") {
            outBoard = outBoard.copyWith(whiteToMove = true, epSquare = -1)
            board = outBoard
        } else if (turnMode == "Black") {
            outBoard = outBoard.copyWith(whiteToMove = false, epSquare = -1)
            board = outBoard
        }

        // Ensure side-to-move is consistent if non-side-to-move king is in check
        if (!outBoard.isValid()) {
            val alt = outBoard.copyWith(whiteToMove = !outBoard.whiteToMove, epSquare = -1)
            if (alt.isValid()) {
                outBoard = alt
                board = alt
            }
        }

        return outBoard to myColorWhite
    }

    private fun acceptPendingOrReinit(
        placement: String,
        myColorWhite: Boolean,
        turnMode: String,
        meanConfidence: Float,
        lastMover: String?,
    ) {
        if (placement == pendingPlacement) {
            pendingCount++
        } else {
            pendingPlacement = placement
            pendingCount = 1
        }
        if (meanConfidence >= 0.94f || pendingCount >= 2) {
            initArbitrary(placement, myColorWhite, turnMode, lastMover)
            pendingPlacement = ""
            pendingCount = 0
        }
    }

    private fun initArbitrary(
        placement: String,
        myColorWhite: Boolean,
        turnMode: String,
        lastMover: String?,
    ) {
        val wBoard = ChessBoard.fromPlacement(placement, true)
        val bBoard = ChessBoard.fromPlacement(placement, false)
        val turnWhite = when (turnMode) {
            "White" -> true
            "Black" -> false
            else -> {
                val wValid = wBoard.isValid()
                val bValid = bBoard.isValid()
                when {
                    wValid && !bValid -> true
                    bValid && !wValid -> false
                    lastMover == "w" -> false
                    lastMover == "b" -> true
                    else -> myColorWhite
                }
            }
        }
        board = if (turnWhite) wBoard else bBoard
        lastPlacement = placement
        resetAcc()
    }

    private fun findTransitionMove(b: ChessBoard, targetPlacement: String): ChessMove? {
        for (mv in b.legalMoves()) {
            val next = b.push(mv)
            if (next.boardFen() == targetPlacement) return mv
        }
        return null
    }

    private fun boardToColorGrid(b: ChessBoard): String {
        val sb = StringBuilder(64)
        for (rank in 7 downTo 0) {
            for (file in 0..7) {
                val p = b.pieceAt(ChessBoard.square(file, rank))
                sb.append(
                    when {
                        p == ChessBoard.EMPTY -> '.'
                        ChessBoard.isWhitePiece(p) -> 'W'
                        else -> 'B'
                    }
                )
            }
        }
        return sb.toString()
    }

    private fun scoreBoardAgainstProbs(b: ChessBoard, sqProbsWhite: FloatArray, obsColors: String): Double {
        var score = 0.0
        for (rank in 7 downTo 0) {
            val row = 7 - rank
            for (file in 0..7) {
                val idx64 = row * 8 + file
                val p = b.pieceAt(ChessBoard.square(file, rank))
                val cIdx = PIECE_TO_CLASS_IDX[p] ?: 0
                val prob = max(1e-4, sqProbsWhite[idx64 * 13 + cIdx].toDouble())
                score += ln(prob)
                val expCol = when {
                    p == ChessBoard.EMPTY -> '.'
                    ChessBoard.isWhitePiece(p) -> 'W'
                    else -> 'B'
                }
                if (expCol == obsColors[idx64]) {
                    score += 0.85
                }
            }
        }
        return score
    }

    private fun matchMoveByProbs(b: ChessBoard, sqProbsWhite: FloatArray, obsColors: String): ChessMove? {
        val curColors = boardToColorGrid(b)
        var diffs = 0
        for (i in 0 until 64) if (curColors[i] != obsColors[i]) diffs++
        if (diffs == 0) return null

        val stayScore = scoreBoardAgainstProbs(b, sqProbsWhite, obsColors)
        var bestMv: ChessMove? = null
        var bestScore = stayScore

        for (mv in b.legalMoves()) {
            val next = b.push(mv)
            val candColors = boardToColorGrid(next)
            val sc = scoreBoardAgainstProbs(next, sqProbsWhite, obsColors)
            if (sc > bestScore && candColors != curColors) {
                bestScore = sc
                bestMv = mv
            }
        }

        return if (bestMv != null && (bestScore - stayScore) >= 1.4) bestMv else null
    }
}
