import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties,
} from 'react';
import { unlockAudioContext } from '../audio/audioContext';
import { listen, soundtrack } from '../audio/universe';
import { album, star, wishes, restart, visiting, createOwn } from '../config/wishes';
import { paint, story, type Phase } from '../scene/dream';
import '../styles/universe.css';
import { shortcake, wicks } from '../scene/shortcake';
const Ascent = lazy(() => import('./Ascent').catch(() => ({ default: () => <></> })));

function Ending({
  sealed,
  seal,
  replay,
}: {
  sealed: boolean;
  seal: () => void;
  replay?: () => void;
}) {
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sealed) return;
    let active = true;
    let link = '';
    story((blob) => {
      if (!active) return;
      const image = new File([blob], 'ulduz.png', { type: 'image/png' });
      setFile(image);
      link = URL.createObjectURL(image);
      setUrl(link);
    });
    return () => {
      active = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [sealed]);

  function reveal() {
    const el = scroll.current;
    if (!el) return;
    const edge = el.getBoundingClientRect().bottom;
    el.querySelectorAll('span').forEach((word) => {
      if (word.getBoundingClientRect().bottom < edge - 10) word.classList.add('read');
    });
  }

  useEffect(() => {
    if (sealed) return;
    const el = scroll.current!;
    const ready = setTimeout(
      () => {
        el.inert = false;
        reveal();
      },
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3500,
    );
    el.inert = true;
    return () => clearTimeout(ready);
  }, [sealed]);
  async function share() {
    if (!file) return;
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
  }
  return (
    <section className="ending">
      <h1
        className="star-title"
        aria-label={star()}
        style={{ fontSize: 'min(7dvh, ' + 140 / star().length + 'vw)' }}
      >
        {Array.from(star(), (ch, i) => (
          <span key={i} aria-hidden="true" style={{ animationDelay: 0.11 + i * 0.094 + 's' }}>
            {ch === ' ' ? '\u00a0' : ch}
          </span>
        ))}
      </h1>
      {sealed ? (
        <div className="ending-actions">
          {replay && <button onClick={replay}>Ən başa qayıt</button>}
          <button disabled={!url} onClick={share}>
            Şəkli paylaş və ya saxla
          </button>
          {visiting ? (
            <button onClick={createOwn}>Öz muzeyini yarat</button>
          ) : (
            <button
              onClick={() => {
                if (window.confirm('Şəkillər və yazılar silinsin?')) restart();
              }}
            >
              Sil və yenidən başla
            </button>
          )}
        </div>
      ) : (
        <div ref={scroll} className="letter" onScroll={reveal} tabIndex={0}>
          <small>Məktubu oxumaq üçün aşağı sürüşdür</small>
          {album.note.split('\n').map((line, i) => (
            <p key={i}>
              {line.split(' ').map((word, j) => (
                <span
                  key={j}
                  style={{
                    transitionDelay: Math.min(j * 85, 850) + Math.min(i * 180, 720) + 'ms',
                  }}
                >
                  {word}{' '}
                </span>
              ))}
            </p>
          ))}
          <button onClick={seal}>Məktubu möhürlə</button>
        </div>
      )}
    </section>
  );
}

