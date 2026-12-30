import { msg } from '../i18n';
import { wishes, album, star as starTitle } from '../config/wishes';
export type Phase =
  | 'passage'
  | 'light'
  | 'write'
  | 'kindle'
  | 'wish'
  | 'rise'
  | 'note'
  | 'sealed';
import { wicks, type Spin, type shortcake } from './shortcake';
type C = CanvasRenderingContext2D;
type Pigment = string | CanvasGradient;
const gold = '#ffdc91',
  cream = '#fff2cf',
  rose = '#ee9495',
  ink = '#46273a';
const { sin, cos, PI } = Math;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function ease(x: number) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}
function spring(x: number) {
  const t = clamp(x);
  return ease(t) + sin(t * PI) * sin((t - 0.36) * PI * 2) * 0.25;
}
function oval(c: C, x: number, y: number, w: number, h: number, color: Pigment) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fill();
}
function path(c: C, d: string, color: Pigment, width = 0) {
  const p = new Path2D(d);
  if (width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(p);
  } else {
    c.fillStyle = color;
    c.fill(p);
  }
}
function glow(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  oval(c, x, y, r, r, g);
}
function star(c: C, x: number, y: number, r: number, color = cream) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  path(c, 'M0 -1 Q.055 -.09 .69 0 Q.06 .07 0 1 Q-.06 .07 -.69 0 Q-.05 -.09 0 -1', color);
  c.restore();
}
function gradient(c: C, y: number, h: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

// Paint the sky once. The two drifts of stars move independently over its grain.
function skyTexture() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const c = tile.getContext('2d')!;
  let seed = 22;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  c.fillStyle = gradient(c, 0, 512, '#100f2b', '#252250', '#553259', '#a45266');
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 570; i++) {
    const x = rand() * 512,
      y = 325 - x * 0.42 + sin(x * 0.016) * 32 + (rand() - 0.5) * 140;
    glow(c, x, y, 9 + rand() * 80, i % 3 ? '#aa81bb0c' : '#ffd2ab0f');
  }
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 180; i++) {
      const x = rand() * 580 - 34,
        y = 365 + j * 44 + sin(x * 0.019 + j) * 22 + rand() * 48;
      const r = 8 + rand() * 40;
      oval(
        c,
        x,
        y,
        r,
        r * 0.67,
        ['#ffad9620', '#c2779125', '#71416b33', '#41295250', '#201c4266'][j],
      );
    }
  }
  const data = c.getImageData(0, 0, 512, 512);
  for (let i = 0; i < data.data.length; i += 4) {
    const n = (rand() - 0.5) * 15;
    for (let j = 0; j < 3; j++) data.data[i + j] += n;
  }
  c.putImageData(data, 0, 0);
  return tile;
}
let sky: HTMLCanvasElement | undefined;
function stage(c: C, t: number, rise = 0, clear = false) {
  const { width: w, height: h } = c.canvas;
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (clear) c.clearRect(0, 0, w, h);
  else c.drawImage((sky ??= skyTexture()), 0, h * rise * 0.27 - h * 0.28, w, h * 1.3);
  const s = Math.min(w / 360, h / 600);
  c.translate(w / 2, h / 2);
  c.scale(s, s);
  c.translate(-180, -300);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const width = w / s,
    height = h / s;
  if (clear) return;
  const opacity = c.globalAlpha;
  for (let i = 1; i <= 285; i++) {
    const a = sin(i * 932.18) * 43758.5453,
      b = sin(i * 19.45) * 12821.683;
    const layer = i % 3;
    const x = 180 + (a - Math.floor(a) - 0.5) * width + sin(t * 0.23 + i) * layer;
    const y = 300 + (((b - Math.floor(b) + rise * (0.14 + 0.31 * layer)) % 1) - 0.5) * height;
    const r = (0.7 + layer * 0.24) * (0.75 + 0.23 * sin(t * (0.67 + (i % 7) * 0.19) + i));
    c.globalAlpha = (0.43 + 0.2 * layer) * opacity;
    if (i % 13 === 0) {
      glow(c, x, y, r * 10, '#ffbf714f');
      star(c, x, y, r * 5);
    } else oval(c, x, y, r, r, i % 4 ? cream : gold);
  }
  c.globalAlpha = 1;
}
function flower(c: C, x: number, y: number, size: number, a: number, pink = false) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(size, size);
  for (let j = 0; j < 6; j++) {
    c.rotate(PI / 3);
    path(c, 'M0 1 C-8 -4 -5 -12 0 -9 C6 -12 7 -3 0 1', pink ? '#da7885' : '#ffcfa7');
    path(c, 'M0 0 Q-5 -7 0 -9 Q4 -7 0 0', pink ? '#ffb6ae' : cream);
  }
  oval(c, 0, 0, 3, 3, '#ca7241');
  oval(c, -0.6, -0.8, 2, 2, gold);
  c.restore();
}

