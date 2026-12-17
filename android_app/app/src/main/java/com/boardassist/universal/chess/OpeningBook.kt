package com.boardassist.universal.chess

import kotlin.random.Random

/**
 * Built-in opening repertoire constructed from verified UCI move sequences.
 * Provides distinct, natural opening variety per PlayStyle without external books.
 */
object OpeningBook {

    data class BookEntry(
        val uci: String,
        val weight: Int,
    )

    private val table = HashMap<String, MutableMap<PlayStyle, MutableList<BookEntry>>>()

    init {
        // --- White 1. e4 systems ---
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1"),
            mapOf(PlayStyle.HUMAN to 30, PlayStyle.POSITIONAL to 40, PlayStyle.STRONG to 40, PlayStyle.MAX to 40)
        )
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3", "g8f6", "d2d3"),
            mapOf(PlayStyle.HUMAN to 35, PlayStyle.POSITIONAL to 30, PlayStyle.STRONG to 30)
        )
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "b2b4"),
            mapOf(PlayStyle.AGGRESSIVE to 45, PlayStyle.TRICKY to 45)
        )
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "f3g5"),
            mapOf(PlayStyle.AGGRESSIVE to 35, PlayStyle.TRICKY to 40, PlayStyle.HUMAN to 15)
        )
        addLine(
            listOf("e2e4", "e7e5", "f2f4"),
            mapOf(PlayStyle.AGGRESSIVE to 35, PlayStyle.TRICKY to 40)
        )
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "b8c6", "d2d4", "e5d4", "f3d4"),
            mapOf(PlayStyle.HUMAN to 25, PlayStyle.AGGRESSIVE to 30, PlayStyle.STRONG to 25)
        )

        // --- White vs Sicilian (1...c5) ---
        addLine(
            listOf("e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3"),
            mapOf(PlayStyle.HUMAN to 30, PlayStyle.AGGRESSIVE to 35, PlayStyle.STRONG to 40, PlayStyle.MAX to 40)
        )
        addLine(
            listOf("e2e4", "c7c5", "g1f3", "b8c6", "f1b5"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.STRONG to 25)
        )
        addLine(
            listOf("e2e4", "c7c5", "b1c3", "b8c6", "f2f4"),
            mapOf(PlayStyle.AGGRESSIVE to 30, PlayStyle.TRICKY to 35, PlayStyle.HUMAN to 20)
        )
        addLine(
            listOf("e2e4", "c7c5", "c2c3", "d7d5", "e4d5", "d8d5", "d2d4"),
            mapOf(PlayStyle.POSITIONAL to 25, PlayStyle.HUMAN to 20, PlayStyle.TRICKY to 20)
        )

        // --- White vs French & Caro-Kann ---
        addLine(
            listOf("e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "g8f6", "c1g5"),
            mapOf(PlayStyle.HUMAN to 25, PlayStyle.AGGRESSIVE to 35, PlayStyle.STRONG to 35, PlayStyle.MAX to 35)
        )
        addLine(
            listOf("e2e4", "e7e6", "d2d4", "d7d5", "b1d2"),
            mapOf(PlayStyle.POSITIONAL to 40, PlayStyle.STRONG to 25)
        )
        addLine(
            listOf("e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "c8f5"),
            mapOf(PlayStyle.HUMAN to 30, PlayStyle.POSITIONAL to 30, PlayStyle.STRONG to 35, PlayStyle.MAX to 35)
        )
        addLine(
            listOf("e2e4", "c7c6", "d2d4", "d7d5", "e4e5", "c8f5", "g1f3", "e7e6", "f1e2"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.HUMAN to 25)
        )

        // --- White 1. d4 systems ---
        addLine(
            listOf("d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "c1g5", "f8e7", "e2e3"),
            mapOf(PlayStyle.POSITIONAL to 40, PlayStyle.STRONG to 35, PlayStyle.MAX to 40, PlayStyle.HUMAN to 25)
        )
        addLine(
            listOf("d2d4", "d7d5", "c2c4", "c7c6", "g1f3", "g8f6", "b1c3"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.STRONG to 30, PlayStyle.MAX to 30)
        )
        addLine(
            listOf("d2d4", "d7d5", "c1f4", "g8f6", "e2e3", "e7e6", "g1f3"),
            mapOf(PlayStyle.HUMAN to 35, PlayStyle.POSITIONAL to 30)
        )
        addLine(
            listOf("d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6"),
            mapOf(PlayStyle.AGGRESSIVE to 30, PlayStyle.STRONG to 35, PlayStyle.MAX to 35)
        )
        addLine(
            listOf("d2d4", "g8f6", "c2c4", "e7e6", "g1f3", "d7d5", "b1c3"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.STRONG to 30, PlayStyle.MAX to 30)
        )

        // --- White 1. c4 & 1. Nf3 & Tricky ---
        addLine(
            listOf("c2c4", "e7e5", "b1c3", "g8f6", "g1f3", "b8c6", "g2g3"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.HUMAN to 20, PlayStyle.STRONG to 25)
        )
        addLine(
            listOf("g1f3", "d7d5", "d2d4", "g8f6", "c2c4"),
            mapOf(PlayStyle.POSITIONAL to 30, PlayStyle.HUMAN to 20)
        )
        addLine(
            listOf("b2b3", "e7e5", "c1b2", "b8c6", "e2e3"),
            mapOf(PlayStyle.TRICKY to 30)
        )

        // --- Black vs 1. e4 ---
        addLine(
            listOf("e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"),
            mapOf(PlayStyle.AGGRESSIVE to 40, PlayStyle.TRICKY to 35, PlayStyle.STRONG to 35, PlayStyle.MAX to 40)
        )
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "g8f6", "e1g1", "f6e4"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.STRONG to 30, PlayStyle.MAX to 30)
        )
        addLine(
            listOf("e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "b8d7"),
            mapOf(PlayStyle.POSITIONAL to 40, PlayStyle.HUMAN to 30)
        )
        addLine(
            listOf("e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "f8b4"),
            mapOf(PlayStyle.AGGRESSIVE to 25, PlayStyle.TRICKY to 30, PlayStyle.HUMAN to 25)
        )
        addLine(
            listOf("e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6"),
            mapOf(PlayStyle.TRICKY to 35, PlayStyle.AGGRESSIVE to 20)
        )
        addLine(
            listOf("e2e4", "e7e5", "g1f3", "g8f6", "f3e5", "d7d6", "e5f3", "f6e4"),
            mapOf(PlayStyle.POSITIONAL to 30, PlayStyle.STRONG to 25)
        )

        // --- Black vs 1. d4 ---
        addLine(
            listOf("d2d4", "g8f6", "c2c4", "e7e6", "b1c3", "f8b4"),
            mapOf(PlayStyle.POSITIONAL to 40, PlayStyle.STRONG to 35, PlayStyle.MAX to 35, PlayStyle.HUMAN to 30)
        )
        addLine(
            listOf("d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6", "g1f3", "e8g8"),
            mapOf(PlayStyle.AGGRESSIVE to 40, PlayStyle.TRICKY to 40, PlayStyle.HUMAN to 25)
        )
        addLine(
            listOf("d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "c1g5", "f8e7"),
            mapOf(PlayStyle.POSITIONAL to 35, PlayStyle.HUMAN to 25, PlayStyle.STRONG to 30)
        )
        addLine(
            listOf("d2d4", "g8f6", "c2c4", "c7c5", "d4d5", "b7b5"),
            mapOf(PlayStyle.TRICKY to 40, PlayStyle.AGGRESSIVE to 35)
        )
    }

    private fun keyOf(board: ChessBoard): String =
        "${board.boardFen()} ${if (board.whiteToMove) "w" else "b"}"

    private fun addLine(
        moves: List<String>,
        styleWeights: Map<PlayStyle, Int>,
    ) {
        var b = ChessBoard.starting()
        for (uci in moves) {
            val mv = b.parseUci(uci) ?: return
            val key = keyOf(b)
            val byStyle = table.getOrPut(key) { HashMap() }
            for ((style, weight) in styleWeights) {
                val list = byStyle.getOrPut(style) { ArrayList() }
                val existingIdx = list.indexOfFirst { it.uci == uci }
                if (existingIdx >= 0) {
                    val prev = list[existingIdx]
                    list[existingIdx] = BookEntry(uci, prev.weight + weight)
                } else {
                    list.add(BookEntry(uci, weight))
                }
            }
            b = b.push(mv)
        }
    }

    fun getStyleCandidates(board: ChessBoard, style: PlayStyle): List<BookEntry> {
        if (board.fullMoveNumber > 10) return emptyList()
        val byStyle = table[keyOf(board)] ?: return emptyList()
        val raw = byStyle[style]
            ?: byStyle[PlayStyle.HUMAN]
            ?: byStyle.values.flatten()
        return raw.filter { board.isLegalUci(it.uci) }
            .distinctBy { it.uci }
    }

    fun pickWeighted(candidates: List<BookEntry>, style: PlayStyle): String? {
        if (candidates.isEmpty()) return null
        if (style == PlayStyle.MAX) {
            // Even in Max, vary slightly among top-weighted book openings so games feel fresh
            val topWeight = candidates.maxOf { it.weight }
            val topTier = candidates.filter { it.weight >= (topWeight * 7) / 10 }
            return topTier[Random.nextInt(topTier.size)].uci
        }
        val total = candidates.sumOf { it.weight.coerceAtLeast(1) }
        if (total <= 0) return candidates.first().uci
        var roll = Random.nextInt(total)
        for (c in candidates) {
            roll -= c.weight.coerceAtLeast(1)
            if (roll < 0) return c.uci
        }
        return candidates.first().uci
    }
}
