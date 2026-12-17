"""Screen chessboard detection and FEN recognition powered by ONNX Runtime."""
from dataclasses import dataclass
from typing import List, Optional, Tuple

import numpy as np
import onnxruntime as ort
from PIL import Image
from chessimg2pos.v2.fen import CLASSES
from chessimg2pos.v2.postprocess import decode, softmax
from chessimg2pos.v2.predictor_common import as_corners
from chessimg2pos.v2.preprocess import (
    BOARD_SIZE,
    board_input,
    corners_to_box,
    letterbox,
    refine_crop,
    to_array,
    warp_board,
)

from paths import model_path

W_IDX = [CLASSES.index(c) for c in "KQRBNP"]
B_IDX = [CLASSES.index(c) for c in "kqrbnp"]
E_IDX = CLASSES.index("1")
STARTING_PLACEMENT = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"


@dataclass
class DetectedBoard:
    corners: List[List[float]]   # TL, TR, BR, BL in image coordinates
    fen_placement: str           # White-view piece placement (e.g. rnbqkbnr/...)
    orientation: str             # "white" or "black" (bottom side)
    confidence: float            # Minimum per-square confidence
    mean_confidence: float       # Mean per-square confidence
    ori_confidence: float
    grid_score: float
    sq_probs: np.ndarray         # (64, 13) White-view softmax probs (row 0 = rank 8 .. row 7 = rank 1)
    color_grid: str              # 64-char White-view occupancy/color ('W', 'B', '.')
    last_mover: Optional[str] = None  # 'w' or 'b' inferred from highlighted last-move squares
    visible_squares: tuple[bool, ...] = ()  # White-view squares with visible board background


def is_valid_board_quad(corners: List[List[float]], img_w: int, img_h: int) -> bool:
    """Validate that the 4 corners form a plausible playable 2D/top-down chessboard quad."""
    if len(corners) != 4:
        return False
    pts = np.asarray(corners, dtype=np.float32)
    xs, ys = pts[:, 0], pts[:, 1]
    min_x, max_x = float(xs.min()), float(xs.max())
    min_y, max_y = float(ys.min()), float(ys.max())
    w = max_x - min_x
    h = max_y - min_y
    if w < 120.0 or h < 120.0:
        return False
    aspect = w / max(h, 1e-6)
    if not (0.68 <= aspect <= 1.45):
        return False
    if max_x < 40 or min_x > img_w - 40 or max_y < 40 or min_y > img_h - 40:
        return False
    edges = [float(np.linalg.norm(pts[(i + 1) % 4] - pts[i])) for i in range(4)]
    if min(edges) < 110.0:
        return False
    if max(edges) / max(min(edges), 1e-6) > 1.48:
        return False
    crosses = []
    for i in range(4):
        v1 = pts[(i + 1) % 4] - pts[i]
        v2 = pts[(i + 2) % 4] - pts[(i + 1) % 4]
        crosses.append(float(v1[0] * v2[1] - v1[1] * v2[0]))
    if not (all(c > 0 for c in crosses) or all(c < 0 for c in crosses)):
        return False
    return True


def chessboard_grid_score(warped_rgb: Image.Image) -> float:
    """Measure 8x8 checkerboard parity and grid-line regularity in a 256x256 warped board."""
    arr = np.asarray(warped_rgb, dtype=np.float32)
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    sq = BOARD_SIZE // 8  # 32
    cells = gray.reshape(8, sq, 8, sq).transpose(0, 2, 1, 3)  # (8, 8, 32, 32)
    rings = np.concatenate([
        cells[:, :, 1:5, 1:-1].reshape(8, 8, -1),
        cells[:, :, -5:-1, 1:-1].reshape(8, 8, -1),
        cells[:, :, 5:-5, 1:5].reshape(8, 8, -1),
        cells[:, :, 5:-5, -5:-1].reshape(8, 8, -1),
    ], axis=2)
    meds = np.median(rings, axis=2)
    parity = (np.arange(8)[:, None] + np.arange(8)[None, :]) % 2
    light_arr = meds[parity == 0]
    dark_arr = meds[parity == 1]
    diff = abs(float(np.median(light_arr) - np.median(dark_arr)))
    within_std = 0.5 * (float(np.std(light_arr)) + float(np.std(dark_arr)))

    parity_snr = diff / max(within_std, 4.0)
    parity_score = min(1.0, parity_snr / 2.2) * min(1.0, diff / 12.0)

    gx = np.abs(np.diff(gray, axis=1))
    gy = np.abs(np.diff(gray, axis=0))
    grid_idx = np.asarray([sq * k - 1 for k in range(1, 8)])
    non_grid_x = np.delete(np.arange(gx.shape[1]), grid_idx)
    non_grid_y = np.delete(np.arange(gy.shape[0]), grid_idx)
    grid_energy = 0.5 * (float(gx[:, grid_idx].mean()) + float(gy[grid_idx, :].mean()))
    bg_energy = 0.5 * (float(gx[:, non_grid_x].mean()) + float(gy[non_grid_y, :].mean()))
    edge_ratio = grid_energy / max(bg_energy, 0.5)
    edge_score = min(1.0, max(0.0, (edge_ratio - 1.0) / 1.5))

    return 0.72 * parity_score + 0.28 * edge_score


