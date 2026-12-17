package com.boardassist.universal.vision

import com.boardassist.universal.chess.GameStateTracker
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

data class DecodedBoardResult(
    val fen: String,
    val fenAsDrawn: String,
    val orientation: String,
    val orientationConfidence: Float,
    val confidence: Float,
    val meanConfidence: Float,
    val legalityChanges: Int,
)

object VisionMath {
    const val LOC_SIZE = 320
    const val BOARD_SIZE = 256
    private val MEAN = floatArrayOf(0.485f, 0.456f, 0.406f)
    private val STD = floatArrayOf(0.229f, 0.224f, 0.225f)
    const val CLASSES = GameStateTracker.CLASSES // "1KQRBNPkqrbnp"

    private val IDX_K = CLASSES.indexOf('K')
    private val IDX_k = CLASSES.indexOf('k')
    private val IDX_P = CLASSES.indexOf('P')
    private val IDX_p = CLASSES.indexOf('p')
    private val IDX_E = CLASSES.indexOf('1')
    private val WHITE_IDX = "KQRBNP".map { CLASSES.indexOf(it) }.toIntArray()
    private val BLACK_IDX = "kqrbnp".map { CLASSES.indexOf(it) }.toIntArray()

    /**
     * Convert ARGB pixel buffer (size w*h) to ImageNet-normalized NCHW FloatArray [3 * h * w].
     */
    fun argbToNchwFloat(pixels: IntArray, w: Int, h: Int): FloatArray {
        val plane = w * h
        val out = FloatArray(3 * plane)
        val inv255 = 1.0f / 255.0f
        for (i in 0 until plane) {
            val px = pixels[i]
            val r = ((px ushr 16) and 0xFF) * inv255
            val g = ((px ushr 8) and 0xFF) * inv255
            val b = (px and 0xFF) * inv255
            out[i] = (r - MEAN[0]) / STD[0]
            out[plane + i] = (g - MEAN[1]) / STD[1]
            out[2 * plane + i] = (b - MEAN[2]) / STD[2]
        }
        return out
    }

