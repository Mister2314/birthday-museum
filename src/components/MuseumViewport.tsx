import { album, visiting, restart } from '../config/wishes';
import { PhotoForm } from './Setup';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EXHIBITS,
  loadCleanedExhibits,
  saveCleanedExhibits,
} from '../config/museumConfig.ts';
import { MuseumScene } from '../scene/MuseumScene.ts';
import type { ExhibitConfig, ProximityTarget } from '../types/museum.ts';
import { MuseumHUD } from './MuseumHUD.tsx';
import '../styles/museum.css';

const debug = import.meta.env.DEV && new URLSearchParams(location.search).has('debug');

interface MuseumViewportProps {
  phase: 'ticket' | 'opening' | 'museum';
  onPrepared: () => void;
  onBackToTicket: () => void;
  onEnterUniverse: () => void;
}

const MAX_DUST_PARTICLES = 24;
const CLEAR_THRESHOLD = 0.7;

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

function ExhibitFallbackCard({ exhibit }: { exhibit: ExhibitConfig }) {
  return (
    <div className="exhibit-modal-fallback" aria-hidden="true">
      <div className="exhibit-modal-fallback-art">
        <span className="exhibit-modal-fallback-badge">Xatirə muzeyi</span>
        <span className="exhibit-modal-fallback-title">{exhibit.title}</span>
        <span className="exhibit-modal-fallback-caption">{exhibit.caption}</span>
      </div>
    </div>
  );
}

/**
 * Interactive warm antique dust veil overlaid strictly over the portrait frame.
 * Supports smooth touch/mouse erasing (`destination-out`), delicate golden dust
 * sparks (capped at 24 particles), throttled alpha sampling, and clean reset.
 */
