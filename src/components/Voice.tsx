import { AudioUpload } from './AudioUpload';
import { isMp3, maxVoice } from '../audio/mp3';
import { msg } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { lowerMusic } from '../audio/music';

const rate = 16000;
const seconds = 6;

// Decode once and keep a six-second mono WAV for playback on a different browser.
async function voiceFile(blob: Blob) {
  if (!blob.size || blob.size > maxVoice) throw Error();
  const ctx = new OfflineAudioContext(1, rate * seconds, rate);
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  const length = Math.min(seconds * rate, audio.length);
  if (length < rate * 0.18) throw Error();
  const bytes = new ArrayBuffer(44 + 2 * length);
  const view = new DataView(bytes);
  function tag(at: number, label: string) {
    for (let i = 0; i < label.length; i++) view.setUint8(at + i, label.charCodeAt(i));
  }
  tag(0, 'RIFF');
  view.setUint32(4, 36 + 2 * length, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, length * 2, true);
  const samples = audio.getChannelData(0);
  for (let i = 0; i < length; i++)
    view.setInt16(44 + 2 * i, Math.min(1, Math.max(-1, samples[i])) * 32767, true);
  return new File([bytes], 'dilek.wav', { type: 'audio/wav' });
}

export function Voice({
  file,
  change,
  lock,
}: {
  file?: File;
  change: (file?: File) => void;
  lock: (busy: boolean) => void;
}) {
  const [mode, set] = useState<'idle' | 'asking' | 'recording' | 'processing'>('idle');
  const [left, tick] = useState(seconds);
  const [error, report] = useState('');
  const player = useRef<HTMLAudioElement>(null);
  const stop = useRef(() => {});
  const generation = useRef(0);
  const release = useRef(() => {});
  const busy = mode !== 'idle';
  useEffect(
    () => () => {
      generation.current++;
      stop.current();
      release.current();
    },
    [],
  );
  useEffect(() => {
    if (!file || !player.current) return;
    const src = URL.createObjectURL(file);
    player.current.src = src;
    return () => {
      URL.revokeObjectURL(src);
      release.current();
    };
  }, [file, busy]);
  function idle() {
    set('idle');
    lock(false);
    release.current();
  }
  async function finish(blob: Blob, id: number, fromUpload = false) {
    if (id !== generation.current) return;
    lock(true);
    set('processing');
    report('');
    try {
      if (
        fromUpload &&
        blob instanceof File &&
        (blob.size > maxVoice || !(await isMp3(blob)))
      ) {
        if (id === generation.current)
          report(msg(blob.size > maxVoice ? 'voiceLimit' : 'invalidMp3'));
        return;
      }
      const voice = await voiceFile(blob);
      if (id === generation.current) change(voice);
    } catch {
      if (id === generation.current) report(msg('badAudio'));
    } finally {
      if (id === generation.current) idle();
    }
  }
  async function record() {
    if (busy) return;
    const id = ++generation.current;
    lock(true);
    set('asking');
    report('');
    let stream: MediaStream | undefined;
    const close = () => stream?.getTracks().forEach((track) => track.stop());
    stop.current = () => {
      generation.current++;
      close();
    };
    try {
      if (!window.MediaRecorder) throw Error();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== generation.current) {
        close();
        return;
      }
      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      release.current = lowerMusic();
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      const began = performance.now();
      const end = () => {
        if (recorder.state !== 'inactive') recorder.stop();
        close();
      };
      stop.current = end;
      let limit = 0,
        clock = 0;
      const cleanup = () => {
        clearTimeout(limit);
        clearInterval(clock);
        close();
        release.current();
      };
      recorder.onstop = () => {
        cleanup();
        void finish(new Blob(parts, { type: recorder.mimeType }), id);
      };
      recorder.onerror = () => {
        cleanup();
        if (id === generation.current) {
          generation.current++;
          idle();
          report(msg('interrupted'));
        }
      };
      recorder.start();
      tick(seconds);
      set('recording');
      limit = window.setTimeout(end, seconds * 1000);
      clock = window.setInterval(
        () => tick(Math.max(0, Math.ceil(seconds - (performance.now() - began) / 1000))),
        150,
      );
      stop.current = () => {
        end();
        cleanup();
      };
    } catch {
      close();
      if (id !== generation.current) return;
      idle();
      report(msg('noMic'));
    }
  }
  return (
    <section className="voice">
      {!file && !busy && <p className="voice-caption">{msg('voiceOption')}</p>}
      {file && !busy && (
        <audio
          controls
          ref={player}
          onPlay={() => {
            release.current();
            release.current = lowerMusic();
          }}
          onPause={() => release.current()}
          onEnded={() => release.current()}
        />
      )}
      {busy ? (
        <button
          className="plain sound-action"
          data-mode={mode}
          type="button"
          disabled={mode === 'processing'}
          onClick={() => {
            stop.current();
            if (mode === 'asking') idle();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />
          </svg>
          {mode === 'asking'
            ? msg('permission')
            : mode === 'processing'
              ? msg('audioBusy')
              : msg('stop', left)}
        </button>
      ) : (
        <>
          <button type="button" className="sound-action record plain" onClick={record}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="7" y="2" width="7" height="13" rx="3.5" />
              <path d="M3 11a7.5 7.5 0 0 0 15 0m-7.5 7.5V22M7 22h7M19 3v6m-3-3h6" />
            </svg>
            {file ? msg('again') : msg('record')}
          </button>
          {file ? (
            <button className="plain" type="button" onClick={() => change()}>
              {msg('deleteAudio')}
            </button>
          ) : (
            <AudioUpload onFile={(f) => void finish(f, ++generation.current, true)} />
          )}
        </>
      )}
      {file && !busy && <p className="hint">{msg('recordHint')}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