function companion(c: C, x: number, y: number, a: number, t: number, rest: number) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const breath = sin(t * 1.73) * 0.019;
  c.scale(1 + rest * 0.08, 1 + breath - rest * 0.13);
  for (const dx of [-23, 12]) {
    c.save();
    c.translate(dx, 10);
    c.rotate(0.38 * sin(t * 1.43 + dx) * (1 - rest));
    oval(c, 0, 4, 6, 10, '#744044');
    c.restore();
  }
  path(
    c,
    'M-36 8 C-41 -16 -19 -25 2 -19 Q33 -17 30 5 C29 24 -31 26 -36 8',
    gradient(c, -20, 42, '#edac6e', '#bc704e', '#834145'),
  );
  path(c, 'M-34 1 Q-34 -21 -6 -19', '#ffd595', 1.3);
  for (let i = 0; i < 21; i++) {
    const xx = -29 + (i % 7) * 4,
      yy = -7 + Math.floor(i / 7) * 5 + sin(i) * 2;
    path(c, `M${xx} ${yy}l2 -2`, '#ffcb874d', 1);
  }
  c.save();
  c.translate(13, -9 + rest * 7);
  c.rotate(-0.1 + rest * 0.19 + 0.046 * sin(t * 1.17));
  oval(c, 13, -17, 5, 6, '#874544');
  path(
    c,
    'M-16 2 Q-16 -24 6 -22 Q24 -22 29 -4 Q33 14 9 15 Q-17 17 -16 2',
    gradient(c, -22, 37, '#ffc989', '#d98c57', '#b96548'),
  );
  oval(c, -10, -17, 6, 7, '#ae6240');
  oval(c, -11, -17, 3.6, 4, ink);
  oval(c, 20, 3, 12, 10, '#804345');
  oval(c, 25, -2, 4, 2.4, ink);
  path(c, 'M25 0v4q-3 3 -6 0 M25 4q2 2 4 0', ink, 1);
  const blink = Math.pow(Math.max(0, cos(t * 1.33 + 1)), 90);
  if (rest > 0.5 || blink > 0.65) path(c, 'M-1 -4q4 4 8 0', ink, 1.7);
  else {
    oval(c, 3, -5, 2.2, 2.6, ink);
    oval(c, 3.8, -6, 0.7, 0.7, cream);
  }
  oval(c, 0, 1, 4, 2, '#f78775');
  flower(c, 1, -22, 0.73, 0.35 + sin(t * 1.92) * 0.1, true);
  c.restore();
  oval(c, -17, 17, 8, 4.5, '#844341');
  oval(c, 15, 17, 8, 4.5, '#844341');
  c.restore();
}
function butterfly(
  c: C,
  x: number,
  y: number,
  size: number,
  a: number,
  t: number,
  open: number,
) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const flap = 0.61 + 0.35 * sin(t);
  c.scale(size, size);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side * flap, 1);
    c.globalAlpha *= side === 1 ? 1 : open;
    path(
      c,
      'M0 1 Q1 -11 14 -12 Q17 -1 5 2 Q12 6 6 10 Q0 9 0 1',
      gradient(c, -12, 22, gold, '#ffb583', '#da728b'),
    );
    path(c, 'M1 1 Q5 -4 12 -9 M2 1L10 -3 M1 2L6 7', cream, 0.6);
    oval(c, 11, -7, 1.2, 1.2, cream);
    c.restore();
  }
  if (open > 0.45) path(c, 'M0 5V-4L-3 -8M0 -4L3 -8', gold, 0.9);
  c.restore();
}

