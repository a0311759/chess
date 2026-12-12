(function (global) {
  "use strict";

  let audioCtx = null;
  let muted = false;

  function getContext() {
    try {
      if (!audioCtx) {
        const AudioContext = global.AudioContext || global.webkitAudioContext;
        if (!AudioContext) return null;
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playWoodTap({
    thudStart = 200,
    thudEnd = 60,
    thudVol = 0.4,
    clickStart = 900,
    clickEnd = 250,
    clickVol = 0.18,
    delay = 0
  } = {}) {
    if (muted) return;
    const ctx = getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime + delay;

      // 1. Low wooden thud body
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(thudStart, now);
      osc.frequency.exponentialRampToValueAtTime(thudEnd, now + 0.06);

      gain.gain.setValueAtTime(thudVol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.07);

      // 2. Short high click impact
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();

      clickOsc.type = "sine";
      clickOsc.frequency.setValueAtTime(clickStart, now);
      clickOsc.frequency.exponentialRampToValueAtTime(clickEnd, now + 0.015);

      clickGain.gain.setValueAtTime(clickVol, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);

      clickOsc.start(now);
      clickOsc.stop(now + 0.02);
    } catch {
      // Never allow audio failure to interrupt gameplay
    }
  }

  const ChessSound = {
    move() {
      playWoodTap();
    },

    capture() {
      playWoodTap({
        thudStart: 175,
        thudEnd: 50,
        thudVol: 0.5,
        clickStart: 1100,
        clickEnd: 280,
        clickVol: 0.26
      });
    },

    castle() {
      playWoodTap({ delay: 0 });
      playWoodTap({ thudStart: 220, clickStart: 980, delay: 0.085 });
    },

    playForMove(posBefore, move) {
      try {
        const to = (move >> 6) & 63;
        const flag = (move >> 15) & 3;
        const isCapture =
          (posBefore && posBefore.board && posBefore.board[to] !== 0) ||
          flag === 1;

        if (flag === 2 || flag === 3) {
          this.castle();
        } else if (isCapture) {
          this.capture();
        } else {
          this.move();
        }
      } catch {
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
