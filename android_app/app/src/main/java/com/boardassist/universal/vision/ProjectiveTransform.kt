package com.boardassist.universal.vision

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

data class Point2D(val x: Float, val y: Float)

/**
 * 3x3 Projective Homography mapping normalized board coordinates (u, v) in [0, 1]^2
 * to screen coordinates inside quad [TL, TR, BR, BL].
 */
class ProjectiveTransform private constructor(
    private val a: Double, private val b: Double, private val c: Double,
    private val d: Double, private val e: Double, private val f: Double,
    private val g: Double, private val h: Double,
) {
    fun map(u: Float, v: Float): Point2D {
        val ud = u.toDouble()
        val vd = v.toDouble()
        val denom = g * ud + h * vd + 1.0
        val safeDenom = if (abs(denom) < 1e-9) 1e-9 else denom
        val x = (a * ud + b * vd + c) / safeDenom
        val y = (d * ud + e * vd + f) / safeDenom
        return Point2D(x.toFloat(), y.toFloat())
    }

    companion object {
        /**
         * Solve homography mapping:
         * (0,0) -> corners[0] (TL)
         * (1,0) -> corners[1] (TR)
         * (1,1) -> corners[2] (BR)
         * (0,1) -> corners[3] (BL)
         */
        fun fromUnitSquareToQuad(corners: List<Point2D>): ProjectiveTransform {
            require(corners.size == 4) { "Expected 4 corners" }
            val src = arrayOf(
                doubleArrayOf(0.0, 0.0),
                doubleArrayOf(1.0, 0.0),
                doubleArrayOf(1.0, 1.0),
                doubleArrayOf(0.0, 1.0),
            )
            val mat = Array(8) { DoubleArray(9) }
            for (i in 0..3) {
                val u = src[i][0]
                val v = src[i][1]
                val x = corners[i].x.toDouble()
                val y = corners[i].y.toDouble()
                val r0 = i * 2
                mat[r0][0] = u; mat[r0][1] = v; mat[r0][2] = 1.0
                mat[r0][6] = -u * x; mat[r0][7] = -v * x; mat[r0][8] = x

                val r1 = r0 + 1
                mat[r1][3] = u; mat[r1][4] = v; mat[r1][5] = 1.0
                mat[r1][6] = -u * y; mat[r1][7] = -v * y; mat[r1][8] = y
            }

            // Gaussian elimination with partial pivoting
            for (col in 0 until 8) {
                var pivotRow = col
                var maxVal = abs(mat[col][col])
                for (row in col + 1 until 8) {
                    val v = abs(mat[row][col])
                    if (v > maxVal) {
                        maxVal = v
                        pivotRow = row
                    }
                }
                if (pivotRow != col) {
                    val tmp = mat[col]
                    mat[col] = mat[pivotRow]
                    mat[pivotRow] = tmp
                }
                val pivot = mat[col][col]
                if (abs(pivot) < 1e-12) {
                    return fallbackAffine(corners)
                }
                for (j in col..8) mat[col][j] /= pivot
                for (row in 0 until 8) {
                    if (row == col) continue
                    val factor = mat[row][col]
                    if (factor == 0.0) continue
                    for (j in col..8) mat[row][j] -= factor * mat[col][j]
                }
            }

            return ProjectiveTransform(
                a = mat[0][8], b = mat[1][8], c = mat[2][8],
                d = mat[3][8], e = mat[4][8], f = mat[5][8],
                g = mat[6][8], h = mat[7][8],
            )
        }

        private fun fallbackAffine(c: List<Point2D>): ProjectiveTransform {
            val tl = c[0]; val tr = c[1]; val bl = c[3]
            return ProjectiveTransform(
                a = (tr.x - tl.x).toDouble(), b = (bl.x - tl.x).toDouble(), c = tl.x.toDouble(),
                d = (tr.y - tl.y).toDouble(), e = (bl.y - tl.y).toDouble(), f = tl.y.toDouble(),
                g = 0.0, h = 0.0,
            )
        }

        fun squareToUv(square: String, orientation: String): Pair<Float, Float> {
            val fileIdx = square[0] - 'a'
            val rankIdx = square[1] - '0'
            var u = (fileIdx + 0.5f) / 8.0f
            var v = (8.0f - rankIdx + 0.5f) / 8.0f
            if (orientation == "black") {
                u = 1.0f - u
                v = 1.0f - v
            }
            return u to v
        }

        fun isAxisAligned(corners: List<Point2D>, tol: Float = 0.015f): Boolean {
            if (corners.size != 4) return false
            val minX = corners.minOf { it.x }
            val maxX = corners.maxOf { it.x }
            val minY = corners.minOf { it.y }
            val maxY = corners.maxOf { it.y }
            val side = max(max(maxX - minX, maxY - minY), 1e-6f)
            val rect = listOf(
                Point2D(minX, minY),
                Point2D(maxX, minY),
                Point2D(maxX, maxY),
                Point2D(minX, maxY),
            )
            for (i in 0..3) {
                if (abs(corners[i].x - rect[i].x) / side > tol) return false
                if (abs(corners[i].y - rect[i].y) / side > tol) return false
            }
            return true
        }

        fun isValidBoardQuad(corners: List<Point2D>, imgW: Int, imgH: Int): Boolean {
            if (corners.size != 4) return false
            val minX = corners.minOf { it.x }
            val maxX = corners.maxOf { it.x }
            val minY = corners.minOf { it.y }
            val maxY = corners.maxOf { it.y }
            val w = maxX - minX
            val h = maxY - minY
            if (w < 120f || h < 120f) return false
            val aspect = w / max(h, 1e-6f)
            if (aspect < 0.68f || aspect > 1.45f) return false
            if (maxX < 40f || minX > imgW - 40f || maxY < 40f || minY > imgH - 40f) return false

            val edges = FloatArray(4) { i ->
                val p0 = corners[i]
                val p1 = corners[(i + 1) % 4]
                hypot(p1.x - p0.x, p1.y - p0.y)
            }
            val minEdge = edges.min()
            val maxEdge = edges.max()
            if (minEdge < 110f) return false
            if (maxEdge / max(minEdge, 1e-6f) > 1.48f) return false

            var allPos = true
            var allNeg = true
            for (i in 0..3) {
                val p0 = corners[i]
                val p1 = corners[(i + 1) % 4]
                val p2 = corners[(i + 2) % 4]
                val cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x)
                if (cross <= 0f) allPos = false
                if (cross >= 0f) allNeg = false
            }
            return allPos || allNeg
        }
    }
}
