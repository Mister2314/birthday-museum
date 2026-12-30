import { Player } from '@remotion/player';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { useLayoutEffect, useRef } from 'react';
import { ascent } from '../scene/dream';

function Flight() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const progress = interpolate(frame, [0.42 * fps, 4.61 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.42, 0, 0.15, 1),
  });
  useLayoutEffect(() => {
    ascent(canvas.current!.getContext('2d')!, frame / fps, progress);
  }, [frame, fps, progress]);
  return <canvas ref={canvas} width={width} height={height} />;
}

export default function Ascent() {
  const dpr = Math.min(devicePixelRatio, 1.5);
  return (
    <Player
      component={Flight}
      durationInFrames={186}
      fps={30}
      compositionWidth={Math.round(innerWidth * dpr)}
      compositionHeight={Math.round(innerHeight * dpr)}
      acknowledgeRemotionLicense
      autoPlay
      initiallyMuted
      numberOfSharedAudioTags={0}
      controls={false}
      clickToPlay={false}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}
