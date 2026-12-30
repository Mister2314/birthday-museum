import { useEffect, useRef, useState } from 'react';
import { lowerMusic } from '../audio/music';

const rate = 16000;
const seconds = 6;

// Decode once and keep a six-second mono WAV for playback on a different browser.
async function voiceFile(blob: Blob) {
  if (!blob.size || blob.size > 10 * 1024 * 1024) throw Error();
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
  async function finish(blob: Blob, id: number) {
    if (id !== generation.current) return;
    lock(true);
    set('processing');
    report('');
    try {
      const voice = await voiceFile(blob);
      if (id === generation.current) change(voice);
    } catch {
      if (id === generation.current)
        report('Səs oxunmadı. Yenidən yaz və ya yalnız mətnlə davam et.');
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
          report('Səs yazısı yarımçıq qaldı. Yenidən yoxla.');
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
      report('Mikrofon açılmadı. İcazəni yoxla, səs faylı seç və ya mətnlə davam et.');
    }
  }
  return (
    <section className="voice">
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
          className="plain"
          type="button"
          disabled={mode === 'processing'}
          onClick={() => {
            stop.current();
            if (mode === 'asking') idle();
          }}
        >
          {mode === 'asking'
            ? 'İcazə gözlənilir · Ləğv et'
            : mode === 'processing'
              ? 'Səs hazırlanır…'
              : 'Yazını bitir · ' + left + ' san'}
        </button>
      ) : (
        <>
          <button type="button" className="record plain" onClick={record}>
            {file ? 'Yenidən yaz' : 'Diləyini səslə yaz · 6 san'}
          </button>
          {file ? (
            <button className="plain" type="button" onClick={() => change()}>
              Səsi sil
            </button>
          ) : (
            <label className="file-row">
              Səs faylı seç
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void finish(f, ++generation.current);
                }}
              />
            </label>
          )}
        </>
      )}
      <p className="hint">
        Səsini yazsan, dostun şamı yandıranda diləyi sənin səsinlə də eşidəcək. Yazının ilk 6
        saniyəsi saxlanır.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