def is_valid_fen_placement(placement: str) -> bool:
    """Verify basic chess placement invariants (both kings present, legal pawn/piece counts)."""
    ranks = placement.split("/")
    if len(ranks) != 8:
        return False
    counts = {}
    for r_idx, rank in enumerate(ranks):
        files = 0
        for ch in rank:
            if ch.isdigit():
                files += int(ch)
            else:
                files += 1
                counts[ch] = counts.get(ch, 0) + 1
                if ch in ("P", "p") and r_idx in (0, 7):
                    return False
        if files != 8:
            return False

    if counts.get("K", 0) != 1 or counts.get("k", 0) != 1:
        return False
    if counts.get("P", 0) > 8 or counts.get("p", 0) > 8:
        return False
    white_total = sum(counts.get(c, 0) for c in "KQRBNP")
    black_total = sum(counts.get(c, 0) for c in "kqrbnp")
    if white_total > 16 or black_total > 16:
        return False
    return True


def _probs_to_color_grid(probs_white_view: np.ndarray) -> str:
    chars = []
    for p in probs_white_view:
        pw = float(p[W_IDX].sum())
        pb = float(p[B_IDX].sum())
        pe = float(p[E_IDX])
        if pw >= pb and pw >= pe:
            chars.append("W")
        elif pb >= pe:
            chars.append("B")
        else:
            chars.append(".")
    return "".join(chars)


def visible_board_squares(warped: Image.Image) -> tuple[bool, ...]:
    """Compare tile border/corner patches to the board's two background colors (vectorized)."""
    rgb = np.asarray(warped, dtype=np.float32)
    tile = BOARD_SIZE // 8  # 32
    cells = rgb.reshape(8, tile, 8, tile, 3).transpose(0, 2, 1, 3, 4).reshape(64, tile, tile, 3)
    # 8 perimeter 4x4 patches per square avoid center piece bodies & single-corner coordinates
    patch_coords = (
        (1, 5, 1, 5), (1, 5, tile - 5, tile - 1),
        (tile - 5, tile - 1, 1, 5), (tile - 5, tile - 1, tile - 5, tile - 1),
        (1, 5, 14, 18), (tile - 5, tile - 1, 14, 18),
        (14, 18, 1, 5), (14, 18, tile - 5, tile - 1),
    )
    patches = np.stack([
        np.median(cells[:, y0:y1, x0:x1, :], axis=(1, 2))
        for y0, y1, x0, x1 in patch_coords
    ], axis=1)  # (64, 8, 3)
    rows = np.repeat(np.arange(8), 8)
    cols = np.tile(np.arange(8), 8)
    parity = (rows + cols) % 2
    refs = np.stack([np.median(patches[parity == side], axis=(0, 1)) for side in (0, 1)])
    ref_diff = float(np.linalg.norm(refs[0] - refs[1]))
    tolerance = float(np.clip(max(ref_diff * 0.48, 22.0), 22.0, 44.0))
    distance = np.linalg.norm(patches - refs[parity, None, :], axis=2)

    positions = np.stack([rows, cols], axis=1)
    neighborhood = np.max(np.abs(positions[:, None] - positions[None, :]), axis=2)
    opp_guard = max(12.0, ref_diff * 0.52)
    for index in range(64):
        if np.count_nonzero(distance[index] <= tolerance) >= 3:
            continue
        peers = (parity == parity[index]) & (neighborhood[index] > 0) & (neighborhood[index] <= 2)
        local = np.median(patches[peers], axis=(0, 1))
        if (np.linalg.norm(local - refs[parity[index]]) <= tolerance * 1.45
                and np.linalg.norm(local - refs[1 - parity[index]]) > opp_guard):
            distance[index] = np.minimum(distance[index], np.linalg.norm(patches[index] - local, axis=1))
    return tuple(np.count_nonzero(distance <= tolerance, axis=1) >= 3)


