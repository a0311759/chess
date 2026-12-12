

(function (global) {
  "use strict";

  const FILES = "abcdefgh";
  const GLYPHS = ["", "♟", "♞", "♝", "♜", "♛", "♚"];
  const PIECE_LETTERS = ["", "", "N", "B", "R", "Q", "K"];
  const PIECE_VALUES = [0, 100, 320, 330, 500, 900, 20000];
  const SCORE_POINTS = [0, 1, 3, 3, 5, 9, 0];
  const INF = 1000000;
  const MATE_SCORE = 100000;

  const PST = [
    null,
    new Int16Array([
       0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
       5,  5, 10, 25, 25, 10,  5,  5,
       0,  0,  0, 20, 20,  0,  0,  0,
       5, -5,-10,  0,  0,-10, -5,  5,
       5, 10, 10,-20,-20, 10, 10,  5,
       0,  0,  0,  0,  0,  0,  0,  0
    ]),
    new Int16Array([
      -50,-40,-30,-30,-30,-30,-40,-50,
      -40,-20,  0,  0,  0,  0,-20,-40,
      -30,  0, 10, 15, 15, 10,  0,-30,
      -30,  5, 15, 20, 20, 15,  5,-30,
      -30,  0, 15, 20, 20, 15,  0,-30,
      -30,  5, 10, 15, 15, 10,  5,-30,
      -40,-20,  0,  5,  5,  0,-20,-40,
      -50,-40,-30,-30,-30,-30,-40,-50
    ]),
    new Int16Array([
      -20,-10,-10,-10,-10,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5, 10, 10,  5,  0,-10,
      -10,  5,  5, 10, 10,  5,  5,-10,
      -10,  0, 10, 10, 10, 10,  0,-10,
      -10, 10, 10, 10, 10, 10, 10,-10,
      -10,  5,  0,  0,  0,  0,  5,-10,
      -20,-10,-10,-10,-10,-10,-10,-20
    ]),
    new Int16Array([
        0,  0,  0,  0,  0,  0,  0,  0,
        5, 10, 10, 10, 10, 10, 10,  5,
       -5,  0,  0,  0,  0,  0,  0, -5,
       -5,  0,  0,  0,  0,  0,  0, -5,
       -5,  0,  0,  0,  0,  0,  0, -5,
       -5,  0,  0,  0,  0,  0,  0, -5,
       -5,  0,  0,  0,  0,  0,  0, -5,
        0,  0,  0,  5,  5,  0,  0,  0
    ]),
    new Int16Array([
      -20,-10,-10, -5, -5,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5,  5,  5,  5,  0,-10,
       -5,  0,  5,  5,  5,  5,  0, -5,
        0,  0,  5,  5,  5,  5,  0, -5,
      -10,  5,  5,  5,  5,  5,  0,-10,
      -10,  0,  5,  0,  0,  0,  0,-10,
      -20,-10,-10, -5, -5,-10,-10,-20
    ]),
    new Int16Array([
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -20,-30,-30,-40,-40,-30,-30,-20,
      -10,-20,-20,-20,-20,-20,-20,-10,
       20, 20,  0,  0,  0,  0, 20, 20,
       20, 30, 10,  0,  0, 10, 30, 20
    ])
  ];

  const CASTLE_MASK = new Uint8Array(64).fill(15);
  CASTLE_MASK[0]  &= ~8;
  CASTLE_MASK[4]  &= ~12;
  CASTLE_MASK[7]  &= ~4;
  CASTLE_MASK[56] &= ~2;
  CASTLE_MASK[60] &= ~3;
  CASTLE_MASK[63] &= ~1;

  const KNIGHT_ATTACKS = new Array(64);
  const KING_ATTACKS = new Array(64);

  (function buildLookupTables() {
    const kDirs = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    const gDirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];

    for (let sq = 0; sq < 64; sq++) {
      const r = sq >> 3;
      const c = sq & 7;
      const km = [];
      const gm = [];

      for (let i = 0; i < kDirs.length; i++) {
        const nr = r + kDirs[i][0];
        const nc = c + kDirs[i][1];
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) km.push((nr << 3) | nc);
      }
      for (let i = 0; i < gDirs.length; i++) {
        const nr = r + gDirs[i][0];
        const nc = c + gDirs[i][1];
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) gm.push((nr << 3) | nc);
      }
      KNIGHT_ATTACKS[sq] = new Uint8Array(km);
      KING_ATTACKS[sq] = new Uint8Array(gm);
    }
  })();

  const DIAG_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const ORTHO_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];

  const UNDO_CAP = new Int8Array(24);
  const UNDO_CASTLE = new Uint8Array(24);
  const UNDO_EP = new Int8Array(24);
  const UNDO_HALF = new Uint16Array(24);
  const UNDO_FULL = new Uint16Array(24);
  const UNDO_WK = new Uint8Array(24);
  const UNDO_BK = new Uint8Array(24);
  const KILLER_MOVES = new Int32Array(24);

  let nodesSearched = 0;
  let searchAborted = false;
  let searchTimer = null;
  let searchToken = 0;
  let analysisTimer = null;
  let analysisToken = 0;
  let activeOpeningStrategy = null;

  // World-class opening repertoire (5 strategies for White, 5 for Black)
  const OPENING_LINES = [
    // --- WHITE STRATEGIES ---
    // 1. Ruy Lopez (Spanish Game)
    { side: 1, name: "Ruy Lopez", moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7"] },
    { side: 1, name: "Ruy Lopez", moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "g8f6", "e1g1", "f6e4", "d2d4"] },
    { side: 1, name: "Ruy Lopez", moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3"] },
    { side: 1, name: "Ruy Lopez", moves: ["e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "g8f6", "e4e5", "f6d7", "f2f4"] },
    { side: 1, name: "Ruy Lopez", moves: ["e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "c8f5", "e4g3"] },

    // 2. Italian Game (Giuoco Piano)
    { side: 1, name: "Italian Game", moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3", "g8f6", "d2d3", "e8g8"] },
    { side: 1, name: "Italian Game", moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5", "c2c3"] },
    { side: 1, name: "Italian Game", moves: ["e2e4", "c7c5", "g1f3", "b8c6", "f1b5", "g7g6", "e1g1", "f8g7"] },
    { side: 1, name: "Italian Game", moves: ["e2e4", "e7e6", "d2d4", "d7d5", "b1d2", "g8f6", "e4e5", "f6d7", "f1d3"] },
    { side: 1, name: "Italian Game", moves: ["e2e4", "c7c6", "d2d4", "d7d5", "e4e5", "c8f5", "g1f3", "e7e6", "f1e2"] },

    // 3. Queen's Gambit
    { side: 1, name: "Queen's Gambit", moves: ["d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "c1g5", "f8e7", "e2e3"] },
    { side: 1, name: "Queen's Gambit", moves: ["d2d4", "d7d5", "c2c4", "c7c6", "g1f3", "g8f6", "b1c3", "d5c4", "a2a4"] },
    { side: 1, name: "Queen's Gambit", moves: ["d2d4", "d7d5", "c2c4", "d5c4", "g1f3", "g8f6", "e2e3", "e7e6", "f1c4"] },
    { side: 1, name: "Queen's Gambit", moves: ["d2d4", "g8f6", "c2c4", "e7e6", "b1c3", "f8b4", "e2e3", "e8g8", "f1d3"] },
    { side: 1, name: "Queen's Gambit", moves: ["d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6", "g1f3"] },

    // 4. English Opening
    { side: 1, name: "English Opening", moves: ["c2c4", "e7e5", "b1c3", "g8f6", "g2g3", "d7d5", "c4d5", "f6d5", "f1g2"] },
    { side: 1, name: "English Opening", moves: ["c2c4", "c7c5", "b1c3", "b8c6", "g2g3", "g7g6", "f1g2", "f8g7", "g1f3"] },
    { side: 1, name: "English Opening", moves: ["c2c4", "g8f6", "b1c3", "e7e6", "e2e4", "d7d5", "e4e5", "d5d4"] },
    { side: 1, name: "English Opening", moves: ["c2c4", "e7e6", "g1f3", "d7d5", "g2g3", "g8f6", "f1g2", "f8e7", "e1g1"] },

    // 5. Reti Opening
    { side: 1, name: "Reti Opening", moves: ["g1f3", "d7d5", "g2g3", "g8f6", "f1g2", "c7c6", "e1g1", "c8f5", "d2d3"] },
    { side: 1, name: "Reti Opening", moves: ["g1f3", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "g2g3", "e8g8", "f1g2"] },
    { side: 1, name: "Reti Opening", moves: ["g1f3", "c7c5", "c2c4", "b8c6", "b1c3", "g7g6", "e2e3", "f8g7", "d2d4"] },
    { side: 1, name: "Reti Opening", moves: ["g1f3", "e7e6", "g2g3", "d7d5", "f1g2", "g8f6", "e1g1", "f8e7", "c2c4"] },

    // --- BLACK STRATEGIES ---
    // 1. Sicilian Defense (Najdorf / Classical)
    { side: -1, name: "Sicilian Defense", moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"] },
    { side: -1, name: "Sicilian Defense", moves: ["e2e4", "c7c5", "b1c3", "b8c6", "g2g3", "g7g6", "f1g2", "f8g7"] },
    { side: -1, name: "Sicilian Defense", moves: ["e2e4", "c7c5", "c2c3", "g8f6", "e4e5", "f6d5", "d2d4", "c5d4"] },
    { side: -1, name: "Sicilian Defense", moves: ["d2d4", "g8f6", "c2c4", "c7c5", "d4d5", "e7e6", "b1c3", "e6d5", "c4d5", "d7d6"] },
    { side: -1, name: "Sicilian Defense", moves: ["c2c4", "c7c5", "b1c3", "b8c6", "g1f3", "g8f6"] },
    { side: -1, name: "Sicilian Defense", moves: ["g1f3", "c7c5", "c2c4", "b8c6", "b1c3", "g8f6"] },

    // 2. French Defense
    { side: -1, name: "French Defense", moves: ["e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "g8f6", "e4e5", "f6d7", "f2f4", "c7c5"] },
    { side: -1, name: "French Defense", moves: ["e2e4", "e7e6", "d2d4", "d7d5", "e4e5", "c7c5", "c2c3", "b8c6", "g1f3", "d8b6"] },
    { side: -1, name: "French Defense", moves: ["e2e4", "e7e6", "d2d4", "d7d5", "b1d2", "g8f6", "e4e5", "f6d7", "f1d3", "c7c5"] },
    { side: -1, name: "French Defense", moves: ["d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "c1g5", "f8e7"] },
    { side: -1, name: "French Defense", moves: ["c2c4", "e7e6", "b1c3", "d7d5", "d2d4", "g8f6"] },
    { side: -1, name: "French Defense", moves: ["g1f3", "d7d5", "g2g3", "g8f6", "f1g2", "e7e6"] },

    // 3. Caro-Kann Defense
    { side: -1, name: "Caro-Kann Defense", moves: ["e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "c8f5", "e4g3", "f5g6"] },
    { side: -1, name: "Caro-Kann Defense", moves: ["e2e4", "c7c6", "d2d4", "d7d5", "e4e5", "c8f5", "g1f3", "e7e6", "f1e2", "c6c5"] },
    { side: -1, name: "Caro-Kann Defense", moves: ["d2d4", "d7d5", "c2c4", "c7c6", "g1f3", "g8f6", "b1c3", "d5c4"] },
    { side: -1, name: "Caro-Kann Defense", moves: ["c2c4", "c7c6", "g1f3", "d7d5", "e2e3", "g8f6"] },
    { side: -1, name: "Caro-Kann Defense", moves: ["g1f3", "d7d5", "c2c4", "c7c6", "e2e3", "g8f6"] },

    // 4. King's Indian Defense & Classical e5
    { side: -1, name: "King's Indian & Classical", moves: ["d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6", "g1f3", "e8g8"] },
    { side: -1, name: "King's Indian & Classical", moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7"] },
    { side: -1, name: "King's Indian & Classical", moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3", "g8f6"] },
    { side: -1, name: "King's Indian & Classical", moves: ["c2c4", "g8f6", "b1c3", "g7g6", "g2g3", "f8g7", "f1g2", "e8g8"] },
    { side: -1, name: "King's Indian & Classical", moves: ["g1f3", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7"] },

    // 5. Nimzo-Indian & Petroff Defense
    { side: -1, name: "Nimzo-Indian & Petroff", moves: ["d2d4", "g8f6", "c2c4", "e7e6", "b1c3", "f8b4", "e2e3", "e8g8", "f1d3", "d7d5"] },
    { side: -1, name: "Nimzo-Indian & Petroff", moves: ["d2d4", "g8f6", "c2c4", "e7e6", "g1f3", "d7d5", "b1c3", "f8e7"] },
    { side: -1, name: "Nimzo-Indian & Petroff", moves: ["e2e4", "e7e5", "g1f3", "g8f6", "f3e5", "d7d6", "e5f3", "f6e4", "d2d4", "d6d5"] },
    { side: -1, name: "Nimzo-Indian & Petroff", moves: ["c2c4", "e7e5", "b1c3", "g8f6", "g1f3", "b8c6"] },
    { side: -1, name: "Nimzo-Indian & Petroff", moves: ["g1f3", "g8f6", "g2g3", "d7d5", "f1g2", "e7e6"] }
  ];

  const OPENING_BOOK = Object.create(null);

  function encodeMove(from, to, promo = 0, flag = 0) {
    return from | (to << 6) | (promo << 12) | (flag << 15);
  }

  function squareName(sq) {
    return FILES[sq & 7] + (8 - (sq >> 3));
  }

  function parseSquare(name) {
    const file = FILES.indexOf(name[0]);
    const rank = 8 - parseInt(name[1], 10);
    return (rank << 3) | file;
  }

  function createInitialPosition() {
    return {
      board: new Int8Array([
        -4,-2,-3,-5,-6,-3,-2,-4,
        -1,-1,-1,-1,-1,-1,-1,-1,
         0, 0, 0, 0, 0, 0, 0, 0,
         0, 0, 0, 0, 0, 0, 0, 0,
         0, 0, 0, 0, 0, 0, 0, 0,
         0, 0, 0, 0, 0, 0, 0, 0,
         1, 1, 1, 1, 1, 1, 1, 1,
         4, 2, 3, 5, 6, 3, 2, 4
      ]),
      turn: 1,
      castling: 15,
      ep: -1,
      halfmove: 0,
      fullmove: 1,
      wKing: 60,
      bKing: 4
    };
  }

  function clonePosition(p) {
    return {
      board: new Int8Array(p.board),
      turn: p.turn,
      castling: p.castling,
      ep: p.ep,
      halfmove: p.halfmove,
      fullmove: p.fullmove,
      wKing: p.wKing,
      bKing: p.bKing
    };
  }

  function positionKey(p) {
    return `${p.board.join(",")}|${p.turn}|${p.castling}|${p.ep}`;
  }

  function isSquareAttacked(b, sq, bySide) {
    const r = sq >> 3;
    const c = sq & 7;

    if (bySide === 1) {
      if (r < 7) {
        if (c > 0 && b[sq + 7] === 1) return true;
        if (c < 7 && b[sq + 9] === 1) return true;
      }
    } else {
      if (r > 0) {
        if (c > 0 && b[sq - 9] === -1) return true;
        if (c < 7 && b[sq - 7] === -1) return true;
      }
    }

    const knight = bySide === 1 ? 2 : -2;
    const kList = KNIGHT_ATTACKS[sq];
    for (let i = 0; i < kList.length; i++) {
      if (b[kList[i]] === knight) return true;
    }

    const king = bySide === 1 ? 6 : -6;
    const gList = KING_ATTACKS[sq];
    for (let i = 0; i < gList.length; i++) {
      if (b[gList[i]] === king) return true;
    }

    const bishop = bySide === 1 ? 3 : -3;
    const queen = bySide === 1 ? 5 : -5;
    for (let d = 0; d < 4; d++) {
      const dr = DIAG_DIRS[d][0];
      const dc = DIAG_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = b[(nr << 3) | nc];
        if (p !== 0) {
          if (p === bishop || p === queen) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    const rook = bySide === 1 ? 4 : -4;
    for (let d = 0; d < 4; d++) {
      const dr = ORTHO_DIRS[d][0];
      const dc = ORTHO_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = b[(nr << 3) | nc];
        if (p !== 0) {
          if (p === rook || p === queen) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  function isInCheck(pos, side) {
    const kSq = side === 1 ? pos.wKing : pos.bKing;
    return isSquareAttacked(pos.board, kSq, -side);
  }

  function makeMove(pos, move, ply) {
    const b = pos.board;
    const from = move & 63;
    const to = (move >> 6) & 63;
    const promo = (move >> 12) & 7;
    const flag = (move >> 15) & 3;
    const side = pos.turn;
    const piece = b[from];
    const captured = b[to];

    UNDO_CAP[ply] = captured;
    UNDO_CASTLE[ply] = pos.castling;
    UNDO_EP[ply] = pos.ep;
    UNDO_HALF[ply] = pos.halfmove;
    UNDO_FULL[ply] = pos.fullmove;
    UNDO_WK[ply] = pos.wKing;
    UNDO_BK[ply] = pos.bKing;

    b[from] = 0;
    b[to] = promo ? (side === 1 ? promo : -promo) : piece;

    if (flag === 1) {
      b[to + (side === 1 ? 8 : -8)] = 0;
    } else if (flag === 2) {
      if (side === 1) { b[63] = 0; b[61] = 4; }
      else            { b[7] = 0;  b[5] = -4; }
    } else if (flag === 3) {
      if (side === 1) { b[56] = 0; b[59] = 4; }
      else            { b[0] = 0;  b[3] = -4; }
    }

    if (piece === 6) pos.wKing = to;
    else if (piece === -6) pos.bKing = to;

    pos.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];

    if (piece === 1 && from - to === 16) pos.ep = to + 8;
    else if (piece === -1 && to - from === 16) pos.ep = to - 8;
    else pos.ep = -1;

    if (piece === 1 || piece === -1 || captured !== 0 || flag === 1) {
      pos.halfmove = 0;
    } else {
      pos.halfmove++;
    }

    if (side === -1) pos.fullmove++;
    pos.turn = -side;
  }

  function unmakeMove(pos, move, ply) {
    const b = pos.board;
    const from = move & 63;
    const to = (move >> 6) & 63;
    const promo = (move >> 12) & 7;
    const flag = (move >> 15) & 3;

    pos.turn = -pos.turn;
    const side = pos.turn;

    b[from] = promo ? side : b[to];
    b[to] = UNDO_CAP[ply];

    if (flag === 1) {
      b[to + (side === 1 ? 8 : -8)] = -side;
    } else if (flag === 2) {
      if (side === 1) { b[61] = 0; b[63] = 4; }
      else            { b[5] = 0;  b[7] = -4; }
    } else if (flag === 3) {
      if (side === 1) { b[59] = 0; b[56] = 4; }
      else            { b[3] = 0;  b[0] = -4; }
    }

    pos.castling = UNDO_CASTLE[ply];
    pos.ep = UNDO_EP[ply];
    pos.halfmove = UNDO_HALF[ply];
    pos.fullmove = UNDO_FULL[ply];
    pos.wKing = UNDO_WK[ply];
    pos.bKing = UNDO_BK[ply];
  }

  function generatePseudoMoves(pos) {
    const moves = [];
    const b = pos.board;
    const side = pos.turn;
    const ep = pos.ep;

    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p === 0 || (side === 1 ? p < 0 : p > 0)) continue;

      const r = sq >> 3;
      const c = sq & 7;
      const type = p > 0 ? p : -p;

      if (type === 1) {
        if (side === 1) {
          const one = sq - 8;
          if (b[one] === 0) {
            if (r === 1) {
              moves.push(encodeMove(sq, one, 5), encodeMove(sq, one, 4),
                         encodeMove(sq, one, 3), encodeMove(sq, one, 2));
            } else {
              moves.push(encodeMove(sq, one));
              if (r === 6 && b[sq - 16] === 0) moves.push(encodeMove(sq, sq - 16));
            }
          }
          if (c > 0) {
            const to = sq - 9;
            if (b[to] < 0) {
              if (r === 1) {
                moves.push(encodeMove(sq, to, 5), encodeMove(sq, to, 4),
                           encodeMove(sq, to, 3), encodeMove(sq, to, 2));
              } else {
                moves.push(encodeMove(sq, to));
              }
            } else if (to === ep) {
              moves.push(encodeMove(sq, to, 0, 1));
            }
          }
          if (c < 7) {
            const to = sq - 7;
            if (b[to] < 0) {
              if (r === 1) {
                moves.push(encodeMove(sq, to, 5), encodeMove(sq, to, 4),
                           encodeMove(sq, to, 3), encodeMove(sq, to, 2));
              } else {
                moves.push(encodeMove(sq, to));
              }
            } else if (to === ep) {
              moves.push(encodeMove(sq, to, 0, 1));
            }
          }
        } else {
          const one = sq + 8;
          if (b[one] === 0) {
            if (r === 6) {
              moves.push(encodeMove(sq, one, 5), encodeMove(sq, one, 4),
                         encodeMove(sq, one, 3), encodeMove(sq, one, 2));
            } else {
              moves.push(encodeMove(sq, one));
              if (r === 1 && b[sq + 16] === 0) moves.push(encodeMove(sq, sq + 16));
            }
          }
          if (c > 0) {
            const to = sq + 7;
            if (b[to] > 0) {
              if (r === 6) {
                moves.push(encodeMove(sq, to, 5), encodeMove(sq, to, 4),
                           encodeMove(sq, to, 3), encodeMove(sq, to, 2));
              } else {
                moves.push(encodeMove(sq, to));
              }
            } else if (to === ep) {
              moves.push(encodeMove(sq, to, 0, 1));
            }
          }
          if (c < 7) {
            const to = sq + 9;
            if (b[to] > 0) {
              if (r === 6) {
                moves.push(encodeMove(sq, to, 5), encodeMove(sq, to, 4),
                           encodeMove(sq, to, 3), encodeMove(sq, to, 2));
              } else {
                moves.push(encodeMove(sq, to));
              }
            } else if (to === ep) {
              moves.push(encodeMove(sq, to, 0, 1));
            }
          }
        }
      } else if (type === 2) {
        const list = KNIGHT_ATTACKS[sq];
        for (let i = 0; i < list.length; i++) {
          const to = list[i];
          if (b[to] * side <= 0) moves.push(encodeMove(sq, to));
        }
      } else if (type === 3 || type === 4 || type === 5) {
        if (type !== 4) {
          for (let d = 0; d < 4; d++) {
            const dr = DIAG_DIRS[d][0];
            const dc = DIAG_DIRS[d][1];
            let nr = r + dr;
            let nc = c + dc;
            while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              const to = (nr << 3) | nc;
              const target = b[to];
              if (target === 0) {
                moves.push(encodeMove(sq, to));
              } else {
                if (target * side < 0) moves.push(encodeMove(sq, to));
                break;
              }
              nr += dr;
              nc += dc;
            }
          }
        }
        if (type !== 3) {
          for (let d = 0; d < 4; d++) {
            const dr = ORTHO_DIRS[d][0];
            const dc = ORTHO_DIRS[d][1];
            let nr = r + dr;
            let nc = c + dc;
            while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              const to = (nr << 3) | nc;
              const target = b[to];
              if (target === 0) {
                moves.push(encodeMove(sq, to));
              } else {
                if (target * side < 0) moves.push(encodeMove(sq, to));
                break;
              }
              nr += dr;
              nc += dc;
            }
          }
        }
      } else if (type === 6) {
        const list = KING_ATTACKS[sq];
        for (let i = 0; i < list.length; i++) {
          const to = list[i];
          if (b[to] * side <= 0) moves.push(encodeMove(sq, to));
        }

        if (side === 1 && sq === 60) {
          if ((pos.castling & 1) && b[61] === 0 && b[62] === 0 && b[63] === 4 &&
              !isSquareAttacked(b, 60, -1) && !isSquareAttacked(b, 61, -1) &&
              !isSquareAttacked(b, 62, -1)) {
            moves.push(encodeMove(60, 62, 0, 2));
          }
          if ((pos.castling & 2) && b[57] === 0 && b[58] === 0 && b[59] === 0 && b[56] === 4 &&
              !isSquareAttacked(b, 60, -1) && !isSquareAttacked(b, 59, -1) &&
              !isSquareAttacked(b, 58, -1)) {
            moves.push(encodeMove(60, 58, 0, 3));
          }
        } else if (side === -1 && sq === 4) {
          if ((pos.castling & 4) && b[5] === 0 && b[6] === 0 && b[7] === -4 &&
              !isSquareAttacked(b, 4, 1) && !isSquareAttacked(b, 5, 1) &&
              !isSquareAttacked(b, 6, 1)) {
            moves.push(encodeMove(4, 6, 0, 2));
          }
          if ((pos.castling & 8) && b[1] === 0 && b[2] === 0 && b[3] === 0 && b[0] === -4 &&
              !isSquareAttacked(b, 4, 1) && !isSquareAttacked(b, 3, 1) &&
              !isSquareAttacked(b, 2, 1)) {
            moves.push(encodeMove(4, 2, 0, 3));
          }
        }
      }
    }

    return moves;
  }

  function generateLegalMoves(pos) {
    const pseudo = generatePseudoMoves(pos);
    const legal = [];
    const side = pos.turn;

    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      makeMove(pos, m, 18);
      const kSq = side === 1 ? pos.wKing : pos.bKing;
      if (!isSquareAttacked(pos.board, kSq, -side)) {
        legal.push(m);
      }
      unmakeMove(pos, m, 18);
    }
    return legal;
  }

  function uciToMove(pos, uci) {
    const from = parseSquare(uci.slice(0, 2));
    const to = parseSquare(uci.slice(2, 4));
    const legal = generateLegalMoves(pos);
    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      if ((m & 63) === from && ((m >> 6) & 63) === to) {
        return m;
      }
    }
    return 0;
  }

  (function buildOpeningBook() {
    for (let i = 0; i < OPENING_LINES.length; i++) {
      const line = OPENING_LINES[i];
      const pos = createInitialPosition();

      for (let j = 0; j < line.moves.length; j++) {
        const move = uciToMove(pos, line.moves[j]);
        if (!move) break;

        if (pos.turn === line.side) {
          const key = positionKey(pos);
          if (!OPENING_BOOK[key]) OPENING_BOOK[key] = [];
          const exists = OPENING_BOOK[key].some(
            entry => entry.move === move && entry.name === line.name
          );
          if (!exists) {
            OPENING_BOOK[key].push({ move, name: line.name });
          }
        }

        makeMove(pos, move, 22);
      }
    }
  })();

  function pickOpeningMove(pos, legalMoves) {
    const key = positionKey(pos);
    const entries = OPENING_BOOK[key];
    if (!entries || entries.length === 0) return null;

    // Reset strategy at the start of a new game
    if (pos.fullmove === 1) {
      activeOpeningStrategy = null;
    }

    // Filter to legal moves only
    const valid = entries.filter(e => legalMoves.indexOf(e.move) !== -1);
    if (valid.length === 0) return null;

    // Pick a random strategy if none is active yet
    if (!activeOpeningStrategy) {
      const strategies = [];
      for (let i = 0; i < valid.length; i++) {
        if (strategies.indexOf(valid[i].name) === -1) {
          strategies.push(valid[i].name);
        }
      }
      activeOpeningStrategy = strategies[Math.floor(Math.random() * strategies.length)];
    }

    // Prefer moves belonging to the chosen strategy
    const matching = valid.filter(e => e.name === activeOpeningStrategy);
    const pool = matching.length > 0 ? matching : valid;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return chosen.move;
  }

  function hasAnyLegalMove(pos, ply) {
    const pseudo = generatePseudoMoves(pos);
    const side = pos.turn;

    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      makeMove(pos, m, ply);
      const kSq = side === 1 ? pos.wKing : pos.bKing;
      const safe = !isSquareAttacked(pos.board, kSq, -side);
      unmakeMove(pos, m, ply);
      if (safe) return true;
    }
    return false;
  }

  function moveToSan(posBefore, move, legalMoves) {
    const from = move & 63;
    const to = (move >> 6) & 63;
    const promo = (move >> 12) & 7;
    const flag = (move >> 15) & 3;
    const piece = posBefore.board[from];
    const type = piece > 0 ? piece : -piece;
    const isCapture = posBefore.board[to] !== 0 || flag === 1;

    let text = "";
    if (flag === 2) {
      text = "O-O";
    } else if (flag === 3) {
      text = "O-O-O";
    } else if (type === 1) {
      if (isCapture) text = FILES[from & 7] + "x" + squareName(to);
      else text = squareName(to);
      if (promo) text += "=" + PIECE_LETTERS[promo];
    } else {
      text = PIECE_LETTERS[type];
      const moves = legalMoves || generateLegalMoves(posBefore);
      const others = [];
      for (let i = 0; i < moves.length; i++) {
        const om = moves[i];
        const oFrom = om & 63;
        const oTo = (om >> 6) & 63;
        if (oFrom !== from && oTo === to && posBefore.board[oFrom] === piece) {
          others.push(oFrom);
        }
      }
      if (others.length > 0) {
        let sameFile = false;
        let sameRank = false;
        for (let i = 0; i < others.length; i++) {
          if ((others[i] & 7) === (from & 7)) sameFile = true;
          if ((others[i] >> 3) === (from >> 3)) sameRank = true;
        }
        if (!sameFile) text += FILES[from & 7];
        else if (!sameRank) text += String(8 - (from >> 3));
        else text += squareName(from);
      }
      if (isCapture) text += "x";
      text += squareName(to);
    }

    const scratch = clonePosition(posBefore);
    makeMove(scratch, move, 20);
    if (isInCheck(scratch, scratch.turn)) {
      text += hasAnyLegalMove(scratch, 21) ? "+" : "#";
    }
    return text;
  }

  function isInsufficientMaterial(b) {
    let minorCount = 0;
    let firstType = 0;
    let firstColor = 0;

    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p === 0) continue;
      const t = p > 0 ? p : -p;
      if (t === 1 || t === 4 || t === 5) return false;
      if (t === 2 || t === 3) {
        minorCount++;
        if (minorCount === 1) {
          firstType = t;
          firstColor = ((sq >> 3) + (sq & 7)) & 1;
        } else if (minorCount === 2) {
          const sqColor = ((sq >> 3) + (sq & 7)) & 1;
          if (!(firstType === 3 && t === 3 && firstColor === sqColor)) return false;
        } else {
          return false;
        }
      }
    }
    return true;
  }

  function evaluate(pos) {
    const b = pos.board;
    let score = 0;

    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p === 0) continue;
      if (p > 0) {
        score += PIECE_VALUES[p] + PST[p][sq];
      } else {
        const t = -p;
        score -= PIECE_VALUES[t] + PST[t][sq ^ 56];
      }
    }
    return pos.turn === 1 ? score : -score;
  }

  function negamax(pos, depth, alpha, beta, ply, deadline) {
    if (depth === 0) {
      const myKing = pos.turn === 1 ? pos.wKing : pos.bKing;
      if (isSquareAttacked(pos.board, myKing, -pos.turn) && !hasAnyLegalMove(pos, ply)) {
        return -MATE_SCORE + ply;
      }
      return evaluate(pos);
    }

    if ((nodesSearched & 255) === 0 && performance.now() > deadline) {
      searchAborted = true;
      return 0;
    }
    nodesSearched++;

    const moves = generatePseudoMoves(pos);
    const count = moves.length;
    const scores = new Int32Array(count);
    const b = pos.board;
    const killer = KILLER_MOVES[ply];

    for (let i = 0; i < count; i++) {
      const m = moves[i];
      const from = m & 63;
      const to = (m >> 6) & 63;
      const promo = (m >> 12) & 7;
      const flag = (m >> 15) & 3;
      const victim = b[to] > 0 ? b[to] : -b[to];
      let s = 0;

      if (promo) s += 8000 + PIECE_VALUES[promo];
      if (victim) {
        const attacker = b[from] > 0 ? b[from] : -b[from];
        s += 10000 + PIECE_VALUES[victim] * 10 - PIECE_VALUES[attacker];
      } else if (flag === 1) {
        s += 10900;
      } else if (m === killer) {
        s += 5000;
      }
      scores[i] = s;
    }

    let legalCount = 0;
    let best = -INF;
    const side = pos.turn;

    for (let i = 0; i < count; i++) {
      let bestIdx = i;
      let bestVal = scores[i];
      for (let j = i + 1; j < count; j++) {
        if (scores[j] > bestVal) {
          bestVal = scores[j];
          bestIdx = j;
        }
      }
      if (bestIdx !== i) {
        const tm = moves[i]; moves[i] = moves[bestIdx]; moves[bestIdx] = tm;
        const ts = scores[i]; scores[i] = scores[bestIdx]; scores[bestIdx] = ts;
      }

      const move = moves[i];
      makeMove(pos, move, ply);

      const myKing = side === 1 ? pos.wKing : pos.bKing;
      if (isSquareAttacked(pos.board, myKing, -side)) {
        unmakeMove(pos, move, ply);
        continue;
      }

      legalCount++;
      const score = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, deadline);
      unmakeMove(pos, move, ply);

      if (searchAborted) return 0;

      if (score > best) best = score;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (b[(move >> 6) & 63] === 0 && ((move >> 12) & 7) === 0) {
            KILLER_MOVES[ply] = move;
          }
          break;
        }
      }
    }

    if (legalCount === 0) {
      const myKing = side === 1 ? pos.wKing : pos.bKing;
      if (isSquareAttacked(pos.board, myKing, -side)) {
        return -MATE_SCORE + ply;
      }
      return 0;
    }

    return best;
  }

  function orderRootMoves(board, moves) {
    return moves.slice().sort((a, b) => {
      const toA = (a >> 6) & 63;
      const toB = (b >> 6) & 63;
      const vA = board[toA] > 0 ? board[toA] : -board[toA];
      const vB = board[toB] > 0 ? board[toB] : -board[toB];
      const pA = ((a >> 12) & 7) ? 8000 : 0;
      const pB = ((b >> 12) & 7) ? 8000 : 0;
      const sA = pA + (vA ? PIECE_VALUES[vA] * 10 : 0);
      const sB = pB + (vB ? PIECE_VALUES[vB] * 10 : 0);
      return sB - sA;
    });
  }

  function cancelSearch() {
    searchToken++;
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
  }

  function chooseMoveAsync(sourcePos, targetDepth, countsSnapshot, onComplete) {
    cancelSearch();
    const token = searchToken;
    const searchPos = clonePosition(sourcePos);
    const rootMoves = generateLegalMoves(searchPos);

    if (rootMoves.length === 0) {
      onComplete(null);
      return;
    }
    if (rootMoves.length === 1) {
      onComplete(rootMoves[0]);
      return;
    }

    // Check world-class opening book first
    const bookMove = pickOpeningMove(searchPos, rootMoves);
    if (bookMove) {
      searchTimer = setTimeout(() => {
        if (token !== searchToken) return;
        searchTimer = null;
        onComplete(bookMove);
      }, 120);
      return;
    }

    KILLER_MOVES.fill(0);

    const runPass = (movesList, passDepth, doneCallback) => {
      let idx = 0;
      let bestScore = -INF;
      let bestMoves = [];
      const scored = [];

      const step = () => {
        if (token !== searchToken) return;

        const sliceStart = performance.now();
        const moveDeadline = sliceStart + 140;

        while (idx < movesList.length) {
          const m = movesList[idx];
          makeMove(searchPos, m, 0);

          let score = 0;
          searchAborted = false;
          nodesSearched = 0;

          const key = positionKey(searchPos);
          if ((countsSnapshot[key] || 0) >= 2 ||
              searchPos.halfmove >= 100 ||
              isInsufficientMaterial(searchPos.board)) {
            score = 0;
          } else {
            const rootAlpha = bestScore === -INF ? -INF : bestScore - 1;
            score = -negamax(searchPos, passDepth - 1, -INF, -rootAlpha, 1, moveDeadline);
          }

          unmakeMove(searchPos, m, 0);

          if (!searchAborted) {
            scored.push({ move: m, score });
            if (score > bestScore) {
              bestScore = score;
              bestMoves = [m];
            } else if (score === bestScore) {
              bestMoves.push(m);
            }
          } else {
            scored.push({ move: m, score: -INF });
          }

          idx++;
          if (performance.now() - sliceStart >= 25) break;
        }

        if (idx < movesList.length) {
          searchTimer = setTimeout(step, 0);
        } else {
          searchTimer = null;
          doneCallback(bestMoves, scored);
        }
      };

      searchTimer = setTimeout(step, 0);
    };

    if (targetDepth <= 2) {
      runPass(rootMoves, targetDepth, (bestMoves) => {
        if (token !== searchToken) return;
        const pick = bestMoves.length > 0
          ? bestMoves[Math.floor(Math.random() * bestMoves.length)]
          : rootMoves[0];
        onComplete(pick);
      });
    } else {
      runPass(rootMoves, 2, (fallbackMoves, scored) => {
        if (token !== searchToken) return;
        scored.sort((a, b) => b.score - a.score);
        const ordered = scored.map(item => item.move);

        runPass(ordered, targetDepth, (bestMoves) => {
          if (token !== searchToken) return;
          const pool = bestMoves.length > 0 ? bestMoves : fallbackMoves;
          const pick = pool.length > 0
            ? pool[Math.floor(Math.random() * pool.length)]
            : ordered[0];
          onComplete(pick);
        });
      });
    }
  }

  function classifyMove(bestScore, playedScore, isSameMove, isForced) {
    if (isForced) {
      return { tag: "Forced", cpLoss: 0, accuracy: 100 };
    }

    const mateCutoff = MATE_SCORE - 500;
    let cpLoss = 0;

    if (isSameMove) {
      cpLoss = 0;
    } else if (bestScore > mateCutoff && playedScore > mateCutoff) {
      cpLoss = 0;
    } else if (bestScore < -mateCutoff && playedScore < -mateCutoff) {
      cpLoss = 0;
    } else if (bestScore > mateCutoff && playedScore <= mateCutoff) {
      cpLoss = playedScore >= 600 ? 150 : 380;
    } else if (playedScore < -mateCutoff && bestScore >= -mateCutoff) {
      cpLoss = 550;
    } else {
      cpLoss = Math.max(0, bestScore - playedScore);
    }

    let tag;
    if (isSameMove || cpLoss <= 18) tag = "Best";
    else if (cpLoss <= 55) tag = "Good";
    else if (cpLoss <= 125) tag = "Inaccuracy";
    else if (cpLoss <= 260) tag = "Mistake";
    else tag = "Blunder";

    const accuracy = Math.max(0, Math.min(100, 100 * Math.exp(-0.0036 * Math.min(cpLoss, 700))));
    return { tag, cpLoss, accuracy };
  }

  function evaluateSinglePly(posBefore, playedMove, depth, deadline) {
    const pos = clonePosition(posBefore);
    const mover = pos.turn;
    const legalMoves = generateLegalMoves(pos);

    if (legalMoves.length <= 1) {
      makeMove(pos, playedMove, 0);
      searchAborted = false;
      nodesSearched = 0;
      const playedScore = -negamax(pos, Math.max(1, depth - 1), -INF, INF, 1, deadline);
      unmakeMove(pos, playedMove, 0);
      if (searchAborted) return null;

      const evalWhite = mover === 1 ? playedScore : -playedScore;
      const cls = classifyMove(playedScore, playedScore, true, true);
      return {
        evalWhite,
        bestMove: playedMove,
        bestMoveSan: moveToSan(posBefore, playedMove, legalMoves),
        cpLoss: cls.cpLoss,
        tag: cls.tag,
        accuracy: cls.accuracy
      };
    }

    KILLER_MOVES.fill(0);
    searchAborted = false;
    nodesSearched = 0;

    makeMove(pos, playedMove, 0);
    const playedScore = -negamax(pos, depth - 1, -INF, INF, 1, deadline);
    unmakeMove(pos, playedMove, 0);
    if (searchAborted) return null;

    let bestScore = playedScore;
    let bestMove = playedMove;
    const ordered = orderRootMoves(pos.board, legalMoves);

    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      if (m === playedMove) continue;

      makeMove(pos, m, 0);
      const score = -negamax(pos, depth - 1, -INF, -bestScore, 1, deadline);
      unmakeMove(pos, m, 0);

      if (searchAborted) return null;

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }

    const evalWhite = mover === 1 ? playedScore : -playedScore;
    const cls = classifyMove(bestScore, playedScore, bestMove === playedMove, false);

    return {
      evalWhite,
      bestMove,
      bestMoveSan: moveToSan(posBefore, bestMove, legalMoves),
      cpLoss: cls.cpLoss,
      tag: cls.tag,
      accuracy: cls.accuracy
    };
  }

  function cancelAnalysis() {
    analysisToken++;
    if (analysisTimer) {
      clearTimeout(analysisTimer);
      analysisTimer = null;
    }
  }

  function analyzeGameAsync(history, onProgress, onComplete) {
    cancelAnalysis();
    const token = analysisToken;
    const total = Math.max(0, history.length - 1);

    if (total === 0) {
      onComplete();
      return;
    }

    let plyIdx = 1;

    const step = () => {
      if (token !== analysisToken) return;
      const sliceStart = performance.now();

      while (plyIdx <= total) {
        const entry = history[plyIdx];
        if (!entry.analysis) {
          const posBefore = history[plyIdx - 1].pos;

          let result = evaluateSinglePly(posBefore, entry.move, 3, sliceStart + 45);
          if (!result) {
            result = evaluateSinglePly(posBefore, entry.move, 2, performance.now() + 60);
          }
          if (!result) {
            const fallbackEval = evaluate(entry.pos);
            const evalWhite = entry.pos.turn === 1 ? fallbackEval : -fallbackEval;
            result = {
              evalWhite,
              bestMove: entry.move,
              bestMoveSan: entry.san,
              cpLoss: 0,
              tag: "Good",
              accuracy: 85
            };
          }

          entry.analysis = result;
        }
        plyIdx++;

        if (performance.now() - sliceStart >= 22) break;
      }

      onProgress(plyIdx - 1, total);

      if (plyIdx <= total) {
        analysisTimer = setTimeout(step, 0);
      } else {
        analysisTimer = null;
        onComplete();
      }
    };

    analysisTimer = setTimeout(step, 0);
  }

  global.ChessGame = {
    FILES,
    GLYPHS,
    SCORE_POINTS,
    MATE_SCORE,
    createInitialPosition,
    clonePosition,
    positionKey,
    isInCheck,
    makeMove,
    generateLegalMoves,
    isInsufficientMaterial,
    moveToSan,
    chooseMoveAsync,
    cancelSearch,
    analyzeGameAsync,
    cancelAnalysis,
    getActiveOpening: () => activeOpeningStrategy
  };
})(window);
