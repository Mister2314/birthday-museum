import { album } from '../config/wishes';
import {
  useEffect,
  useMemo,
  useState,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import gsap from 'gsap';
import { playTicketTearSound, unlockAudioContext } from '../audio/audioContext.ts';
import '../styles/ticket.css';

interface TicketGateProps {
  ready: boolean;
  onTear?: () => void;
  onReveal: () => void;
  onEntered: () => void;
}

const TEAR_WIDTH_RATIO = 0.66;
const GRAIN_TILE_SIZE = 128;

const TICK_INDICES = Array.from({ length: 17 }, (_, i) => i);

let cachedGrainDataUrl: string | null = null;

/**
 * Generates a static 128x128 monochrome paper grain tile once on an offscreen
 * Canvas2D so iOS Safari avoids expensive live SVG feTurbulence repaints.
 */
function getPaperGrainDataUrl(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  if (cachedGrainDataUrl) {
    return cachedGrainDataUrl;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = GRAIN_TILE_SIZE;
    canvas.height = GRAIN_TILE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    const imageData = ctx.createImageData(GRAIN_TILE_SIZE, GRAIN_TILE_SIZE);
    const { data } = imageData;

    for (let i = 0; i < data.length; i += 4) {
      const value = Math.random() > 0.5 ? 255 : 24;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      // Subtle paper fiber noise (~0.045 max alpha)
      data[i + 3] = Math.floor(Math.random() * 12);
    }

    ctx.putImageData(imageData, 0, 0);
    cachedGrainDataUrl = canvas.toDataURL('image/png');
    return cachedGrainDataUrl;
  } catch {
    return null;
  }
}

export function TicketGate({ ready, onTear, onReveal, onEntered }: TicketGateProps) {
  const [torn, setTorn] = useState(false);
  const tearDirection = useRef(1);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const floatRef = useRef<HTMLDivElement | null>(null);
  const interactiveRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const stubRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const sheenBodyRef = useRef<HTMLDivElement | null>(null);
  const sheenStubRef = useRef<HTMLDivElement | null>(null);
  const tearLineRef = useRef<HTMLDivElement | null>(null);
  const hintRef = useRef<HTMLParagraphElement | null>(null);

  const gsapCtxRef = useRef<gsap.Context | null>(null);
  const idleTweensRef = useRef<gsap.core.Tween[]>([]);
  const reducedMotionRef = useRef(false);

  // All interaction tracking lives in refs: zero useState in pointermove/RAF
  const hasTornRef = useRef(false);
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const ticketWidthRef = useRef(320);

  const quickStubYRef = useRef<((value: number) => void) | null>(null);
  const quickStubRotRef = useRef<((value: number) => void) | null>(null);
  const quickTearScaleRef = useRef<((value: number) => void) | null>(null);

  const grainStyle = useMemo<CSSProperties>(() => {
    const url = getPaperGrainDataUrl();
    if (!url) {
      return {};
    }
    return { '--ticket-grain': `url("${url}")` } as CSSProperties;
  }, []);

  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) {
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    reducedMotionRef.current = prefersReduced;

    const ctx = gsap.context(() => {
      if (stubRef.current) {
        quickStubYRef.current = gsap.quickSetter(stubRef.current, 'y', 'px') as (
          value: number,
        ) => void;
        quickStubRotRef.current = gsap.quickSetter(stubRef.current, 'rotation', 'deg') as (
          value: number,
        ) => void;
      }
      if (tearLineRef.current) {
        quickTearScaleRef.current = gsap.quickSetter(tearLineRef.current, 'scaleX') as (
          value: number,
        ) => void;
      }

      if (!prefersReduced) {
        gsap
          .timeline()
          .fromTo(
            '.ticket-arrival',
            { y: -115, x: 38, rotation: 13, rotationX: -46, scale: 0.7, opacity: 0 },
            {
              y: 9,
              x: -6,
              rotation: -3.8,
              rotationX: 7,
              scale: 1.02,
              opacity: 1,
              duration: 0.84,
              ease: 'power3.out',
            },
          )
          .to(
            '.ticket-arrival',
            {
              y: 0,
              x: 0,
              rotation: 0,
              rotationX: 0,
              scale: 1,
              duration: 0.63,
              ease: 'sine.inOut',
            },
            0.76,
          )
          .from(
            '.ticket-stub',
            { rotationX: 57, duration: 0.89, ease: 'back.out(1.7)' },
            0.19,
          )
          .from(
            '.ticket-orbit',
            {
              scale: 0.36,
              rotation: -11,
              opacity: 0,
              duration: 0.69,
              ease: 'back.out(1.6)',
            },
            0.42,
          )
          .from(
            '.ticket-stamp',
            { scale: 2, rotation: -31, opacity: 0, duration: 0.32, ease: 'power3.in' },
            0.52,
          )
          .from(
            '.ticket-hint',
            { opacity: 0, y: 9, duration: 0.57, ease: 'power2.out' },
            0.86,
          );
        if (floatRef.current) {
          gsap.set(floatRef.current, { y: -4, rotation: -1.1 });
          const floatTween = gsap.to(floatRef.current, {
            y: 4,
            rotation: 1.1,
            duration: 3.95,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true,
          });
          idleTweensRef.current.push(floatTween);
        }

        const sheenEls = [sheenBodyRef.current, sheenStubRef.current].filter(
          (el): el is HTMLDivElement => el !== null,
        );
        if (sheenEls.length > 0) {
          gsap.set(sheenEls, { xPercent: -120 });
          const sheenTween = gsap.to(sheenEls, {
            xPercent: 120,
            duration: 1.8,
            ease: 'sine.inOut',
            repeat: -1,
            repeatDelay: 5.7, // 1.8 + 5.7 = 7.5s cycle
          });
          idleTweensRef.current.push(sheenTween);
        }
      }
    }, stageEl);

    gsapCtxRef.current = ctx;

    return () => {
      idleTweensRef.current.forEach((t) => t.kill());
      idleTweensRef.current = [];
      quickStubYRef.current = null;
      quickStubRotRef.current = null;
      quickTearScaleRef.current = null;
      ctx.revert();
      gsapCtxRef.current = null;
    };
  }, []);

  const resetDragVisuals = () => {
    const ctx = gsapCtxRef.current;
    if (!ctx) {
      return;
    }
    ctx.add(() => {
      if (stubRef.current) {
        gsap.to(stubRef.current, {
          y: 0,
          rotation: 0,
          duration: 0.28,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
      if (tearLineRef.current) {
        gsap.to(tearLineRef.current, {
          scaleX: 0,
          duration: 0.24,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
      if (interactiveRef.current) {
        gsap.to(interactiveRef.current, {
          scale: 1,
          duration: 0.18,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      }
    });
  };

  // The main half stays suspended if decoding takes longer than the tear.
  useEffect(() => {
    if (!ready || !torn) return;
    const ctx = gsapCtxRef.current;
    if (!ctx) {
      onEntered();
      return;
    }
    ctx.add(() => {
      onReveal();
      const tl = gsap.timeline({ onComplete: onEntered });
      if (reducedMotionRef.current) {
        tl.to(stageRef.current, { opacity: 0, duration: 0.19, ease: 'sine.inOut' });
        return;
      }
      const dir = tearDirection.current;
      tl.to(
        bodyRef.current,
        { scale: 1.045, y: 9, rotation: dir * 2.6, duration: 0.24, ease: 'sine.inOut' },
        0,
      )
        .to(
          bodyRef.current,
          {
            scale: 0.64,
            x: dir * 31,
            y: -120,
            rotation: -dir * 10,
            rotationX: -24,
            opacity: 0,
            duration: 0.62,
            ease: 'power3.in',
          },
          0.21,
        )
        .to(
          '.veil-left',
          { xPercent: -103, scaleX: 0.76, duration: 1.24, ease: 'power3.inOut' },
          0.21,
        )
        .to(
          '.veil-right',
          { xPercent: 103, scaleX: 0.8, duration: 1.31, ease: 'power3.inOut' },
          0.19,
        )
        .to('.ticket-vignette', { opacity: 0, duration: 0.72, ease: 'sine.inOut' }, 0.49)
        .fromTo(
          '.ticket-light',
          { opacity: 0, scale: 0.36 },
          { opacity: 0.91, scale: 1, duration: 0.49, ease: 'power2.in' },
          0.23,
        )
        .to(
          '.ticket-light',
          { scale: 1.64, opacity: 0, duration: 0.76, ease: 'power2.out' },
          0.72,
        )
        .to('.ticket-dust', { opacity: 0, y: -44, duration: 0.86, ease: 'sine.inOut' }, 0.55);
    });
  }, [ready, torn, onEntered, onReveal]);

  const triggerTear = () => {
    if (hasTornRef.current) {
      return;
    }
    hasTornRef.current = true;
    isDraggingRef.current = false;
    activePointerIdRef.current = null;

    // Fallback unlock + sound
    unlockAudioContext();
    playTicketTearSound();
    onTear?.();

    // A fast tap may precede the delayed hint entrance.
    if (hintRef.current) gsap.killTweensOf(hintRef.current);
    idleTweensRef.current.forEach((t) => t.kill());
    idleTweensRef.current = [];

    const ctx = gsapCtxRef.current;
    if (!ctx) {
      onEntered();
      return;
    }
    const dir = tearDirection.current;
    ctx.add(() => {
      const tl = gsap.timeline();
      if (reducedMotionRef.current) {
        setTorn(true);
        return;
      }
      tl.to(interactiveRef.current, { scale: 1.014, duration: 0.17, ease: 'power2.out' }, 0)
        .to(tearLineRef.current, { scaleX: 1, duration: 0.16, ease: 'power2.in' }, 0)
        .to('.ticket-perforation', { opacity: 0, duration: 0.09 }, 0.15)
        .to(hintRef.current, { opacity: 0, y: 7, duration: 0.26, overwrite: 'auto' }, 0)
        .to(shadowRef.current, { opacity: 0, scaleX: 0.66, duration: 0.36 }, 0.13)
        .to(
          stubRef.current,
          { y: 15, rotation: -dir * 7, duration: 0.14, ease: 'power2.in' },
          0,
        )
        .to(
          stubRef.current,
          { y: 62, x: dir * 29, rotation: -dir * 12, duration: 0.24, ease: 'power2.out' },
          0.14,
        )
        .to(
          stubRef.current,
          {
            y: 310,
            x: dir * 57,
            rotation: dir * 19,
            rotationX: 43,
            opacity: 0,
            duration: 0.54,
            ease: 'power2.in',
          },
          0.38,
        )
        .to(
          bodyRef.current,
          { y: -19, rotation: -dir * 3.4, duration: 0.29, ease: 'back.out(1.4)' },
          0.12,
        )
        .call(() => setTorn(true), [], 0.44);
    });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (hasTornRef.current || isDraggingRef.current || !event.isPrimary) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const line = tearLineRef.current?.parentElement?.getBoundingClientRect();
    const rect = event.currentTarget.getBoundingClientRect();
    if (!line || Math.abs(event.clientY - line.top) > 35) return;
    const left = event.clientX - rect.left;
    if (Math.min(left, rect.width - left) > 49) return;
    const dir = left < rect.width / 2 ? 1 : -1;
    tearDirection.current = dir;
    event.currentTarget.dataset.pulling = 'true';
    const origin = dir === 1 ? 'left' : 'right';
    if (tearLineRef.current) tearLineRef.current.style.transformOrigin = origin + ' center';
    if (stubRef.current) {
      gsap.killTweensOf(stubRef.current, 'rotation,y');
      stubRef.current.style.transformOrigin = dir === 1 ? 'right top' : 'left top';
    }
    unlockAudioContext();
    isDraggingRef.current = true;
    activePointerIdRef.current = event.pointerId;
    startXRef.current = event.clientX;
    ticketWidthRef.current = rect.width;

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id
    }

    if (!reducedMotionRef.current && interactiveRef.current && gsapCtxRef.current) {
      gsapCtxRef.current.add(() => {
        gsap.to(interactiveRef.current, {
          scale: 0.982,
          duration: 0.12,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      });
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      hasTornRef.current ||
      !isDraggingRef.current ||
      activePointerIdRef.current !== event.pointerId
    ) {
      return;
    }

    const dx = event.clientX - startXRef.current;
    const dir = tearDirection.current;
    const progress = Math.min(
      1,
      Math.max(0, (dx * dir) / (ticketWidthRef.current * TEAR_WIDTH_RATIO)),
    );
    quickTearScaleRef.current?.(progress);
    if (!reducedMotionRef.current) {
      const tension = progress ** 1.3;
      quickStubYRef.current?.(tension * 3);
      quickStubRotRef.current?.(
        -dir * (tension * 6 + 0.12 * Math.sin(progress * 58) * progress),
      );
    }
    if (progress >= 1) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore
      }
      triggerTear();
    }
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      hasTornRef.current ||
      !isDraggingRef.current ||
      activePointerIdRef.current !== event.pointerId
    ) {
      return;
    }

    if (event.type === 'pointerup') handlePointerMove(event);
    if (hasTornRef.current) return;
    delete event.currentTarget.dataset.pulling;
    isDraggingRef.current = false;
    activePointerIdRef.current = null;

    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore
    }

    resetDragVisuals();
  };

  return (
    <section ref={stageRef} className="ticket-stage" aria-label="Giriş bileti">
      <div className="velvet veil-left" aria-hidden="true" />
      <div className="velvet veil-right" aria-hidden="true" />
      <div className="ticket-vignette" aria-hidden="true" />

      <div className="ticket-light" aria-hidden="true" />
      <div className="ticket-dust" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37.1) % 99) + '%',
              top: ((i * 53.7) % 98) + '%',
              animationDelay: -i * 0.72 + 's',
              animationDuration: 4.7 + i * 0.17 + 's',
            }}
          />
        ))}
      </div>
      <div className="ticket-arrival">
        <div ref={floatRef} className="ticket-float" style={grainStyle}>
          <div ref={shadowRef} className="ticket-shadow" aria-hidden="true" />

          <div
            ref={interactiveRef}
            className="ticket-interactive"
            role="group"
            aria-label="Bileti cırmaq üçün deşikli xəttin kənarından içəri dart"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onLostPointerCapture={handlePointerEnd}
          >
            <div ref={bodyRef} className="ticket-face ticket-body">
              <div ref={sheenBodyRef} className="ticket-sheen" aria-hidden="true" />

              <div className="ticket-header">
                <p className="ticket-edition">Ad günü bileti</p>
                <svg
                  className="ticket-stamp"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M9 4.7c-3 0-5 2-4.6 5 .4 2.9 2.9 5.9 4.6 5.9s4.2-3 4.6-5.9c.4-3-1.6-5-4.6-5Z" />
                  <path d="M9 4.7V2.5" />
                  <path d="M6.4 4.8 9 3.6l2.6 1.2" />
                  <circle cx="7.4" cy="8.9" r="0.35" />
                  <circle cx="10.6" cy="8.9" r="0.35" />
                  <circle cx="9" cy="11.6" r="0.35" />
                </svg>
              </div>

              <div className="ticket-inscription">
                <svg
                  className="ticket-orbit"
                  viewBox="0 0 148 46"
                  fill="none"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path d="M3 27Q38 12 72 24T145 19M24 26Q60 39 119 15" strokeWidth=".65" />
                  <path
                    d="M74 3Q75 22 89 23Q75 24 74 43Q73 24 59 23Q73 22 74 3M34 12Q34 18 39 19Q34 20 34 26Q33 20 28 19Q33 18 34 12"
                    fill="currentColor"
                  />
                  <circle cx="113" cy="27" r="3" />
                  <circle cx="124" cy="11" r="1.5" fill="currentColor" />
                </svg>
                <h1 className="ticket-title">
                  <span style={{ fontSize: Math.min(1, 9 / (album.name.length + 4)) + 'em' }}>
                    {album.name} üçün
                  </span>
                  <br />
                  <em>tək nəfərlik zal</em>
                </h1>
              </div>

              <div className="ticket-meta-row">
                <p className="ticket-meta">Müddət: Limitsiz</p>
              </div>
            </div>

            <div className="ticket-perforation" aria-hidden="true">
              <div className="ticket-perforation-dashed" />
              <i className="tear-grip left" />
              <i className="tear-grip right" />
              <div ref={tearLineRef} className="ticket-tear-line" />
            </div>

            <div ref={stubRef} className="ticket-face ticket-stub" aria-hidden="true">
              <div ref={sheenStubRef} className="ticket-sheen" />

              <div className="ticket-stub-ticks">
                {TICK_INDICES.map((tick) => (
                  <span key={tick} />
                ))}
              </div>

              <div className="ticket-stub-baseline">
                <span className="ticket-stub-rule" />
                <span className="ticket-stub-mark" />
                <span className="ticket-stub-rule" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <p ref={hintRef} className="ticket-hint">
        Xəttin bir ucundan tut, o biri uca dart
      </p>
    </section>
  );
}
