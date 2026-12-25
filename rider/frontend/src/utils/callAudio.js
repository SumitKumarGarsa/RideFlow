let activeCtx = null;
let loopTimer = null;
let vibrateTimer = null;

function clearTimers() {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
  if (vibrateTimer) {
    clearInterval(vibrateTimer);
    vibrateTimer = null;
  }
}

export function stopCallTone() {
  clearTimers();
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
  if (activeCtx) {
    const ctx = activeCtx;
    activeCtx = null;
    ctx.close().catch(() => {});
  }
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

function schedulePulse(ctx, freqs, startAt, duration, peakGain) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startAt);
  master.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.025);
  master.gain.setValueAtTime(peakGain, Math.max(startAt + 0.03, startAt + duration - 0.035));
  master.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  master.connect(ctx.destination);

  freqs.forEach((hz) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, startAt);
    osc.connect(master);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.02);
  });
}

// Soft double-pulse outgoing ringback heard by the caller ("trring… trring…")
export function startRingback() {
  stopCallTone();
  const ctx = getAudioContext();
  if (!ctx) return;
  activeCtx = ctx;

  const playBurst = () => {
    if (!activeCtx || activeCtx !== ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    schedulePulse(ctx, [425], now, 0.38, 0.08);
    schedulePulse(ctx, [425], now + 0.56, 0.38, 0.08);
  };

  playBurst();
  loopTimer = setInterval(playBurst, 3000);
}

// Clear telephone ringtone + mobile vibration for incoming calls
export function startRingtone() {
  stopCallTone();
  const ctx = getAudioContext();
  if (ctx) {
    activeCtx = ctx;
    const playBurst = () => {
      if (!activeCtx || activeCtx !== ctx) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      schedulePulse(ctx, [440, 554.37], now, 0.42, 0.16);
      schedulePulse(ctx, [440, 554.37], now + 0.56, 0.42, 0.16);
    };
    playBurst();
    loopTimer = setInterval(playBurst, 2600);
  }

  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    const buzz = () => {
      try {
        navigator.vibrate([400, 160, 400, 1600]);
      } catch {
        // ignore
      }
    };
    buzz();
    vibrateTimer = setInterval(buzz, 2600);
  }
}

export function resumeCallTone() {
  if (activeCtx && activeCtx.state === 'suspended') {
    activeCtx.resume().catch(() => {});
  }
}
