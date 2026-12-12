
(function () {
  "use strict";

  const G = window.ChessGame;
  const SESSION_KEY = "offline_chess_session_v1";

  const boardEl = document.getElementById("board");
  const arrowLayerEl = document.getElementById("arrowLayer");
  const metaBadgeEl = document.getElementById("metaBadge");
  const statusTextEl = document.getElementById("statusText");
  const newGameBtn = document.getElementById("newGameBtn");

  const opponentBarEl = document.getElementById("opponentBar");
  const opponentLabelEl = document.getElementById("opponentLabel");
  const opponentPointsEl = document.getElementById("opponentPoints");
  const opponentClockEl = document.getElementById("opponentClock");

  const userBarEl = document.getElementById("userBar");
  const userLabelEl = document.getElementById("userLabel");
  const userPointsEl = document.getElementById("userPoints");
  const userClockEl = document.getElementById("userClock");

  const promoOverlay = document.getElementById("promoOverlay");
  const promoChoicesEl = document.getElementById("promoChoices");

  const difficultyOverlay = document.getElementById("difficultyOverlay");
  const easyBtn = document.getElementById("easyBtn");
  const hardBtn = document.getElementById("hardBtn");

  const timeOverlay = document.getElementById("timeOverlay");
  const time1Btn = document.getElementById("time1Btn");
  const time5Btn = document.getElementById("time5Btn");
  const time10Btn = document.getElementById("time10Btn");
  const timeNoneBtn = document.getElementById("timeNoneBtn");
  const timeBackBtn = document.getElementById("timeBackBtn");

  const analysisPanel = document.getElementById("analysisPanel");
  const resultTitleEl = document.getElementById("resultTitle");
  const resultSubtitleEl = document.getElementById("resultSubtitle");
  const playAgainBtn = document.getElementById("playAgainBtn");

  const analysisProgressEl = document.getElementById("analysisProgress");
  const analysisProgressTextEl = document.getElementById("analysisProgressText");
  const analysisProgressFillEl = document.getElementById("analysisProgressFill");

  const accUserLabelEl = document.getElementById("accUserLabel");
  const accUserValEl = document.getElementById("accUserVal");
  const accUserCountsEl = document.getElementById("accUserCounts");

  const accOppLabelEl = document.getElementById("accOppLabel");
  const accOppValEl = document.getElementById("accOppVal");
  const accOppCountsEl = document.getElementById("accOppCounts");

  const evalFillEl = document.getElementById("evalFill");
  const evalScoreEl = document.getElementById("evalScore");

  const coachBadgeEl = document.getElementById("coachBadge");
  const coachMoveEl = document.getElementById("coachMove");
  const coachDetailEl = document.getElementById("coachDetail");

  const firstBtn = document.getElementById("firstBtn");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const lastBtn = document.getElementById("lastBtn");
  const flipBtn = document.getElementById("flipBtn");
  const moveListEl = document.getElementById("moveList");

  let pos = G.createInitialPosition();
  let userSide = 1;
  let opponentSide = -1;
  let viewAsSide = 1;
  let searchDepth = 2;
  let difficultyLabel = "Easy";
  let pendingDifficulty = { depth: 2, label: "Easy" };

  let whitePoints = 0;
  let blackPoints = 0;

  let timeLimitMs = null;
  let timeLabel = "No time";
  let whiteTimeMs = 0;
  let blackTimeMs = 0;
  let lastClockTick = 0;
  let clockInterval = null;
  let timedOutSide = 0;

  let userTurnStartTime = 0;
  let lastUserMoveMs = 1500;
  let thinkDelayTimer = null;

  let selectedSq = null;
  let legalMovesCache = [];
  let lastMove = null;
  let gameOver = true;
  let gameStarted = false;
  let opponentThinking = false;
  let pendingPromotions = null;
  let positionCounts = {};
  let activeGameId = 0;

  let gameHistory = [];
  let reviewMode = false;
  let reviewIndex = 0;
  let analysisReady = false;
  let lastClockSaveAt = 0;

  // --- Safe Sound Helpers ---

  function playMoveSound(posBefore, move, posAfter) {
    try {
      const S = window.ChessSound;
      if (S && typeof S.playForMove === "function") {
        S.playForMove(posBefore, move, posAfter);
      }
    } catch {
      // Never block rendering if audio fails
    }
  }

  function playUiSound() {
    try {
      const S = window.ChessSound;
      if (S && typeof S.move === "function") {
        S.move();
      }
    } catch {
      // Never block UI if audio fails
    }
  }

  // --- Session Storage Persistence ---

  function serializePos(p) {
    return {
      board: Array.from(p.board),
      turn: p.turn,
      castling: p.castling,
      ep: p.ep,
      halfmove: p.halfmove,
      fullmove: p.fullmove,
      wKing: p.wKing,
      bKing: p.bKing
    };
  }

  function deserializePos(raw) {
    return {
      board: new Int8Array(raw.board),
      turn: raw.turn,
      castling: raw.castling,
      ep: raw.ep,
      halfmove: raw.halfmove,
      fullmove: raw.fullmove,
      wKing: raw.wKing,
      bKing: raw.bKing
    };
  }

  function saveSession() {
    if (!gameStarted) return;
    try {
      const payload = {
        v: 1,
        gameStarted,
        gameOver,
        reviewMode,
        reviewIndex,
        analysisReady,
        userSide,
        opponentSide,
        viewAsSide,
        searchDepth,
        difficultyLabel,
        whitePoints,
        blackPoints,
        timeLimitMs,
        timeLabel,
        whiteTimeMs,
        blackTimeMs,
        timedOutSide,
        lastUserMoveMs,
        lastMove,
        positionCounts,
        pos: serializePos(pos),
        gameHistory: gameHistory.map(entry => ({
          move: entry.move,
          san: entry.san,
          moverSide: entry.moverSide,
          pos: serializePos(entry.pos),
          whitePoints: entry.whitePoints,
          blackPoints: entry.blackPoints,
          analysis: entry.analysis
        }))
      };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
      lastClockSaveAt = performance.now();
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }

  function restoreSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return false;

      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !data.gameStarted || !data.pos ||
          !Array.isArray(data.pos.board) || data.pos.board.length !== 64 ||
          !Array.isArray(data.gameHistory) || data.gameHistory.length === 0) {
        return false;
      }

      activeGameId++;
      stopPendingTurn();
      stopClock();
      G.cancelAnalysis();

      pos = deserializePos(data.pos);
      userSide = data.userSide === -1 ? -1 : 1;
      opponentSide = -userSide;
      viewAsSide = data.viewAsSide === -1 ? -1 : 1;
      searchDepth = data.searchDepth === 4 ? 4 : 2;
      difficultyLabel = typeof data.difficultyLabel === "string" ? data.difficultyLabel : "Easy";

      whitePoints = Number(data.whitePoints) || 0;
      blackPoints = Number(data.blackPoints) || 0;

      timeLimitMs = data.timeLimitMs === null ? null : Number(data.timeLimitMs);
      timeLabel = typeof data.timeLabel === "string" ? data.timeLabel : "No time";
      whiteTimeMs = Number(data.whiteTimeMs) || 0;
      blackTimeMs = Number(data.blackTimeMs) || 0;
      timedOutSide = Number(data.timedOutSide) || 0;
      lastUserMoveMs = Number(data.lastUserMoveMs) || 1500;

      lastMove = data.lastMove !== undefined ? data.lastMove : null;
      positionCounts = data.positionCounts && typeof data.positionCounts === "object"
        ? data.positionCounts
        : {};

      gameHistory = data.gameHistory.map(entry => ({
        move: entry.move,
        san: entry.san,
        moverSide: entry.moverSide,
        pos: deserializePos(entry.pos),
        whitePoints: Number(entry.whitePoints) || 0,
        blackPoints: Number(entry.blackPoints) || 0,
        analysis: entry.analysis || null
      }));

      gameStarted = true;
      gameOver = Boolean(data.gameOver);
      reviewMode = Boolean(data.reviewMode);
      reviewIndex = Math.max(0, Math.min(gameHistory.length - 1, Number(data.reviewIndex) || 0));
      analysisReady = Boolean(data.analysisReady);
      selectedSq = null;
      pendingPromotions = null;

      legalMovesCache = G.generateLegalMoves(pos);

      promoOverlay.classList.remove("open");
      difficultyOverlay.classList.remove("open");
      timeOverlay.classList.remove("open");

      metaBadgeEl.textContent = `${difficultyLabel} • ${timeLabel}`;

      if (gameOver) {
        openPostGameAnalysis(true, reviewIndex);
      } else {
        analysisPanel.classList.remove("open");
        clearArrows();
        startClock();
        updatePlayerBars();
        updateStatus();
        render();

        if (pos.turn === opponentSide) {
          triggerOpponentTurn();
        } else {
          userTurnStartTime = performance.now();
        }
      }

      return true;
    } catch {
      clearSession();
      return false;
    }
  }

  // --- Timers & Opponent Pacing ---

  function stopPendingTurn() {
    G.cancelSearch();
    if (thinkDelayTimer) {
      clearTimeout(thinkDelayTimer);
      thinkDelayTimer = null;
    }
    opponentThinking = false;
  }

  function stopClock() {
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function computeHumanThinkMs() {
    if (timeLimitMs === null) return 0;

    const botRemainingMs = opponentSide === 1 ? whiteTimeMs : blackTimeMs;
    if (botRemainingMs <= 0) return 0;

    if (botRemainingMs <= 3000) {
      return Math.round(180 + Math.random() * 240);
    }

    if (botRemainingMs < 15000) {
      const baseScramble = 240 + (botRemainingMs / 15000) * 650;
      const userInfluence = Math.min(lastUserMoveMs, 1200);
      const blended = baseScramble * 0.8 + userInfluence * 0.2;
      const jitter = 0.72 + Math.random() * 0.56;
      return Math.round(Math.min(1800, botRemainingMs * 0.22, blended * jitter));
    }

    const isBullet = timeLimitMs <= 60000;
    const isBlitz = timeLimitMs <= 300000;

    const divisor = isBullet ? 48 : isBlitz ? 52 : 58;
    const minMoveMs = isBullet ? 320 : isBlitz ? 650 : 950;
    const maxSingleMoveMs = isBullet ? 4200 : isBlitz ? 12000 : 20000;

    let phaseMult = 1.0;
    if (pos.fullmove <= 3) phaseMult = 0.45;
    else if (pos.fullmove <= 6) phaseMult = 0.72;

    if (legalMovesCache.length === 1) {
      phaseMult *= 0.4;
    }

    const baseFromClock = (botRemainingMs / divisor) * phaseMult;
    const clampedUserMs = Math.min(
      lastUserMoveMs,
      maxSingleMoveMs * 0.85,
      botRemainingMs * 0.14
    );
    const blended = baseFromClock * 0.72 + clampedUserMs * 0.28;

    const roll = Math.random();
    let variance;
    if (roll < 0.25) {
      variance = 0.45 + Math.random() * 0.35;
    } else if (
      roll < 0.85 ||
      legalMovesCache.length === 1 ||
      botRemainingMs < timeLimitMs * 0.2
    ) {
      variance = 0.80 + Math.random() * 0.45;
    } else {
      variance = 1.35 + Math.random() * 0.65;
    }

    const target = blended * variance;
    const ceiling = Math.min(maxSingleMoveMs, botRemainingMs * 0.20);
    return Math.round(Math.max(minMoveMs, Math.min(target, ceiling)));
  }

  function formatClock(ms) {
    if (!gameStarted) return "--:--";
    if (timeLimitMs === null) return "No time";
    const clamped = Math.max(0, ms);
    if (clamped === 0) return "00:00";
    if (clamped < 10000) {
      const secs = Math.floor(clamped / 1000);
      const tenths = Math.floor((clamped % 1000) / 100);
      return `00:0${secs}.${tenths}`;
    }
    const totalSec = Math.ceil(clamped / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatEval(evalWhite) {
    const mateCutoff = G.MATE_SCORE - 500;
    if (evalWhite > mateCutoff) {
      const plies = Math.max(1, G.MATE_SCORE - evalWhite);
      return `+M${Math.ceil(plies / 2)}`;
    }
    if (evalWhite < -mateCutoff) {
      const plies = Math.max(1, G.MATE_SCORE + evalWhite);
      return `-M${Math.ceil(plies / 2)}`;
    }
    const pawns = evalWhite / 100;
    if (Math.abs(pawns) < 0.05) return "0.0";
    return (pawns > 0 ? "+" : "") + pawns.toFixed(1);
  }

  function evalToBarPercent(evalWhite) {
    const mateCutoff = G.MATE_SCORE - 500;
    if (evalWhite > mateCutoff) return 98;
    if (evalWhite < -mateCutoff) return 2;
    const pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * evalWhite)) - 1);
    return Math.max(4, Math.min(96, pct));
  }

  function tagCssClass(tag) {
    if (!tag) return "tag-neutral";
    return "tag-" + tag.toLowerCase();
  }

  function dotCssClass(tag) {
    if (!tag) return "";
    return "dot-" + tag.toLowerCase();
  }

  function getDisplaySnapshot() {
    if (reviewMode && gameHistory[reviewIndex]) {
      return gameHistory[reviewIndex];
    }
    return {
      pos,
      move: lastMove,
      whitePoints,
      blackPoints,
      analysis: null
    };
  }

  function updatePlayerBars() {
    if (!gameStarted) {
      opponentLabelEl.textContent = "Opponent";
      userLabelEl.textContent = "You";
      opponentPointsEl.textContent = "Points: 0";
      userPointsEl.textContent = "Points: 0";
      opponentClockEl.textContent = "--:--";
      userClockEl.textContent = "--:--";
      opponentBarEl.classList.remove("active");
      userBarEl.classList.remove("active");
      opponentClockEl.classList.remove("low-time");
      userClockEl.classList.remove("low-time");
      return;
    }

    const snap = getDisplaySnapshot();
    const topSide = -viewAsSide;
    const bottomSide = viewAsSide;

    const topName = topSide === userSide ? "You" : "Opponent";
    const bottomName = bottomSide === userSide ? "You" : "Opponent";
    const topColor = topSide === 1 ? "White" : "Black";
    const bottomColor = bottomSide === 1 ? "White" : "Black";

    const topPts = topSide === 1 ? snap.whitePoints : snap.blackPoints;
    const bottomPts = bottomSide === 1 ? snap.whitePoints : snap.blackPoints;

    const topTime = topSide === 1 ? whiteTimeMs : blackTimeMs;
    const bottomTime = bottomSide === 1 ? whiteTimeMs : blackTimeMs;

    opponentLabelEl.textContent = `${topName} (${topColor})`;
    userLabelEl.textContent = `${bottomName} (${bottomColor})`;

    opponentPointsEl.textContent = `Points: ${topPts}`;
    userPointsEl.textContent = `Points: ${bottomPts}`;

    opponentClockEl.textContent = formatClock(topTime);
    userClockEl.textContent = formatClock(bottomTime);

    opponentBarEl.classList.toggle("active", !gameOver && pos.turn === topSide);
    userBarEl.classList.toggle("active", !gameOver && pos.turn === bottomSide);

    opponentClockEl.classList.toggle("low-time", timeLimitMs !== null && topTime <= 15000);
    userClockEl.classList.toggle("low-time", timeLimitMs !== null && bottomTime <= 15000);
  }

  function syncClock() {
    if (gameOver || timeLimitMs === null) return;
    const now = performance.now();
    const elapsed = now - lastClockTick;
    lastClockTick = now;

    if (pos.turn === 1) {
      whiteTimeMs = Math.max(0, whiteTimeMs - elapsed);
      if (whiteTimeMs === 0) {
        handleTimeout(1);
        return;
      }
    } else {
      blackTimeMs = Math.max(0, blackTimeMs - elapsed);
      if (blackTimeMs === 0) {
        handleTimeout(-1);
        return;
      }
    }

    updatePlayerBars();
    if (now - lastClockSaveAt >= 1000) {
      saveSession();
    }
  }

  function getOutcomeInfo() {
    if (timedOutSide !== 0) {
      const winner = timedOutSide === userSide ? "Opponent Wins" : "You Win!";
      return { title: winner, reason: "Time out" };
    }

    const inCheck = G.isInCheck(pos, pos.turn);
    if (legalMovesCache.length === 0) {
      if (inCheck) {
        const winner = -pos.turn === userSide ? "You Win!" : "Opponent Wins";
        return { title: winner, reason: "Checkmate" };
      }
      return { title: "Draw", reason: "Stalemate" };
    }

    if (pos.halfmove >= 100) return { title: "Draw", reason: "50-move rule" };
    if (G.isInsufficientMaterial(pos.board)) return { title: "Draw", reason: "Insufficient material" };
    if ((positionCounts[G.positionKey(pos)] || 0) >= 3) {
      return { title: "Draw", reason: "Threefold repetition" };
    }
    return { title: "Game Over", reason: "" };
  }

  function handleTimeout(flaggedSide) {
    timedOutSide = flaggedSide;
    gameOver = true;
    stopPendingTurn();
    stopClock();
    pendingPromotions = null;
    promoOverlay.classList.remove("open");
    updatePlayerBars();
    updateStatus();
    openPostGameAnalysis(false);
    saveSession();
  }

  function startClock() {
    stopClock();
    if (timeLimitMs === null) return;
    lastClockTick = performance.now();
    clockInterval = setInterval(syncClock, 100);
  }

  function openDifficultyOverlay() {
    activeGameId++;
    stopPendingTurn();
    stopClock();
    G.cancelAnalysis();
    clearSession();
    gameStarted = false;
    reviewMode = false;
    analysisPanel.classList.remove("open");
    clearArrows();
    pendingPromotions = null;
    promoOverlay.classList.remove("open");
    timeOverlay.classList.remove("open");
    difficultyOverlay.classList.add("open");
  }

  function selectDifficulty(depth, label) {
    pendingDifficulty = { depth, label };
    difficultyOverlay.classList.remove("open");
    timeOverlay.classList.add("open");
  }

  function startNewGame(depth, label, limitMs, limitLabel) {
    activeGameId++;
    stopPendingTurn();
    stopClock();
    G.cancelAnalysis();

    searchDepth = depth;
    difficultyLabel = label;
    timeLimitMs = limitMs;
    timeLabel = limitLabel;

    pos = G.createInitialPosition();
    userSide = Math.random() < 0.5 ? 1 : -1;
    opponentSide = -userSide;
    viewAsSide = userSide;

    whitePoints = 0;
    blackPoints = 0;
    whiteTimeMs = limitMs !== null ? limitMs : 0;
    blackTimeMs = limitMs !== null ? limitMs : 0;
    timedOutSide = 0;

    if (limitMs === null) lastUserMoveMs = 0;
    else if (limitMs <= 60000) lastUserMoveMs = 700;
    else if (limitMs <= 300000) lastUserMoveMs = 1800;
    else lastUserMoveMs = 2600;

    userTurnStartTime = pos.turn === userSide ? performance.now() : 0;

    selectedSq = null;
    lastMove = null;
    gameOver = false;
    gameStarted = true;
    reviewMode = false;
    reviewIndex = 0;
    analysisReady = false;
    pendingPromotions = null;

    promoOverlay.classList.remove("open");
    difficultyOverlay.classList.remove("open");
    timeOverlay.classList.remove("open");
    analysisPanel.classList.remove("open");
    clearArrows();

    gameHistory = [{
      move: null,
      san: null,
      moverSide: 0,
      pos: G.clonePosition(pos),
      whitePoints: 0,
      blackPoints: 0,
      analysis: { evalWhite: 0, tag: null, bestMove: null, bestMoveSan: null, cpLoss: 0, accuracy: 100 }
    }];

    positionCounts = {};
    positionCounts[G.positionKey(pos)] = 1;
    legalMovesCache = G.generateLegalMoves(pos);

    metaBadgeEl.textContent = `${difficultyLabel} • ${timeLabel}`;
    startClock();
    updatePlayerBars();
    updateStatus();
    render();
    saveSession();

    if (pos.turn === opponentSide) {
      triggerOpponentTurn();
    }
  }

  function commitMove(move) {
    syncClock();
    if (gameOver) return;

    const posBefore = G.clonePosition(pos);
    const moverSide = pos.turn;
    if (moverSide === userSide && userTurnStartTime > 0) {
      lastUserMoveMs = Math.max(200, performance.now() - userTurnStartTime);
    }

    const san = G.moveToSan(pos, move, legalMovesCache);

    const to = (move >> 6) & 63;
    const flag = (move >> 15) & 3;
    const captured = pos.board[to];
    let gained = 0;

    if (flag === 1) {
      gained = G.SCORE_POINTS[1];
    } else if (captured !== 0) {
      gained = G.SCORE_POINTS[captured > 0 ? captured : -captured];
    }

    if (moverSide === 1) whitePoints += gained;
    else blackPoints += gained;

    G.makeMove(pos, move, 0);
    playMoveSound(posBefore, move, pos);

    lastMove = move;
    selectedSq = null;

    gameHistory.push({
      move,
      san,
      moverSide,
      pos: G.clonePosition(pos),
      whitePoints,
      blackPoints,
      analysis: null
    });

    const key = G.positionKey(pos);
    positionCounts[key] = (positionCounts[key] || 0) + 1;
    legalMovesCache = G.generateLegalMoves(pos);

    checkGameEnd();
    if (gameOver) {
      stopClock();
      updatePlayerBars();
      updateStatus();
      openPostGameAnalysis(false);
      saveSession();
      return;
    }

    updatePlayerBars();
    updateStatus();
    render();
    saveSession();

    if (pos.turn === opponentSide) {
      triggerOpponentTurn();
    } else {
      userTurnStartTime = performance.now();
    }
  }

  function finishOpponentTurn(move, expectedGameId) {
    if (expectedGameId !== activeGameId || gameOver) return;
    opponentThinking = false;
    if (move !== null) {
      commitMove(move);
    } else {
      checkGameEnd();
      if (gameOver) {
        stopClock();
        updatePlayerBars();
        updateStatus();
        openPostGameAnalysis(false);
        saveSession();
      } else {
        updatePlayerBars();
        updateStatus();
        render();
      }
    }
  }

  function triggerOpponentTurn() {
    const currentGameId = activeGameId;
    const turnStart = performance.now();
    const targetThinkMs = computeHumanThinkMs();

    opponentThinking = true;
    updateStatus();

    const snapshot = { ...positionCounts };
    G.chooseMoveAsync(pos, searchDepth, snapshot, (move) => {
      if (currentGameId !== activeGameId || gameOver) return;

      const elapsed = performance.now() - turnStart;
      const remainingWait = Math.max(0, targetThinkMs - elapsed);

      if (remainingWait <= 0) {
        finishOpponentTurn(move, currentGameId);
      } else {
        thinkDelayTimer = setTimeout(() => {
          thinkDelayTimer = null;
          finishOpponentTurn(move, currentGameId);
        }, remainingWait);
      }
    });
  }

  function checkGameEnd() {
    if (legalMovesCache.length === 0) {
      gameOver = true;
      return;
    }
    if (pos.halfmove >= 100 ||
        G.isInsufficientMaterial(pos.board) ||
        (positionCounts[G.positionKey(pos)] || 0) >= 3) {
      gameOver = true;
    }
  }

  function updateStatus() {
    if (!gameStarted) {
      statusTextEl.textContent = "Ready";
      return;
    }

    if (gameOver) {
      const outcome = getOutcomeInfo();
      statusTextEl.textContent = outcome.reason
        ? `${outcome.reason} — ${outcome.title}`
        : outcome.title;
      return;
    }

    const turnName = pos.turn === 1 ? "White" : "Black";
    const inCheck = G.isInCheck(pos, pos.turn);

    if (pos.turn === userSide) {
      statusTextEl.textContent = inCheck ? `Your turn (${turnName}) — Check!` : `Your turn (${turnName})`;
    } else {
      statusTextEl.textContent = inCheck ? `Opponent's turn (${turnName}) — Check!` : `Opponent's turn (${turnName})`;
    }
  }

  // --- Post-Game Analysis & Step-by-Step Review ---

  function clearArrows() {
    arrowLayerEl.innerHTML = "";
  }

  function drawBestMoveArrow(fromSq, toSq) {
    clearArrows();
    if (fromSq === null || toSq === null || fromSq === toSq) return;

    const r1 = fromSq >> 3;
    const c1 = fromSq & 7;
    const r2 = toSq >> 3;
    const c2 = toSq & 7;

    const vr1 = viewAsSide === 1 ? r1 : 7 - r1;
    const vc1 = viewAsSide === 1 ? c1 : 7 - c1;
    const vr2 = viewAsSide === 1 ? r2 : 7 - r2;
    const vc2 = viewAsSide === 1 ? c2 : 7 - c2;

    const x1 = vc1 * 100 + 50;
    const y1 = vr1 * 100 + 50;
    const x2 = vc2 * 100 + 50;
    const y2 = vr2 * 100 + 50;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    const ux = dx / dist;
    const uy = dy / dist;
    const startX = x1 + ux * 18;
    const startY = y1 + uy * 18;
    const tipX = x2 - ux * 10;
    const tipY = y2 - uy * 10;
    const shaftEndX = tipX - ux * 24;
    const shaftEndY = tipY - uy * 24;

    const perpX = -uy;
    const perpY = ux;
    const headBase1X = shaftEndX + perpX * 18;
    const headBase1Y = shaftEndY + perpY * 18;
    const headBase2X = shaftEndX - perpX * 18;
    const headBase2Y = shaftEndY - perpY * 18;

    arrowLayerEl.innerHTML = `
      <line x1="${startX}" y1="${startY}" x2="${shaftEndX}" y2="${shaftEndY}"
            stroke="rgba(129, 182, 76, 0.85)" stroke-width="15" stroke-linecap="round" />
      <polygon points="${tipX},${tipY} ${headBase1X},${headBase1Y} ${headBase2X},${headBase2Y}"
               fill="rgba(129, 182, 76, 0.92)" />
    `;
  }

  function summarizeSide(side) {
    let sumAcc = 0;
    let count = 0;
    const counts = { Best: 0, Good: 0, Inaccuracy: 0, Mistake: 0, Blunder: 0 };

    for (let i = 1; i < gameHistory.length; i++) {
      const entry = gameHistory[i];
      if (entry.moverSide !== side || !entry.analysis) continue;
      count++;
      sumAcc += entry.analysis.accuracy;
      if (entry.analysis.tag === "Forced") counts.Best++;
      else if (counts[entry.analysis.tag] !== undefined) counts[entry.analysis.tag]++;
    }

    return {
      count,
      accuracy: count > 0 ? (sumAcc / count).toFixed(1) : "--",
      counts
    };
  }

  function renderCountPills(container, counts) {
    container.innerHTML = "";
    const items = [
      { label: "Best", val: counts.Best, color: "#81b64c" },
      { label: "Inacc", val: counts.Inaccuracy, color: "#f0c15c" },
      { label: "Mist", val: counts.Mistake, color: "#e6912c" },
      { label: "Blun", val: counts.Blunder, color: "#ca3431" }
    ];
    for (let i = 0; i < items.length; i++) {
      const span = document.createElement("span");
      span.className = "count-pill";
      span.style.borderLeft = `3px solid ${items[i].color}`;
      span.textContent = `${items[i].label} ${items[i].val}`;
      container.appendChild(span);
    }
  }

  function updateAccuracySummary() {
    const userColorName = userSide === 1 ? "White" : "Black";
    const oppColorName = opponentSide === 1 ? "White" : "Black";

    accUserLabelEl.textContent = `You (${userColorName})`;
    accOppLabelEl.textContent = `Opponent (${oppColorName})`;

    const uSum = summarizeSide(userSide);
    const oSum = summarizeSide(opponentSide);

    accUserValEl.textContent = uSum.count > 0 ? `${uSum.accuracy}%` : "--";
    accOppValEl.textContent = oSum.count > 0 ? `${oSum.accuracy}%` : "--";

    renderCountPills(accUserCountsEl, uSum.counts);
    renderCountPills(accOppCountsEl, oSum.counts);
  }

  function renderMoveList() {
    const prevScrollTop = moveListEl.scrollTop;
    moveListEl.innerHTML = "";

    if (gameHistory.length <= 1) {
      const empty = document.createElement("div");
      empty.className = "move-empty";
      empty.textContent = "No moves were played.";
      moveListEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (let i = 1; i < gameHistory.length; i += 2) {
      const moveNum = Math.ceil(i / 2);
      const row = document.createElement("div");
      row.className = "move-row";

      const numEl = document.createElement("span");
      numEl.className = "move-num";
      numEl.textContent = `${moveNum}.`;
      row.appendChild(numEl);

      row.appendChild(createMoveChip(i));
      if (i + 1 < gameHistory.length) {
        row.appendChild(createMoveChip(i + 1));
      } else {
        row.appendChild(document.createElement("span"));
      }

      fragment.appendChild(row);
    }

    moveListEl.appendChild(fragment);
    moveListEl.scrollTop = prevScrollTop;

    const activeChip = moveListEl.querySelector(".move-chip.active");
    if (activeChip) {
      const listRect = moveListEl.getBoundingClientRect();
      const chipRect = activeChip.getBoundingClientRect();
      if (chipRect.top < listRect.top) {
        moveListEl.scrollTop -= listRect.top - chipRect.top;
      } else if (chipRect.bottom > listRect.bottom) {
        moveListEl.scrollTop += chipRect.bottom - listRect.bottom;
      }
    }
  }

  function createMoveChip(plyIdx) {
    const entry = gameHistory[plyIdx];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `move-chip${plyIdx === reviewIndex ? " active" : ""}`;

    const label = document.createElement("span");
    label.textContent = entry.san;
    btn.appendChild(label);

    if (entry.analysis && entry.analysis.tag) {
      const dot = document.createElement("span");
      dot.className = `move-dot ${dotCssClass(entry.analysis.tag)}`;
      dot.title = entry.analysis.tag;
      btn.appendChild(dot);
    }

    btn.addEventListener("click", () => goToPly(plyIdx, true));
    return btn;
  }

  function updateReviewStepUI() {
    const maxPly = gameHistory.length - 1;
    firstBtn.disabled = reviewIndex <= 0;
    prevBtn.disabled = reviewIndex <= 0;
    nextBtn.disabled = reviewIndex >= maxPly;
    lastBtn.disabled = reviewIndex >= maxPly;

    const entry = gameHistory[reviewIndex];

    if (reviewIndex === 0 || !entry) {
      evalFillEl.style.width = "50%";
      evalScoreEl.textContent = "0.0";
      coachBadgeEl.className = "coach-badge tag-neutral";
      coachBadgeEl.textContent = "Start";
      coachMoveEl.textContent = "Starting position";
      coachDetailEl.textContent = maxPly > 0
        ? "Press ▶ or click any move below to step through the game."
        : "No moves to review.";
      clearArrows();
      return;
    }

    const moveNum = Math.ceil(reviewIndex / 2);
    const moverLabel = entry.moverSide === userSide ? "You" : "Opponent";
    const movePrefix = entry.moverSide === 1 ? `${moveNum}.` : `${moveNum}...`;
    coachMoveEl.textContent = `${movePrefix} ${entry.san} (${moverLabel})`;

    if (!entry.analysis) {
      evalFillEl.style.width = "50%";
      evalScoreEl.textContent = "...";
      coachBadgeEl.className = "coach-badge tag-neutral";
      coachBadgeEl.textContent = "Pending";
      coachDetailEl.textContent = "Evaluating move...";
      clearArrows();
      return;
    }

    const an = entry.analysis;
    evalFillEl.style.width = `${evalToBarPercent(an.evalWhite)}%`;
    evalScoreEl.textContent = formatEval(an.evalWhite);

    coachBadgeEl.className = `coach-badge ${tagCssClass(an.tag)}`;
    coachBadgeEl.textContent = an.tag;

    const showAlternative =
      an.bestMove !== null &&
      an.bestMove !== entry.move &&
      an.tag !== "Best" &&
      an.tag !== "Forced";

    if (an.tag === "Forced") {
      coachDetailEl.textContent = "Only legal move available.";
      clearArrows();
    } else if (an.tag === "Best") {
      coachDetailEl.textContent = "Strongest choice in this position.";
      clearArrows();
    } else if (showAlternative) {
      const lossText = an.cpLoss > 0 ? ` (−${(an.cpLoss / 100).toFixed(1)})` : "";
      coachDetailEl.textContent = `Better was ${an.bestMoveSan}${lossText}`;
      drawBestMoveArrow(an.bestMove & 63, (an.bestMove >> 6) & 63);
    } else {
      coachDetailEl.textContent = "Solid continuation.";
      clearArrows();
    }
  }

  function scrollToBoard() {
    const boardRect = boardEl.getBoundingClientRect();
    const panelRect = analysisPanel.getBoundingClientRect();
    const isStacked = panelRect.top >= boardRect.bottom - 10;
    if (isStacked) {
      opponentBarEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function goToPly(index, shouldScrollToBoard = false) {
    if (!reviewMode) return;
    reviewIndex = Math.max(0, Math.min(gameHistory.length - 1, index));
    updatePlayerBars();
    updateReviewStepUI();
    renderMoveList();
    render();
    saveSession();
    if (shouldScrollToBoard) {
      scrollToBoard();
    }
  }

  function openPostGameAnalysis(isRestore = false, initialIndex = null) {
    const currentGameId = activeGameId;
    reviewMode = true;
    reviewIndex = initialIndex !== null
      ? Math.max(0, Math.min(gameHistory.length - 1, initialIndex))
      : gameHistory.length - 1;
    selectedSq = null;

    const outcome = getOutcomeInfo();
    const totalFullMoves = Math.ceil((gameHistory.length - 1) / 2);
    resultTitleEl.textContent = outcome.title;
    resultSubtitleEl.textContent = `${outcome.reason} • ${totalFullMoves} move${totalFullMoves === 1 ? "" : "s"} • ${difficultyLabel} • ${timeLabel}`;

    analysisPanel.classList.add("open");
    updateAccuracySummary();
    updateReviewStepUI();
    renderMoveList();
    updatePlayerBars();
    render();

    const totalPlies = gameHistory.length - 1;
    const needsAnalysis = totalPlies > 0 && gameHistory.slice(1).some(e => !e.analysis);

    if (needsAnalysis) {
      analysisReady = false;
      analysisProgressEl.classList.add("active");
      analysisProgressFillEl.style.width = "0%";
      analysisProgressTextEl.textContent = `Analyzing game (0 / ${totalPlies})...`;

      G.analyzeGameAsync(
        gameHistory,
        (done, total) => {
          if (currentGameId !== activeGameId) return;
          const pct = Math.round((done / total) * 100);
          analysisProgressFillEl.style.width = `${pct}%`;
          analysisProgressTextEl.textContent = `Analyzing game (${done} / ${total})...`;
          updateAccuracySummary();
          updateReviewStepUI();
          renderMoveList();
        },
        () => {
          if (currentGameId !== activeGameId) return;
          analysisReady = true;
          analysisProgressEl.classList.remove("active");
          updateAccuracySummary();
          updateReviewStepUI();
          renderMoveList();
          saveSession();
        }
      );
    } else {
      analysisReady = true;
      analysisProgressEl.classList.remove("active");
    }

    if (!isRestore) {
      const boardRect = boardEl.getBoundingClientRect();
      const panelRect = analysisPanel.getBoundingClientRect();
      if (panelRect.top >= boardRect.bottom - 10) {
        analysisPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  }

  // --- Board Interaction & Rendering ---

  function openPromotionPicker(moves) {
    pendingPromotions = moves;
    promoChoicesEl.innerHTML = "";
    const isWhite = userSide === 1;

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const promoType = (m >> 12) & 7;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `promo-btn ${isWhite ? "white" : "black"}`;
      btn.textContent = G.GLYPHS[promoType];
      btn.addEventListener("click", () => {
        promoOverlay.classList.remove("open");
        pendingPromotions = null;
        commitMove(m);
      });
      promoChoicesEl.appendChild(btn);
    }

    promoOverlay.classList.add("open");
  }

  function handleSquareClick(sq) {
    if (gameOver || reviewMode || opponentThinking || pendingPromotions || pos.turn !== userSide) {
      return;
    }

    const clickedPiece = pos.board[sq];

    if (selectedSq !== null) {
      const matching = [];
      for (let i = 0; i < legalMovesCache.length; i++) {
        const m = legalMovesCache[i];
        if ((m & 63) === selectedSq && ((m >> 6) & 63) === sq) {
          matching.push(m);
        }
      }

      if (matching.length === 1) {
        commitMove(matching[0]);
        return;
      }
      if (matching.length > 1) {
        openPromotionPicker(matching);
        return;
      }
    }

    if (clickedPiece !== 0 && (userSide === 1 ? clickedPiece > 0 : clickedPiece < 0)) {
      selectedSq = selectedSq === sq ? null : sq;
    } else {
      selectedSq = null;
    }

    render();
  }

  function render() {
    boardEl.innerHTML = "";

    const snap = getDisplaySnapshot();
    const displayPos = snap.pos;
    const displayMove = snap.move;

    const selectedTargets = new Map();
    if (!reviewMode && selectedSq !== null) {
      for (let i = 0; i < legalMovesCache.length; i++) {
        const m = legalMovesCache[i];
        if ((m & 63) === selectedSq) {
          selectedTargets.set((m >> 6) & 63, m);
        }
      }
    }

    const checkedKingSq = G.isInCheck(displayPos, displayPos.turn)
      ? (displayPos.turn === 1 ? displayPos.wKing : displayPos.bKing)
      : -1;

    const lastFrom = displayMove !== null ? (displayMove & 63) : -1;
    const lastTo = displayMove !== null ? ((displayMove >> 6) & 63) : -1;

    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = viewAsSide === 1 ? vr : 7 - vr;
        const c = viewAsSide === 1 ? vc : 7 - vc;
        const sq = (r << 3) | c;

        const sqEl = document.createElement("div");
        const classes = ["square", (r + c) % 2 === 0 ? "light" : "dark"];

        if (sq === lastFrom || sq === lastTo) classes.push("last-move");
        if (!reviewMode && sq === selectedSq) classes.push("selected");
        if (sq === checkedKingSq) classes.push("in-check");

        const targetMove = selectedTargets.get(sq);
        if (targetMove !== undefined) {
          const isCapture = displayPos.board[sq] !== 0 || ((targetMove >> 15) & 3) === 1;
          classes.push(isCapture ? "legal-capture" : "legal-empty");
        }

        sqEl.className = classes.join(" ");
        sqEl.dataset.square = `${G.FILES[c]}${8 - r}`;

        if (vc === 0) {
          const rankLabel = document.createElement("span");
          rankLabel.className = "coord rank";
          rankLabel.textContent = 8 - r;
          sqEl.appendChild(rankLabel);
        }
        if (vr === 7) {
          const fileLabel = document.createElement("span");
          fileLabel.className = "coord file";
          fileLabel.textContent = G.FILES[c];
          sqEl.appendChild(fileLabel);
        }

        const p = displayPos.board[sq];
        if (p !== 0) {
          const pieceEl = document.createElement("span");
          pieceEl.className = `piece ${p > 0 ? "white" : "black"}`;
          pieceEl.textContent = G.GLYPHS[p > 0 ? p : -p];
          sqEl.appendChild(pieceEl);
        }

        sqEl.addEventListener("click", () => handleSquareClick(sq));
        boardEl.appendChild(sqEl);
      }
    }
  }

  // --- Event Listeners ---

  easyBtn.addEventListener("click", () => selectDifficulty(2, "Easy"));
  hardBtn.addEventListener("click", () => selectDifficulty(4, "Hard"));

  time1Btn.addEventListener("click", () =>
    startNewGame(pendingDifficulty.depth, pendingDifficulty.label, 60000, "1 min"));
  time5Btn.addEventListener("click", () =>
    startNewGame(pendingDifficulty.depth, pendingDifficulty.label, 300000, "5 min"));
  time10Btn.addEventListener("click", () =>
    startNewGame(pendingDifficulty.depth, pendingDifficulty.label, 600000, "10 min"));
  timeNoneBtn.addEventListener("click", () =>
    startNewGame(pendingDifficulty.depth, pendingDifficulty.label, null, "No time"));

  timeBackBtn.addEventListener("click", () => {
    timeOverlay.classList.remove("open");
    difficultyOverlay.classList.add("open");
  });

  newGameBtn.addEventListener("click", openDifficultyOverlay);
  playAgainBtn.addEventListener("click", openDifficultyOverlay);

  firstBtn.addEventListener("click", () => goToPly(0, true));
  prevBtn.addEventListener("click", () => goToPly(reviewIndex - 1, true));
  nextBtn.addEventListener("click", () => goToPly(reviewIndex + 1, true));
  lastBtn.addEventListener("click", () => goToPly(gameHistory.length - 1, true));

  flipBtn.addEventListener("click", () => {
    viewAsSide = -viewAsSide;
    updatePlayerBars();
    updateReviewStepUI();
    render();
    saveSession();
  });

  document.addEventListener("keydown", (e) => {
    if (!reviewMode) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToPly(reviewIndex - 1, true);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goToPly(reviewIndex + 1, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      goToPly(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      goToPly(gameHistory.length - 1, true);
    }
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.disabled || btn.classList.contains("promo-btn")) return;
    playUiSound();
  });

  window.addEventListener("pagehide", () => {
    if (gameStarted && !gameOver) syncClock();
    saveSession();
  });

  if (!restoreSession()) {
    updatePlayerBars();
    render();
  }
})();
