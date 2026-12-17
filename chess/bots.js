(function (global) {
  'use strict';

  // Signature ECO / stylistic opening lines stored as SAN sequences from startpos.
  // Bots choose from their repertoire with slight randomness so games stay varied.
  const OPENINGS = {
    ruyLopez: [
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6']
    ],
    catalan: [
      ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O'],
      ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'g3', 'dxc4', 'Bg2']
    ],
    queensGambit: [
      ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'],
      ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4']
    ],
    italian: [
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'],
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O']
    ],
    viennaGambit: [
      ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Nf3'],
      ['e4', 'e5', 'Nc3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bb4', 'f4']
    ],
    london: [
      ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2'],
      ['d4', 'Nf6', 'Bf4', 'g6', 'e3', 'Bg7', 'Nf3', 'O-O', 'h3']
    ],
    caroKann: [
      ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
      ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6']
    ],
    sicilianSveshnikov: [
      ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'],
      ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']
    ],
    sicilianDragon: [
      ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
      ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7']
    ],
    kingsIndian: [
      ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
      ['Nf3', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7', 'O-O', 'O-O']
    ],
    french: [
      ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5'],
      ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7']
    ],
    scandinavian: [
      ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6']
    ],
    waywardQueen: [
      ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6'],
      ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qf3']
    ],
    nimzoLarsen: [
      ['b3', 'e5', 'Bb2', 'Nc6', 'e3', 'd5', 'Bb5']
    ],
    english: [
      ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5'],
      ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7']
    ],
    grunfeld: [
      ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3']
    ],
    dutch: [
      ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'Be7']
    ],
    gambitChaos: [
      ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4'],
      ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4']
    ]
  };

  // Style vector guide:
  // aggression: bonus for checks, king-zone attacks, forward piece activity (-0.5..1.5)
  // positional: bonus for center control, bishop pair, outposts, pawn structure (0..1.5)
  // endgame: endgame king centralization & pawn pushing precision (0..1.6)
  // tactics: bonus for forks/pins/captures/active threats (0..1.5)
  // sacrifice: willingness to sac exchanges/pawns for initiative (0..1.4)
  // queenEarly: preference for early Queen sorties (Nelson signature!) (0..1.5)
  // tradeBias: negative avoids trades (grinds like Magnus), positive seeks trades
  // searchDepth: fast arena depth (1..3) and interactive play depth (1..4)
  // temperature: softmax noise in centipawns (higher = more human variance/imperfection)
  // blunderRate: probability of an unforced human-like slip on non-obvious turns (0..0.42)
  const BOTS = [
    {
      id: 'brain',
      name: 'Inkwork Brain',
      title: 'LIVE NEURAL ENGINE',
      category: 'brain',
      elo: 1450, // dynamically tracks trained Elo in UI
      color: '#4a50cb',
      initials: 'IB',
      tagline: 'Continuously trains from every game in the arena and your matches.',
      quotes: [
        'Updating policy & value weights from this position.',
        'Applying learned endgame king-activity priors.',
        'Distilling master patterns into the neural evaluation head.'
      ],
      whiteOpenings: ['ruyLopez', 'catalan', 'viennaGambit', 'queensGambit', 'italian'],
      blackOpenings: ['sicilianSveshnikov', 'caroKann', 'kingsIndian', 'french'],
      style: {
        aggression: 0.75,
        positional: 1.0,
        endgame: 1.1,
        tactics: 1.0,
        sacrifice: 0.45,
        queenEarly: 0.0,
        tradeBias: -0.05,
        arenaDepth: 2,
        playDepth: 3,
        temperature: 14,
        blunderRate: 0.03
      }
    },
    {
      id: 'magnus',
      name: 'Magnus Carlsen',
      title: 'WORLD CHAMP STYLE',
      category: 'icons',
      elo: 2850,
      color: '#1e3a8a',
      initials: 'MC',
      tagline: 'Relentless universalist. Squeezes micro-edges and grinds equal endgames forever.',
      quotes: [
        'A tiny structural edge is all we need in the endgame.',
        'Keep the tension. No need to rush a draw.',
        'Improving the worst-placed piece first.'
      ],
      whiteOpenings: ['ruyLopez', 'catalan', 'queensGambit', 'english', 'italian'],
      blackOpenings: ['sicilianSveshnikov', 'queensGambit', 'kingsIndian', 'nimzoLarsen'],
      style: {
        aggression: 0.55,
        positional: 1.45,
        endgame: 1.55,
        tactics: 1.2,
        sacrifice: 0.35,
        queenEarly: 0.0,
        tradeBias: -0.18,
        arenaDepth: 2,
        playDepth: 3,
        temperature: 12, // good but humanly imperfect under sharp chaos
        blunderRate: 0.018
      }
    },
    {
      id: 'gotham',
      name: 'GothamChess',
      title: 'IM LEVY ROZMAN',
      category: 'icons',
      elo: 2350,
      color: '#dc2626',
      initials: 'GC',
      tagline: 'Vienna Gambit, Caro-Kann, London System, and fearless ROOK sacrifices.',
      quotes: [
        'And he sacrifices... THE ROOOOOOK!',
        'Vienna Gambit accepted? Enjoy the open f-file.',
        'Caro-Kann solidity into a counter-attacking endgame.'
      ],
      whiteOpenings: ['viennaGambit', 'london', 'italian'],
      blackOpenings: ['caroKann', 'kingsIndian', 'french'],
      style: {
        aggression: 1.15,
        positional: 0.85,
        endgame: 0.9,
        tactics: 1.25,
        sacrifice: 1.1,
        queenEarly: 0.1,
        tradeBias: -0.1,
        arenaDepth: 2,
        playDepth: 3,
        temperature: 26,
        blunderRate: 0.045
      }
    },
    {
      id: 'hikaru',
      name: 'Hikaru Nakamura',
      title: 'GM BLITZ WIZARD',
      category: 'icons',
      elo: 2800,
      color: '#7c3aed',
      initials: 'HN',
      tagline: 'Hypermodern setups, slippery defense, and lethal tactical counter-punches.',
      quotes: [
        'Takes, takes, takes, and suddenly the knight jumps in.',
        'Play fast, keep pieces on the board, create chaos.',
        'That is completely fine — totally playable position.'
      ],
      whiteOpenings: ['nimzoLarsen', 'english', 'italian', 'catalan'],
      blackOpenings: ['kingsIndian', 'sicilianDragon', 'grunfeld'],
      style: {
        aggression: 0.95,
        positional: 1.1,
        endgame: 1.25,
        tactics: 1.4,
        sacrifice: 0.65,
        queenEarly: 0.05,
        tradeBias: -0.15,
        arenaDepth: 2,
        playDepth: 3,
        temperature: 16,
        blunderRate: 0.024
      }
    },

    // --- CHESS.COM BOTS: BEGINNER ---
    {
      id: 'martin',
      name: 'Martin',
      title: 'CHESS.COM · 250',
      category: 'beginner',
      elo: 250,
      color: '#2563eb',
      initials: 'MA',
      tagline: 'Friendly beginner bot who plays random pawn pushes and hangs pieces.',
      quotes: ['I just like moving my pawns forward!', 'Oops, did I leave my knight there?'],
      whiteOpenings: ['italian'],
      blackOpenings: ['scandinavian'],
      style: {
        aggression: 0.3, positional: 0.15, endgame: 0.15, tactics: 0.2,
        sacrifice: 0.0, queenEarly: 0.15, tradeBias: 0.1,
        arenaDepth: 1, playDepth: 1, temperature: 190, blunderRate: 0.36
      }
    },
    {
      id: 'wayne',
      name: 'Wayne',
      title: 'CHESS.COM · 400',
      category: 'beginner',
      elo: 400,
      color: '#0d9488',
      initials: 'WA',
      tagline: 'Casual club novice learning basic development and captures.',
      quotes: ['Wait, pawns can promote?', 'Let me try developing this bishop.'],
      whiteOpenings: ['italian'],
      blackOpenings: ['french'],
      style: {
        aggression: 0.4, positional: 0.25, endgame: 0.25, tactics: 0.3,
        sacrifice: 0.05, queenEarly: 0.1, tradeBias: 0.1,
        arenaDepth: 1, playDepth: 1, temperature: 145, blunderRate: 0.28
      }
    },
    {
      id: 'fabian',
      name: 'Fabian',
      title: 'CHESS.COM · 550',
      category: 'beginner',
      elo: 550,
      color: '#ca8a04',
      initials: 'FA',
      tagline: 'Aggressive beginner who loves pushing flank pawns and trading queens.',
      quotes: ['Attack first, calculate later!', 'Let us trade everything off.'],
      whiteOpenings: ['gambitChaos'],
      blackOpenings: ['scandinavian'],
      style: {
        aggression: 0.7, positional: 0.3, endgame: 0.3, tactics: 0.4,
        sacrifice: 0.2, queenEarly: 0.2, tradeBias: 0.25,
        arenaDepth: 1, playDepth: 1, temperature: 120, blunderRate: 0.24
      }
    },
    {
      id: 'juan',
      name: 'Juan',
      title: 'CHESS.COM · 600',
      category: 'beginner',
      elo: 600,
      color: '#ea580c',
      initials: 'JU',
      tagline: 'Plays open games and spots simple 1-move captures.',
      quotes: ['A free pawn? Thank you!', 'Watch out for my bishop diagonal.'],
      whiteOpenings: ['italian'],
      blackOpenings: ['caroKann'],
      style: {
        aggression: 0.5, positional: 0.4, endgame: 0.35, tactics: 0.45,
        sacrifice: 0.1, queenEarly: 0.05, tradeBias: 0.15,
        arenaDepth: 1, playDepth: 2, temperature: 105, blunderRate: 0.20
      }
    },
    {
      id: 'filip',
      name: 'Filip',
      title: 'CHESS.COM · 700',
      category: 'beginner',
      elo: 700,
      color: '#16a34a',
      initials: 'FI',
      tagline: 'Likes knights and solid symmetrical structures, misses deeper forks.',
      quotes: ['Knights on the rim are dim... usually.', 'Solid center control!'],
      whiteOpenings: ['london'],
      blackOpenings: ['french'],
      style: {
        aggression: 0.45, positional: 0.5, endgame: 0.4, tactics: 0.5,
        sacrifice: 0.05, queenEarly: 0.0, tradeBias: 0.1,
        arenaDepth: 1, playDepth: 2, temperature: 92, blunderRate: 0.17
      }
    },

    // --- CHESS.COM BOTS: INTERMEDIATE ---
    {
      id: 'emir',
      name: 'Emir',
      title: 'CHESS.COM · 1000',
      category: 'intermediate',
      elo: 1000,
      color: '#0284c7',
      initials: 'EM',
      tagline: 'Disciplined 1000-rated player; castles early and punishes outright blunders.',
      quotes: ['Always castle your king early.', 'Developing pieces toward the center.'],
      whiteOpenings: ['italian', 'queensGambit'],
      blackOpenings: ['caroKann', 'french'],
      style: {
        aggression: 0.55, positional: 0.65, endgame: 0.55, tactics: 0.65,
        sacrifice: 0.1, queenEarly: 0.0, tradeBias: 0.05,
        arenaDepth: 2, playDepth: 2, temperature: 72, blunderRate: 0.13
      }
    },
    {
      id: 'sven',
      name: 'Sven',
      title: 'CHESS.COM · 1100',
      category: 'intermediate',
      elo: 1100,
      color: '#0891b2',
      initials: 'SV',
      tagline: 'Nordic grinder who loves closed positions and rook lifts.',
      quotes: ['Patient maneuvering wins the day.', 'Let us lock up the center.'],
      whiteOpenings: ['london', 'queensGambit'],
      blackOpenings: ['french', 'dutch'],
      style: {
        aggression: 0.45, positional: 0.75, endgame: 0.7, tactics: 0.65,
        sacrifice: 0.1, queenEarly: 0.0, tradeBias: 0.0,
        arenaDepth: 2, playDepth: 2, temperature: 64, blunderRate: 0.11
      }
    },
    {
      id: 'nelson',
      name: 'Nelson',
      title: 'CHESS.COM · 1300',
      category: 'intermediate',
      elo: 1300,
      color: '#e11d48',
      initials: 'NE',
      tagline: 'Infamous early Queen attacker! Hunts Scholar’s Mate and f7 weaknesses.',
      quotes: ['Here comes the Queen on move two!', 'You left f7 undefended!'],
      whiteOpenings: ['waywardQueen', 'gambitChaos'],
      blackOpenings: ['scandinavian', 'sicilianDragon'],
      style: {
        aggression: 1.35, positional: 0.45, endgame: 0.6, tactics: 0.9,
        sacrifice: 0.55, queenEarly: 1.4, tradeBias: -0.25,
        arenaDepth: 2, playDepth: 2, temperature: 56, blunderRate: 0.10
      }
    },
    {
      id: 'antonio',
      name: 'Antonio',
      title: 'CHESS.COM · 1500',
      category: 'intermediate',
      elo: 1500,
      color: '#4f46e5',
      initials: 'AN',
      tagline: 'Well-rounded club tactician with strong open-file play and sharp attacks.',
      quotes: ['Time to double rooks on the open file.', 'Tactics flow from a superior position.'],
      whiteOpenings: ['ruyLopez', 'italian', 'queensGambit'],
      blackOpenings: ['sicilianDragon', 'caroKann'],
      style: {
        aggression: 0.85, positional: 0.85, endgame: 0.8, tactics: 0.9,
        sacrifice: 0.35, queenEarly: 0.0, tradeBias: -0.05,
        arenaDepth: 2, playDepth: 3, temperature: 45, blunderRate: 0.08
      }
    },
    {
      id: 'isabel',
      name: 'Isabel',
      title: 'CHESS.COM · 1600',
      category: 'intermediate',
      elo: 1600,
      color: '#9333ea',
      initials: 'IS',
      tagline: 'Positional technician who excels with bishop pairs and pawn breaks.',
      quotes: ['Two bishops in an open board are lethal.', 'Let us undermine that pawn chain.'],
      whiteOpenings: ['catalan', 'english', 'queensGambit'],
      blackOpenings: ['french', 'queensGambit'],
      style: {
        aggression: 0.65, positional: 1.05, endgame: 0.9, tactics: 0.9,
        sacrifice: 0.2, queenEarly: 0.0, tradeBias: 0.0,
        arenaDepth: 2, playDepth: 3, temperature: 40, blunderRate: 0.07
      }
    },

    // --- CHESS.COM BOTS: ADVANCED ---
    {
      id: 'wally',
      name: 'Wally',
      title: 'CHESS.COM · 1800',
      category: 'advanced',
      elo: 1800,
      color: '#b45309',
      initials: 'WL',
      tagline: 'Tough tournament player; punishes loose pawns and knows endgame opposition.',
      quotes: ['Every loose pawn matters in the endgame.', 'Calculation before intuition.'],
      whiteOpenings: ['ruyLopez', 'queensGambit', 'english'],
      blackOpenings: ['sicilianSveshnikov', 'kingsIndian'],
      style: {
        aggression: 0.75, positional: 1.0, endgame: 1.05, tactics: 1.0,
        sacrifice: 0.3, queenEarly: 0.0, tradeBias: 0.0,
        arenaDepth: 2, playDepth: 3, temperature: 34, blunderRate: 0.055
      }
    },
    {
      id: 'li',
      name: 'Li',
      title: 'CHESS.COM · 2000',
      category: 'advanced',
      elo: 2000,
      color: '#be123c',
      initials: 'LI',
      tagline: 'Candidate-Master strength; sharp tactical combinations and clean conversion.',
      quotes: ['I see a forcing sequence here.', 'Precision converts advantages.'],
      whiteOpenings: ['ruyLopez', 'catalan', 'viennaGambit'],
      blackOpenings: ['sicilianSveshnikov', 'grunfeld', 'caroKann'],
      style: {
        aggression: 0.9, positional: 1.1, endgame: 1.1, tactics: 1.15,
        sacrifice: 0.45, queenEarly: 0.0, tradeBias: -0.05,
        arenaDepth: 2, playDepth: 3, temperature: 28, blunderRate: 0.045
      }
    },
    {
      id: 'charles',
      name: 'Charles',
      title: 'CHESS.COM · 2100',
      category: 'advanced',
      elo: 2100,
      color: '#374151',
      initials: 'CH',
      tagline: 'Classical positional master. Loves minority attacks and quiet prophylactic moves.',
      quotes: ['Prophylaxis first: stop the opponent’s plan.', 'Classical harmony over cheap tricks.'],
      whiteOpenings: ['queensGambit', 'catalan', 'english'],
      blackOpenings: ['queensGambit', 'french', 'caroKann'],
      style: {
        aggression: 0.55, positional: 1.25, endgame: 1.2, tactics: 1.05,
        sacrifice: 0.2, queenEarly: 0.0, tradeBias: 0.05,
        arenaDepth: 2, playDepth: 3, temperature: 25, blunderRate: 0.04
      }
    },
    {
      id: 'miguel',
      name: 'Miguel',
      title: 'CHESS.COM · 2200',
      category: 'advanced',
      elo: 2200,
      color: '#047857',
      initials: 'MG',
      tagline: 'Aggressive National Master who hunts king-side storms and opposite-side castling.',
      quotes: ['Opposite-side castling means a pawn storm!', 'Your king looks drafty.'],
      whiteOpenings: ['italian', 'viennaGambit', 'ruyLopez'],
      blackOpenings: ['sicilianDragon', 'kingsIndian'],
      style: {
        aggression: 1.25, positional: 0.95, endgame: 1.0, tactics: 1.2,
        sacrifice: 0.75, queenEarly: 0.0, tradeBias: -0.15,
        arenaDepth: 2, playDepth: 3, temperature: 24, blunderRate: 0.038
      }
    },
    {
      id: 'nadia',
      name: 'Nadia',
      title: 'CHESS.COM · 2300',
      category: 'advanced',
      elo: 2300,
      color: '#db2777',
      initials: 'NA',
      tagline: 'FM-level dynamic specialist; balances initiative with solid pawn structure.',
      quotes: ['Dynamic compensation is worth more than a passive pawn.', 'Keep the initiative alive.'],
      whiteOpenings: ['catalan', 'ruyLopez', 'english'],
      blackOpenings: ['grunfeld', 'sicilianSveshnikov'],
      style: {
        aggression: 0.95, positional: 1.15, endgame: 1.15, tactics: 1.2,
        sacrifice: 0.55, queenEarly: 0.0, tradeBias: -0.08,
        arenaDepth: 2, playDepth: 3, temperature: 22, blunderRate: 0.032
      }
    },

    // --- CHESS.COM BOTS: MASTER ---
    {
      id: 'noam',
      name: 'Noam',
      title: 'CHESS.COM · 2400',
      category: 'master',
      elo: 2400,
      color: '#1d4ed8',
      initials: 'NO',
      tagline: 'International Master with razor-sharp opening prep and deep tactical vision.',
      quotes: ['Walking right into my opening preparation.', 'Calculate every intermediate check.'],
      whiteOpenings: ['ruyLopez', 'queensGambit', 'catalan'],
      blackOpenings: ['sicilianSveshnikov', 'grunfeld'],
      style: {
        aggression: 0.9, positional: 1.2, endgame: 1.2, tactics: 1.25,
        sacrifice: 0.5, queenEarly: 0.0, tradeBias: -0.05,
        arenaDepth: 2, playDepth: 3, temperature: 19, blunderRate: 0.028
      }
    },
    {
      id: 'danya',
      name: 'Danya',
      title: 'CHESS.COM · 2500',
      category: 'master',
      elo: 2500,
      color: '#4338ca',
      initials: 'DA',
      tagline: 'Grandmaster fluidity: fast knight maneuvers, clean calculation, lethal endgames.',
      quotes: ['Every move has a clear tactical and positional purpose.', 'Activate the rook to the seventh rank.'],
      whiteOpenings: ['ruyLopez', 'italian', 'english'],
      blackOpenings: ['kingsIndian', 'sicilianDragon', 'caroKann'],
      style: {
        aggression: 0.95, positional: 1.3, endgame: 1.3, tactics: 1.3,
        sacrifice: 0.5, queenEarly: 0.0, tradeBias: -0.1,
        arenaDepth: 2, playDepth: 3, temperature: 17, blunderRate: 0.024
      }
    },
    {
      id: 'francis',
      name: 'Francis',
      title: 'CHESS.COM · 2600',
      category: 'master',
      elo: 2600,
      color: '#0f766e',
      initials: 'FR',
      tagline: 'Elite GM solidity. Rarely gives counterplay and punishes overextension.',
      quotes: ['Overextension is fatal at this level.', 'Slowly tightening the positional grip.'],
      whiteOpenings: ['catalan', 'queensGambit', 'english'],
      blackOpenings: ['queensGambit', 'caroKann', 'sicilianSveshnikov'],
      style: {
        aggression: 0.7, positional: 1.38, endgame: 1.35, tactics: 1.25,
        sacrifice: 0.3, queenEarly: 0.0, tradeBias: 0.0,
        arenaDepth: 2, playDepth: 3, temperature: 15, blunderRate: 0.02
      }
    },
    {
      id: 'aron',
      name: 'Aron',
      title: 'CHESS.COM · 2700',
      category: 'master',
      elo: 2700,
      color: '#312e81',
      initials: 'AR',
      tagline: 'Super-GM powerhouse. Creative dynamic imbalances and deep endgame technique.',
      quotes: ['Creating an asymmetrical fight on both wings.', 'No shortcuts in calculation.'],
      whiteOpenings: ['ruyLopez', 'catalan', 'queensGambit'],
      blackOpenings: ['grunfeld', 'sicilianSveshnikov', 'kingsIndian'],
      style: {
        aggression: 0.9, positional: 1.35, endgame: 1.4, tactics: 1.35,
        sacrifice: 0.55, queenEarly: 0.0, tradeBias: -0.12,
        arenaDepth: 2, playDepth: 3, temperature: 14, blunderRate: 0.018
      }
    },

    // --- CHESS.COM BOTS: SPECIAL / BOSS ---
    {
      id: 'beth',
      name: 'Beth Harmon',
      title: 'PRODIGY · 2450',
      category: 'special',
      elo: 2450,
      color: '#b91c1c',
      initials: 'BH',
      tagline: 'Fearless tactical prodigy. Queen’s Gambit, Sicilian attacks, and relentless aggression.',
      quotes: ['I see the whole board on the ceiling.', 'Play aggressively or lose slowly.'],
      whiteOpenings: ['queensGambit', 'ruyLopez', 'gambitChaos'],
      blackOpenings: ['sicilianDragon', 'sicilianSveshnikov'],
      style: {
        aggression: 1.3, positional: 1.15, endgame: 1.15, tactics: 1.35,
        sacrifice: 0.85, queenEarly: 0.05, tradeBias: -0.2,
        arenaDepth: 2, playDepth: 3, temperature: 18, blunderRate: 0.025
      }
    },
    {
      id: 'mittens',
      name: 'Mittens',
      title: 'BOSS CAT · 3400',
      category: 'special',
      elo: 3400,
      color: '#111827',
      initials: '🐱',
      tagline: 'Meow. Plays subtle creeping moves and refuses to lose any endgame. Occasionally toys with you.',
      quotes: ['Meow. You think you have an advantage?', 'Purr... trading down into a won pawn ending.', 'Meow.'],
      whiteOpenings: ['catalan', 'english', 'queensGambit'],
      blackOpenings: ['caroKann', 'sicilianSveshnikov', 'dutch'],
      style: {
        aggression: 0.85, positional: 1.5, endgame: 1.6, tactics: 1.45,
        sacrifice: 0.4, queenEarly: 0.0, tradeBias: -0.15,
        arenaDepth: 2, playDepth: 3, temperature: 10, blunderRate: 0.012
      }
    },
    {
      id: 'stockfish',
      name: 'Stockfish Coach',
      title: 'UCI TEACHER · 2900',
      category: 'special',
      elo: 2900,
      color: '#065f46',
      initials: 'SF',
      tagline: 'Uses Stockfish WASM/JS (over HTTPS) with calibrated human-fair skill.',
      quotes: ['Analyzing multi-PV variations to teach the Brain.', 'Clean tactical refutation found.'],
      whiteOpenings: ['ruyLopez', 'catalan', 'queensGambit'],
      blackOpenings: ['sicilianSveshnikov', 'grunfeld', 'caroKann'],
      style: {
        aggression: 0.8, positional: 1.35, endgame: 1.45, tactics: 1.45,
        sacrifice: 0.4, queenEarly: 0.0, tradeBias: 0.0,
        arenaDepth: 2, playDepth: 3, temperature: 12, blunderRate: 0.015,
        useStockfish: true
      }
    }
  ];

  const BOT_MAP = Object.fromEntries(BOTS.map(b => [b.id, b]));

  function getOpeningBookLine(bot, color, moveIndex, historySan, rng) {
    const keys = color === 'w' ? bot.whiteOpenings : bot.blackOpenings;
    if (!keys || !keys.length || moveIndex >= 10) return null;
    const candidates = [];
    for (const key of keys) {
      const lines = OPENINGS[key] || [];
      for (const line of lines) {
        if (moveIndex >= line.length) continue;
        let matches = true;
        for (let i = 0; i < moveIndex; i++) {
          if (line[i] !== historySan[i]) {
            matches = false;
            break;
          }
        }
        if (matches) candidates.push(line[moveIndex]);
      }
    }
    if (!candidates.length) return null;
    return candidates[Math.floor((rng ? rng() : Math.random()) * candidates.length)];
  }

  global.ChessBots = {
    BOTS,
    BOT_MAP,
    OPENINGS,
    getOpeningBookLine
  };
})(typeof window !== 'undefined' ? window : self);