def board_is_obstructed(visible: tuple[bool, ...]) -> bool:
    """Distinguish a covered region from individual selected or highlighted squares."""
    if len(visible) != 64:
        return False
    missing = ~np.asarray(visible, dtype=bool).reshape(8, 8)
    if int(missing.sum()) >= 12:
        return True
    block = missing[:-1, :-1] & missing[1:, :-1] & missing[:-1, 1:] & missing[1:, 1:]
    return bool(block.any())


def _calibrate_piece_colors(warped_rgb: Image.Image, probs_drawn: np.ndarray) -> np.ndarray:
    """Cross-check piece color (White vs Black) against local interior luminance on colored/tinted boards."""
    arr = np.asarray(warped_rgb, dtype=np.float32)
    tile = BOARD_SIZE // 8  # 32
    cells = arr.reshape(8, tile, 8, tile, 3).transpose(0, 2, 1, 3, 4).reshape(64, tile, tile, 3)
    rings = np.concatenate([
        cells[:, 1:4, 1:-1, :].reshape(64, -1, 3),
        cells[:, -4:-1, 1:-1, :].reshape(64, -1, 3),
        cells[:, 4:-4, 1:4, :].reshape(64, -1, 3),
        cells[:, 4:-4, -4:-1, :].reshape(64, -1, 3),
    ], axis=1)
    bg_rgb = np.median(rings, axis=1)  # (64, 3)
    inner = cells[:, 6:26, 6:26, :]  # (64, 20, 20, 3)
    fg_dist = np.linalg.norm(inner - bg_rgb[:, None, None, :], axis=3)
    luma = (0.299 * inner[:, :, :, 0] + 0.587 * inner[:, :, :, 1] + 0.114 * inner[:, :, :, 2])

    w_probs = probs_drawn[:, W_IDX].sum(axis=1)
    b_probs = probs_drawn[:, B_IDX].sum(axis=1)
    e_probs = probs_drawn[:, E_IDX]

    core_luma = np.full(64, np.nan, dtype=np.float32)
    for idx in range(64):
        mask = fg_dist[idx] > 24.0
        if int(mask.sum()) >= 20:
            vals = luma[idx][mask]
            # Top-60% brightest interior pixels separate light-filled white pieces from dark-filled black pieces
            k = max(6, int(vals.size * 0.40))
            core_luma[idx] = float(np.mean(np.sort(vals)[-k:]))

    w_samples = core_luma[(w_probs > 0.72) & (e_probs < 0.15) & ~np.isnan(core_luma)]
    b_samples = core_luma[(b_probs > 0.72) & (e_probs < 0.15) & ~np.isnan(core_luma)]
    if w_samples.size < 2 or b_samples.size < 2:
        return probs_drawn

    w_med = float(np.median(w_samples))
    b_med = float(np.median(b_samples))
    if w_med - b_med < 36.0:
        return probs_drawn

    mid = 0.5 * (w_med + b_med)
    margin = max(16.0, 0.28 * (w_med - b_med))
    adjusted = probs_drawn.copy()
    for idx in range(64):
        cl = core_luma[idx]
        if np.isnan(cl) or e_probs[idx] > 0.45:
            continue
        # Only correct borderline color confusions where visual core luminance strongly contradicts model color
        if b_probs[idx] > w_probs[idx] and b_probs[idx] < 0.85 and cl > mid + margin:
            adjusted[idx, W_IDX] *= 1.65
            adjusted[idx, B_IDX] *= 0.45
            adjusted[idx] /= max(float(adjusted[idx].sum()), 1e-6)
        elif w_probs[idx] > b_probs[idx] and w_probs[idx] < 0.85 and cl < mid - margin:
            adjusted[idx, B_IDX] *= 1.65
            adjusted[idx, W_IDX] *= 0.45
            adjusted[idx] /= max(float(adjusted[idx].sum()), 1e-6)
    return adjusted


