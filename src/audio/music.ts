import { getAudioContext, unlockAudioContext } from './audioContext';

let track: HTMLAudioElement | undefined;
let volume: GainNode | undefined;
const quiet = new Set<symbol>();

function mix() {
  const level = quiet.size ? 0.18 : 1;
  if (volume) {
    volume.gain.setTargetAtTime(level, volume.context.currentTime, quiet.size ? 0.045 : 0.38);
  } else if (track) {
    track.volume = level;
  }
}

// Each playback or mic session can release only its own ducking request.
export function lowerMusic() {
  const id = Symbol();
  quiet.add(id);
  mix();
  return () => {
    if (quiet.delete(id)) mix();
  };
}

export function startMusic(file: File) {
  const url = URL.createObjectURL(file);
  const song = new Audio(url);
  track = song;
  song.loop = true;
  let source: MediaElementAudioSourceNode | undefined;
  function play() {
    if (song.paused)
      void song.play().catch(() => {
        /* Retry on the next gesture. */
      });
  }
  function activate() {
    if (!source || getAudioContext()?.state !== 'running') unlockAudioContext();
    const ctx = getAudioContext();
    if (ctx && !source) {
      // Mobile Safari may ignore HTMLMediaElement.volume.
      try {
        source = ctx.createMediaElementSource(song);
        volume = ctx.createGain();
        source.connect(volume).connect(ctx.destination);
        song.volume = 1;
        mix();
      } catch {
        mix();
      }
    }
    play();
  }
  const gestures = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
  for (const event of gestures) window.addEventListener(event, activate, true);
  activate();
  return () => {
    for (const event of gestures) window.removeEventListener(event, activate, true);
    song.pause();
    source?.disconnect();
    volume?.disconnect();
    song.removeAttribute('src');
    song.load();
    URL.revokeObjectURL(url);
    volume = track = undefined;
    quiet.clear();
  };
}