    /**
     * Bilinear resize from ARGB pixels (srcW x srcH) to (dstW x dstH).
     */
    fun resizeBilinearArgb(src: IntArray, srcW: Int, srcH: Int, dstW: Int, dstH: Int): IntArray {
        val dst = IntArray(dstW * dstH)
        val xRatio = srcW.toFloat() / dstW.toFloat()
        val yRatio = srcH.toFloat() / dstH.toFloat()
        for (dy in 0 until dstH) {
            val sy = (dy + 0.5f) * yRatio - 0.5f
            val y0 = max(0, min(srcH - 1, kotlin.math.floor(sy).toInt()))
            val y1 = min(srcH - 1, y0 + 1)
            val wy = max(0f, sy - y0)
            val row0 = y0 * srcW
            val row1 = y1 * srcW
            for (dx in 0 until dstW) {
                val sx = (dx + 0.5f) * xRatio - 0.5f
                val x0 = max(0, min(srcW - 1, kotlin.math.floor(sx).toInt()))
                val x1 = min(srcW - 1, x0 + 1)
                val wx = max(0f, sx - x0)

                val p00 = src[row0 + x0]
                val p10 = src[row0 + x1]
                val p01 = src[row1 + x0]
                val p11 = src[row1 + x1]

                val w00 = (1f - wx) * (1f - wy)
                val w10 = wx * (1f - wy)
                val w01 = (1f - wx) * wy
                val w11 = wx * wy

                val r = (((p00 ushr 16) and 0xFF) * w00 + ((p10 ushr 16) and 0xFF) * w10 +
                    ((p01 ushr 16) and 0xFF) * w01 + ((p11 ushr 16) and 0xFF) * w11).roundToInt().coerceIn(0, 255)
                val g = (((p00 ushr 8) and 0xFF) * w00 + ((p10 ushr 8) and 0xFF) * w10 +
                    ((p01 ushr 8) and 0xFF) * w01 + ((p11 ushr 8) and 0xFF) * w11).roundToInt().coerceIn(0, 255)
                val b = ((p00 and 0xFF) * w00 + (p10 and 0xFF) * w10 +
                    (p01 and 0xFF) * w01 + (p11 and 0xFF) * w11).roundToInt().coerceIn(0, 255)

                dst[dy * dstW + dx] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        return dst
    }

    /**
     * Letterbox top-left anchored into square side=max(W,H) with black padding, resized to LOC_SIZE x LOC_SIZE.
     * Returns Pair(resizedArgbPixels, side).
     */
    fun letterboxArgb(src: IntArray, srcW: Int, srcH: Int, size: Int = LOC_SIZE): Pair<IntArray, Int> {
        val side = max(srcW, srcH)
        val out = IntArray(size * size)
        val scale = side.toFloat() / size.toFloat()
        for (dy in 0 until size) {
            val sy = (dy + 0.5f) * scale - 0.5f
            if (sy < -0.5f || sy >= srcH) {
                // Black padding (0xFF000000)
                val rowOff = dy * size
                for (dx in 0 until size) out[rowOff + dx] = 0xFF000000.toInt()
                continue
            }
            val y0 = max(0, min(srcH - 1, kotlin.math.floor(sy).toInt()))
            val y1 = min(srcH - 1, y0 + 1)
            val wy = max(0f, sy - y0)
            val row0 = y0 * srcW
            val row1 = y1 * srcW
            val dstRow = dy * size
            for (dx in 0 until size) {
                val sx = (dx + 0.5f) * scale - 0.5f
                if (sx < -0.5f || sx >= srcW) {
                    out[dstRow + dx] = 0xFF000000.toInt()
                    continue
                }
                val x0 = max(0, min(srcW - 1, kotlin.math.floor(sx).toInt()))
                val x1 = min(srcW - 1, x0 + 1)
                val wx = max(0f, sx - x0)

                val p00 = src[row0 + x0]
                val p10 = src[row0 + x1]
                val p01 = src[row1 + x0]
                val p11 = src[row1 + x1]

                val w00 = (1f - wx) * (1f - wy)
                val w10 = wx * (1f - wy)
                val w01 = (1f - wx) * wy
                val w11 = wx * wy

                val r = (((p00 ushr 16) and 0xFF) * w00 + ((p10 ushr 16) and 0xFF) * w10 +
                    ((p01 ushr 16) and 0xFF) * w01 + ((p11 ushr 16) and 0xFF) * w11).roundToInt().coerceIn(0, 255)
                val g = (((p00 ushr 8) and 0xFF) * w00 + ((p10 ushr 8) and 0xFF) * w10 +
                    ((p01 ushr 8) and 0xFF) * w01 + ((p11 ushr 8) and 0xFF) * w11).roundToInt().coerceIn(0, 255)
                val b = ((p00 and 0xFF) * w00 + (p10 and 0xFF) * w10 +
                    (p01 and 0xFF) * w01 + (p11 and 0xFF) * w11).roundToInt().coerceIn(0, 255)

                out[dstRow + dx] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        return out to side
    }

    /**
     * Perspective warp of board quad [TL, TR, BR, BL] into size x size ARGB array.
     * Pre-downscales if board is large to match PIL anti-aliasing behavior.
     */
    fun warpBoardArgb(
        src: IntArray,
        srcW: Int,
        srcH: Int,
        corners: List<Point2D>,
        size: Int = BOARD_SIZE,
    ): IntArray {
        val sides = FloatArray(4) { i ->
            val p0 = corners[i]
            val p1 = corners[(i + 1) % 4]
            hypot(p1.x - p0.x, p1.y - p0.y)
        }
        val f = sides.min() / (1.5f * size)
        var workSrc = src
        var workW = srcW
        var workH = srcH
        var workCorners = corners
        if (f > 1.0f) {
            workW = max(1, (srcW / f).roundToInt())
            workH = max(1, (srcH / f).roundToInt())
            workSrc = resizeBilinearArgb(src, srcW, srcH, workW, workH)
            workCorners = corners.map { Point2D(it.x / f, it.y / f) }
        }

        val transform = ProjectiveTransform.fromUnitSquareToQuad(workCorners)
        val out = IntArray(size * size)
        val invSize = 1.0f / size.toFloat()
        for (dy in 0 until size) {
            val v = (dy + 0.5f) * invSize
            val dstRow = dy * size
            for (dx in 0 until size) {
                val u = (dx + 0.5f) * invSize
                val pt = transform.map(u, v)
                val sx = pt.x - 0.5f
                val sy = pt.y - 0.5f
                val x0 = kotlin.math.floor(sx).toInt().coerceIn(0, workW - 1)
                val y0 = kotlin.math.floor(sy).toInt().coerceIn(0, workH - 1)
                val x1 = min(workW - 1, x0 + 1)
                val y1 = min(workH - 1, y0 + 1)
                val wx = (sx - x0).coerceIn(0f, 1f)
                val wy = (sy - y0).coerceIn(0f, 1f)

                val p00 = workSrc[y0 * workW + x0]
                val p10 = workSrc[y0 * workW + x1]
                val p01 = workSrc[y1 * workW + x0]
                val p11 = workSrc[y1 * workW + x1]

                val w00 = (1f - wx) * (1f - wy)
                val w10 = wx * (1f - wy)
                val w01 = (1f - wx) * wy
                val w11 = wx * wy

                val r = (((p00 ushr 16) and 0xFF) * w00 + ((p10 ushr 16) and 0xFF) * w10 +
                    ((p01 ushr 16) and 0xFF) * w01 + ((p11 ushr 16) and 0xFF) * w11).roundToInt().coerceIn(0, 255)
                val g = (((p00 ushr 8) and 0xFF) * w00 + ((p10 ushr 8) and 0xFF) * w10 +
                    ((p01 ushr 8) and 0xFF) * w01 + ((p11 ushr 8) and 0xFF) * w11).roundToInt().coerceIn(0, 255)
                val b = ((p00 and 0xFF) * w00 + (p10 and 0xFF) * w10 +
                    (p01 and 0xFF) * w01 + (p11 and 0xFF) * w11).roundToInt().coerceIn(0, 255)

                out[dstRow + dx] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        return out
    }

    /**
     * Sub-pixel axis-aligned grid edge snapper: refines [TL, TR, BR, BL] within +-3.5%
     * so the 7 internal vertical & horizontal grid boundaries align precisely with square borders.
     */
    fun snapAxisAlignedCorners(
        src: IntArray,
        srcW: Int,
        srcH: Int,
        corners: List<Point2D>,
    ): List<Point2D> {
        if (!ProjectiveTransform.isAxisAligned(corners, tol = 0.015f)) return corners

        val x0Init = corners.minOf { it.x }
        val x1Init = corners.maxOf { it.x }
        val y0Init = corners.minOf { it.y }
        val y1Init = corners.maxOf { it.y }
        val bw = x1Init - x0Init
        val bh = y1Init - y0Init
        if (bw < 120f || bh < 120f) return corners

        val rx0 = max(1, (x0Init - 0.045f * bw).toInt())
        val rx1 = min(srcW - 2, (x1Init + 0.045f * bw).toInt())
        val ry0 = max(1, (y0Init - 0.045f * bh).toInt())
        val ry1 = min(srcH - 2, (y1Init + 0.045f * bh).toInt())
        if (rx1 - rx0 < 100 || ry1 - ry0 < 100) return corners

        val ix0 = x0Init.roundToInt().coerceIn(rx0 + 1, rx1 - 2)
        val ix1 = x1Init.roundToInt().coerceIn(ix0 + 80, rx1 - 1)
        val iy0 = y0Init.roundToInt().coerceIn(ry0 + 1, ry1 - 2)
        val iy1 = y1Init.roundToInt().coerceIn(iy0 + 80, ry1 - 1)

        // Vertical edge energy profile along X (summed over board Y)
        val vx = FloatArray(srcW)
        val yStep = max(1, (iy1 - iy0) / 96)
        var yCount = 0
        var y = iy0
        while (y < iy1) {
            val row = y * srcW
            for (x in rx0..rx1) {
                val gLeft = luma(src[row + x - 1])
                val gRight = luma(src[row + x + 1])
                vx[x] += abs(gRight - gLeft)
            }
            yCount++
            y += yStep
        }
        if (yCount > 0) for (x in rx0..rx1) vx[x] /= yCount.toFloat()

        // Horizontal edge energy profile along Y (summed over board X)
        val hy = FloatArray(srcH)
        val xStep = max(1, (ix1 - ix0) / 96)
        var xCount = 0
        var x = ix0
        while (x < ix1) {
            for (yy in ry0..ry1) {
                val gUp = luma(src[(yy - 1) * srcW + x])
                val gDown = luma(src[(yy + 1) * srcW + x])
                hy[yy] += abs(gDown - gUp)
            }
            xCount++
            x += xStep
        }
        if (xCount > 0) for (yy in ry0..ry1) hy[yy] /= xCount.toFloat()

        val (bestX0, bestX1) = optimizeAxisBounds(vx, x0Init, x1Init, rx0, rx1, bw)
        val (bestY0, bestY1) = optimizeAxisBounds(hy, y0Init, y1Init, ry0, ry1, bh)

        // Guard aspect distortion (allow fixing slight locator aspect skew back to square)
        val newW = bestX1 - bestX0
        val newH = bestY1 - bestY0
        val newAspect = newW / max(newH, 1f)
        val ratioChange = abs(newAspect - (bw / max(bh, 1f)))
        if (ratioChange > 0.12f || newAspect < 0.80f || newAspect > 1.25f) return corners

        return listOf(
            Point2D(bestX0, bestY0),
            Point2D(bestX1, bestY0),
            Point2D(bestX1, bestY1),
            Point2D(bestX0, bestY1),
        )
    }

    private fun optimizeAxisBounds(
        edgeProfile: FloatArray,
        b0Init: Float,
        b1Init: Float,
        minLim: Int,
        maxLim: Int,
        spanInit: Float,
    ): Pair<Float, Float> {
        val maxShift = max(4, (0.04f * spanInit).roundToInt())
        val step = max(1, maxShift / 16)

        fun score(a0: Float, a1: Float): Float {
            val s = a1 - a0
            if (s < 80f) return -1e9f
            var internalSum = 0f
            for (k in 1..7) {
                val pos = (a0 + k * s / 8.0f).roundToInt().coerceIn(minLim, maxLim)
                val peak = max(edgeProfile[pos], max(edgeProfile[max(minLim, pos - 1)], edgeProfile[min(maxLim, pos + 1)]))
                internalSum += peak
            }
            val p0 = edgeProfile[a0.roundToInt().coerceIn(minLim, maxLim)]
            val p8 = edgeProfile[a1.roundToInt().coerceIn(minLim, maxLim)]
            var midSum = 0f
            for (k in 0..7) {
                val pos = (a0 + (k + 0.5f) * s / 8.0f).roundToInt().coerceIn(minLim, maxLim)
                midSum += edgeProfile[pos]
            }
            val distPenalty = 0.03f * (abs(a0 - b0Init) + abs(a1 - b1Init))
            return (internalSum / 7.0f) + 0.25f * ((p0 + p8) * 0.5f) - 0.35f * (midSum / 8.0f) - distPenalty
        }

        val baseScore = score(b0Init, b1Init)
        var bestScore = baseScore
        var best0 = b0Init
        var best1 = b1Init

        var d0 = -maxShift
        while (d0 <= maxShift) {
            val c0 = b0Init + d0
            if (c0 >= minLim && c0 < maxLim - 80) {
                var d1 = -maxShift
                while (d1 <= maxShift) {
                    val c1 = b1Init + d1
                    if (c1 <= maxLim && c1 - c0 >= 80 && abs((c1 - c0) - spanInit) <= 0.07f * spanInit) {
                        val sc = score(c0, c1)
                        if (sc > bestScore) {
                            bestScore = sc
                            best0 = c0
                            best1 = c1
                        }
                    }
                    d1 += step
                }
            }
            d0 += step
        }

        // Fine 1-pixel polish around winner
        for (d0f in -2..2) {
            val c0 = best0 + d0f
            if (c0 < minLim) continue
            for (d1f in -2..2) {
                val c1 = best1 + d1f
                if (c1 > maxLim || c1 - c0 < 80) continue
                val sc = score(c0, c1)
                if (sc > bestScore) {
                    bestScore = sc
                    best0 = c0
                    best1 = c1
                }
            }
        }

        // Only adopt snapped bounds if they give a real improvement over locator
        return if (bestScore > baseScore * 1.03f) (best0 to best1) else (b0Init to b1Init)
    }

    private fun luma(argb: Int): Float {
        val r = (argb ushr 16) and 0xFF
        val g = (argb ushr 8) and 0xFF
        val b = argb and 0xFF
        return 0.299f * r + 0.587f * g + 0.114f * b
    }

    /**
     * Measure 8x8 checkerboard parity and grid-line regularity on a 256x256 warped board.
     */
    fun chessboardGridScore(warpedArgb: IntArray): Float {
        val gray = FloatArray(BOARD_SIZE * BOARD_SIZE)
        for (i in gray.indices) gray[i] = luma(warpedArgb[i])

        val sq = BOARD_SIZE / 8 // 32
        val lightVals = FloatArray(32)
        val darkVals = FloatArray(32)
        var li = 0
        var di = 0
        val ringBuf = FloatArray(sq * sq)

        for (r in 0..7) {
            val y0 = r * sq
            for (c in 0..7) {
                val x0 = c * sq
                var cnt = 0
                for (yy in 1 until 5) {
                    for (xx in 1 until sq - 1) ringBuf[cnt++] = gray[(y0 + yy) * BOARD_SIZE + (x0 + xx)]
                }
                for (yy in sq - 5 until sq - 1) {
                    for (xx in 1 until sq - 1) ringBuf[cnt++] = gray[(y0 + yy) * BOARD_SIZE + (x0 + xx)]
                }
                for (yy in 5 until sq - 5) {
                    for (xx in 1 until 5) ringBuf[cnt++] = gray[(y0 + yy) * BOARD_SIZE + (x0 + xx)]
                    for (xx in sq - 5 until sq - 1) ringBuf[cnt++] = gray[(y0 + yy) * BOARD_SIZE + (x0 + xx)]
                }
                val med = median(ringBuf, cnt)
                if ((r + c) % 2 == 0) lightVals[li++] = med else darkVals[di++] = med
            }
        }

        val medLight = median(lightVals, 32)
        val medDark = median(darkVals, 32)
        val diff = abs(medLight - medDark)
        val withinStd = 0.5f * (stdDev(lightVals) + stdDev(darkVals))

        val paritySnr = diff / max(withinStd, 4.0f)
        val parityScore = min(1.0f, paritySnr / 2.2f) * min(1.0f, diff / 14.0f)

        // Grid energy vs non-grid energy
        val isGrid = BooleanArray(BOARD_SIZE - 1)
        for (k in 1..7) isGrid[sq * k - 1] = true

        var gxGridSum = 0.0; var gxGridCnt = 0
        var gxBgSum = 0.0; var gxBgCnt = 0
        for (y in 0 until BOARD_SIZE) {
            val row = y * BOARD_SIZE
            for (x in 0 until BOARD_SIZE - 1) {
                val d = abs(gray[row + x + 1] - gray[row + x]).toDouble()
                if (isGrid[x]) { gxGridSum += d; gxGridCnt++ } else { gxBgSum += d; gxBgCnt++ }
            }
        }
        var gyGridSum = 0.0; var gyGridCnt = 0
        var gyBgSum = 0.0; var gyBgCnt = 0
        for (y in 0 until BOARD_SIZE - 1) {
            val row0 = y * BOARD_SIZE
            val row1 = (y + 1) * BOARD_SIZE
            val g = isGrid[y]
            for (x in 0 until BOARD_SIZE) {
                val d = abs(gray[row1 + x] - gray[row0 + x]).toDouble()
                if (g) { gyGridSum += d; gyGridCnt++ } else { gyBgSum += d; gyBgCnt++ }
            }
        }
        val gridEnergy = 0.5f * ((gxGridSum / gxGridCnt).toFloat() + (gyGridSum / gyGridCnt).toFloat())
        val bgEnergy = 0.5f * ((gxBgSum / gxBgCnt).toFloat() + (gyBgSum / gyBgCnt).toFloat())
        val edgeRatio = gridEnergy / max(bgEnergy, 0.5f)
        val edgeScore = min(1.0f, max(0.0f, (edgeRatio - 1.0f) / 1.5f))

        return 0.72f * parityScore + 0.28f * edgeScore
    }

    private fun median(arr: FloatArray, len: Int): Float {
        val copy = arr.copyOf(len)
        copy.sort()
        return if (len % 2 == 1) copy[len / 2] else 0.5f * (copy[len / 2 - 1] + copy[len / 2])
    }

    private fun stdDev(arr: FloatArray): Float {
        var sum = 0.0
        for (v in arr) sum += v
        val mean = sum / arr.size
        var sq = 0.0
        for (v in arr) {
            val d = v - mean
            sq += d * d
        }
        return sqrt(sq / arr.size).toFloat()
    }

    /**
     * Multi-scale integral-image 8x8 checkerboard candidate finder (exact port of vision.py).
     */
    fun findBoardBoxes(src: IntArray, srcW: Int, srcH: Int, maxCandidates: Int = 4): List<FloatArray> {
        val scale = min(1.0f, 520.0f / max(srcW, srcH))
        val sw = max(64, (srcW * scale).toInt())
        val sh = max(64, (srcH * scale).toInt())
        val small = resizeBilinearArgb(src, srcW, srcH, sw, sh)

        val iiStride = sw + 1
        val ii = DoubleArray((sh + 1) * iiStride)
        for (y in 0 until sh) {
            var rowSum = 0.0
            val srcRow = y * sw
            val iiCur = (y + 1) * iiStride
            val iiPrev = y * iiStride
            for (x in 0 until sw) {
                rowSum += luma(small[srcRow + x]).toDouble()
                ii[iiCur + x + 1] = ii[iiPrev + x + 1] + rowSum
            }
        }

        val sMin = max(5, (20f * scale).toInt())
        val sMax = max(sMin + 1, min(sw, sh) / 8)
        val sVals = ArrayList<Int>()
        var sf = sMin.toFloat()
        while (sf <= sMax) {
            val si = sf.roundToInt()
            if (sVals.isEmpty() || si > sVals.last()) sVals.add(si)
            sf *= 1.16f
        }

        data class CandBox(val score: Float, val box: FloatArray)
        val bestBoxes = ArrayList<CandBox>()

        for (s in sVals) {
            val b = 8 * s
            if (b > sw || b > sh) continue
            val H = sh - 2 * s + 1
            val W = sw - 2 * s + 1
            if (H <= 6 * s || W <= 6 * s) continue

            val resp = FloatArray(H * W)
            val denom = 2.0 * s * s
            for (y in 0 until H) {
                val r0 = y * iiStride
                val r1 = (y + s) * iiStride
                val r2 = (y + 2 * s) * iiStride
                val respRow = y * W
                for (x in 0 until W) {
                    val tl = ii[r1 + x + s] - ii[r0 + x + s] - ii[r1 + x] + ii[r0 + x]
                    val tr = ii[r1 + x + 2 * s] - ii[r0 + x + 2 * s] - ii[r1 + x + s] + ii[r0 + x + s]
                    val bl = ii[r2 + x + s] - ii[r1 + x + s] - ii[r2 + x] + ii[r1 + x]
                    val br = ii[r2 + x + 2 * s] - ii[r1 + x + 2 * s] - ii[r2 + x + s] + ii[r1 + x + s]
                    resp[respRow + x] = (abs(tl - tr - bl + br) / denom).toFloat()
                }
            }

            val gw = W - 6 * s
            val gh = H - 6 * s
            val hx = FloatArray(H * gw)
            for (y in 0 until H) {
                val rRow = y * W
                val hRow = y * gw
                for (k in 0..6) {
                    val off = k * s
                    for (x in 0 until gw) hx[hRow + x] += resp[rRow + x + off]
                }
            }

            var peak = -1f
            var peakX = 0
            var peakY = 0
            for (y in 0 until gh) {
                for (x in 0 until gw) {
                    var sum = 0f
                    for (k in 0..6) sum += hx[(y + k * s) * gw + x]
                    val gs = sum / 49.0f
                    if (gs > peak) {
                        peak = gs
                        peakX = x
                        peakY = y
                    }
                }
            }
            if (peak >= 8.0f) {
                bestBoxes.add(
                    CandBox(
                        peak,
                        floatArrayOf(peakX / scale, peakY / scale, (peakX + b) / scale, (peakY + b) / scale)
                    )
                )
            }
        }

        bestBoxes.sortByDescending { it.score }
        val kept = ArrayList<FloatArray>(maxCandidates)
        for (cand in bestBoxes) {
            val box = cand.box
            var overlap = false
            for (kb in kept) {
                val ix0 = max(box[0], kb[0])
                val iy0 = max(box[1], kb[1])
                val ix1 = min(box[2], kb[2])
                val iy1 = min(box[3], kb[3])
                val inter = max(0f, ix1 - ix0) * max(0f, iy1 - iy0)
                val area = (box[2] - box[0]) * (box[3] - box[1]) + (kb[2] - kb[0]) * (kb[3] - kb[1]) - inter
                if (area > 0f && inter / area > 0.45f) {
                    overlap = true
                    break
                }
            }
            if (!overlap) {
                kept.add(box)
                if (kept.size >= maxCandidates) break
            }
        }
        return kept
    }

    fun softmaxRows(logits: FloatArray, rows: Int, cols: Int): FloatArray {
        val out = FloatArray(rows * cols)
        for (r in 0 until rows) {
            val base = r * cols
            var maxVal = logits[base]
            for (c in 1 until cols) if (logits[base + c] > maxVal) maxVal = logits[base + c]
            var sum = 0.0
            for (c in 0 until cols) {
                val e = exp((logits[base + c] - maxVal).toDouble())
                out[base + c] = e.toFloat()
                sum += e
            }
            val inv = (1.0 / sum).toFloat()
            for (c in 0 until cols) out[base + c] *= inv
        }
        return out
    }

    fun decodeBoard(
        sqProbs: FloatArray, // 64 * 13 as-drawn
        oriProbs: FloatArray, // 2
        legality: Boolean = true,
    ): DecodedBoardResult {
        val idx = IntArray(64)
        for (s in 0 until 64) {
            val base = s * 13
            var bestC = 0
            var bestP = sqProbs[base]
            for (c in 1 until 13) {
                if (sqProbs[base + c] > bestP) {
                    bestP = sqProbs[base + c]
                    bestC = c
                }
            }
            idx[s] = bestC
        }
        val orig = idx.copyOf()
        if (legality) applyLegalityFix(sqProbs, idx, lock = 0.97f)

        var changes = 0
        var minConf = 1.0f
        var meanConf = 0.0f
        for (s in 0 until 64) {
            if (idx[s] != orig[s]) changes++
            val p = sqProbs[s * 13 + idx[s]]
            if (p < minConf) minConf = p
            var maxP = 0f
            val base = s * 13
            for (c in 0 until 13) if (sqProbs[base + c] > maxP) maxP = sqProbs[base + c]
            meanConf += maxP
        }
        meanConf /= 64.0f

        val drawn = indicesToPlacement(idx)
        val black = oriProbs[1] > 0.5f
        val fen = if (black) flipPlacement(drawn) else drawn
        return DecodedBoardResult(
            fen = fen,
            fenAsDrawn = drawn,
            orientation = if (black) "black" else "white",
            orientationConfidence = max(oriProbs[0], oriProbs[1]),
            confidence = minConf,
            meanConfidence = meanConf,
            legalityChanges = changes,
        )
    }

    private fun applyLegalityFix(probs: FloatArray, idx: IntArray, lock: Float = 0.97f) {
        fun demote(sq: Int, banned: Set<Int>) {
            if (probs[sq * 13 + idx[sq]] >= lock) return
            val order = (0 until 13).sortedByDescending { probs[sq * 13 + it] }
            for (c in order) {
                if (c !in banned) {
                    idx[sq] = c
                    return
                }
            }
        }

        // No pawns on back ranks
        for (sq in (0..7) + (56..63)) {
            if (idx[sq] == IDX_P || idx[sq] == IDX_p) demote(sq, setOf(IDX_P, IDX_p))
        }

        // At most 1 king each
        for (king in intArrayOf(IDX_K, IDX_k)) {
            val squares = (0 until 64).filter { idx[it] == king }.sortedByDescending { probs[it * 13 + king] }
            for (s in squares.drop(1)) demote(s, setOf(king))
        }

        // Pawn & piece count limits
        for ((side, pawn) in listOf(WHITE_IDX to IDX_P, BLACK_IDX to IDX_p)) {
            val pawns = (0 until 64).filter { idx[it] == pawn }.sortedBy { probs[it * 13 + pawn] }
            if (pawns.size > 8) {
                for (s in pawns.take(pawns.size - 8)) demote(s, setOf(pawn))
            }
            val sideSet = side.toSet()
            val pieces = (0 until 64).filter { idx[it] in sideSet }.sortedBy { probs[it * 13 + idx[it]] }
            if (pieces.size > 16) {
                for (s in pieces.take(pieces.size - 16)) demote(s, sideSet)
            }
        }
    }

    fun indicesToPlacement(idx: IntArray): String {
        val sb = StringBuilder()
        for (r in 0..7) {
            var empty = 0
            for (c in 0..7) {
                val ch = CLASSES[idx[r * 8 + c]]
                if (ch == '1') {
                    empty++
                } else {
                    if (empty > 0) { sb.append(empty); empty = 0 }
                    sb.append(ch)
                }
            }
            if (empty > 0) sb.append(empty)
            if (r < 7) sb.append('/')
        }
        return sb.toString()
    }

    fun flipPlacement(placement: String): String {
        val expanded = expandPlacement(placement)
        val rows = expanded.split('/').reversed()
        return rows.joinToString("/") { compressPlacement(it.reversed()) }
    }

    private fun expandPlacement(p: String): String {
        val sb = StringBuilder()
        for (ch in p) {
            if (ch in '2'..'8') repeat(ch - '0') { sb.append('1') } else sb.append(ch)
        }
        return sb.toString()
    }

    private fun compressPlacement(row: String): String {
        val sb = StringBuilder()
        var empty = 0
        for (ch in row) {
            if (ch == '1') empty++ else {
                if (empty > 0) { sb.append(empty); empty = 0 }
                sb.append(ch)
            }
        }
        if (empty > 0) sb.append(empty)
        return sb.toString()
    }

    fun isValidFenPlacement(placement: String): Boolean {
        val ranks = placement.split('/')
        if (ranks.size != 8) return false
        val counts = HashMap<Char, Int>()
        for (rIdx in 0..7) {
            var files = 0
            for (ch in ranks[rIdx]) {
                if (ch in '1'..'8') {
                    files += ch - '0'
                } else {
                    files++
                    counts[ch] = (counts[ch] ?: 0) + 1
                    if ((ch == 'P' || ch == 'p') && (rIdx == 0 || rIdx == 7)) return false
                }
            }
            if (files != 8) return false
        }
        if ((counts['K'] ?: 0) != 1 || (counts['k'] ?: 0) != 1) return false
        if ((counts['P'] ?: 0) > 8 || (counts['p'] ?: 0) > 8) return false
        val wTotal = "KQRBNP".sumOf { counts[it] ?: 0 }
        val bTotal = "kqrbnp".sumOf { counts[it] ?: 0 }
        return wTotal <= 16 && bTotal <= 16
    }

    fun probsToColorGrid(probs: FloatArray): String {
        val sb = StringBuilder(64)
        for (s in 0 until 64) {
            val base = s * 13
            var pw = 0f
            for (i in WHITE_IDX) pw += probs[base + i]
            var pb = 0f
            for (i in BLACK_IDX) pb += probs[base + i]
            val pe = probs[base + IDX_E]
            sb.append(
                when {
                    pw >= pb && pw >= pe -> 'W'
                    pb >= pe -> 'B'
                    else -> '.'
                }
            )
        }
        return sb.toString()
    }

    fun reverseProbsRows(probs: FloatArray): FloatArray {
        val out = FloatArray(64 * 13)
        for (s in 0 until 64) {
            val srcOff = (63 - s) * 13
            System.arraycopy(probs, srcOff, out, s * 13, 13)
        }
        return out
    }

    fun looksLikeStartingPosition(colorGridWhite: String, probsWhite: FloatArray): Boolean {
        val r8 = colorGridWhite.substring(0, 8)
        val r7 = colorGridWhite.substring(8, 16)
        val mid = colorGridWhite.substring(16, 48)
        val r2 = colorGridWhite.substring(48, 56)
        val r1 = colorGridWhite.substring(56, 64)

        if (mid.count { it == '.' } < 30) return false
        for (idx in 16 until 48) {
            if (probsWhite[idx * 13 + IDX_E] < 0.25f) return false
        }
        if (r7.count { it == 'B' } < 7 || r7.count { it == 'W' } > 1) return false
        if (r2.count { it == 'W' } < 7 || r2.count { it == 'B' } > 1) return false
        if (r7.count { it == 'B' } + r2.count { it == 'W' } < 15) return false
        if (r8.count { it == 'W' } > 1 || r1.count { it == 'B' } > 1) return false
        if (r8.count { it == 'B' } < 3 || r1.count { it == 'W' } < 3) return false
        if (r8.count { it == 'B' } + r1.count { it == 'W' } < 10) return false
        return true
    }

    fun inferLastMoverFromHighlights(warpedArgb: IntArray, colorGridDrawn: String): String? {
        val sq = BOARD_SIZE / 8 // 32
        val sqR = FloatArray(64)
        val sqG = FloatArray(64)
        val sqB = FloatArray(64)
        val parities = IntArray(64)
        val rBuf = FloatArray(sq * sq)
        val gBuf = FloatArray(sq * sq)
        val bBuf = FloatArray(sq * sq)

        for (r in 0..7) {
            val y0 = r * sq
            for (c in 0..7) {
                val x0 = c * sq
                var cnt = 0
                fun addPx(px: Int) {
                    rBuf[cnt] = ((px ushr 16) and 0xFF).toFloat()
                    gBuf[cnt] = ((px ushr 8) and 0xFF).toFloat()
                    bBuf[cnt] = (px and 0xFF).toFloat()
                    cnt++
                }
                for (yy in 1 until 4) for (xx in 1 until sq - 1) addPx(warpedArgb[(y0 + yy) * BOARD_SIZE + (x0 + xx)])
                for (yy in sq - 4 until sq - 1) for (xx in 1 until sq - 1) addPx(warpedArgb[(y0 + yy) * BOARD_SIZE + (x0 + xx)])
                for (yy in 4 until sq - 4) {
                    for (xx in 1 until 4) addPx(warpedArgb[(y0 + yy) * BOARD_SIZE + (x0 + xx)])
                    for (xx in sq - 4 until sq - 1) addPx(warpedArgb[(y0 + yy) * BOARD_SIZE + (x0 + xx)])
                }
                val idx = r * 8 + c
                sqR[idx] = median(rBuf, cnt)
                sqG[idx] = median(gBuf, cnt)
                sqB[idx] = median(bBuf, cnt)
                parities[idx] = (r + c) % 2
            }
        }

        val lR = FloatArray(32); val lG = FloatArray(32); val lB = FloatArray(32)
        val dR = FloatArray(32); val dG = FloatArray(32); val dB = FloatArray(32)
        var li = 0; var di = 0
        for (i in 0 until 64) {
            if (parities[i] == 0) {
                lR[li] = sqR[i]; lG[li] = sqG[i]; lB[li] = sqB[i]; li++
            } else {
                dR[di] = sqR[i]; dG[di] = sqG[i]; dB[di] = sqB[i]; di++
            }
        }
        val refLR = median(lR, 32); val refLG = median(lG, 32); val refLB = median(lB, 32)
        val refDR = median(dR, 32); val refDG = median(dG, 32); val refDB = median(dB, 32)

        val dists = FloatArray(64)
        for (i in 0 until 64) {
            if (sqR[i] - sqG[i] > 28f && sqR[i] - sqB[i] > 45f) {
                dists[i] = 0f
                continue
            }
            val rr = if (parities[i] == 0) refLR else refDR
            val rg = if (parities[i] == 0) refLG else refDG
            val rb = if (parities[i] == 0) refLB else refDB
            val dr = sqR[i] - rr
            val dg = sqG[i] - rg
            val db = sqB[i] - rb
            dists[i] = sqrt(dr * dr + dg * dg + db * db)
        }

        val order = (0 until 64).sortedByDescending { dists[it] }
        val d0 = dists[order[0]]
        val d1 = dists[order[1]]
        val d2 = dists[order[2]]
        if (d0 >= 16f && d1 >= 16f && d1 >= 1.85f * max(d2, 4f)) {
            val cols = hashSetOf(colorGridDrawn[order[0]], colorGridDrawn[order[1]])
            cols.remove('.')
            if (cols == setOf('W')) return "w"
            if (cols == setOf('B')) return "b"
        }
        return null
    }
}