def _orientation_spatial_score(probs_drawn: np.ndarray, orientation: str) -> float:
    """Score how well piece layout matches home halves (White at bottom vs Black at bottom)."""
    pw = probs_drawn[::-1] if orientation == "black" else probs_drawn
    p_w_idx = CLASSES.index("P")
    p_b_idx = CLASSES.index("p")
    k_w_idx = CLASSES.index("K")
    k_b_idx = CLASSES.index("k")
    # In White-view: rows 0..3 = ranks 8..5 (Black half), rows 4..7 = ranks 4..1 (White half)
    score = 0.0
    score += float(pw[32:56, p_w_idx].sum() - pw[8:32, p_w_idx].sum()) * 1.0
    score += float(pw[8:32, p_b_idx].sum() - pw[32:56, p_b_idx].sum()) * 1.0
    score += float(pw[48:64, k_w_idx].sum() - pw[0:16, k_w_idx].sum()) * 2.0
    score += float(pw[0:16, k_b_idx].sum() - pw[48:64, k_b_idx].sum()) * 2.0
    return score


def infer_last_mover_from_highlights(warped_rgb: Image.Image, color_grid_drawn: str) -> Optional[str]:
    """Infer who just moved ('w' or 'b') from 2 highlighted last-move squares."""
    arr = np.asarray(warped_rgb, dtype=np.float32)
    sq = BOARD_SIZE // 8  # 32
    cells = arr.reshape(8, sq, 8, sq, 3).transpose(0, 2, 1, 3, 4).reshape(64, sq, sq, 3)
    rings = np.concatenate([
        cells[:, 1:4, 1:-1, :].reshape(64, -1, 3),
        cells[:, -4:-1, 1:-1, :].reshape(64, -1, 3),
        cells[:, 4:-4, 1:4, :].reshape(64, -1, 3),
        cells[:, 4:-4, -4:-1, :].reshape(64, -1, 3),
    ], axis=1)
    sq_rgb = np.median(rings, axis=1)  # (64, 3)
    parities = ((np.repeat(np.arange(8), 8) + np.tile(np.arange(8), 8)) % 2)

    light_med = np.median(sq_rgb[parities == 0], axis=0)
    dark_med = np.median(sq_rgb[parities == 1], axis=0)
    refs = np.where((parities == 0)[:, None], light_med, dark_med)
    dists = np.linalg.norm(sq_rgb - refs, axis=1)
    # Ignore strong red check-warning rings on king squares so they don't mask move highlights
    red_mask = (sq_rgb[:, 0] - sq_rgb[:, 1] > 28.0) & (sq_rgb[:, 0] - sq_rgb[:, 2] > 45.0)
    dists[red_mask] = 0.0

    order = np.argsort(-dists)
    d0, d1, d2 = float(dists[order[0]]), float(dists[order[1]]), float(dists[order[2]])
    if d0 >= 16.0 and d1 >= 16.0 and d1 >= 1.85 * max(d2, 4.0):
        c0 = color_grid_drawn[int(order[0])]
        c1 = color_grid_drawn[int(order[1])]
        if {c0, c1} == {".", "W"}:
            return "w"
        if {c0, c1} == {".", "B"}:
            return "b"
    return None


def _looks_like_starting_position(color_grid: str, probs_white: np.ndarray) -> bool:
    """Detect standard starting layout when 3D/glare/hands lower confidence on rank 1/8."""
    r8 = color_grid[0:8]
    r7 = color_grid[8:16]
    mid = color_grid[16:48]
    r2 = color_grid[48:56]
    r1 = color_grid[56:64]

    if mid.count(".") < 30:
        return False
    # Reject if any middle-rank square confidently holds a piece (e.g. after 1. e4)
    for idx in range(16, 48):
        if float(probs_white[idx, E_IDX]) < 0.25:
            return False
    if r7.count("B") < 7 or r7.count("W") > 1:
        return False
    if r2.count("W") < 7 or r2.count("B") > 1:
        return False
    # Require full 8+8 pawn rows unless both back ranks are heavily populated
    if r7.count("B") + r2.count("W") < 15:
        return False
    if r8.count("W") > 1 or r1.count("B") > 1:
        return False
    if r8.count("B") < 3 or r1.count("W") < 3:
        return False
    if (r8.count("B") + r1.count("W")) < 10:
        return False
    return True


