import { msg } from '../i18n';
import { visiting } from '../config/wishes';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

interface MuseumHUDProps {
  touch: boolean;
  onReset: () => void;
  onBackToTicket: () => void;
  onMoveInput: (x: number, y: number) => void;
}

const JOYSTICK_MAX_TRAVEL_PX = 32;
const JOYSTICK_DEADZONE = 0.1;

/**
 * Restrained museum overlay with top-left `Biletə qayıt` button and a
 * zero-re-render virtual thumb joystick (all drag state lives in refs,
 * knob transform writes directly to DOM inside pointermove).
 */
export function MuseumHUD({ touch, onReset, onBackToTicket, onMoveInput }: MuseumHUDProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const centerXRef = useRef(0);
  const centerYRef = useRef(0);

  const resetStick = () => {
    activePointerIdRef.current = null;
    if (baseRef.current) {
      baseRef.current.classList.remove('is-dragging');
    }
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    onMoveInput(0, 0);
  };

  const applyStickDelta = (clientX: number, clientY: number) => {
    const rawDx = clientX - centerXRef.current;
    const rawDy = clientY - centerYRef.current;
    const rawDist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(rawDist, JOYSTICK_MAX_TRAVEL_PX);

    let offsetX = 0;
    let offsetY = 0;
    if (rawDist > 0.0001) {
      offsetX = (rawDx / rawDist) * clampedDist;
      offsetY = (rawDy / rawDist) * clampedDist;
    }

    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${offsetX.toFixed(2)}px, ${offsetY.toFixed(2)}px, 0px)`;
    }

    const norm = clampedDist / JOYSTICK_MAX_TRAVEL_PX;
    if (norm < JOYSTICK_DEADZONE) {
      onMoveInput(0, 0);
      return;
    }

    // Rescale smoothly past the deadzone; negate Y so dragging UP walks forward (-Z)
    const scaledMag = (norm - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
    const dirX = rawDist > 0.0001 ? rawDx / rawDist : 0;
    const dirY = rawDist > 0.0001 ? -rawDy / rawDist : 0;
    onMoveInput(dirX * scaledMag, dirY * scaledMag);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null) {
      return;
    }
    if (event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }

    const base = baseRef.current;
    if (!base) {
      return;
    }

    const rect = base.getBoundingClientRect();
    centerXRef.current = rect.left + rect.width / 2;
    centerYRef.current = rect.top + rect.height / 2;
    activePointerIdRef.current = event.pointerId;
    base.classList.add('is-dragging');

    try {
      base.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events
    }

    applyStickDelta(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) {
      return;
    }
    applyStickDelta(event.clientX, event.clientY);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) {
      return;
    }
    try {
      baseRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore
    }
    resetStick();
  };

  const handleLostCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) {
      return;
    }
    resetStick();
  };

  return (
    <>
      <div className="museum-hud-top">
        <button type="button" className="museum-hud-btn" onClick={onBackToTicket}>
          {msg('returnTicket')}
        </button>
        <button type="button" className="museum-hud-btn reset-show" onClick={onReset}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M3 9a7 7 0 1 1 1 5M3 3v6h6" />
          </svg>
          {visiting ? msg('myMuseum') : msg('reset')}
        </button>
      </div>

      {touch && (
        <div className="museum-joystick-zone">
          <div
            ref={baseRef}
            className="museum-joystick-base"
            role="application"
            aria-label={msg('joystick')}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onLostPointerCapture={handleLostCapture}
          >
            <span className="museum-joystick-crosshair" aria-hidden="true" />
            <div ref={knobRef} className="museum-joystick-knob" aria-hidden="true" />
          </div>
        </div>
      )}
    </>
  );
}