function flame(c: C, x: number, y: number, t: number, tilt = 0, size = 1) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  glow(c, 0, -10, 42, '#ffab4280');
  glow(c, 0, -9, 20, '#ffda8099');
  c.transform(1, 0, tilt * 0.54 + 0.08 * sin(t * 6), 1 + 0.06 * sin(t * 7.2), 0, 0);
  path(c, 'M0 1 C-14 -3 -2 -16 1 -26 C2 -15 14 -5 0 1', '#ffad45');
  path(c, 'M0 0 C-8 -4 -2 -11 1 -19 C0 -12 9 -5 0 0', '#fffad5');
  c.restore();
}
function matchbox(
  c: C,
  m: { x: number; y: number; id: number; tilt: number },
  t: number,
  u: number,
  quiet: boolean,
) {
  if (u < 0) return;
  const strike = ease((u - 0.53) / 0.37);
  const slide = spring(u / 0.74);
  c.save();
  c.translate(180 + (1 - slide) * 290, 485 - 16 * sin(slide * PI));
  c.rotate(-0.09 + (1 - slide) * 0.4);
  path(c, 'M-39 -19H38V18H-39Z', '#954656');
  path(c, 'M-39 12H38V20H-39Z', '#612f40');
  path(c, 'M-36 -16H35V10H-36Z', gold, 1);
  for (let i = -32; i < 35; i += 5) path(c, `M${i} 14l3 4`, '#e1a074', 1);
  star(c, 0, -3, 12, gold);
  star(c, -19, -3, 4);
  star(c, 19, -3, 4);
  c.restore();
  const x =
    m.id < 0
      ? 180 + 290 * (1 - slide) + 35 * sin(strike * PI * 1.5) * (1 - ease(u - 1))
      : m.x;
  const y =
    m.id < 0
      ? 455 + 46 * (1 - ease((u - 0.84) / 0.49)) + sin(strike * 35) * 2 * sin(strike * PI)
      : m.y;
  c.save();
  c.translate(x, y);
  c.rotate(-0.59 + 0.17 * m.tilt + 0.2 * sin(strike * PI));
  path(c, 'M0 0V54', '#8d4d3f', 6);
  path(c, 'M0 0V54', '#fbd49a', 4);
  oval(c, 0, 1, 4, 6, '#ac4142');
  c.restore();
  if (strike > 0.8) {
    const f = ease((u - 0.78) / 0.51);
    if (f < 1)
      for (let i = 0; i < 11; i++)
        star(
          c,
          x + cos(i * 3) * f * 34,
          y - f * (10 + i * 4) + 12 * f * f,
          3 * (1 - f),
          gold,
        );
    flame(c, x, y, t, m.tilt, 1 + 0.76 * sin(f * PI));
  }
  if (quiet) m.tilt = 0;
  else m.tilt *= 0.87;
}

