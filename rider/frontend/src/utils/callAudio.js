let activeCtx = null;
let masterGainNode = null;
let loopTimer = null;
let voiceTimer = null;
let vibrateTimer = null;
let tuneMuted = false;

function clearTimers() {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
  if (voiceTimer) {
    clearTimeout(voiceTimer);
    clearInterval(voiceTimer);
    voiceTimer = null;
  }
  if (vibrateTimer) {
    clearInterval(vibrateTimer);
    vibrateTimer = null;
  }
}

function stopSpeech() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function stopCallTone() {
  clearTimers();
  stopSpeech();
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
  masterGainNode = null;
  if (activeCtx) {
    const ctx = activeCtx;
    activeCtx = null;
    ctx.close().catch(() => {});
  }
}

export function setCallerTuneMuted(muted) {
  tuneMuted = Boolean(muted);
  if (masterGainNode && activeCtx) {
    masterGainNode.gain.setTargetAtTime(tuneMuted ? 0 : 1, activeCtx.currentTime, 0.04);
  }
  if (tuneMuted) stopSpeech();
}

export function isCallerTuneMuted() {
  return tuneMuted;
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

// Soft marimba / electric-piano note with gentle low-pass warmth
function playWarmNote(ctx, dest, freq, startAt, duration, peak = 0.09) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.exponentialRampToValueAtTime(peak, startAt + 0.028);
  env.gain.exponentialRampToValueAtTime(peak * 0.42, startAt + Math.min(0.22, duration * 0.45));
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, startAt);
  filter.frequency.exponentialRampToValueAtTime(620, startAt + duration);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startAt);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startAt);

  const overtone = ctx.createGain();
  overtone.gain.setValueAtTime(0.18, startAt);

  osc1.connect(filter);
  osc2.connect(overtone);
  overtone.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc1.start(startAt);
  osc2.start(startAt);
  osc1.stop(startAt + duration + 0.04);
  osc2.stop(startAt + duration + 0.04);
}

// Warm breathing harmonic pad chord underneath the RideFlow melody
function playSoftPad(ctx, dest, freqs, startAt, duration, peak = 0.024) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(peak, startAt + 0.45);
  env.gain.setValueAtTime(peak * 0.9, startAt + duration - 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(640, startAt);
  filter.connect(env);
  env.connect(dest);

  freqs.forEach((hz) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, startAt);
    osc.connect(filter);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.06);
  });
}

function speakRideFlowGreeting(targetRole = 'captain') {
  if (tuneMuted || typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const who = targetRole === 'captain' ? 'your Sarathi' : 'your Yatri';
    const utter = new SpeechSynthesisUtterance(
      `Welcome to RideFlow. Please stay on the line while we connect you safely to ${who}.`
    );
    const voices = window.speechSynthesis.getVoices?.() || [];
    const preferred =
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /en-(GB|US)/i.test(v.lang));
    if (preferred) utter.voice = preferred;
    utter.lang = preferred?.lang || 'en-IN';
    utter.rate = 0.94;
    utter.pitch = 1.0;
    utter.volume = 0.82;
    window.speechSynthesis.speak(utter);
  } catch {
    // Melody continues seamlessly even if speech synthesis is blocked
  }
}

// Original RideFlow branded melodic caller tune + calm voice greeting (zero waiting "trring… trring…")
export function startRingback({ targetRole = 'captain' } = {}) {
  stopCallTone();
  const ctx = getAudioContext();
  if (!ctx) return;
  activeCtx = ctx;

  const master = ctx.createGain();
  master.gain.setValueAtTime(tuneMuted ? 0 : 1, ctx.currentTime);
  master.connect(ctx.destination);
  masterGainNode = master;

  // Fmaj7 -> G6 -> Em7 -> Am7 soothing urban-mobility motif (6.4s loop)
  const bars = [
    { pad: [174.61, 220.0, 261.63, 329.63], arp: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0] },
    { pad: [196.0, 246.94, 293.66, 329.63], arp: [392.0, 493.88, 587.33, 659.25, 587.33, 493.88] },
    { pad: [164.81, 196.0, 246.94, 293.66], arp: [329.63, 392.0, 493.88, 587.33, 493.88, 392.0] },
    { pad: [220.0, 261.63, 329.63, 392.0], arp: [440.0, 523.25, 659.25, 783.99, 659.25, 523.25] },
  ];

  const barLen = 1.6;
  const playLoop = () => {
    if (!activeCtx || activeCtx !== ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const base = ctx.currentTime + 0.04;
    bars.forEach((bar, bIdx) => {
      const start = base + bIdx * barLen;
      playSoftPad(ctx, master, bar.pad, start, barLen + 0.12, 0.022);
      bar.arp.forEach((hz, nIdx) => {
        playWarmNote(ctx, master, hz, start + nIdx * (barLen / 6), 0.52, nIdx === 0 ? 0.088 : 0.068);
      });
    });
  };

  playLoop();
  loopTimer = setInterval(playLoop, 6400);

  // Calm RideFlow voice line after intro shimmer, repeats softly every ~13s while ringing
  const triggerVoice = () => {
    if (!activeCtx || activeCtx !== ctx || tuneMuted) return;
    speakRideFlowGreeting(targetRole);
  };
  voiceTimer = setTimeout(() => {
    triggerVoice();
    voiceTimer = setInterval(triggerVoice, 13000);
  }, 1100);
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
