import { getAudioContext, unlockAudioContext } from './audioContext';
import { lowerMusic } from './music';
import { wishes } from '../config/wishes';

export function soundtrack() {
  let voice: AudioBufferSourceNode | undefined;
  let load: AbortController | undefined;
  const sources = new Set<AudioScheduledSourceNode>();
  function stopVoice() {
    load?.abort();
    voice?.stop();
    voice = undefined;
  }

  function tone(ctx: AudioContext, hz: number, volume: number, duration: number) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const now = ctx.currentTime;
    osc.frequency.value = hz;
    amp.gain.value = 0;
    amp.gain.linearRampToValueAtTime(volume, now + 0.028);
    osc.connect(amp).connect(ctx.destination);
    sources.add(osc);
    osc.onended = () => {
      sources.delete(osc);
      osc.disconnect();
      amp.disconnect();
    };
    osc.start();
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.stop(now + duration);
  }

  async function play(index: number) {
    stopVoice();
    const ctx = getAudioContext();
    if (!ctx) return;
    const controller = (load = new AbortController());
    const timeout = setTimeout(() => controller.abort(), 4500);
    controller.signal.addEventListener('abort', () => clearTimeout(timeout), {
      once: true,
    });
    try {
      const file = wishes[index].file;
      if (file) {
        try {
          const data = await ctx.decodeAudioData(await file.arrayBuffer());
          if (controller.signal.aborted) return;
          const source = ctx.createBufferSource();
          source.buffer = data;
          const gain = ctx.createGain();
          const now = ctx.currentTime + 0.08;
          const fade = Math.min(0.055, data.duration / 3);
          gain.gain
            .setValueAtTime(0, now)
            .linearRampToValueAtTime(1, now + fade)
            .setValueAtTime(1, now + data.duration - fade)
            .linearRampToValueAtTime(0, now + data.duration);
          source.connect(gain).connect(ctx.destination);
          const restore = lowerMusic();
          const ended = new Promise<void>((resolve) => {
            source.onended = () => {
              restore();
              resolve();
              source.disconnect();
              gain.disconnect();
              if (voice === source) {
                voice = undefined;
              }
            };
          });
          try {
            source.start(now);
          } catch (error) {
            restore();
            source.disconnect();
            gain.disconnect();
            throw error;
          }
          voice = source;
          clearTimeout(timeout);
          await ended;
          return;
        } catch {
          /* Fall back to the chime. */
        }
      }
      if (controller === load) {
        tone(ctx, [587, 740, 880][index], 0.074, 1.65);
        tone(ctx, [880, 1109, 1318][index], 0.023, 1.12);
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  function hush() {
    load?.abort();
    load = undefined;
    stopVoice();
  }
  return {
    play,
    hush,
    dispose() {
      hush();
      for (const source of sources) {
        source.stop();
        source.disconnect();
      }
    },
  };
}

// Cancel also covers permission prompts that resolve after cancellation or unmount.
export function listen(
  blow: () => void,
  fallback: (status: 'denied' | 'timeout' | 'error') => void,
  ready: () => void,
) {
  unlockAudioContext();
  const restore = lowerMusic();
  let cancelled = false;
  let stream: MediaStream | undefined;
  let input: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let frame = 0;
  function stop() {
    restore();
    cancelled = true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    input?.disconnect();
    analyser?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
  }
  function fail(status: 'denied' | 'timeout' | 'error') {
    if (!cancelled) {
      stop();
      fallback(status);
    }
  }
  let timer = setTimeout(() => fail('timeout'), 30000);
  async function begin() {
    const ctx = getAudioContext();
    if (!ctx) throw Error();
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (cancelled) return stop();
    clearTimeout(timer);
    timer = setTimeout(() => fail('timeout'), 18000);
    ready();
    input = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    input.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let since = 0;
    function check(now: number) {
      analyser!.getByteTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += (sample - 128) ** 2;
      since = energy / samples.length > 105 ? since || now : 0;
      if (since && now - since > 220) {
        stop();
        blow();
      } else frame = requestAnimationFrame(check);
    }
    frame = requestAnimationFrame(check);
  }
  void begin().catch((error) => fail(error?.name === 'NotAllowedError' ? 'denied' : 'error'));
  return stop;
}