function starHeight(c: C) {
  return 300 - 0.292 * Math.max(600, (c.canvas.height * 360) / c.canvas.width);
}
// The friends' lights follow their own paths, each with its own period and tint.
function friends(c: C, t: number, flight = 1, center = starHeight(c)) {
  const stars = [
    [-102, 17, 21, '#ffbb95'],
    [-55, -57, 16, '#ffdc91'],
    [95, -27, 24, '#ffc7bb'],
  ] as const;
  stars.forEach(([dx, dy, r, hue], i) => {
    if (i >= wishes.length) return;
    const p = ease((flight - i * 0.058) / 0.82);
    if (!p) return;
    const [sx, sy] = wicks()[i];
    const x = sx + (180 + dx - sx) * p + sin(p * PI) * (-26 + i * 25);
    const y = sy + (center + dy - sy) * p + sin(p * PI) * 32;
    const pulse = 0.91 + 0.1 * cos(t * (1.48 + i * 0.32) + 2 * i);
    const scale = pulse * ease(p * 3);
    glow(c, x, y, r * 2.32, hue + '61');
    star(c, x, y, r * scale, hue);
    star(c, x, y, r * 0.66 * scale, cream);
  });
}
function constellation(c: C, x: number, y: number, t: number, pulse: number) {
  c.save();
  c.translate(x, y);
  c.scale(1 + pulse, 1 + pulse);
  glow(c, 0, 0, 124, '#ffc77151');
  glow(c, 0, 0, 59, '#ffb04f98');
  c.strokeStyle = '#ffe2a475';
  c.lineWidth = 0.65;
  c.beginPath();
  c.arc(0, 0, 34, 0, PI * 2);
  c.stroke();
  c.save();
  c.rotate(-0.31);
  c.beginPath();
  c.ellipse(0, 0, 62, 14, 0, 0, PI * 2);
  c.stroke();
  star(c, 62 * cos(t * 0.49), 14 * sin(t * 0.49), 4, gold);
  c.restore();
  star(c, 0, 0, 55, gold);
  c.rotate(PI / 4);
  star(c, 0, 0, 30, cream);
  c.rotate(-PI / 4);
  star(c, 0, 0, 41, '#fffdeb');
  c.restore();
}
function passage(c: C, u: number) {
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4,
      fly = ease((u - 0.65 - i * 0.027) / 2.31);
    const x = 180 + sin(a) * (55 + fly * 137) + 37 * sin(u * 1.74 + i);
    const y = 270 + cos(a) * 95 - 145 * fly + 42 * sin(i + u * 2);
    c.save();
    c.globalAlpha = 1 - ease((u - 2.43 - i * 0.036) / 0.68);
    butterfly(
      c,
      x,
      y,
      0.47 + (i % 5) * 0.16,
      a + 0.36 * u,
      u * (9 + i * 0.16) + i,
      ease((u - 0.56 - i * 0.04) / 0.75),
    );
    c.restore();
    c.save();
    c.globalAlpha = ease((u - 2.24) / 0.73) * (1 - ease((u - 3.4) / 1.38));
    star(c, x, y, 5, gold);
    c.restore();
  }
  c.save();
  c.globalAlpha = 1 - ease(u / 1.57);
  c.fillStyle = '#ffe4a4';
  c.fillRect(-3000, -3000, 6000, 6000);
  c.restore();
}
export function paint(
  back: C,
  c: C,
  model: ReturnType<typeof shortcake> | null,
  spin: Spin,
  phase: Phase,
  lit: number[],
  m: { x: number; y: number; id: number; tilt: number },
  elapsed: number,
  now: number,
  hit: number,
  quiet: boolean,
) {
  const t = quiet ? 0 : phase === 'note' ? 6.2 + elapsed / 1000 : now / 1000,
    u = quiet ? 9 : elapsed / 1000;
  const final = phase === 'note' || phase === 'sealed';
  stage(back, t, final ? 1 : 0);
  stage(c, t, 0, true);
  if (final) {
    friends(c, t);
    const rest = phase === 'sealed' ? ease(u / 1.35) : 0;
    constellation(
      c,
      180,
      starHeight(c),
      t,
      quiet ? 0 : 0.045 * sin(t * 1.41) + 0.23 * sin(PI * ease((u - 0.77) / 1.17)) * rest,
    );
    if (rest) {
      c.save();
      c.globalAlpha = rest;
      c.translate(180, 377 + 15 * (1 - rest));
      path(c, 'M-80 -41H80V48H-80Z', '#efbd98');
      path(c, 'M-80 48L0 -13L80 48', '#ffdeb3');
      path(c, 'M-80 -41L0 17L80 -41', cream);
      oval(c, 0, 11, 17, 17, '#a93d54');
      flower(c, 0, 11, 1, 0.5);
      c.restore();
      companion(c, 74 + 39 * rest, 320 - 26 * sin(PI * rest), -0.22 * (1 - rest), t, rest);
    }
    return;
  }
  const arriving = phase === 'passage',
    leaving = phase === 'rise';
  const enter = arriving ? ease((u - 2.55) / 1.62) : 1;
  const impact = arriving ? clamp((u - 4.17) / 0.76) : 1;
  const drop = -500 * (1 - enter) + 13 * sin(impact * PI * 3) * Math.pow(1 - impact, 1.6);
  const exit = leaving ? ease((u - 0.48) / 1.51) : 0;
  const age = quiet ? 2 : (now - hit) / 1000;
  const bloom = Math.max(0.001, spring(age / 0.81));
  glow(back, 180, 358, 199, '#ffb57843');
  const a = spin.angle;
  if (model) model.draw(t, spin, lit, bloom, drop, exit, quiet);
  else {
    oval(c, 180, 372 + drop, 135, 43, rose);
    companion(c, 180, 236 + drop, 0, t, 0);
    for (const [x, y] of wicks()) {
      c.fillStyle = cream;
      c.fillRect(x - 5, y + drop, 10, 65);
    }
  }
  if (arriving && !quiet) {
    passage(c, u);
    if (u > 3.1 && u < 4.95) {
      const settle = ease((u - 3.1) / 1.85);
      c.save();
      c.globalAlpha = sin(PI * settle);
      butterfly(c, 60 + 243 * settle, 214 - 96 * sin(PI * settle), 1.35, 0.7, u * 10, 1);
      c.restore();
    }
  }
  if (enter < 1 || (leaving && u > 0.63)) return;
  const out = leaving ? ease(u / 0.59) : 0;
  wicks().forEach(([x, y], i) => {
    const z = i === 0 || i === wishes.length ? 54 : 99;
    const px = 180 + (x - 180) * cos(a) + z * sin(a);
    const py = y + drop + 0.3616 * (z * (cos(a) - 1) - (x - 180) * sin(a));
    if (lit.includes(i))
      flame(
        c,
        px,
        py,
        t * (1 + i * 0.13) + i,
        out,
        (lit.at(-1) === i ? bloom : 1) * (1 - out),
      );
    else if (i === wishes.length && lit.length < wishes.length) {
      path(c, `M${px - 4} ${py - 12}v-4a4 4 0 0 1 8 0v4`, gold, 1.6);
      c.fillStyle = gold;
      c.fillRect(px - 6, py - 12, 12, 8);
    } else {
      glow(c, px, py, 23, '#ffda8377');
      star(c, px, py - 6, 5 + sin(t * 2 + i), gold);
    }
  });
  if (!lit.length && (arriving || phase === 'light')) {
    c.save();
    c.translate(180, 300 - 0.313 * Math.max(600, (c.canvas.height * 360) / c.canvas.width));
    c.globalAlpha = arriving ? ease((u - 4.2) / 1.1) : 1;
    glow(c, 0, 0, 74, '#ffcb7c33');
    c.font = 'italic 39px "Cormorant Garamond", Georgia, serif';
    c.fillStyle = cream;
    c.textAlign = 'center';
    c.fillText(album.name, 0, 12, 205);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.translate(82, 0);
      path(c, 'M32 2 Q58 7 91 -6', '#f5d4929a', 0.8);
      star(c, 55, 2, 6 + sin(t * 1.2 + side), gold);
      star(c, 87, -5, 3);
      c.restore();
    }
    c.restore();
  }
  if (arriving || (phase === 'light' && lit.length < wishes.length))
    matchbox(c, m, t, arriving ? u - 4.79 : 3, quiet);
}

