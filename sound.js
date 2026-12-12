

(function (global) {
  "use strict";

  let audioCtx = null;
  let muted = false;

  function getContext() {
    if (!audioCtx) {
      const AudioContext = global.AudioContext || global.webkitAudioContext;
      if (!AudioContext) return null;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone({
    type = "sine",
    freqStart = 440,
    freqEnd = null,
    duration = 0.08,
    volume = 0.2,
    delay = 0
  }) {
    if (muted) return;
    const ctx = getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  const ChessSound = {
    // Crisp wooden-style tap for normal moves
    move() {
      playTone({ type: "triangle", freqStart: 220, freqEnd: 110, duration: 0.065, volume: 0.25 });
    },

    // Heavier punchy thud for captures
    capture() {
      playTone({ type: "sawtooth", freqStart: 180, freqEnd: 65, duration: 0.09, volume: 0.22 });
      playTone({ type: "triangle", freqStart: 320, freqEnd: 140, duration: 0.05, volume: 0.15, delay: 0.015 });
    },

    // Double-tap for castling (King + Rook)
    castle() {
      playTone({ type: "triangle", freqStart: 210, freqEnd: 120, duration: 0.06, volume: 0.22, delay: 0 });
      playTone({ type: "triangle", freqStart: 260, freqEnd: 140, duration: 0.065, volume: 0.22, delay: 0.08 });
    },

    // Sharp alert ping for check
    check() {
      playTone({ type: "sine", freqStart: 660, freqEnd: 880, duration: 0.12, volume: 0.22 });
      playTone({ type: "triangle", freqStart: 440, freqEnd: 587, duration: 0.12, volume: 0.15, delay: 0.04 });
    },

    // Ascending chime for pawn promotion
    promote() {
      playTone({ type: "sine", freqStart: 523.25, duration: 0.09, volume: 0.2, delay: 0 });
      playTone({ type: "sine", freqStart: 659.25, duration: 0.09, volume: 0.2, delay: 0.07 });
      playTone({ type: "sine", freqStart: 783.99, duration: 0.14, volume: 0.22, delay: 0.14 });
    },

    // Soft two-note chime when a new game starts
    gameStart() {
      playTone({ type: "sine", freqStart: 392.0, duration: 0.1, volume: 0.18, delay: 0 });
      playTone({ type: "sine", freqStart: 523.25, duration: 0.16, volume: 0.2, delay: 0.09 });
    },

    // Victory / defeat / draw chord for game over
    gameEnd(won = true) {
      if (won) {
        playTone({ type: "sine", freqStart: 523.25, duration: 0.15, volume: 0.2, delay: 0 });
        playTone({ type: "sine", freqStart: 659.25, duration: 0.15, volume: 0.2, delay: 0.1 });
        playTone({ type: "sine", freqStart: 783.99, duration: 0.28, volume: 0.22, delay: 0.2 });
      } else {
        playTone({ type: "triangle", freqStart: 392.0, duration: 0.16, volume: 0.2, delay: 0 });
        playTone({ type: "triangle", freqStart: 349.23, duration: 0.16, volume: 0.2, delay: 0.12 });
        playTone({ type: "triangle", freqStart: 293.66, duration: 0.3, volume: 0.22, delay: 0.24 });
      }
    },

    // Helper: automatically picks the right sound for a move
    playForMove(posBefore, move, posAfter) {
      const to = (move >> 6) & 63;
      const promo = (move >> 12) & 7;
      const flag = (move >> 15) & 3;
      const isCapture = posBefore.board[to] !== 0 || flag === 1;

      if (global.ChessGame && global.ChessGame.isInCheck(posAfter, posAfter.turn)) {
        this.check();
      } else if (promo) {
        this.promote();
      } else if (flag === 2 || flag === 3) {
        this.castle();
      } else if (isCapture) {
        this.capture();
      } else {
        this.move();
      }
    },

    setMuted(value) {
      muted = Boolean(value);
    },

    isMuted() {
      return muted;
    }
  };

  global.ChessSound = ChessSound;
})(window);
