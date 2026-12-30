export type SharedAudioState = AudioContextState | 'unavailable';

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

let sharedContext: AudioContext | null = null;

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const AudioCtx =
    window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;

  if (!AudioCtx) {
    return null;
  }

  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

export function getAudioContext(): AudioContext | null {
  return sharedContext;
}

export function getAudioState(): SharedAudioState {
  if (!sharedContext) {
    return 'unavailable';
  }
  return sharedContext.state;
}

/**
 * Must be called synchronously inside a real user gesture (`pointerdown`, `click`,
 * or key activation) so iOS Safari unlocks WebKit audio hardware reliably.
 */
export function unlockAudioContext(): SharedAudioState {
  if (!sharedContext || sharedContext.state === 'closed') {
    sharedContext = createAudioContext();
  }

  const ctx = sharedContext;
  if (!ctx) {
    return 'unavailable';
  }

  const currentState = ctx.state as string;
  if (currentState === 'suspended' || currentState === 'interrupted') {
    try {
      const resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') {
        resumePromise.catch(() => undefined);
      }
    } catch {
      // Never block UI if resume throws on restricted mobile browsers
    }
  }

  // Play a silent 1-sample buffer to wake iOS Safari audio output
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    source.onended = () => {
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors after teardown
      }
    };
  } catch {
    // Silent fallback
  }

  return ctx.state;
}

/**
 * Short (~210ms) filtered white-noise paper rip at low gain.
 * Fails silently when audio is unavailable, not yet running, or throws.
 */
export function playTicketTearSound(): void {
  const ctx = sharedContext;
  if (!ctx || ctx.state !== 'running') {
    return;
  }

  try {
    const duration = 0.21;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Subtle modulated noise evokes crisp dry paper fiber tearing
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      const fiberRipple =
        0.72 + 0.28 * Math.sin(t * Math.PI * 19) * Math.cos(t * Math.PI * 7.5);
      const grain = Math.random() * 2 - 1;
      data[i] = grain * fiberRipple;
    }

    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(420, now);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1550, now);
    bandpass.frequency.exponentialRampToValueAtTime(720, now + duration);
    bandpass.Q.setValueAtTime(1.15, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.012);
    gain.gain.setValueAtTime(0.085, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(highpass);
    highpass.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);

    source.start(now);
    source.stop(now + duration + 0.02);

    source.onended = () => {
      try {
        source.disconnect();
        highpass.disconnect();
        bandpass.disconnect();
        gain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };
  } catch {
    // Fail silently
  }
}
