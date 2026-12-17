(function (global) {
  'use strict';

  const PIECE_TYPES = ['p', 'n', 'b', 'r', 'q', 'k'];
  const PIECE_INDEX = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
  const BASE_PIECE_VALUES = [100, 320, 330, 500, 900, 20000];
  const PHASE_WEIGHTS = [0, 1, 1, 2, 4, 0];

  // Classic PeSTO-inspired base tables (White perspective, index 0 = a8 .. 63 = h1)
  const BASE_MG_PST = [
    // Pawn
    [
       0,  0,  0,  0,  0,  0,  0,  0,
      98,134, 61, 95, 68,126, 34,-11,
      -6,  7, 26, 31, 65, 56, 25,-20,
     -14, 13,  6, 21, 23, 12, 17,-23,
     -27, -2, -5, 12, 17,  6, 10,-25,
     -26, -4, -4,-10,  3,  3, 33,-12,
     -35, -1,-20,-23,-15, 24, 38,-22,
       0,  0,  0,  0,  0,  0,  0,  0
    ],
    // Knight
    [
     -167,-89,-34,-49, 61,-97,-15,-107,
      -73,-41, 72, 36, 23, 62,  7, -17,
      -47, 60, 37, 65, 84,129, 73,  44,
       -9, 17, 19, 53, 37, 69, 18,  22,
      -13,  4, 16, 13, 28, 19, 21,  -8,
      -23, -9, 12, 10, 19, 17, 25, -16,
      -29,-53,-12, -3, -1, 18,-14, -19,
     -105,-21,-58,-33,-17,-28,-19, -23
    ],
    // Bishop
    [
      -29,  4,-82,-37,-25,-42,  7,  -8,
      -26, 16,-18,-13, 30, 59, 18, -47,
      -16, 37, 43, 40, 35, 50, 37,  -2,
       -4,  5, 19, 50, 37, 37,  7,  -2,
       -6, 13, 13, 26, 34, 12, 10,   4,
        0, 15, 15, 15, 14, 27, 18,  10,
        4, 15, 16,  0,  7, 21, 33,   1,
      -33, -3,-14,-21,-13,-12,-39, -21
    ],
    // Rook
    [
       32, 42, 32, 51, 63,  9, 31,  43,
       27, 32, 58, 62, 80, 67, 26,  44,
       -5, 19, 26, 36, 17, 45, 61,  16,
      -24,-11,  7, 26, 24, 35, -8, -20,
      -36,-26,-12, -1,  9, -7,  6, -23,
      -45,-25,-16,-17,  3,  0, -5, -33,
      -44,-16,-20, -9, -1, 11, -6, -71,
      -19,-13,  1, 17, 16,  7,-37, -26
    ],
    // Queen
    [
      -28,  0, 29, 12, 59, 44, 43,  45,
      -24,-39, -5,  1,-16, 57, 28,  54,
      -13,-17,  7,  8, 29, 56, 47,  57,
      -27,-27,-16,-16, -1, 17, -2,   1,
       -9,-26, -9,-10, -2, -4,  3,  -3,
      -14,  2,-11, -2, -5,  2, 14,   5,
      -35, -8, 11,  2,  8, 15, -3,   1,
       -1,-18, -9, 10,-15,-25,-31, -50
    ],
    // King
    [
      -65, 23, 16,-15,-56,-34,  2,  13,
       29, -1,-20, -7, -8, -4,-38, -29,
       -9, 24,  2,-16,-20,  6, 22, -22,
      -17,-20,-12,-27,-30,-25,-14, -36,
      -49, -1,-27,-39,-46,-44,-33, -51,
      -14,-14,-22,-46,-44,-30,-15, -27,
        1,  7, -8,-64,-43,-16,  9,   8,
      -15, 36, 12,-54,  8,-28, 24,  14
    ]
  ];

  const BASE_EG_PST = [
    // Pawn
    [
        0,  0,  0,  0,  0,  0,  0,  0,
      178,173,158,134,147,132,165,187,
       94,100, 85, 67, 56, 53, 82, 84,
       32, 24, 13,  5, -2,  4, 17, 17,
       13,  9, -3, -7, -7, -8,  3, -1,
        4,  7, -6,  1,  0, -5, -1, -8,
       13,  8,  8, 10, 13,  0,  2, -7,
        0,  0,  0,  0,  0,  0,  0,  0
    ],
    // Knight
    [
      -58,-38,-13,-28,-31,-27,-63,-99,
      -25, -8,-25, -2, -9,-25,-24,-52,
      -24,-20, 10,  9, -1, -9,-19,-41,
      -17,  3, 22, 22, 22, 11,  8,-18,
      -18, -6, 16, 25, 16, 17,  4,-18,
      -23, -3, -1, 15, 10, -3,-20,-22,
      -42,-20,-10, -5, -2,-20,-23,-44,
      -29,-51,-23,-15,-22,-18,-50,-64
    ],
    // Bishop
    [
      -14,-21,-11, -8, -7, -9,-17,-24,
       -8, -4,  7,-12, -3,-13, -4,-14,
        2, -8,  0, -1, -2,  6,  0,  4,
       -3,  9, 12,  9, 14, 10,  3,  2,
       -6,  3, 13, 19,  7, 10, -3, -9,
      -12, -3,  8, 10, 13,  3, -7,-15,
      -14,-18, -7, -1,  4, -9,-15,-27,
      -23, -9,-23, -5, -9,-16, -5,-17
    ],
    // Rook
    [
       13, 10, 18, 15, 12, 12,  8,  5,
       11, 13, 13, 11,-3,  3,  8,  3,
        7,  7,  7,  5,  4, -3, -5, -3,
        4,  3, 13,  1,  2,  1, -1,  2,
        3,  5,  8,  4, -5, -6, -8,-11,
       -4,  0, -5, -1, -7,-12, -8,-16,
       -6, -6,  0,  2, -9, -9,-11, -3,
       -9,  2,  3, -1, -5,-13,  4,-20
    ],
    // Queen
    [
       -9, 22, 22, 27, 27, 19, 10, 20,
      -17, 20, 32, 41, 58, 25, 30,  0,
      -20,  6,  9, 49, 47, 35, 19,  9,
        3, 22, 24, 45, 57, 40, 57, 36,
      -18, 28, 19, 47, 31, 34, 39, 23,
      -16,-27, 15,  6,  9, 17, 10,  5,
      -22,-23,-30,-16,-16,-23,-36,-32,
      -33,-28,-22,-43, -5,-32,-20,-41
    ],
    // King
    [
      -74,-35,-18,-18,-11, 15,  4,-17,
      -12, 17, 14, 17, 17, 38, 23, 11,
       10, 17, 23, 15, 20, 45, 44, 13,
       -8, 22, 24, 27, 26, 33, 26,  3,
      -18, -4, 21, 24, 27, 23,  9,-11,
      -19, -3, 11, 21, 23, 16,  7, -9,
      -27,-11,  4, 13, 14,  4, -5,-17,
      -53,-33,-21,-10,-14,-21,-32,-56
    ]
  ];

  const FEATURE_NAMES = [
    'Bishop Pair',
    'Rook Open File',
    'Rook Semi-Open',
    'Rook 7th Rank',
    'Knight Outpost',
    'Doubled Pawn',
    'Isolated Pawn',
    'Passed Pawn',
    'Center Control',
    'King Shield',
    'King Zone Attack',
    'Queen Early',
    'Space Advantage',
    'Development',
    'Tempo',
    'Endgame King Central'
  ];

  const BASE_FEATURE_WEIGHTS = [
    36,   // Bishop Pair
    22,   // Rook Open File
    12,   // Rook Semi-Open
    24,   // Rook 7th Rank
    18,   // Knight Outpost
    -16,  // Doubled Pawn
    -14,  // Isolated Pawn
    34,   // Passed Pawn
    14,   // Center Control
    18,   // King Shield
    14,   // King Zone Attack
    -12,  // Queen Early
    8,    // Space Advantage
    14,   // Development
    12,   // Tempo
    20    // Endgame King Central
  ];

  const MLP_IN = 32;
  const MLP_HIDDEN = 24;

  function seededRandom(seed) {
    let x = seed >>> 0 || 1337;
    return function () {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return ((x >>> 0) / 4294967296);
    };
  }

  class ChessBrain {
    constructor(saved) {
      this.reset(saved);
    }

    reset(saved) {
      const rng = seededRandom(20261217);
      this.version = 1;
      this.generation = 1;
      this.gamesTrained = 0;
      this.pliesLearned = 0;
      this.teacherDistillCount = 0;
      this.elo = 1280;
      this.lossEma = 0.25;
      this.eloHistory = [{ game: 0, elo: 1280, loss: 0.25 }];

      this.pieceValues = new Float32Array([100, 320, 330, 500, 900]);
      this.featureWeights = new Float32Array(BASE_FEATURE_WEIGHTS);
      this.pstDeltaMg = new Float32Array(6 * 64);
      this.pstDeltaEg = new Float32Array(6 * 64);

      // Compact MLP: 32 -> 24 -> 1
      this.w1 = new Float32Array(MLP_HIDDEN * MLP_IN);
      this.b1 = new Float32Array(MLP_HIDDEN);
      this.w2 = new Float32Array(MLP_HIDDEN);
      this.b2 = 0;

      const s1 = Math.sqrt(2 / (MLP_IN + MLP_HIDDEN));
      for (let i = 0; i < this.w1.length; i++) this.w1[i] = (rng() * 2 - 1) * s1;
      const s2 = Math.sqrt(2 / (MLP_HIDDEN + 1));
      for (let i = 0; i < this.w2.length; i++) this.w2[i] = (rng() * 2 - 1) * s2;

      // Learned opening book: fen4 -> { moves: { san: { n, w, d, l } }, total }
      this.openingBook = Object.create(null);
      this.botStats = Object.create(null);

      if (saved) this.loadJSON(saved);
    }

    loadJSON(data) {
      if (!data || typeof data !== 'object') return false;
      if (Number.isFinite(data.generation)) this.generation = data.generation;
      if (Number.isFinite(data.gamesTrained)) this.gamesTrained = data.gamesTrained;
      if (Number.isFinite(data.pliesLearned)) this.pliesLearned = data.pliesLearned;
      if (Number.isFinite(data.teacherDistillCount)) this.teacherDistillCount = data.teacherDistillCount;
      if (Number.isFinite(data.elo)) this.elo = data.elo;
      if (Number.isFinite(data.lossEma)) this.lossEma = data.lossEma;
      if (Array.isArray(data.eloHistory)) this.eloHistory = data.eloHistory.slice(-120);

      if (Array.isArray(data.pieceValues) && data.pieceValues.length === 5) {
        this.pieceValues.set(data.pieceValues);
      }
      if (Array.isArray(data.featureWeights) && data.featureWeights.length === 16) {
        this.featureWeights.set(data.featureWeights);
      }
      if (Array.isArray(data.pstDeltaMg) && data.pstDeltaMg.length === 384) {
        this.pstDeltaMg.set(data.pstDeltaMg);
      }
      if (Array.isArray(data.pstDeltaEg) && data.pstDeltaEg.length === 384) {
        this.pstDeltaEg.set(data.pstDeltaEg);
      }
      if (Array.isArray(data.w1) && data.w1.length === this.w1.length) this.w1.set(data.w1);
      if (Array.isArray(data.b1) && data.b1.length === this.b1.length) this.b1.set(data.b1);
      if (Array.isArray(data.w2) && data.w2.length === this.w2.length) this.w2.set(data.w2);
      if (Number.isFinite(data.b2)) this.b2 = data.b2;

      if (data.openingBook && typeof data.openingBook === 'object') {
        this.openingBook = Object.create(null);
        const entries = Object.entries(data.openingBook).slice(0, 3500);
        for (const [k, v] of entries) this.openingBook[k] = v;
      }
      if (data.botStats && typeof data.botStats === 'object') {
        this.botStats = Object.create(null);
        for (const [k, v] of Object.entries(data.botStats)) this.botStats[k] = v;
      }
      return true;
    }

    toJSON() {
      return {
        type: 'inkwork-chess-brain',
        version: this.version,
        exportedAt: new Date().toISOString(),
        generation: this.generation,
        gamesTrained: this.gamesTrained,
        pliesLearned: this.pliesLearned,
        teacherDistillCount: this.teacherDistillCount,
        elo: Math.round(this.elo),
        lossEma: Number(this.lossEma.toFixed(5)),
        eloHistory: this.eloHistory.slice(-120),
        pieceValues: Array.from(this.pieceValues, v => Number(v.toFixed(3))),
        featureWeights: Array.from(this.featureWeights, v => Number(v.toFixed(3))),
        pstDeltaMg: Array.from(this.pstDeltaMg, v => Number(v.toFixed(3))),
        pstDeltaEg: Array.from(this.pstDeltaEg, v => Number(v.toFixed(3))),
        w1: Array.from(this.w1, v => Number(v.toFixed(5))),
        b1: Array.from(this.b1, v => Number(v.toFixed(5))),
        w2: Array.from(this.w2, v => Number(v.toFixed(5))),
        b2: Number(this.b2.toFixed(5)),
        openingBook: this.openingBook,
        botStats: this.botStats
      };
    }

    // Fast feature extraction directly from chess._board (0x88 layout)
    extractFeatures(chess) {
      const board = chess._board;
      const turn = chess._turn || chess.turn();
      const feats = new Float32Array(MLP_IN);

      const wPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
      const bPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
      const wCounts = [0, 0, 0, 0, 0, 0];
      const bCounts = [0, 0, 0, 0, 0, 0];
      let wKingSq = -1;
      let bKingSq = -1;
      let phase = 0;
      let mgScore = 0;
      let egScore = 0;
      let wCenter = 0;
      let bCenter = 0;
      let wSpace = 0;
      let bSpace = 0;
      let wDev = 0;
      let bDev = 0;
      let wQueenMoved = 0;
      let bQueenMoved = 0;
      const wRooks = [];
      const bRooks = [];

      for (let sq0x88 = 0; sq0x88 < 128; sq0x88++) {
        if (sq0x88 & 136) { sq0x88 += 7; continue; }
        const p = board[sq0x88];
        if (!p) continue;
        const r = sq0x88 >> 4; // 0 = rank 8, 7 = rank 1
        const c = sq0x88 & 15; // 0 = a, 7 = h
        const idx64 = r * 8 + c;
        const pi = PIECE_INDEX[p.type];
        const isW = p.color === 'w';
        const pstIdx = isW ? idx64 : ((7 - r) * 8 + c);
        const sign = isW ? 1 : -1;

        if (isW) wCounts[pi]++; else bCounts[pi]++;
        phase += PHASE_WEIGHTS[pi];

        if (pi < 5) {
          const val = this.pieceValues[pi];
          mgScore += sign * val;
          egScore += sign * val;
        }
        const pstOff = pi * 64 + pstIdx;
        mgScore += sign * (BASE_MG_PST[pi][pstIdx] + this.pstDeltaMg[pstOff]);
        egScore += sign * (BASE_EG_PST[pi][pstIdx] + this.pstDeltaEg[pstOff]);

        if (pi === 0) {
          if (isW) {
            wPawnFiles[c]++;
            if (r <= 4) wSpace++;
          } else {
            bPawnFiles[c]++;
            if (r >= 3) bSpace++;
          }
        } else if (pi === 1 || pi === 2) {
          if (isW && r < 7) wDev++;
          if (!isW && r > 0) bDev++;
        } else if (pi === 3) {
          if (isW) wRooks.push([r, c]); else bRooks.push([r, c]);
        } else if (pi === 4) {
          if (isW && r < 7) wQueenMoved = 1;
          if (!isW && r > 0) bQueenMoved = 1;
        } else if (pi === 5) {
          if (isW) wKingSq = idx64; else bKingSq = idx64;
        }

        if (r >= 2 && r <= 5 && c >= 2 && c <= 5) {
          const weight = (r === 3 || r === 4) && (c === 3 || c === 4) ? 2 : 1;
          if (isW) wCenter += weight; else bCenter += weight;
        }
      }

      // Positional features
      const bishopPair = (wCounts[2] >= 2 ? 1 : 0) - (bCounts[2] >= 2 ? 1 : 0);
      let rookOpen = 0, rookSemi = 0, rook7th = 0;
      for (const [r, c] of wRooks) {
        if (wPawnFiles[c] === 0 && bPawnFiles[c] === 0) rookOpen++;
        else if (wPawnFiles[c] === 0) rookSemi++;
        if (r === 1) rook7th++;
      }
      for (const [r, c] of bRooks) {
        if (wPawnFiles[c] === 0 && bPawnFiles[c] === 0) rookOpen--;
        else if (bPawnFiles[c] === 0) rookSemi--;
        if (r === 6) rook7th--;
      }

      let doubled = 0, isolated = 0, passed = 0;
      for (let f = 0; f < 8; f++) {
        if (wPawnFiles[f] > 1) doubled += wPawnFiles[f] - 1;
        if (bPawnFiles[f] > 1) doubled -= bPawnFiles[f] - 1;
        const wLeft = f > 0 ? wPawnFiles[f - 1] : 0;
        const wRight = f < 7 ? wPawnFiles[f + 1] : 0;
        if (wPawnFiles[f] > 0 && wLeft === 0 && wRight === 0) isolated++;
        const bLeft = f > 0 ? bPawnFiles[f - 1] : 0;
        const bRight = f < 7 ? bPawnFiles[f + 1] : 0;
        if (bPawnFiles[f] > 0 && bLeft === 0 && bRight === 0) isolated--;

        if (wPawnFiles[f] > 0 && bPawnFiles[f] === 0 &&
            (f === 0 || bPawnFiles[f - 1] === 0) &&
            (f === 7 || bPawnFiles[f + 1] === 0)) passed++;
        if (bPawnFiles[f] > 0 && wPawnFiles[f] === 0 &&
            (f === 0 || wPawnFiles[f - 1] === 0) &&
            (f === 7 || wPawnFiles[f + 1] === 0)) passed--;
      }

      let kingShield = 0;
      if (wKingSq >= 0) {
        const wr = Math.floor(wKingSq / 8), wc = wKingSq % 8;
        if (wr >= 6) {
          for (let df = -1; df <= 1; df++) {
            const ff = wc + df;
            if (ff >= 0 && ff < 8 && wPawnFiles[ff] > 0) kingShield++;
          }
        }
      }
      if (bKingSq >= 0) {
        const br = Math.floor(bKingSq / 8), bc = bKingSq % 8;
        if (br <= 1) {
          for (let df = -1; df <= 1; df++) {
            const ff = bc + df;
            if (ff >= 0 && ff < 8 && bPawnFiles[ff] > 0) kingShield--;
          }
        }
      }

      // Endgame king centralization
      let egKingCenter = 0;
      if (wKingSq >= 0 && bKingSq >= 0) {
        const wDist = Math.abs(Math.floor(wKingSq / 8) - 3.5) + Math.abs((wKingSq % 8) - 3.5);
        const bDist = Math.abs(Math.floor(bKingSq / 8) - 3.5) + Math.abs((bKingSq % 8) - 3.5);
        egKingCenter = bDist - wDist;
      }

      const mgPhase = Math.min(24, phase) / 24;
      const egPhase = 1 - mgPhase;
      const tempo = turn === 'w' ? 1 : -1;
      const queenEarly = (phase >= 18) ? (wQueenMoved - bQueenMoved) : 0;

      // Feature vector (normalized around [-1, 1] for MLP, side-agnostic White-POV)
      feats[0] = (wCounts[0] - bCounts[0]) / 8;
      feats[1] = (wCounts[1] - bCounts[1]) / 2;
      feats[2] = (wCounts[2] - bCounts[2]) / 2;
      feats[3] = (wCounts[3] - bCounts[3]) / 2;
      feats[4] = (wCounts[4] - bCounts[4]);
      feats[5] = bishopPair;
      feats[6] = rookOpen / 2;
      feats[7] = rookSemi / 2;
      feats[8] = rook7th / 2;
      feats[9] = doubled / 3;
      feats[10] = isolated / 3;
      feats[11] = passed / 3;
      feats[12] = (wCenter - bCenter) / 8;
      feats[13] = kingShield / 3;
      feats[14] = (wSpace - bSpace) / 6;
      feats[15] = (wDev - bDev) / 4;
      feats[16] = queenEarly;
      feats[17] = egKingCenter / 6;
      feats[18] = mgPhase;
      feats[19] = egPhase;
      feats[20] = tempo;
      feats[21] = Math.tanh(mgScore / 600);
      feats[22] = Math.tanh(egScore / 600);
      feats[23] = (wCounts[1] + wCounts[2] - bCounts[1] - bCounts[2]) / 4;
      feats[24] = wCounts[4] ? 1 : 0;
      feats[25] = bCounts[4] ? 1 : 0;
      feats[26] = (wKingSq >= 0 ? (wKingSq % 8 - 3.5) / 3.5 : 0);
      feats[27] = (bKingSq >= 0 ? (bKingSq % 8 - 3.5) / 3.5 : 0);
      feats[28] = (wCounts[0] + bCounts[0]) / 16;
      feats[29] = ((chess._halfMoves || 0) / 50);
      feats[30] = Math.tanh((mgScore * mgPhase + egScore * egPhase) / 500);
      feats[31] = 1; // bias-like feature

      return {
        feats,
        mgScore,
        egScore,
        mgPhase,
        egPhase,
        wKingSq,
        bKingSq,
        posVec: [
          bishopPair, rookOpen, rookSemi, rook7th,
          0, doubled, isolated, passed,
          (wCenter - bCenter) * 0.5, kingShield, 0, queenEarly,
          wSpace - bSpace, wDev - bDev, tempo, egKingCenter * egPhase
        ]
      };
    }

    forwardMlp(feats) {
      const hidden = new Float32Array(MLP_HIDDEN);
      for (let h = 0; h < MLP_HIDDEN; h++) {
        let sum = this.b1[h];
        const off = h * MLP_IN;
        for (let i = 0; i < MLP_IN; i++) sum += this.w1[off + i] * feats[i];
        hidden[h] = Math.tanh(sum);
      }
      let out = this.b2;
      for (let h = 0; h < MLP_HIDDEN; h++) out += this.w2[h] * hidden[h];
      const pred = Math.tanh(out); // White-POV win-score in (-1, 1)
      return { hidden, pred };
    }

    // Fast static evaluation in centipawns from side-to-move's perspective
    evaluateFast(chess, useMlp = false) {
      const info = this.extractFeatures(chess);
      const fw = this.featureWeights;
      let pos = 0;
      for (let i = 0; i < 16; i++) pos += fw[i] * info.posVec[i];
      let whiteScore = info.mgScore * info.mgPhase + info.egScore * info.egPhase + pos;
      if (useMlp) {
        const { pred } = this.forwardMlp(info.feats);
        // Blend neural value head (up to ±180cp influence as brain matures)
        const mlpScale = Math.min(180, 35 + this.gamesTrained * 0.2);
        whiteScore += pred * mlpScale;
      }
      const turn = chess._turn || chess.turn();
      return turn === 'w' ? whiteScore : -whiteScore;
    }

    // Learn from a finished game trajectory: [{ fen, feats, posVec, moveSan, turn }]
    // resultWhite: +1 (White win), 0 (Draw), -1 (Black win)
    learnFromGame(trajectory, resultWhite, whiteBot, blackBot, teacherTargets) {
      if (!trajectory || !trajectory.length) return;
      this.gamesTrained++;
      this.pliesLearned += trajectory.length;

      // 1. Update opening book (first 16 plies)
      const bookLimit = Math.min(16, trajectory.length);
      for (let i = 0; i < bookLimit; i++) {
        const step = trajectory[i];
        if (!step.fen4 || !step.moveSan) continue;
        let entry = this.openingBook[step.fen4];
        if (!entry) {
          if (Object.keys(this.openingBook).length > 3400) continue;
          entry = { total: 0, moves: Object.create(null) };
          this.openingBook[step.fen4] = entry;
        }
        entry.total++;
        let m = entry.moves[step.moveSan];
        if (!m) {
          m = { n: 0, w: 0, d: 0, l: 0 };
          entry.moves[step.moveSan] = m;
        }
        m.n++;
        if (resultWhite > 0) m.w++;
        else if (resultWhite < 0) m.l++;
        else m.d++;
      }

      // 2. Update bot leaderboard stats & Brain dynamic Elo
      const updateBot = (bot, score) => {
        if (!bot) return;
        let s = this.botStats[bot.id];
        if (!s) s = this.botStats[bot.id] = { id: bot.id, name: bot.name, elo: bot.elo, g: 0, w: 0, d: 0, l: 0 };
        s.g++;
        if (score === 1) s.w++;
        else if (score === 0.5) s.d++;
        else s.l++;
      };
      const wScore = resultWhite > 0 ? 1 : resultWhite < 0 ? 0 : 0.5;
      updateBot(whiteBot, wScore);
      updateBot(blackBot, 1 - wScore);

      if (whiteBot?.id === 'brain' || blackBot?.id === 'brain') {
        const brainIsWhite = whiteBot?.id === 'brain';
        const opp = brainIsWhite ? blackBot : whiteBot;
        if (opp && opp.id !== 'brain') {
          const actual = brainIsWhite ? wScore : (1 - wScore);
          const expected = 1 / (1 + Math.pow(10, (opp.elo - this.elo) / 400));
          this.elo = Math.max(400, Math.min(3200, this.elo + 18 * (actual - expected)));
        }
      } else {
        // Passive distillation improves brain baseline estimate slowly toward master calibration
        this.elo = Math.min(2650, this.elo + 0.08);
      }

      // 3. TD(lambda) backpropagation on MLP & linear eval weights
      const lrMlp = 0.0045;
      const lrLinear = 0.025;
      const lambda = 0.72;
      let tdTarget = resultWhite; // terminal outcome in [-1, 1]
      let sqErrSum = 0;
      let count = 0;

      // Walk backwards from end of game
      for (let i = trajectory.length - 1; i >= 0; i--) {
        const step = trajectory[i];
        if (!step.feats) continue;
        const { hidden, pred } = this.forwardMlp(step.feats);

        // Optional Stockfish teacher target (centipawns -> tanh(cp/450))
        let target = tdTarget;
        if (teacherTargets && Number.isFinite(teacherTargets[i])) {
          const sfNorm = Math.tanh(teacherTargets[i] / 450);
          target = 0.55 * sfNorm + 0.45 * tdTarget;
          this.teacherDistillCount++;
        }

        const err = target - pred;
        sqErrSum += err * err;
        count++;

        // Backprop output tanh
        const dOut = Math.max(-1, Math.min(1, err)) * (1 - pred * pred);
        this.b2 += lrMlp * dOut;

        for (let h = 0; h < MLP_HIDDEN; h++) {
          const w2h = this.w2[h];
          const actH = hidden[h];
          this.w2[h] += lrMlp * dOut * actH;
          const dH = dOut * w2h * (1 - actH * actH);
          this.b1[h] += lrMlp * dH;
          const off = h * MLP_IN;
          for (let j = 0; j < MLP_IN; j++) {
            this.w1[off + j] += lrMlp * dH * step.feats[j];
          }
        }

        // Gentle update on positional feature weights (clamped so chess fundamentals stay sane)
        if (step.posVec) {
          for (let k = 0; k < 16; k++) {
            if (step.posVec[k] !== 0) {
              const delta = lrLinear * err * Math.sign(step.posVec[k]);
              this.featureWeights[k] = Math.max(-60, Math.min(80, this.featureWeights[k] + delta));
            }
          }
        }

        // Update TD(lambda) target for earlier ply
        tdTarget = (1 - lambda) * pred + lambda * tdTarget;
      }

      if (count > 0) {
        const mse = sqErrSum / count;
        this.lossEma = this.lossEma * 0.96 + mse * 0.04;
      }
      if (this.gamesTrained % 10 === 0) {
        this.generation++;
        this.eloHistory.push({
          game: this.gamesTrained,
          elo: Math.round(this.elo),
          loss: Number(this.lossEma.toFixed(4))
        });
        if (this.eloHistory.length > 120) this.eloHistory.shift();
      }
    }

    // Score move ordering for alpha-beta pruning (works on both raw _moves and pretty moves)
    scoreMoveOrder(m) {
      let s = 0;
      if (m.captured) s += 10 * BASE_PIECE_VALUES[PIECE_INDEX[m.captured]] - BASE_PIECE_VALUES[PIECE_INDEX[m.piece]];
      if (m.promotion) s += 800;
      if (typeof m.san === 'string' && m.san.includes('+')) s += 55;
      if (typeof m.flags === 'string' ? (m.flags.includes('k') || m.flags.includes('q')) : (m.flags & 96)) s += 45;
      return s;
    }

    quiescence(chess, alpha, beta, qDepth, useMlp) {
      const standPat = this.evaluateFast(chess, useMlp);
      if (standPat >= beta) return beta;
      if (alpha < standPat) alpha = standPat;
      if (qDepth <= 0) return alpha;

      const raw = typeof chess._moves === 'function';
      const captures = (raw ? chess._moves({ legal: true }) : chess.moves({ verbose: true }))
        .filter(m => m.captured || m.promotion);
      captures.sort((a, b) => this.scoreMoveOrder(b) - this.scoreMoveOrder(a));

      for (let i = 0; i < captures.length; i++) {
        if (raw) chess._makeMove(captures[i]); else chess.move(captures[i]);
        const score = -this.quiescence(chess, -beta, -alpha, qDepth - 1, useMlp);
        if (raw) chess._undoMove(); else chess.undo();
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      }
      return alpha;
    }

    alphabeta(chess, depth, alpha, beta, useMlp, deadline, qDepth = 2) {
      if (chess._halfMoves >= 100) return 0;
      if (depth <= 0 || (deadline && Date.now() > deadline)) {
        return this.quiescence(chess, alpha, beta, qDepth, useMlp);
      }

      const raw = typeof chess._moves === 'function';
      const moves = raw ? chess._moves({ legal: true }) : chess.moves({ verbose: true });
      if (!moves.length) {
        return chess.isCheck() ? -19000 - depth * 10 : 0;
      }
      moves.sort((a, b) => this.scoreMoveOrder(b) - this.scoreMoveOrder(a));

      let best = -99999;
      for (let i = 0; i < moves.length; i++) {
        if (raw) chess._makeMove(moves[i]); else chess.move(moves[i]);
        const score = -this.alphabeta(chess, depth - 1, -beta, -alpha, useMlp, deadline, qDepth);
        if (raw) chess._undoMove(); else chess.undo();
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
      return best;
    }

    // Stylistic bonus at root move so Magnus, Gotham, Nelson, Mittens, etc. play distinctly!
    styleMoveBonus(chess, move, bot, ply) {
      const st = bot.style;
      let bonus = 0;
      const isCheck = move.san.includes('+');
      const isMate = move.san.includes('#');
      if (isMate) return 25000;

      if (isCheck) bonus += st.aggression * 18 + st.tactics * 10;
      if (move.flags.includes('k') || move.flags.includes('q')) bonus += st.positional * 24;

      // Center pawn / minor piece development
      if (['e4', 'd4', 'e5', 'd5', 'c4', 'c5'].includes(move.to) && ply < 14) {
        bonus += st.positional * 12;
      }
      if ((move.piece === 'n' || move.piece === 'b') && ply < 16) {
        const fromRank = move.from[1];
        if (fromRank === '1' || fromRank === '8') bonus += st.positional * 14;
      }

      // Nelson signature: early Queen attacks!
      if (move.piece === 'q' && ply < 14) {
        bonus += st.queenEarly > 0 ? st.queenEarly * 48 : -16 * st.positional;
      }

      // Trade bias (Magnus avoids unnecessary queen trades when equal; beginners trade)
      if (move.captured) {
        const capVal = BASE_PIECE_VALUES[PIECE_INDEX[move.captured]];
        if (move.captured === 'q') bonus += st.tradeBias * 40;
        else if (capVal >= 300) bonus += st.tradeBias * 18;
        if (st.sacrifice > 0.6 && move.piece === 'r' && capVal < 500 && isCheck) {
          bonus += st.sacrifice * 35; // Gotham "THE ROOK!"
        }
      }

      // Magnus/Mittens endgame pawn push & king activity
      if (ply > 44) {
        if (move.piece === 'p') bonus += st.endgame * 16;
        if (move.piece === 'k') {
          const fileDist = Math.abs(move.to.charCodeAt(0) - 100.5);
          const rankDist = Math.abs(Number(move.to[1]) - 4.5);
          bonus += st.endgame * (7 - fileDist - rankDist) * 3;
        }
      }

      return bonus;
    }

    // Choose a move for a bot: strong, stylistic, and humanly imperfect!
    chooseBotMove(chess, bot, mode = 'play', deadlineMs = 260) {
      const legalMoves = chess.moves({ verbose: true });
      if (!legalMoves.length) return null;
      if (legalMoves.length === 1) return legalMoves[0];

      const historySan = chess.history();
      const ply = historySan.length;
      const turn = chess.turn();

      // 1. Check Learned Opening Book if bot is 'brain' (or 25% mix for others)
      const fen4 = chess.fen().split(' ').slice(0, 4).join(' ');
      if (ply < 16 && (bot.id === 'brain' || Math.random() < 0.2)) {
        const entry = this.openingBook[fen4];
        if (entry && entry.total >= 3) {
          let bestBookSan = null;
          let bestUcb = -1e9;
          for (const [san, st] of Object.entries(entry.moves)) {
            const wins = turn === 'w' ? st.w : st.l;
            const wr = (wins + 0.5 * st.d) / st.n;
            const ucb = wr + 0.45 * Math.sqrt(Math.log(entry.total + 1) / st.n);
            if (ucb > bestUcb) {
              bestUcb = ucb;
              bestBookSan = san;
            }
          }
          if (bestBookSan) {
            const match = legalMoves.find(m => m.san === bestBookSan);
            if (match) return match;
          }
        }
      }

      // 2. Check Bot's Signature Opening Repertoire (Magnus, Gotham, Nelson, etc.)
      if (global.ChessBots && ply < 10 && Math.random() < 0.82) {
        const bookSan = global.ChessBots.getOpeningBookLine(bot, turn, ply, historySan);
        if (bookSan) {
          const match = legalMoves.find(m => m.san === bookSan);
          if (match) return match;
        }
      }

      // 3. Tactical & Stylistic Search
      const depth = mode === 'arena' ? 1 : bot.style.playDepth;
      const qDepth = mode === 'arena' ? 1 : 2;
      const useMlp = bot.id === 'brain' || mode === 'play';
      const deadline = Date.now() + deadlineMs;

      // Sort moves at root for better pruning
      legalMoves.sort((a, b) => this.scoreMoveOrder(b) - this.scoreMoveOrder(a));

      const scored = [];
      let bestEval = -99999;

      for (let i = 0; i < legalMoves.length; i++) {
        const m = legalMoves[i];
        chess.move(m);
        let score;
        if (chess.isCheckmate()) {
          chess.undo();
          if (Math.random() > bot.style.blunderRate * 0.35) return m;
          score = 20000;
        } else if (chess._halfMoves >= 100 || chess.isStalemate() || chess.isInsufficientMaterial()) {
          // Magnus/Mittens hate early draws unless losing!
          score = bot.style.endgame > 1.3 ? -28 : 0;
          chess.undo();
        } else {
          score = -this.alphabeta(chess, depth - 1, -99999, 99999, useMlp, deadline, qDepth);
          chess.undo();
        }

        const styleBonus = this.styleMoveBonus(chess, m, bot, ply);
        const total = score + styleBonus;
        scored.push({ move: m, raw: score, total });
        if (total > bestEval) bestEval = total;
      }

      scored.sort((a, b) => b.total - a.total);

      // 4. Calibrated Human Imperfection ("good but not perfect always")
      const temp = Math.max(4, bot.style.temperature);
      const isBlunderTurn = Math.random() < bot.style.blunderRate;

      // Pick top-K candidates to sample from
      const maxGap = isBlunderTurn ? Math.max(240, temp * 3.5) : Math.max(45, temp * 2.2);
      const pool = scored.filter(s => bestEval - s.total <= maxGap).slice(0, isBlunderTurn ? 7 : 4);
      if (pool.length <= 1) return scored[0].move;

      const effectiveTemp = isBlunderTurn ? temp * 2.4 : temp;
      let sumW = 0;
      const weights = new Array(pool.length);
      for (let i = 0; i < pool.length; i++) {
        const w = Math.exp((pool[i].total - bestEval) / effectiveTemp);
        weights[i] = w;
        sumW += w;
      }
      let r = Math.random() * sumW;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i].move;
      }
      return pool[0].move;
    }

    // Exact tactical search for forced Mate in 1 or Mate in 2 (returns null if none)
    findForcedMate(chess, maxMateMoves = 2, deadlineMs = 70) {
      if (!chess || chess.isGameOver()) return null;
      const raw = typeof chess._moves === 'function' && typeof chess._makeMove === 'function';
      if (!raw) return null;

      const deadline = Date.now() + deadlineMs;
      const moves1 = chess._moves({ legal: true });
      if (!moves1.length) return null;

      // 1. Check immediate Mate in 1
      for (let i = 0; i < moves1.length; i++) {
        const m1 = moves1[i];
        chess._makeMove(m1);
        const isMate = chess.isCheck() && chess._moves({ legal: true }).length === 0;
        chess._undoMove();
        if (isMate) {
          const pretty1 = chess._makePretty(m1);
          return {
            mateIn: 1,
            bestMove: pretty1,
            line: [pretty1.san],
            arrows: [{ from: pretty1.from, to: pretty1.to, role: 'mate' }]
          };
        }
      }

      if (maxMateMoves < 2) return null;

      // Sort candidate first moves: checks & captures & promotions first
      const ordered1 = moves1.slice().sort((a, b) => this.scoreMoveOrder(b) - this.scoreMoveOrder(a));

      // 2. Check forced Mate in 2: 1. m1 -> ALL replies r1 -> 2. m2#
      for (let i = 0; i < ordered1.length; i++) {
        if (Date.now() > deadline) break;
        const m1 = ordered1[i];
        chess._makeMove(m1);

        if (chess._halfMoves >= 100) {
          chess._undoMove();
          continue;
        }
        const replies = chess._moves({ legal: true });
        if (!replies.length) {
          // Stalemate (mate-in-1 already checked)
          chess._undoMove();
          continue;
        }

        let allRepliesMated = true;
        let sampleReply = null;
        let sampleMate2 = null;

        for (let j = 0; j < replies.length; j++) {
          if (Date.now() > deadline) {
            allRepliesMated = false;
            break;
          }
          const r1 = replies[j];
          chess._makeMove(r1);
          const moves2 = chess._moves({ legal: true });
          let foundMate2 = null;

          for (let k = 0; k < moves2.length; k++) {
            const m2 = moves2[k];
            chess._makeMove(m2);
            const isMate2 = chess.isCheck() && chess._moves({ legal: true }).length === 0;
            chess._undoMove();
            if (isMate2) {
              foundMate2 = m2;
              break;
            }
          }

          if (!foundMate2) {
            chess._undoMove();
            allRepliesMated = false;
            break;
          }

          if (!sampleReply) {
            chess._undoMove();
            sampleReply = chess._makePretty(r1);
            chess._makeMove(r1);
            sampleMate2 = chess._makePretty(foundMate2);
          }
          chess._undoMove(); // undo r1
        }

        chess._undoMove(); // undo m1

        if (allRepliesMated && sampleReply && sampleMate2) {
          const pretty1 = chess._makePretty(m1);
          return {
            mateIn: 2,
            bestMove: pretty1,
            replyMove: sampleReply,
            mateMove: sampleMate2,
            line: [pretty1.san, sampleReply.san, sampleMate2.san],
            arrows: [
              { from: pretty1.from, to: pretty1.to, role: 'mate' },
              { from: sampleReply.from, to: sampleReply.to, role: 'reply' },
              { from: sampleMate2.from, to: sampleMate2.to, role: 'mate2' }
            ]
          };
        }
      }

      return null;
    }
  }

  global.ChessBrain = ChessBrain;
  global.CHESS_FEATURE_NAMES = FEATURE_NAMES;
})(typeof window !== 'undefined' ? window : self);