export function Universe({
  goBack,
  replay: replayGift,
}: {
  goBack?: () => void;
  replay?: () => void;
}) {
  const sky = useRef<HTMLCanvasElement>(null);
  const cake = useRef<HTMLCanvasElement>(null);
  const model = useRef<ReturnType<typeof shortcake> | null>(null);
  const spin = useRef({
    angle: 0,
    target: 0,
    finger: -1,
    last: 0,
    tap: -1,
    origin: 0,
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>('passage');
  const [lit, setLit] = useState<number[]>([]);
  const [selected, select] = useState(-1);
  const [mic, setMic] = useState('off');
  const [sound] = useState(soundtrack);
  const [quiet] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const match = useRef({ id: -1, x: 180, y: 455, tilt: 0 });
  const [personal, write] = useState('');
  const [reading, setReading] = useState(0);
  const readAt = useRef(0);
  const [ended, setEnded] = useState(false);
  const [prompted, setPrompted] = useState(false);
  const playback = useRef(0);
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const area = field.current;
    if (!area || phase !== 'write') return;
    const fit = () => {
      area.style.height = '';
      if (area.scrollHeight > area.clientHeight)
        area.style.height = area.scrollHeight + 3 + 'px';
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [personal, phase]);
  const cancelMic = useRef<() => void>(() => {});
  const start = useRef(0);
  const lastHit = useRef(0);
  const finished = useRef(false);
  const showingCake = phase !== 'note' && phase !== 'sealed';
  useEffect(() => {
    if (!showingCake) return;
    if (!quiet) void import('./Ascent').catch(() => {});
    try {
      model.current = shortcake(cake.current!);
    } catch {
      model.current = null;
    }
    return () => {
      model.current?.dispose();
      model.current = null;
    };
  }, [showingCake, quiet]);
  useEffect(
    () => () => {
      cancelMic.current();
      playback.current++;
      sound.dispose();
    },
    [sound],
  );

  useEffect(() => {
    start.current = performance.now();
    if (phase === 'write') {
      spin.current.finger = -1;
      spin.current.target = 0;
      if (canvas.current) delete canvas.current.dataset.spinning;
    }
    if (phase === 'kindle') {
      const id = window.setTimeout(
        () => {
          lastHit.current = performance.now();
          setLit((prev) => [...prev, wishes.length]);
          setPhase('wish');
        },
        quiet ? 100 : 1430,
      );
      return () => clearTimeout(id);
    }
    const timer =
      phase === 'passage'
        ? setTimeout(() => setPhase('light'), quiet ? 360 : 6300)
        : phase === 'rise'
          ? setTimeout(() => setPhase('note'), quiet ? 450 : 6200)
          : 0;
    return () => clearTimeout(timer);
  }, [phase, quiet]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const back = sky.current!.getContext('2d')!;
    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
      back.canvas.width = el.width;
      back.canvas.height = el.height;
    }
    size();
    window.addEventListener('resize', size);
    let frame = 0;
    let prev = performance.now();
    let lastPaint = 0;
    function draw(now: number) {
      if (phase === 'rise' && now - start.current > 2200 && !quiet) return;
      const turn = spin.current;
      const resting =
        phase !== 'passage' &&
        phase !== 'rise' &&
        phase !== 'kindle' &&
        now - lastHit.current > 1200 &&
        turn.finger === -1 &&
        Math.abs(turn.angle) < 0.002 &&
        match.current.id === -1;
      if (resting && now - lastPaint < 31) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastPaint = now;
      const dt = Math.min(80, now - prev);
      prev = now;
      turn.angle += (turn.target - turn.angle) * (quiet ? 1 : 1 - Math.exp(-dt * 0.015));
      if (Math.abs(turn.angle) < 0.001) turn.angle = 0;
      if (match.current.id === -1) {
        match.current.x = 180;
        match.current.y = 455;
      }
      paint(
        back,
        ctx,
        model.current,
        turn,
        phase,
        lit,
        match.current,
        Math.max(0, now - start.current),
        now,
        lastHit.current,
        quiet,
      );
      frame = requestAnimationFrame(draw);
    }
    draw(performance.now());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', size);
    };
  }, [phase, lit, quiet]);

  useEffect(() => {
    if (phase !== 'light' || lit.length !== wishes.length || prompted || !ended) return;
    const timer = window.setTimeout(
      () => {
        setPrompted(true);
        sound.hush();
        setPhase('write');
      },
      Math.max(1150, 5100 - (performance.now() - readAt.current)),
    );
    return () => clearTimeout(timer);
  }, [ended, phase, lit, prompted, sound, reading]);

  function replay(i: number) {
    unlockAudioContext();
    select(i);
    const id = ++playback.current;
    readAt.current = performance.now();
    setReading(id);
    setEnded(false);
    void sound.play(i).finally(() => {
      if (playback.current === id) setEnded(true);
    });
  }
  function ignite(i: number) {
    if (spin.current.finger !== -1 && spin.current.tap !== i) return;
    if (
      phase !== 'light' ||
      lit.includes(i) ||
      i === wishes.length ||
      performance.now() - lastHit.current < 550
    )
      return;
    lastHit.current = performance.now();
    match.current.id = -1;
    setLit([...lit, i]);
    replay(i);
  }
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(rect.width / 360, rect.height / 600);
    return {
      x: 180 + (e.clientX - rect.left - rect.width / 2) / scale,
      y: 300 + (e.clientY - rect.top - rect.height / 2) / scale,
    };
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (phase !== 'light' || !e.isPrimary || match.current.id !== -1) return;
    unlockAudioContext();
    const { x, y } = point(e);
    const turn = spin.current;
    if (turn.finger !== -1) return;
    if (y > 154 && y < 414) {
      turn.tap =
        Math.abs(turn.angle) < 0.08
          ? wicks().findIndex(([a, b]) => Math.hypot(x - a, y - b) < 29)
          : -1;
      if (canvas.current) canvas.current.dataset.spinning = 'true';
      turn.finger = e.pointerId;
      turn.origin = turn.last = x;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (lit.length === wishes.length || Math.abs(turn.angle) > 0.08) return;
    if (Math.hypot(x - 180, y - 470) > 76) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    match.current.id = e.pointerId;
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const turn = spin.current;
    if (turn.finger === e.pointerId) {
      const { x } = point(e);
      if (Math.abs(x - turn.origin) > 7) turn.tap = -1;
      if (model.current) turn.target += (x - turn.last) * 0.023;
      turn.last = x;
      return;
    }
    const m = match.current;
    if (m.id !== e.pointerId) return;
    const { x, y } = point(e);
    const dx = x - m.x,
      dy = y - 26 - m.y;
    m.tilt = Math.max(-1, Math.min(1, dx / 15));
    // Sweep the segment, taking only its first eligible wick even on a dropped frame.
    let first = Infinity,
      index = -1;
    wicks().forEach(([a, b], i) => {
      if (lit.includes(i) || i === wishes.length) return;
      const t = Math.max(
        0,
        Math.min(1, ((a - m.x) * dx + (b - m.y) * dy) / (dx * dx + dy * dy || 1)),
      );
      if (t < first && Math.hypot(m.x + t * dx - a, m.y + t * dy - b) < 31) {
        first = t;
        index = i;
      }
    });
    m.x = x;
    m.y = y - 26;
    if (index >= 0) ignite(index);
  }
  function release(e: PointerEvent<HTMLCanvasElement>) {
    const turn = spin.current;
    if (turn.finger === e.pointerId) {
      if (e.type === 'pointerup' && turn.tap >= 0) {
        const [a, b] = wicks()[turn.tap],
          p = point(e);
        if (Math.hypot(p.x - a, p.y - b) < 30) ignite(turn.tap);
      }
      if (canvas.current) delete canvas.current.dataset.spinning;
      turn.finger = -1;
      turn.angle -= Math.round(turn.angle / (2 * Math.PI)) * 2 * Math.PI;
      turn.target = 0;
    }
    if (match.current.id === e.pointerId) match.current.id = -1;
  }
  function blow() {
    if (finished.current) return;
    finished.current = true;

    cancelMic.current();
    write('');
    setPhase('rise');
  }
  function openLetter() {
    setPrompted(true);
    sound.hush();
    setPhase('write');
  }
  function startMic() {
    cancelMic.current();
    setMic('pending');
    cancelMic.current = listen(blow, setMic, () => setMic('on'));
  }
  return (
    <main className="dream" data-phase={phase}>
      {goBack &&
        (phase === 'light' ||
          phase === 'sealed' ||
          phase === 'wish' ||
          phase === 'write') && (
          <button className="return-gift" onClick={goBack}>
            Hədiyyəyə qayıt
          </button>
        )}
      <canvas ref={sky} aria-hidden="true" />
      <canvas ref={cake} className="model" aria-hidden="true" />
      <canvas
        ref={canvas}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => {
          move(e);
          release(e);
        }}
        onPointerCancel={release}
        onLostPointerCapture={release}
        aria-hidden="true"
      />
      {phase === 'rise' && !quiet && (
        <Suspense fallback={null}>
          <Ascent />
        </Suspense>
      )}
      {phase === 'light' && (
        <>
          {selected >= 0 && (
            <div className="wish-stage">
              <div
                className="wish-paper"
                aria-live="polite"
                key={reading}
                style={{ '--pin': wicks()[selected][0] / 3.6 + '%' } as CSSProperties}
              >
                <p>
                  {wishes[selected].text.split(' ').map((word, j) => (
                    <span key={j} style={{ animationDelay: 0.24 + j * 0.092 + 's' }}>
                      {word}{' '}
                    </span>
                  ))}
                </p>
              </div>
              {wishes.map(
                (_, i) =>
                  lit.includes(i) &&
                  wishes[i].file && (
                    <button
                      key={i}
                      className="echo"
                      aria-pressed={selected === i}
                      aria-label={`${i + 1}-${i === 2 ? 'cü' : 'ci'} arzunu yenidən aç`}
                      style={{ left: wicks()[i][0] / 3.6 + '%' }}
                      onClick={() => replay(i)}
                    >
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 22 22"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                      >
                        <path d="M4 9a7.6 7.6 0 1 1 1 7M4 3v6h6" />
                        <path d="M10 8l5 3.5-5 3.5Z" fill="currentColor" stroke="none" />
                      </svg>
                    </button>
                  ),
              )}
            </div>
          )}
          {lit.length < wishes.length ? (
            <div className="instructions">
              Kibriti şama tərəf sürüşdür
              <small>
                {lit.some((i) => wishes[i]?.file)
                  ? 'Səsi təkrar dinləmək üçün ox işarəsinə toxun'
                  : 'Tortu çevirmək üçün yana sürüşdür'}
              </small>
            </div>
          ) : (
            <button className="write-next" onClick={openLetter}>
              Öz arzunu yaz
            </button>
          )}
          {wishes.map(
            (_, i) =>
              !lit.includes(i) && (
                <button className="wick-key" key={i} onClick={() => ignite(i)}>
                  {i + 1}-{i === 2 ? 'cü' : 'ci'} şamı yandır
                </button>
              ),
          )}
        </>
      )}
      {(phase === 'write' || phase === 'kindle') && (
        <div className="wish-entry" data-fold={phase === 'kindle'}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!personal.trim() || phase !== 'write') return;
              field.current?.blur();
              setPhase('kindle');
            }}
          >
            <label htmlFor="own-wish">Öz arzunu tut</label>
            <textarea
              id="own-wish"
              ref={field}
              maxLength={120}
              spellCheck={false}
              required
              autoComplete="off"
              value={personal}
              onChange={(e) => write(e.target.value.replace(/\s*\n+\s*/g, ' '))}
              placeholder="Arzunu bura yaz…"
            />
            <small>Arzun yalnız sənə qalır. · {personal.length}/120</small>
            <div>
              <button type="button" onClick={() => setPhase('light')}>
                Geri
              </button>
              <button disabled={!personal.trim()} type="submit">
                Şamımı yandır
              </button>
            </div>
          </form>
        </div>
      )}
      {phase === 'wish' && (
        <>
          <h1>İndi üfür</h1>
          <div className="blow" role="status">
            <span>
              {mic === 'denied'
                ? 'Mikrofona brauzer ayarlarından icazə ver.'
                : mic === 'timeout'
                  ? 'Üfürmə eşidilmədi. Yenidən cəhd et.'
                  : mic === 'error'
                    ? 'Mikrofonu və təhlükəsiz bağlantını yoxla.'
                    : mic === 'pending'
                      ? 'Mikrofona icazə ver'
                      : mic === 'on'
                        ? 'Mikrofona doğru üfür'
                        : 'Şamları söndürmək üçün mikrofonu aç'}
            </span>
            {mic !== 'pending' && mic !== 'on' && (
              <button onClick={startMic}>
                {mic === 'off' ? 'Mikrofonu aç' : 'Yenidən yoxla'}
              </button>
            )}
          </div>
        </>
      )}
      {(phase === 'note' || phase === 'sealed') && (
        <Ending
          replay={replayGift}
          sealed={phase === 'sealed'}
          seal={() => setPhase('sealed')}
        />
      )}
    </main>
  );
}