function DustRevealOverlay({
  cleared,
  onCleared,
}: {
  cleared: boolean;
  onCleared: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wipingRef = useRef<number | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastCheckMsRef = useRef(0);
  const clearedRef = useRef(cleared);
  const particlesRef = useRef<DustParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef(0);
  const [hasStartedWiping, setHasStartedWiping] = useState(false);

  useEffect(() => {
    clearedRef.current = cleared;
  }, [cleared]);

  // Paint organic warm antique dust once on mount (beige/taupe/ochre + grain + speckles)
  useEffect(() => {
    const wrap = wrapRef.current;
    const dustCanvas = dustCanvasRef.current;
    const sparkCanvas = sparkCanvasRef.current;
    if (!wrap || !dustCanvas || !sparkCanvas) {
      return;
    }

    const rect = wrap.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(90, Math.round(rect.height));

    dustCanvas.width = w;
    dustCanvas.height = h;
    sparkCanvas.width = w;
    sparkCanvas.height = h;

    const ctx = dustCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return;
    }

    // Warm antique taupe/beige base coat
    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, 'rgba(196, 174, 146, 0.96)');
    baseGrad.addColorStop(0.5, 'rgba(182, 158, 128, 0.95)');
    baseGrad.addColorStop(1, 'rgba(164, 138, 110, 0.97)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Soft layered ochre / warm ivory dust clouds
    let seed = 2207;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 28; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 36 + rand() * 88;
      const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const isLight = rand() > 0.45;
      cloud.addColorStop(
        0,
        isLight ? 'rgba(232, 216, 188, 0.24)' : 'rgba(130, 106, 82, 0.22)',
      );
      cloud.addColorStop(1, 'rgba(182, 158, 128, 0)');
      ctx.fillStyle = cloud;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Gentle darker dust vignette hugging the brass frame edges
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.2,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.68,
    );
    vig.addColorStop(0, 'rgba(120, 96, 74, 0)');
    vig.addColorStop(1, 'rgba(92, 70, 52, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Fine parchment dust speckles
    for (let i = 0; i < 420; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 0.6 + rand() * 1.4;
      ctx.fillStyle = rand() > 0.42 ? 'rgba(244, 232, 206, 0.28)' : 'rgba(104, 82, 62, 0.24)';
      ctx.fillRect(sx, sy, sr, sr);
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      particlesRef.current = [];
    };
  }, []);

  const tickParticlesRef = useRef<((now: number) => void) | null>(null);

  useEffect(() => {
    tickParticlesRef.current = (now: number) => {
      const sparkCanvas = sparkCanvasRef.current;
      if (!sparkCanvas) {
        rafRef.current = null;
        return;
      }
      const ctx = sparkCanvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = now;

      ctx.clearRect(0, 0, sparkCanvas.width, sparkCanvas.height);
      const list = particlesRef.current;

      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          list.splice(i, 1);
          continue;
        }
        p.x += (p.vx + Math.sin(p.life * 7 + p.size * 3) * 10) * dt;
        p.y += p.vy * dt;
        p.vy -= 14 * dt; // subtle warm upward float

        const alpha = 0.86 * Math.cos((p.life / p.maxLife) * Math.PI * 0.5);
        ctx.fillStyle = `rgba(248, 224, 166, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        if (p.size > 2.55) {
          const r = p.size * (1 + alpha);
          ctx.moveTo(p.x, p.y - r);
          ctx.quadraticCurveTo(p.x, p.y, p.x + r * 0.72, p.y);
          ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + r);
          ctx.quadraticCurveTo(p.x, p.y, p.x - r * 0.72, p.y);
          ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - r);
        } else ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (list.length > 0 && tickParticlesRef.current) {
        rafRef.current = requestAnimationFrame(tickParticlesRef.current);
      } else {
        rafRef.current = null;
      }
    };
  }, []);

  const spawnSparks = useCallback((x: number, y: number) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const list = particlesRef.current;
    const toSpawn = Math.min(2, MAX_DUST_PARTICLES - list.length);
    for (let i = 0; i < toSpawn; i++) {
      list.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 34,
        vy: -12 - Math.random() * 26,
        size: 1.2 + Math.random() * 1.8,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.42,
      });
    }

    if (rafRef.current === null && list.length > 0 && tickParticlesRef.current) {
      lastFrameMsRef.current = performance.now();
      rafRef.current = requestAnimationFrame(tickParticlesRef.current);
    }
  }, []);

  const checkClearedRatio = useCallback(() => {
    if (clearedRef.current) {
      return;
    }
    const dustCanvas = dustCanvasRef.current;
    if (!dustCanvas) {
      return;
    }
    const ctx = dustCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return;
    }

    const { width, height } = dustCanvas;
    const cols = 20;
    const rows = 15;
    const img = ctx.getImageData(0, 0, width, height).data;
    let transparentCount = 0;
    const totalSamples = cols * rows;

    for (let r = 0; r < rows; r++) {
      const py = Math.min(height - 1, Math.floor(((r + 0.5) / rows) * height));
      for (let c = 0; c < cols; c++) {
        const px = Math.min(width - 1, Math.floor(((c + 0.5) / cols) * width));
        const alpha = img[(py * width + px) * 4 + 3];
        if (alpha < 90) {
          transparentCount += 1;
        }
      }
    }

    if (transparentCount / totalSamples >= CLEAR_THRESHOLD) {
      clearedRef.current = true;
      onCleared();
    }
  }, [onCleared]);

  const eraseAt = useCallback((x: number, y: number) => {
    const dustCanvas = dustCanvasRef.current;
    if (!dustCanvas) {
      return;
    }
    const ctx = dustCanvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const radius = Math.max(28, Math.min(46, dustCanvas.width * 0.11));
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const grad = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
    grad.addColorStop(0, 'rgba(30, 27, 22, 1)');
    grad.addColorStop(0.58, 'rgba(30, 27, 22, 0.78)');
    grad.addColorStop(1, 'rgba(30, 27, 22, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, []);

  const toCanvasPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = dustCanvasRef.current;
    if (!canvas) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (clearedRef.current || wipingRef.current !== null) {
      return;
    }
    const pt = toCanvasPoint(event);
    if (!pt) {
      return;
    }
    wipingRef.current = event.pointerId;
    lastPointRef.current = pt;
    setHasStartedWiping(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events
    }
    eraseAt(pt.x, pt.y);
    spawnSparks(pt.x, pt.y);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (wipingRef.current !== event.pointerId || clearedRef.current) {
      return;
    }
    const pt = toCanvasPoint(event);
    if (!pt) {
      return;
    }
    const prev = lastPointRef.current;
    if (prev) {
      const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      const steps = Math.max(1, Math.min(8, Math.ceil(dist / 12)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        eraseAt(prev.x + (pt.x - prev.x) * t, prev.y + (pt.y - prev.y) * t);
      }
    } else {
      eraseAt(pt.x, pt.y);
    }
    lastPointRef.current = pt;
    spawnSparks(pt.x, pt.y);

    const now = performance.now();
    if (now - lastCheckMsRef.current >= 150) {
      lastCheckMsRef.current = now;
      checkClearedRatio();
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (wipingRef.current !== event.pointerId) {
      return;
    }
    wipingRef.current = null;
    lastPointRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore
    }
    checkClearedRatio();
  };

  return (
    <div
      ref={wrapRef}
      className={cleared ? 'exhibit-dust-layer is-cleared' : 'exhibit-dust-layer'}
    >
      <canvas
        ref={dustCanvasRef}
        className="exhibit-dust-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
      />
      <canvas ref={sparkCanvasRef} className="exhibit-dust-sparks" aria-hidden="true" />
      <span
        className={
          hasStartedWiping || cleared ? 'exhibit-dust-hint is-hidden' : 'exhibit-dust-hint'
        }
        aria-hidden="true"
      >
        {matchMedia('(pointer: coarse)').matches
          ? 'Barmağınla tozu sil'
          : 'Siçanı basılı saxlayıb tozu sil'}
      </span>
    </div>
  );
}

export function MuseumViewport({
  phase,
  onPrepared,
  onBackToTicket,
  onEnterUniverse,
}: MuseumViewportProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const perfRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MuseumScene | null>(null);
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches);
  const resetRef = useRef<HTMLDialogElement>(null);
  const [confirming, confirm] = useState(false);
  const arrowRef = useRef<SVGSVGElement>(null);
  const guideRef = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  const [welcomed, setWelcomed] = useState(false);
  const interactive = phase === 'museum' && ready;
  const [closing, setClosing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [mountFailed, setMountFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [proximityTarget, setProximityTarget] = useState<ProximityTarget>(null);
  const [activeExhibitIndex, setActiveExhibitIndex] = useState<number | null>(null);
  const [cleanedIds, setCleanedIds] = useState<ReadonlySet<string>>(() =>
    loadCleanedExhibits(),
  );
  const [justCleanedId, setJustCleanedId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Readonly<Record<string, boolean>>>({});

  const [editing, setEditing] = useState(false);
  const slot = activeExhibitIndex === null ? undefined : EXHIBITS[activeExhibitIndex];
  const photo = slot && album.photos[slot.id];
  const activeExhibit = slot
    ? { ...slot, imageUrl: photo?.url || '', caption: photo?.caption || '' }
    : null;
  const isModalOpen = activeExhibit !== null;
  const cleanedCount = cleanedIds.size;
  const totalExhibits = EXHIBITS.length;
  const isDoorUnlocked = cleanedCount >= totalExhibits;
  const remainingCount = Math.max(0, totalExhibits - cleanedCount);
  const isActiveAlreadyCleaned = activeExhibit
    ? cleanedIds.has(activeExhibit.id) && justCleanedId !== activeExhibit.id
    : false;
  const isActiveDustCleared = activeExhibit ? cleanedIds.has(activeExhibit.id) : false;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    const scene = new MuseumScene(host, {
      onContextLostChange: (lost) => {
        setContextLost(lost);
      },
      onLoadError: (message) => {
        setRetrying(false);
        setLoadError(message);
        onPrepared();
      },
      onReady: () => {
        onPrepared();
        setLoadError(null);
        setReady(true);
      },
      onProximityChange: (target) => {
        setProximityTarget(target);
      },
      perfReadoutEl: debug ? perfRef.current : null,
    });
    sceneRef.current = scene;
    // Let the paper paint before allocating a WebGL context, including StrictMode's probe.
    const mount = requestAnimationFrame(() => {
      try {
        scene.mount();
      } catch {
        setMountFailed(true);
        setLoadError('Bu cihazda muzeyi açmaq mümkün olmadı.');
        onPrepared();
      }
    });

    return () => {
      cancelAnimationFrame(mount);
      scene.dispose();
      if (sceneRef.current === scene) {
        sceneRef.current = null;
      }
    };
  }, [onPrepared]);

  useEffect(() => {
    const media = matchMedia('(pointer: coarse)');
    function sync() {
      sceneRef.current?.setMoveInput(0, 0);
      sceneRef.current?.setTouchMode(media.matches);
      setTouch(media.matches);
    }
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    sceneRef.current?.guide(arrowRef.current, guideRef.current, cleanedIds);
  }, [interactive, cleanedIds]);
  // Pause player movement & loop cleanly while viewing a memory photo
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) {
      return;
    }
    if (isModalOpen || confirming || phase === 'ticket') {
      scene.pause();
    } else if (ready) {
      scene.resume();
    }
  }, [isModalOpen, confirming, phase, ready]);

  const handleCloseModal = useCallback(() => {
    setClosing(true);
  }, []);

  useEffect(() => {
    if (!closing) return;
    const id = window.setTimeout(
      () => {
        setEditing(false);
        setActiveExhibitIndex(null);
        setJustCleanedId(null);
        setClosing(false);
      },
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 290,
    );
    return () => clearTimeout(id);
  }, [closing]);

  const handleDustCleared = useCallback(() => {
    if (!slot) {
      return;
    }
    const id = slot.id;
    if (cleanedIds.has(id)) return;
    setJustCleanedId(id);
    const next = new Set(cleanedIds);
    next.add(id);
    saveCleanedExhibits(next);
    if (next.size >= EXHIBITS.length) {
      sceneRef.current?.unlockAndOpenDoor();
    }
    setCleanedIds(next);
    sceneRef.current?.markExhibitCleaned(id);
  }, [slot, cleanedIds]);

  const handleTriggerProximity = useCallback(() => {
    if (hostRef.current?.parentElement?.hasAttribute('data-door-shot')) return;
    setWelcomed(true);
    if (!proximityTarget) {
      return;
    }
    if (proximityTarget.kind === 'door') {
      if (isDoorUnlocked) {
        sceneRef.current?.enterPortal();
        setLeaving(true);
      }
      return;
    }
    const idx = EXHIBITS.findIndex((ex) => ex.id === proximityTarget.id);
    if (idx !== -1) {
      setJustCleanedId(null);
      setActiveExhibitIndex(idx);
    }
  }, [isDoorUnlocked, proximityTarget]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(
      onEnterUniverse,
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 60 : 1450,
    );
    return () => clearTimeout(timer);
  }, [leaving, onEnterUniverse]);

  // Desktop keyboard shortcuts: E/Enter opens nearest target, Escape closes modal
  useEffect(() => {
    if (!interactive || confirming || leaving) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isModalOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          handleCloseModal();
        }
        return;
      }

      if (
        (event.key === 'e' || event.key === 'E' || event.key === 'Enter') &&
        proximityTarget
      ) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') {
          return;
        }
        event.preventDefault();
        handleTriggerProximity();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCloseModal,
    handleTriggerProximity,
    isModalOpen,
    proximityTarget,
    interactive,
    confirming,
    leaving,
  ]);

  const handleMoveInput = useCallback(
    (x: number, y: number) => {
      if (isModalOpen) {
        sceneRef.current?.setMoveInput(0, 0);
        return;
      }
      sceneRef.current?.setMoveInput(x, y);
    },
    [isModalOpen],
  );

  const handleRetryLoad = useCallback(() => {
    if (retrying) return;
    setRetrying(true);
    sceneRef.current?.retryLoad();
  }, [retrying]);

  const handleImageError = useCallback((id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const showProximityPill = Boolean(interactive && proximityTarget && !isModalOpen);
  const atGoal =
    proximityTarget?.kind === 'door'
      ? isDoorUnlocked
      : proximityTarget?.kind === 'exhibit' && !cleanedIds.has(proximityTarget.id);

  return (
    <section
      inert={phase !== 'museum' || leaving}
      data-phase={phase}
      data-touch={touch}
      data-leaving={leaving}
      className={ready ? 'museum-viewport is-ready' : 'museum-viewport'}
      aria-label="Sərgi zalı"
    >
      <div ref={hostRef} className="museum-canvas-host" />

      {interactive && !welcomed && (
        <div
          className="museum-chapter"
          role="status"
          onAnimationEnd={(event) => {
            if (event.animationName === 'chapter-light') setWelcomed(true);
          }}
        >
          <span>Xatirə muzeyinə</span>
          <em>xoş gəlmisən</em>
        </div>
      )}

      {debug ? (
        <div ref={perfRef} className="museum-dev-perf" aria-hidden="true">
          -- fps
        </div>
      ) : null}

      {/* Subtle top-right memory progress badge (opposite "Biletə qayıt") */}
      {interactive ? (
        <div
          className={
            isDoorUnlocked ? 'museum-progress-badge is-complete' : 'museum-progress-badge'
          }
          aria-live="polite"
          key={cleanedCount}
          aria-label={`Təmizlənmiş xatirələr: ${cleanedCount} / ${totalExhibits}`}
        >
          <span>
            {cleanedCount} / {totalExhibits}
          </span>
        </div>
      ) : null}

      {contextLost ? (
        <div className="museum-context-fallback" role="status">
          Qrafik səhnə bərpa olunur...
        </div>
      ) : null}

      {interactive && (
        <>
          <MuseumHUD
            touch={touch}
            onReset={() => {
              setWelcomed(true);
              confirm(true);
              resetRef.current?.showModal();
            }}
            onBackToTicket={onBackToTicket}
            onMoveInput={handleMoveInput}
          />
          <dialog ref={resetRef} className="museum-reset" onClose={() => confirm(false)}>
            <h2>Yenidən başlayaq?</h2>
            <p>
              {visiting
                ? 'Hədiyyədən çıxıb öz muzeyini yaratmaq istəyirsən?'
                : 'Ad, şəkillər, səslər və bütün yazılar bu vərəqdən silinəcək.'}
            </p>
            <button className="museum-hud-btn" onClick={() => resetRef.current?.close()}>
              Geri
            </button>
            <button className="museum-hud-btn" onClick={restart}>
              {visiting ? 'Öz muzeyini yarat' : 'Sıfırla'}
            </button>
          </dialog>
          <div className="museum-guide" hidden={isModalOpen || (showProximityPill && atGoal)}>
            <svg ref={arrowRef} viewBox="0 0 30 30" width="28" height="28" aria-hidden="true">
              <path d="M15 1L25 26L15 20L5 26Z" fill="#edbd6d" />
              <path d="M15 1V20L5 26Z" fill="#fff2bc" />
            </svg>
            <div>
              {cleanedCount === 0 && (
                <span className="goal">
                  {visiting
                    ? '5 şəklin tozunu sil, xatirələri aç'
                    : '5 çərçivəyə şəkil əlavə et, tozunu sil'}
                </span>
              )}
              <strong ref={guideRef} />
              <span>
                {touch ? 'Aşağıdakı dairəni sürüşdür' : 'W A S D düymələri ilə hərəkət et'}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Non-blocking proximity action pill above the virtual joystick */}
      <div
        className={
          showProximityPill ? 'museum-proximity-wrap is-visible' : 'museum-proximity-wrap'
        }
        aria-live="polite"
      >
        {proximityTarget ? (
          proximityTarget.kind === 'door' && !isDoorUnlocked ? (
            <div className="museum-proximity-pill is-locked" role="status">
              <span className="museum-proximity-title">Qapı kilidlidir</span>
              <span className="museum-proximity-muted">
                {remainingCount}/{totalExhibits} xatirə qalıb
              </span>
            </div>
          ) : (
            <button
              type="button"
              className={
                proximityTarget.kind === 'door'
                  ? 'museum-proximity-pill is-portal-ready'
                  : 'museum-proximity-pill'
              }
              onClick={handleTriggerProximity}
              tabIndex={showProximityPill ? 0 : -1}
            >
              {proximityTarget.kind === 'door' ? (
                <>
                  <span className="museum-proximity-title">Ad günü kainatı</span>
                  <span className="museum-proximity-action">Daxil ol</span>
                </>
              ) : (
                <>
                  <span className="museum-proximity-title">{proximityTarget.title}</span>
                  <span className="museum-proximity-action">
                    {cleanedIds.has(proximityTarget.id)
                      ? 'Yenidən bax'
                      : album.photos[proximityTarget.id]
                        ? 'Tozunu sil'
                        : 'Şəkil yüklə'}
                  </span>
                </>
              )}
            </button>
          )
        ) : null}
      </div>

      {/* Single-Portrait Exhibit Viewer with Interactive Dust Wipe & Ink Reveal */}
      {activeExhibit ? (
        <div
          className="exhibit-modal-backdrop"
          data-closing={closing}
          data-wall={activeExhibit.wall}
          role="dialog"
          aria-modal="true"
          aria-label={activeExhibit.title}
          onClick={handleCloseModal}
        >
          <div className="exhibit-modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="exhibit-modal-header">
              <strong role="status">
                {isDoorUnlocked ? 'Qapı açıldı' : activeExhibit.title} · {cleanedCount} /{' '}
                {totalExhibits}
              </strong>
              <button
                type="button"
                className="museum-hud-btn exhibit-modal-close"
                onClick={handleCloseModal}
              >
                Bağla
              </button>
            </div>

            {!photo || editing ? (
              <PhotoForm
                id={activeExhibit.id}
                done={() => {
                  const id = activeExhibit.id;
                  setJustCleanedId(null);
                  setEditing(false);
                  setFailedImages({});
                  setCleanedIds(loadCleanedExhibits());
                  sceneRef.current?.cover(id);
                }}
              />
            ) : (
              <>
                <div
                  className="exhibit-modal-frame"
                  data-revealed={justCleanedId === activeExhibit.id}
                >
                  <div className="exhibit-modal-media">
                    {!isActiveDustCleared ? null : !activeExhibit.imageUrl ||
                      failedImages[activeExhibit.id] ? (
                      <ExhibitFallbackCard exhibit={activeExhibit} />
                    ) : (
                      <img
                        key={activeExhibit.id}
                        src={activeExhibit.imageUrl}
                        alt={activeExhibit.title}
                        className="exhibit-modal-image"
                        onError={() => handleImageError(activeExhibit.id)}
                      />
                    )}
                  </div>

                  {!isActiveAlreadyCleaned ? (
                    <DustRevealOverlay
                      key={activeExhibit.id}
                      cleared={isActiveDustCleared}
                      onCleared={handleDustCleared}
                    />
                  ) : null}
                </div>

                <div
                  className={
                    isActiveAlreadyCleaned
                      ? 'exhibit-modal-meta is-already-cleaned'
                      : isActiveDustCleared
                        ? 'exhibit-modal-meta is-ink-revealed'
                        : 'exhibit-modal-meta'
                  }
                >
                  <h2 id="exhibit-modal-title" className="exhibit-modal-title">
                    {activeExhibit.title}
                  </h2>
                  <p className="exhibit-modal-caption">
                    {isActiveDustCleared && activeExhibit.caption}
                  </p>
                </div>
                {!visiting && (
                  <button className="change-photo" onClick={() => setEditing(true)}>
                    Şəkli dəyiş
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      ) : null}

      {loadError ? (
        <div className="museum-loader" role="status" aria-live="polite">
          <div className="museum-loader-top">
            <button type="button" className="museum-hud-btn" onClick={onBackToTicket}>
              Biletə qayıt
            </button>
          </div>

          <div className="museum-loader-center">
            <span className="museum-loader-edition">Xatirə muzeyi</span>
            <p className="museum-loader-stage">{loadError}</p>

            {!mountFailed && (
              <div className="museum-loader-actions">
                <button
                  type="button"
                  className="museum-hud-btn museum-loader-btn-primary"
                  disabled={retrying}
                  onClick={handleRetryLoad}
                >
                  {retrying ? 'Yenidən yoxlanılır…' : 'Yenidən yoxla'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
