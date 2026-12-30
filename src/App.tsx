import { msg, useLanguage } from './i18n';
import { Delivery, Invitation } from './components/Delivery';
import { album, visiting } from './config/wishes';
import { Welcome, Letters } from './components/Setup';
import { useCallback, useEffect, useRef, useState } from 'react';
import { startMusic } from './audio/music';
import { Universe } from './components/Universe.tsx';
import { MuseumViewport } from './components/MuseumViewport.tsx';
import { TicketGate } from './components/TicketGate.tsx';
import type { AppPhase } from './types/museum.ts';

export default function App({ gift }: { gift?: { music?: File } }) {
  useLanguage();
  const [invited, invite] = useState(!!gift);
  const [preview, show] = useState(false);
  const [guest, setGuest] = useState(false);
  const [written, setWritten] = useState(false);
  const [music, setMusic] = useState<File | undefined>(gift?.music);
  const [waiting, setWaiting] = useState(true);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const beginMusic = useCallback(() => {
    if (music && !stopMusicRef.current) stopMusicRef.current = startMusic(music);
  }, [music]);
  useEffect(
    () => () => {
      stopMusicRef.current?.();
      stopMusicRef.current = null;
    },
    [],
  );
  const [phase, setPhase] = useState<AppPhase>('ticket');
  const [prepared, setPrepared] = useState(false);
  const [visit, setVisit] = useState(0);
  const handlePrepared = useCallback(() => setPrepared(true), []);
  const reveal = useCallback(() => setPhase('opening'), []);
  const entered = useCallback(() => setPhase('museum'), []);
  const back = useCallback(() => {
    setPrepared(false);
    setVisit((n) => n + 1);
    setPhase('ticket');
  }, []);
  const enterUniverse = useCallback(() => setPhase('universe'), []);

  useEffect(() => {
    if (!guest) return;
    const timer = setTimeout(() => setWaiting(false), 1000);
    return () => clearTimeout(timer);
  }, [guest]);

  function replayGift() {
    stopMusicRef.current?.();
    stopMusicRef.current = null;
    for (const photo of Object.values(album.photos)) photo.clean = false;
    setGuest(false);
    setWaiting(true);
    back();
    invite(true);
  }

  if (invited)
    return (
      <Invitation
        enter={() => {
          invite(false);
          setGuest(true);
        }}
      />
    );
  if (!guest)
    return (
      <Welcome
        start={(file) => {
          setMusic(file);
          setGuest(true);
        }}
      />
    );
  if (phase === 'universe')
    return (
      <>
        <div className="portal-arrival" />
        {visiting || preview ? (
          <Universe
            goBack={visiting ? undefined : () => show(false)}
            replay={visiting ? replayGift : undefined}
          />
        ) : written ? (
          <Delivery music={music} edit={() => setWritten(false)} preview={() => show(true)} />
        ) : (
          <Letters done={() => setWritten(true)} />
        )}
      </>
    );

  return (
    <>
      <MuseumViewport
        key={visit}
        phase={phase}
        onPrepared={handlePrepared}
        onBackToTicket={back}
        onEnterUniverse={enterUniverse}
      />
      {waiting || (!prepared && phase === 'ticket') ? (
        <div role="status" className="setup preparing">
          <p>{msg('ticketBusy')}</p>
        </div>
      ) : (
        phase !== 'museum' && (
          <TicketGate
            ready={prepared}
            onTear={beginMusic}
            onReveal={reveal}
            onEntered={entered}
          />
        )
      )}
    </>
  );
}