// Remotion renders this shot from its frame number, including the hand-off at the golden wick.
export function ascent(c: C, u: number, progress: number) {
  stage(c, 0, 0, true);
  const reveal = ease((u - 0.65) / 1.06);
  c.globalAlpha = reveal;
  stage(c, u, progress);
  c.globalAlpha = 1;
  const [sx, sy] = wicks()[wishes.length];
  const x = sx + (180 - sx) * progress + sin(progress * PI * 2) * 34;
  const y = sy - (sy - starHeight(c)) * progress + 9 * sin(PI * ease(u / 0.47));
  // A tapered trail follows the arc, then folds into the star.
  const trail = sin(PI * progress);
  if (trail > 0.001) {
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(x, y);
      c.rotate(0.41 * sin(progress * PI * 2 + i * 0.53));
      c.scale(trail * (i === 0 ? 1 : 0.56), trail * (1 + i * 0.32));
      c.globalAlpha = 0.76 - i * 0.18;
      path(
        c,
        'M0 -8 C-23 43 61 63 -21 191 C85 61 -5 35 6 -8',
        i === 0 ? cream : i === 1 ? gold : rose,
      );
      c.restore();
    }
  }
  const burst = sin(PI * ease((u - 1.34) / 2.7));
  const morph = ease((u - 3.42) / 1.19);
  glow(c, x, y, 40 + 400 * burst, '#ffdc9585');
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4 + 0.14 * progress,
      r = (75 + (i % 7) * 26) * burst;
    if (r < 1) continue;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.globalAlpha = 0.52 * burst;
    path(
      c,
      `M0 ${r * 0.38} Q${r * 0.12} ${r * 0.56} 0 ${r * 1.85} Q${r * 0.09} ${r * 0.55} 0 ${r * 0.38}`,
      i % 4 ? gold : cream,
    );
    c.restore();
  }
  for (let i = 0; i < 11; i++) {
    const flight = ease((u - 0.51 - i * 0.084) / 3.56);
    const a = flight * 7.7 + i * 2.4,
      r = sin(PI * flight) * (122 + i * 7);
    c.save();
    c.globalAlpha = sin(flight * PI);
    butterfly(
      c,
      x + r * cos(a),
      y + r * 0.56 * sin(a) + r * 0.57,
      0.49 + i * 0.068,
      sin(a),
      u * (11 + i * 0.27) + i,
      1,
    );
    c.restore();
  }
  friends(c, u, progress);
  if (morph < 1) flame(c, x, y, u, 0.24 * sin(u * 5), (1 - morph) * (1 + burst * 1.7));
  if (morph > 0) constellation(c, x, y, u, morph - 1 + 0.28 * sin(PI * morph));
}
export function story(done: (blob: Blob) => void) {
  const el = document.createElement('canvas');
  el.width = 1080;
  el.height = 1920;
  const c = el.getContext('2d')!;
  stage(c, 3, 1);
  friends(c, 3, 1, 169);
  constellation(c, 180, 169, 3, 0.33);
  c.fillStyle = cream;
  c.font = 'italic 44px "Cormorant Garamond", Georgia, serif';
  c.textAlign = 'center';
  c.fillText(starTitle(), 180, 302, 326);
  c.font = '16px Georgia,serif';
  c.fillStyle = gold;
  c.fillText(msg('birthday'), 180, 351);
  companion(c, 179, 463, -0.09, 1, 0.4);
  for (let i = 0; i < 7; i++)
    flower(c, 112 + i * 22, 490 + 6 * sin(i), 0.85 + 0.26 * cos(i), i * 0.7, !!(i % 2));
  butterfly(c, 235, 416, 1.25, 0.5, 1, 1);
  el.toBlob((blob) => {
    if (blob) done(blob);
  });
}