def find_board_boxes(img: Image.Image, max_candidates: int = 4) -> List[Tuple[float, List[float]]]:
    """Fast multi-scale integral-image 8x8 checkerboard candidate finder."""
    w, h = img.size
    scale = min(1.0, 520.0 / max(w, h))
    sw, sh = max(64, int(w * scale)), max(64, int(h * scale))
    arr = np.asarray(img.resize((sw, sh), Image.BILINEAR), dtype=np.float32)
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    ii = np.zeros((sh + 1, sw + 1), dtype=np.float64)
    ii[1:, 1:] = np.cumsum(np.cumsum(gray, axis=0), axis=1)

    best_boxes: List[Tuple[float, List[float]]] = []
    s_min = max(5, int(20 * scale))
    s_max = max(s_min + 1, min(sw, sh) // 8)
    s_vals = []
    s = float(s_min)
    while s <= s_max:
        si = int(round(s))
        if not s_vals or si > s_vals[-1]:
            s_vals.append(si)
        s *= 1.16

    for s in s_vals:
        b = 8 * s
        if b > sw or b > sh:
            continue
        H = sh - 2 * s + 1
        W = sw - 2 * s + 1
        if H <= 6 * s or W <= 6 * s:
            continue
        tl = ii[s:s + H, s:s + W] - ii[0:H, s:s + W] - ii[s:s + H, 0:W] + ii[0:H, 0:W]
        tr = ii[s:s + H, 2 * s:2 * s + W] - ii[0:H, 2 * s:2 * s + W] - ii[s:s + H, s:s + W] + ii[0:H, s:s + W]
        bl = ii[2 * s:2 * s + H, s:s + W] - ii[s:s + H, s:s + W] - ii[2 * s:2 * s + H, 0:W] + ii[s:s + H, 0:W]
        br = ii[2 * s:2 * s + H, 2 * s:2 * s + W] - ii[s:s + H, 2 * s:2 * s + W] - ii[2 * s:2 * s + H, s:s + W] + ii[s:s + H, s:s + W]
        resp = np.abs(tl - tr - bl + br) / (2.0 * s * s)
        rh, rw = resp.shape
        if rh <= 6 * s or rw <= 6 * s:
            continue

        hx = np.zeros((rh, rw - 6 * s), dtype=np.float32)
        for k in range(7):
            hx += resp[:, k * s:k * s + (rw - 6 * s)]
        grid_score = np.zeros((rh - 6 * s, rw - 6 * s), dtype=np.float32)
        for k in range(7):
            grid_score += hx[k * s:k * s + (rh - 6 * s), :]
        grid_score /= 49.0

        idx = int(np.argmax(grid_score))
        peak = float(grid_score.flat[idx])
        py, px = divmod(idx, grid_score.shape[1])
        best_boxes.append((peak, [px / scale, py / scale, (px + b) / scale, (py + b) / scale]))

    best_boxes.sort(key=lambda t: -t[0])
    kept: List[Tuple[float, List[float]]] = []
    for score, box in best_boxes:
        if score < 8.0:
            continue
        overlap = False
        for _, kb in kept:
            ix0, iy0 = max(box[0], kb[0]), max(box[1], kb[1])
            ix1, iy1 = min(box[2], kb[2]), min(box[3], kb[3])
            inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
            area = (box[2] - box[0]) * (box[3] - box[1]) + (kb[2] - kb[0]) * (kb[3] - kb[1]) - inter
            if area > 0 and inter / area > 0.45:
                overlap = True
                break
        if not overlap:
            kept.append((score, box))
            if len(kept) >= max_candidates:
                break
    return kept


class BoardDetector:
    """ONNX-backed chessboard locator and 64-square piece classifier."""

    def __init__(self, threads: int = 4):
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = threads
        opts.inter_op_num_threads = 1
        providers = ["CPUExecutionProvider"]

        self.loc_sess = ort.InferenceSession(
            str(model_path("locator.onnx")), sess_options=opts, providers=providers
        )
        self.board_sess = ort.InferenceSession(
            str(model_path("board.onnx")), sess_options=opts, providers=providers
        )

    def _run_locator(self, img: Image.Image) -> List[List[float]]:
        padded, side = letterbox(img)
        inp = np.stack([to_array(padded)])
        out = self.loc_sess.run(None, {"image": inp})[0][0]
        return as_corners(out * side)

    def locate_corners(self, img: Image.Image) -> Optional[List[List[float]]]:
        """Two-pass coarse-to-fine board corner localization."""
        try:
            rough = self._run_locator(img)
            crop, (ox, oy) = refine_crop(img, corners_to_box(rough))
            refined = self._run_locator(crop)
            corners = [[x + ox, y + oy] for x, y in refined]
            if not is_valid_board_quad(corners, img.width, img.height):
                return None
            return corners
        except Exception:
            return None

    def classify_with_corners(
        self,
        img: Image.Image,
        corners: List[List[float]],
        min_conf: float = 0.12,
        min_mean_conf: float = 0.50,
        min_grid: float = 0.25,
    ) -> Optional[DetectedBoard]:
        """Classify pieces given known board corners in `img` coordinates."""
        try:
            warped = warp_board(img, corners, BOARD_SIZE)
        except Exception:
            return None
        grid_score = chessboard_grid_score(warped)
        if grid_score < min_grid:
            return None

        inp = np.stack([to_array(warped)])
        sq_logits, ori_logits = self.board_sess.run(None, {"board": inp})
        probs_drawn = _calibrate_piece_colors(warped, softmax(sq_logits[0]))  # (64, 13)
        ori_probs = softmax(ori_logits[0])
        if float(ori_probs.max()) < 0.88:
            w_sc = _orientation_spatial_score(probs_drawn, "white")
            b_sc = _orientation_spatial_score(probs_drawn, "black")
            if abs(w_sc - b_sc) >= 5.0:
                prefer_white = w_sc > b_sc
                ori_probs = np.array(
                    [0.92, 0.08] if prefer_white else [0.08, 0.92],
                    dtype=ori_probs.dtype,
                )
        res = decode(probs_drawn, ori_probs, corners, legality=True)

        mean_conf = float(probs_drawn.max(axis=1).mean())
        if res["confidence"] < min_conf or mean_conf < min_mean_conf:
            return None

        # Align probabilities to White's perspective (rank 8 -> rank 1, file a -> h)
        color_grid_drawn = _probs_to_color_grid(probs_drawn)
        probs_white = probs_drawn[::-1].copy() if res["orientation"] == "black" else probs_drawn
        color_grid = color_grid_drawn[::-1] if res["orientation"] == "black" else color_grid_drawn
        visible = visible_board_squares(warped)
        last_mover = infer_last_mover_from_highlights(warped, color_grid_drawn)

        fen_placement = res["fen"]
        if res["confidence"] < 0.45 and _looks_like_starting_position(color_grid, probs_white):
            fen_placement = STARTING_PLACEMENT
        elif not is_valid_fen_placement(fen_placement):
            return None

        return DetectedBoard(
            corners=res["board_corners"],
            fen_placement=fen_placement,
            orientation=res["orientation"],
            confidence=res["confidence"],
            mean_confidence=mean_conf,
            ori_confidence=res["orientation_confidence"],
            grid_score=grid_score,
            sq_probs=probs_white,
            color_grid=color_grid,
            last_mover=last_mover,
            visible_squares=visible[::-1] if res["orientation"] == "black" else visible,
        )

    def detect_on_image(
        self,
        img: Image.Image,
        min_conf: float = 0.12,
        min_mean_conf: float = 0.50,
        min_grid: float = 0.25,
    ) -> Optional[DetectedBoard]:
        """Full scan: locate board candidates across full screen, refine corners, classify pieces."""
        cands = find_board_boxes(img)
        for _, box in cands:
            bw, bh = box[2] - box[0], box[3] - box[1]
            cx0 = max(0, int(box[0] - 0.20 * bw))
            cy0 = max(0, int(box[1] - 0.20 * bh))
            cx1 = min(img.width, int(box[2] + 0.20 * bw))
            cy1 = min(img.height, int(box[3] + 0.20 * bh))
            crop = img.crop((cx0, cy0, cx1, cy1))
            corners = self.locate_corners(crop)
            if corners is None:
                continue
            abs_corners = [[x + cx0, y + cy0] for x, y in corners]
            det = self.classify_with_corners(
                img, abs_corners, min_conf=min_conf, min_mean_conf=min_mean_conf, min_grid=min_grid
            )
            if det is not None:
                return det

        # Fallback: full-frame locator for tilted/3D perspective boards
        corners = self.locate_corners(img)
        if corners is not None:
            return self.classify_with_corners(
                img, corners, min_conf=min_conf, min_mean_conf=min_mean_conf, min_grid=min_grid
            )
        return None
