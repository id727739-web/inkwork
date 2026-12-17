(function (global) {
  'use strict';

  const CLASSES = ['empty', 'wp', 'wn', 'wb', 'wr', 'wq', 'wk', 'bp', 'bn', 'bb', 'br', 'bq', 'bk'];
  const FEAT_DIM = 27;
  const VISION_STORAGE_KEY = 'inkwork.chess.vision.v1';

  const THEMES = {
    green: ['#ebecd0', '#739552'],
    blue: ['#eae9d2', '#4b7399'],
    wood: ['#f0d9b5', '#b58863'],
    gray: ['#e5e7eb', '#6b7280'],
    brown: ['#eed8c0', '#9f7153']
  };

  function drawPieceVector(ctx, color, type, size) {
    const scale = size / 45;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.7;
    const fill = color === 'w' ? '#ffffff' : '#1d1c1a';
    const stroke = color === 'w' ? '#1d1c1a' : '#090908';
    const detail = color === 'w' ? '#1d1c1a' : '#e4e3df';
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;

    const p2d = (d) => new Path2D(d);
    if (type === 'p') {
      const p = p2d('M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z');
      ctx.fill(p); ctx.stroke(p);
    } else if (type === 'r') {
      for (const d of [
        'M9 39h27v-3H9v3z', 'M12 36v-4h21v4H12z',
        'M11 14V9h4v2h5V9h5v2h5V9h4v5', 'M34 14l-3 3H14l-3-3',
        'M31 17v12.5H14V17', 'M31 29.5l1.5 2.5h-20l1.5-2.5'
      ]) {
        const p = p2d(d); ctx.fill(p); ctx.stroke(p);
      }
      ctx.strokeStyle = detail; ctx.lineWidth = 1.1;
      ctx.stroke(p2d('M14 17h17M14 29.5h17'));
    } else if (type === 'n') {
      const p1 = p2d('M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21');
      const p2 = p2d('M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3');
      ctx.fill(p1); ctx.stroke(p1);
      ctx.fill(p2); ctx.stroke(p2);
      ctx.fillStyle = detail;
      ctx.beginPath(); ctx.arc(15.5, 15.5, 1.3, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'b') {
      const p1 = p2d('M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z');
      const p2 = p2d('M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z');
      ctx.fill(p1); ctx.stroke(p1);
      ctx.fill(p2); ctx.stroke(p2);
      ctx.beginPath(); ctx.arc(22.5, 8, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = detail; ctx.lineWidth = 1.3;
      ctx.stroke(p2d('M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5'));
    } else if (type === 'q') {
      for (const [cx, cy] of [[6, 12], [14, 9], [22.5, 8], [31, 9], [39, 12]]) {
        ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      const p1 = p2d('M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z');
      const p2 = p2d('M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z');
      ctx.fill(p1); ctx.stroke(p1);
      ctx.fill(p2); ctx.stroke(p2);
      ctx.strokeStyle = detail; ctx.lineWidth = 1.2;
      ctx.stroke(p2d('M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0'));
    } else if (type === 'k') {
      ctx.stroke(p2d('M22.5 11.63V6M20 8h5'));
      const p1 = p2d('M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5');
      const p2 = p2d('M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z');
      ctx.fill(p1); ctx.stroke(p1);
      ctx.fill(p2); ctx.stroke(p2);
      ctx.strokeStyle = detail; ctx.lineWidth = 1.1;
      ctx.stroke(p2d('M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0'));
    }
    ctx.restore();
  }

  class ChessVisionAI {
    constructor() {
      this.prototypes = null; // Map/Object: className -> Float32Array(FEAT_DIM)
      this.trainedSamples = 0;
      this.trainedThemes = [];
      this.lastUpdated = null;
      this.loadFromStorage();
    }

    loadFromStorage() {
      try {
        const raw = JSON.parse(localStorage.getItem(VISION_STORAGE_KEY) || 'null');
        if (raw && raw.prototypes) return this.loadJSON(raw);
      } catch {}
      return false;
    }

    saveToStorage() {
      try {
        localStorage.setItem(VISION_STORAGE_KEY, JSON.stringify(this.toJSON()));
      } catch {}
    }

    loadJSON(data) {
      if (!data || !data.prototypes || typeof data.prototypes !== 'object') return false;
      const protos = Object.create(null);
      for (const cls of CLASSES) {
        const arr = data.prototypes[cls];
        if (!Array.isArray(arr) || arr.length !== FEAT_DIM) return false;
        protos[cls] = new Float32Array(arr);
      }
      this.prototypes = protos;
      this.trainedSamples = Number(data.trainedSamples) || 0;
      this.trainedThemes = Array.isArray(data.trainedThemes) ? data.trainedThemes : Object.keys(THEMES);
      this.lastUpdated = data.lastUpdated || new Date().toISOString();
      this.saveToStorage();
      return true;
    }

    toJSON() {
      const protos = Object.create(null);
      if (this.prototypes) {
        for (const cls of CLASSES) {
          protos[cls] = Array.from(this.prototypes[cls], v => Number(v.toFixed(5)));
        }
      }
      return {
        type: 'inkwork-chess-vision',
        version: 1,
        trainedSamples: this.trainedSamples,
        trainedThemes: this.trainedThemes,
        lastUpdated: this.lastUpdated,
        prototypes: protos
      };
    }

    ensureTrained() {
      if (!this.prototypes) {
        this.trainOnThemes();
      }
    }

    // Train pure-JS Vision prototypes across rendered board themes and slight spatial jitters
    trainOnThemes(themeKeys = Object.keys(THEMES)) {
      if (typeof document === 'undefined') return { samples: 0, themes: [] };
      const sqSize = 56;
      const canvas = document.createElement('canvas');
      canvas.width = sqSize;
      canvas.height = sqSize;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const sums = Object.create(null);
      const counts = Object.create(null);
      for (const cls of CLASSES) {
        sums[cls] = new Float32Array(FEAT_DIM);
        counts[cls] = 0;
      }

      const jitters = [[0, 0, 1.0], [-1.5, 1, 0.96], [1.5, -1, 1.03]];
      let total = 0;

      for (const tKey of themeKeys) {
        const pair = THEMES[tKey] || THEMES.green;
        for (const bgColor of pair) {
          for (const cls of CLASSES) {
            for (const [dx, dy, sc] of jitters) {
              ctx.fillStyle = bgColor;
              ctx.fillRect(0, 0, sqSize, sqSize);
              if (cls !== 'empty') {
                ctx.save();
                ctx.translate(dx + (sqSize * (1 - sc)) / 2, dy + (sqSize * (1 - sc)) / 2);
                drawPieceVector(ctx, cls[0], cls[1], sqSize * sc);
                ctx.restore();
              }
              const imgData = ctx.getImageData(0, 0, sqSize, sqSize);
              const feat = this.extractSquareFeaturesFromImageData(imgData, 0, 0, sqSize);
              for (let i = 0; i < FEAT_DIM; i++) sums[cls][i] += feat[i];
              counts[cls]++;
              total++;
            }
          }
        }
      }

      const protos = Object.create(null);
      for (const cls of CLASSES) {
        const vec = new Float32Array(FEAT_DIM);
        const n = Math.max(1, counts[cls]);
        for (let i = 0; i < FEAT_DIM; i++) vec[i] = sums[cls][i] / n;
        protos[cls] = vec;
      }

      this.prototypes = protos;
      this.trainedSamples = total;
      this.trainedThemes = themeKeys.slice();
      this.lastUpdated = new Date().toISOString();
      this.saveToStorage();
      return { samples: total, themes: this.trainedThemes };
    }

    // Locate 8x8 chessboard bounding box inside a screenshot/photo
    locateBoard(canvas) {
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h) return { x: 0, y: 0, size: 0, autoScore: 0 };

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const img = ctx.getImageData(0, 0, w, h);
      const data = img.data;

      // Downsample luminance onto ~160px max dim for fast grid periodicity scan
      const scale = Math.min(1, 180 / Math.max(w, h));
      const sw = Math.max(32, Math.round(w * scale));
      const sh = Math.max(32, Math.round(h * scale));
      const lum = new Float32Array(sw * sh);
      for (let y = 0; y < sh; y++) {
        const sy = Math.min(h - 1, Math.floor(y / scale));
        for (let x = 0; x < sw; x++) {
          const sx = Math.min(w - 1, Math.floor(x / scale));
          const idx = (sy * w + sx) * 4;
          lum[y * sw + x] = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
        }
      }

      // 1D edge projections
      const colEdge = new Float32Array(sw);
      const rowEdge = new Float32Array(sh);
      for (let y = 1; y < sh - 1; y++) {
        for (let x = 1; x < sw - 1; x++) {
          const gx = Math.abs(lum[y * sw + x + 1] - lum[y * sw + x - 1]);
          const gy = Math.abs(lum[(y + 1) * sw + x] - lum[(y - 1) * sw + x]);
          colEdge[x] += gx;
          rowEdge[y] += gy;
        }
      }

      // Normalize
      const maxCol = Math.max(1e-5, ...colEdge);
      const maxRow = Math.max(1e-5, ...rowEdge);
      for (let x = 0; x < sw; x++) colEdge[x] /= maxCol;
      for (let y = 0; y < sh; y++) rowEdge[y] /= maxRow;

      const minDim = Math.min(sw, sh);
      let bestScore = -1e9;
      let bestX = 0;
      let bestY = 0;
      let bestSize = minDim;

      const eval1D = (edgeArr, len, size) => {
        const sq = size / 8;
        const limit = len - size;
        const posStep = Math.max(1, Math.floor(size / 40));
        let topOffset = 0;
        let topScore = -1e9;
        for (let off = 0; off <= limit; off += posStep) {
          let s = 0;
          let hits = 0;
          for (let k = 0; k <= 8; k++) {
            const g = Math.min(len - 2, Math.max(1, Math.round(off + k * sq)));
            const v = Math.max(edgeArr[g - 1] || 0, edgeArr[g], edgeArr[g + 1] || 0);
            const wgt = (k === 0 || k === 8) ? 0.85 : 1.0;
            s += wgt * v;
            if (k >= 1 && k <= 7 && v > 0.12) hits++;
          }
          // Penalize mid-square false harmonics (prevents 4x4 sub-grid locks!)
          for (let k = 0; k < 8; k++) {
            const m = Math.min(len - 1, Math.round(off + (k + 0.5) * sq));
            s -= 0.55 * edgeArr[m];
          }
          if (hits < 5) s -= 2.5;
          if (s > topScore) {
            topScore = s;
            topOffset = off;
          }
        }
        return { off: topOffset, score: topScore };
      };

      const stepSize = Math.max(3, Math.floor(minDim / 32));
      for (let size = Math.floor(minDim * 0.45); size <= minDim; size += stepSize) {
        const rx = eval1D(colEdge, sw, size);
        const ry = eval1D(rowEdge, sh, size);
        // Gentle preference for full-board scale when scores tie
        const totalScore = (rx.score + ry.score) * (0.9 + 0.1 * (size / minDim));
        if (totalScore > bestScore) {
          bestScore = totalScore;
          bestX = rx.off;
          bestY = ry.off;
          bestSize = size;
        }
      }
      // Also test exact minDim
      const fx = eval1D(colEdge, sw, minDim);
      const fy = eval1D(rowEdge, sh, minDim);
      if (fx.score + fy.score >= bestScore) {
        bestScore = fx.score + fy.score;
        bestX = fx.off;
        bestY = fy.off;
        bestSize = minDim;
      }

      // If image is nearly square and score isn't overwhelmingly higher than full-square, prefer clean crop
      const fullSize = Math.min(w, h);
      if (Math.abs(w - h) <= Math.max(w, h) * 0.08 && bestSize >= minDim * 0.85) {
        return {
          x: Math.round((w - fullSize) / 2),
          y: Math.round((h - fullSize) / 2),
          size: fullSize,
          autoScore: Number(Math.max(0.5, bestScore / 12).toFixed(2))
        };
      }

      const realSize = Math.min(w, h, Math.round(bestSize / scale));
      const realX = Math.max(0, Math.min(w - realSize, Math.round(bestX / scale)));
      const realY = Math.max(0, Math.min(h - realSize, Math.round(bestY / scale)));
      return {
        x: realX,
        y: realY,
        size: realSize,
        autoScore: Number(Math.max(0.2, Math.min(1, bestScore / 12)).toFixed(2))
      };
    }

    extractSquareFeaturesFromImageData(imgData, ox, oy, sqSize) {
      const w = imgData.width;
      const h = imgData.height;
      const data = imgData.data;

      // 1. Sample outer border ring (6%..12% inside square) to estimate square background
      let bgR = 0, bgG = 0, bgB = 0, bgN = 0;
      const b0 = Math.max(1, Math.floor(sqSize * 0.06));
      const b1 = Math.max(b0 + 1, Math.floor(sqSize * 0.14));
      for (let py = b0; py < sqSize - b0; py += 2) {
        for (let px = b0; px < sqSize - b0; px += 2) {
          if (px >= b1 && px < sqSize - b1 && py >= b1 && py < sqSize - b1) continue;
          const ix = Math.min(w - 1, Math.max(0, Math.floor(ox + px)));
          const iy = Math.min(h - 1, Math.max(0, Math.floor(oy + py)));
          const off = (iy * w + ix) * 4;
          bgR += data[off];
          bgG += data[off + 1];
          bgB += data[off + 2];
          bgN++;
        }
      }
      bgR /= Math.max(1, bgN);
      bgG /= Math.max(1, bgN);
      bgB /= Math.max(1, bgN);
      const bgLuma = (0.299 * bgR + 0.587 * bgG + 0.114 * bgB) / 255;

      // 2. Sample inner 16x16 grid (10%..90% of square)
      const G = 16;
      const fg = new Uint8Array(G * G);
      const grid4 = new Float32Array(16);
      let fgCount = 0;
      let fgAbsLumaSum = 0;
      let fgRelLumaSum = 0;
      let minX = G, maxX = -1, minY = G, maxY = -1;
      let sumY = 0;
      let topW = 0, midW = 0, botW = 0;

      for (let gy = 0; gy < G; gy++) {
        const py = sqSize * (0.1 + (gy + 0.5) * (0.8 / G));
        const iy = Math.min(h - 1, Math.max(0, Math.floor(oy + py)));
        for (let gx = 0; gx < G; gx++) {
          const px = sqSize * (0.1 + (gx + 0.5) * (0.8 / G));
          const ix = Math.min(w - 1, Math.max(0, Math.floor(ox + px)));
          const off = (iy * w + ix) * 4;
          const r = data[off], g = data[off + 1], b = data[off + 2];
          const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
          if (dist > 68) {
            fg[gy * G + gx] = 1;
            fgCount++;
            const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            fgAbsLumaSum += luma;
            fgRelLumaSum += (luma - bgLuma);
            grid4[Math.floor(gy / 4) * 4 + Math.floor(gx / 4)] += 1 / 16;
            if (gx < minX) minX = gx;
            if (gx > maxX) maxX = gx;
            if (gy < minY) minY = gy;
            if (gy > maxY) maxY = gy;
            sumY += gy;
            if (gy < 5) topW++;
            else if (gy < 11) midW++;
            else botW++;
          }
        }
      }

      // Horizontal symmetry score
      let symSame = 0;
      let symTot = 0;
      for (let gy = 0; gy < G; gy++) {
        for (let gx = 0; gx < G / 2; gx++) {
          const a = fg[gy * G + gx];
          const b = fg[gy * G + (G - 1 - gx)];
          if (a || b) {
            symTot++;
            if (a === b) symSame++;
          }
        }
      }

      const feat = new Float32Array(FEAT_DIM);
      const fgRatio = fgCount / (G * G);
      feat[0] = fgRatio;
      feat[1] = fgCount > 0 ? fgAbsLumaSum / fgCount : bgLuma;
      feat[2] = fgCount > 0 ? 0.5 + 0.5 * (fgRelLumaSum / fgCount) : 0.5;
      feat[3] = symTot > 0 ? symSame / symTot : 1;
      feat[4] = topW / (5 * G);
      feat[5] = midW / (6 * G);
      feat[6] = botW / (5 * G);
      feat[7] = fgCount > 0 ? (maxX - minX + 1) / G : 0;
      feat[8] = fgCount > 0 ? (maxY - minY + 1) / G : 0;
      feat[9] = fgCount > 0 ? (sumY / fgCount) / G : 0.5;
      feat[10] = bgLuma;
      for (let i = 0; i < 16; i++) feat[11 + i] = grid4[i];
      return feat;
    }

    classifySquare(feat) {
      this.ensureTrained();
      // Fast empty guard
      if (feat[0] < 0.045) {
        return { cls: 'empty', confidence: 0.99 };
      }

      let bestCls = 'empty';
      let bestDist = Infinity;
      let secondDist = Infinity;

      for (const cls of CLASSES) {
        const proto = this.prototypes[cls];
        let d = 0;
        // Weight color + occupancy + shape appropriately
        for (let i = 0; i < FEAT_DIM; i++) {
          let w = 1.0;
          if (i === 0) w = 3.2;       // foreground density
          else if (i === 1) w = 4.0;  // piece absolute luminance (white vs black)
          else if (i === 2) w = 2.0;  // relative contrast
          else if (i === 3) w = 2.2;  // symmetry (knight vs others)
          else if (i >= 4 && i <= 9) w = 1.6;
          else if (i === 10) w = 0.05; // ignore bg brightness
          const diff = feat[i] - proto[i];
          d += w * diff * diff;
        }
        if (d < bestDist) {
          secondDist = bestDist;
          bestDist = d;
          bestCls = cls;
        } else if (d < secondDist) {
          secondDist = d;
        }
      }

      const margin = Math.max(0, secondDist - bestDist);
      const confidence = Math.max(0.35, Math.min(0.99, 0.55 + 0.44 * Math.tanh(margin * 3.5)));
      return { cls: bestCls, confidence };
    }

    // Scan an HTMLImageElement or HTMLCanvasElement -> full FEN + 8x8 grid + box + occlusion/color info
    scanCanvas(canvas, customBox = null, flipped = false, turn = 'w') {
      this.ensureTrained();
      const box = customBox || this.locateBoard(canvas);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const sqSize = box.size / 8;

      const feats = [];
      const preds = [];
      const bgColors = [];
      const fgLumas = [];

      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const ox = box.x + vc * sqSize;
          const oy = box.y + vr * sqSize;
          const feat = this.extractSquareFeaturesFromImageData(imgData, ox, oy, sqSize);
          const pred = this.classifySquare(feat);
          feats.push(feat);
          preds.push(pred);
          bgColors.push(feat[10]); // bgLuma
          fgLumas.push(feat[1]);   // fgAbsLuma
        }
      }

      // Auto-calibrate board parity & detect partly covered squares
      const lightBgs = [], darkBgs = [];
      for (let i = 0; i < 64; i++) {
        const vr = Math.floor(i / 8), vc = i % 8;
        if ((vr + vc) % 2 === 0) lightBgs.push(bgColors[i]);
        else darkBgs.push(bgColors[i]);
      }
      lightBgs.sort((a, b) => a - b);
      darkBgs.sort((a, b) => a - b);
      const ref0 = lightBgs[Math.floor(lightBgs.length / 2)] || 0.7;
      const ref1 = darkBgs[Math.floor(darkBgs.length / 2)] || 0.4;
      const bgTol = Math.max(0.12, Math.min(0.28, Math.abs(ref0 - ref1) * 0.65));

      const visibleSquares = new Array(64).fill(true);
      let missingCount = 0;
      for (let i = 0; i < 64; i++) {
        const vr = Math.floor(i / 8), vc = i % 8;
        const expected = (vr + vc) % 2 === 0 ? ref0 : ref1;
        if (Math.abs(bgColors[i] - expected) > bgTol) {
          visibleSquares[i] = false;
          missingCount++;
        }
      }
      let has2x2 = false;
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          if (!visibleSquares[r * 8 + c] && !visibleSquares[r * 8 + c + 1] &&
              !visibleSquares[(r + 1) * 8 + c] && !visibleSquares[(r + 1) * 8 + c + 1]) {
            has2x2 = true;
          }
        }
      }
      const obstructed = missingCount >= 12 || has2x2;

      // Cross-check White vs Black piece luminance across the detected pieces
      const wLumas = [], bLumas = [];
      for (let i = 0; i < 64; i++) {
        if (preds[i].cls === 'empty' || preds[i].confidence < 0.72) continue;
        if (preds[i].cls[0] === 'w') wLumas.push(fgLumas[i]);
        else bLumas.push(fgLumas[i]);
      }
      if (wLumas.length >= 2 && bLumas.length >= 2) {
        wLumas.sort((a, b) => a - b);
        bLumas.sort((a, b) => a - b);
        const wMed = wLumas[Math.floor(wLumas.length / 2)];
        const bMed = bLumas[Math.floor(bLumas.length / 2)];
        if (wMed - bMed > 0.16) {
          const mid = 0.5 * (wMed + bMed);
          const margin = 0.08;
          for (let i = 0; i < 64; i++) {
            const p = preds[i];
            if (p.cls === 'empty') continue;
            if (p.cls[0] === 'b' && fgLumas[i] > mid + margin && p.confidence < 0.88) {
              preds[i] = { cls: 'w' + p.cls[1], confidence: Math.max(0.55, p.confidence) };
            } else if (p.cls[0] === 'w' && fgLumas[i] < mid - margin && p.confidence < 0.88) {
              preds[i] = { cls: 'b' + p.cls[1], confidence: Math.max(0.55, p.confidence) };
            }
          }
        }
      }

      const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
      const confidences = Array.from({ length: 8 }, () => Array(8).fill(1));
      let confSum = 0;

      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const idx = vr * 8 + vc;
          const pred = preds[idx];
          const r = flipped ? 7 - vr : vr;
          const c = flipped ? 7 - vc : vc;
          grid[r][c] = pred.cls === 'empty' ? null : { color: pred.cls[0], type: pred.cls[1] };
          confidences[r][c] = pred.confidence;
          confSum += pred.confidence;
        }
      }

      const fen = this.gridToFen(grid, turn);
      return {
        fen,
        grid,
        confidences,
        avgConfidence: Number((confSum / 64).toFixed(3)),
        box,
        obstructed,
        visibleSquares
      };
    }

    gridToFen(grid, turn = 'w') {
      const rows = [];
      for (let r = 0; r < 8; r++) {
        let row = '';
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = grid[r][c];
          if (!p) {
            empty++;
          } else {
            if (empty) { row += empty; empty = 0; }
            row += p.color === 'w' ? p.type.toUpperCase() : p.type.toLowerCase();
          }
        }
        if (empty) row += empty;
        rows.push(row);
      }
      return `${rows.join('/')} ${turn === 'b' ? 'b' : 'w'} - - 0 1`;
    }

    // Render a test board image onto a canvas (great for instant Vision AI testing/demo)
    renderBoardToCanvas(chess, size = 448, theme = 'green', flipped = false) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const sq = size / 8;
      const pair = THEMES[theme] || THEMES.green;
      const board = chess.board();

      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const r = flipped ? 7 - vr : vr;
          const c = flipped ? 7 - vc : vc;
          ctx.fillStyle = (r + c) % 2 === 0 ? pair[0] : pair[1];
          ctx.fillRect(vc * sq, vr * sq, sq, sq);
          const p = board[r][c];
          if (p) {
            ctx.save();
            ctx.translate(vc * sq, vr * sq);
            drawPieceVector(ctx, p.color, p.type, sq);
            ctx.restore();
          }
        }
      }
      return canvas;
    }
  }

  global.ChessVisionAI = ChessVisionAI;
})(typeof window !== 'undefined' ? window : self);
