import * as THREE from 'three';
import { PALETTE, PERFORMANCE } from '../config/museumConfig.ts';

export interface MuseumTextureSet {
  readonly wallPlaster: THREE.CanvasTexture;
  readonly walnutFloor: THREE.CanvasTexture;
  readonly benchWood: THREE.CanvasTexture;
  readonly spotlightCone: THREE.CanvasTexture;
  readonly blobShadow: THREE.CanvasTexture;
  readonly matcapClay: THREE.CanvasTexture;
  readonly dustMote: THREE.CanvasTexture;
  readonly wovenRug: THREE.CanvasTexture;
}

function clampSize(size: number): number {
  return Math.min(size, PERFORMANCE.MAX_PROCEDURAL_TEXTURE_SIZE);
}

function createCanvas(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const safeSize = clampSize(size);
  const canvas = document.createElement('canvas');
  canvas.width = safeSize;
  canvas.height = safeSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural texture.');
  }
  return { canvas, ctx };
}

/** Deterministic fast PRNG so wall plaster and walnut grain look curated every load */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class TextureRegistry {
  private readonly textures: THREE.CanvasTexture[] = [];

  register(tex: THREE.CanvasTexture): THREE.CanvasTexture {
    // Disable expensive anisotropic filtering across mobile and integrated GPUs
    tex.anisotropy = 1;
    this.textures.push(tex);
    return tex;
  }

  getCount(): number {
    return this.textures.length;
  }

  dispose(): number {
    const count = this.textures.length;
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures.length = 0;
    return count;
  }
}

function buildWallPlaster(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 512;
  const { canvas, ctx } = createCanvas(size);
  const rand = mulberry32(2201);

  ctx.fillStyle = PALETTE.museumWalls;
  ctx.fillRect(0, 0, size, size);

  // Soft troweled warm sunlit cream-apricot plaster variation
  for (let i = 0; i < 62; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 34 + rand() * 88;
    const isLight = rand() > 0.45;
    const alpha = 0.032 + rand() * 0.038;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) {
          continue;
        }
        const grad = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grad.addColorStop(
          0,
          isLight
            ? `rgba(244, 226, 200, ${alpha.toFixed(3)})`
            : `rgba(166, 130, 102, ${alpha.toFixed(3)})`,
        );
        grad.addColorStop(1, 'rgba(201, 179, 154, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }

  // Baked vertical cozy gallery glow (soft shadow at cornice/baseboard, warm sunlit mid-wall)
  const vGrad = ctx.createLinearGradient(0, 0, 0, size);
  vGrad.addColorStop(0.0, 'rgba(115, 85, 63, 0.24)');
  vGrad.addColorStop(0.26, 'rgba(255, 232, 192, 0.14)');
  vGrad.addColorStop(0.54, 'rgba(255, 228, 184, 0.18)');
  vGrad.addColorStop(0.78, 'rgba(148, 114, 86, 0.08)');
  vGrad.addColorStop(1.0, 'rgba(98, 72, 52, 0.28)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, size, size);

  // Fine matte mineral grain
  const img = ctx.getImageData(0, 0, size, size);
  const { data } = img;
  for (let i = 0; i < data.length; i += 4) {
    const delta = (rand() - 0.5) * 9;
    data[i] = Math.max(0, Math.min(255, data[i] + delta));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + delta * 0.94));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + delta * 0.88));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  // Repeat horizontally only so the baked vertical light gradient spans floor->ceiling once
  tex.repeat.set(2.4, 1.0);
  return registry.register(tex);
}

function buildWalnutFloor(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 512;
  const { canvas, ctx } = createCanvas(size);
  const rand = mulberry32(2202);

  ctx.fillStyle = PALETTE.walnutFloor;
  ctx.fillRect(0, 0, size, size);

  const plankRows = 8;
  const plankH = size / plankRows;

  for (let row = 0; row < plankRows; row++) {
    const y0 = row * plankH;
    const toneShift = (rand() - 0.5) * 26;
    const rBase = Math.round(158 + toneShift);
    const gBase = Math.round(117 + toneShift * 0.78);
    const bBase = Math.round(79 + toneShift * 0.62);

    ctx.fillStyle = `rgb(${rBase}, ${gBase}, ${bBase})`;
    ctx.fillRect(0, y0, size, plankH);

    // Subtle honey-oak center-sheen baked per plank so MeshBasicMaterial reads warm
    const plankSheen = ctx.createLinearGradient(0, y0, 0, y0 + plankH);
    plankSheen.addColorStop(0.0, 'rgba(84, 58, 38, 0.14)');
    plankSheen.addColorStop(0.45, 'rgba(255, 228, 180, 0.10)');
    plankSheen.addColorStop(1.0, 'rgba(84, 58, 38, 0.16)');
    ctx.fillStyle = plankSheen;
    ctx.fillRect(0, y0, size, plankH);

    // Subtle lengthwise honey-oak wood fibers
    for (let s = 0; s < 24; s++) {
      const sy = y0 + rand() * plankH;
      const dark = rand() > 0.42;
      ctx.strokeStyle = dark
        ? `rgba(92, 62, 38, ${(0.08 + rand() * 0.08).toFixed(3)})`
        : `rgba(214, 174, 130, ${(0.07 + rand() * 0.08).toFixed(3)})`;
      ctx.lineWidth = 0.8 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      const midY = sy + (rand() - 0.5) * 3.5;
      ctx.quadraticCurveTo(size * 0.5, midY, size, sy);
      ctx.stroke();
    }

    // Staggered vertical plank joint
    const jointX = ((row * 197 + 90) % size) + (rand() - 0.5) * 28;
    ctx.fillStyle = 'rgba(72, 48, 30, 0.36)';
    ctx.fillRect(jointX, y0, 2, plankH);

    // Slight tonal variation past the joint
    ctx.fillStyle = rand() > 0.5 ? 'rgba(66, 44, 28, 0.07)' : 'rgba(222, 182, 138, 0.08)';
    ctx.fillRect(jointX + 2, y0, size - jointX, plankH);

    // Horizontal plank seam + subtle bevel edge
    ctx.fillStyle = 'rgba(68, 46, 30, 0.40)';
    ctx.fillRect(0, y0, size, 2);
    ctx.fillStyle = 'rgba(216, 178, 136, 0.14)';
    ctx.fillRect(0, y0 + 2, size, 1);
  }

  // Slight warm overhead gallery lift baked subtly across tile center
  const lift = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  lift.addColorStop(0, 'rgba(255, 232, 190, 0.07)');
  lift.addColorStop(1, 'rgba(84, 58, 38, 0.07)');
  ctx.fillStyle = lift;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3.4);
  return registry.register(tex);
}

function buildBenchWood(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  const rand = mulberry32(2203);

  ctx.fillStyle = PALETTE.benchSeat;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const y = rand() * size;
    ctx.strokeStyle =
      rand() > 0.45
        ? `rgba(42, 30, 22, ${(0.06 + rand() * 0.09).toFixed(3)})`
        : `rgba(138, 106, 80, ${(0.06 + rand() * 0.07).toFixed(3)})`;
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(size * 0.5, y + (rand() - 0.5) * 4, size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1);
  return registry.register(tex);
}

function buildSpotlightCone(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  // Warm soft gallery wall wash fading down and out cleanly with zero hard edges
  const cx = size * 0.5;
  const cy = size * 0.34;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, size * 0.48, size * 0.52);
  grad.addColorStop(0, 'rgba(255, 236, 194, 0.68)');
  grad.addColorStop(0.32, 'rgba(255, 230, 182, 0.34)');
  grad.addColorStop(0.68, 'rgba(248, 220, 172, 0.10)');
  grad.addColorStop(1, 'rgba(248, 220, 172, 0)');

  ctx.save();
  ctx.translate(cx, size * 0.5);
  ctx.scale(0.84, 1.0);
  ctx.translate(-cx, -size * 0.5);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // Gentle vertical top cone falloff so pool originates beneath the ceiling track can
  const cone = ctx.createLinearGradient(0, 0, 0, size);
  cone.addColorStop(0, 'rgba(255, 234, 190, 0.0)');
  cone.addColorStop(0.14, 'rgba(255, 234, 190, 0.18)');
  cone.addColorStop(0.42, 'rgba(255, 234, 190, 0.05)');
  cone.addColorStop(1, 'rgba(255, 234, 190, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(size * 0.36, 0);
  ctx.lineTo(size * 0.64, 0);
  ctx.lineTo(size * 0.96, size * 0.92);
  ctx.lineTo(size * 0.04, size * 0.92);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registry.register(tex);
}

function buildBlobShadow(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(28, 21, 17, 0.62)');
  grad.addColorStop(0.48, 'rgba(28, 21, 17, 0.28)');
  grad.addColorStop(0.8, 'rgba(28, 21, 17, 0.07)');
  grad.addColorStop(1, 'rgba(28, 21, 17, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registry.register(tex);
}

/**
 * Tiny 128x128 rich neutral matte sculpture ramp for MeshMatcapMaterial.
 * Calibrated with NO blown-out pure white highlight so cream sweaters, warm skin,
 * and clay stay sculptural and grounded with zero dynamic lights:
 *   upper-front key ~ #DFD8CE, neutral midtone ~ #B5ABA0,
 *   deep soft shadow ~ #675C54, gentle warm rim bounce along edges.
 */
function buildMatcapClay(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = createCanvas(size);
  const img = ctx.createImageData(size, size);
  const { data } = img;

  // Normalized upper-front-right warm gallery key direction
  const lx = 0.38;
  const ly = 0.62;
  const lz = 0.68;
  const lLen = Math.hypot(lx, ly, lz);
  const keyX = lx / lLen;
  const keyY = ly / lLen;
  const keyZ = lz / lLen;

  for (let py = 0; py < size; py++) {
    const ny = 1 - ((py + 0.5) / size) * 2;
    for (let px = 0; px < size; px++) {
      const nx = ((px + 0.5) / size) * 2 - 1;
      const rSq = nx * nx + ny * ny;
      let nz = 0;
      let vx = nx;
      let vy = ny;
      if (rSq < 1) {
        nz = Math.sqrt(1 - rSq);
      } else {
        const inv = 1 / Math.sqrt(rSq);
        vx *= inv;
        vy *= inv;
      }

      // Soft matte wrapped Lambertian key (prevents harsh clipping or whiteouts)
      const ndotl = vx * keyX + vy * keyY + nz * keyZ;
      const wrapKey = Math.max(0, (ndotl + 0.38) / 1.38);
      const softKey = wrapKey * wrapKey * (3 - 2 * wrapKey);

      // Base deep soft shadow (#675C54) -> upper-front key (#DFD8CE)
      let r = 0.404 + (0.875 - 0.404) * softKey;
      let g = 0.361 + (0.847 - 0.361) * softKey;
      let b = 0.329 + (0.808 - 0.329) * softKey;

      // Subtle warm floor bounce from lower hemisphere + gentle grazing rim lift
      const bounce = Math.max(0, -vy) * 0.085;
      const rim = Math.pow(Math.max(0, 1 - nz), 2.5) * 0.08;
      r += bounce * 1.12 + rim * 1.1;
      g += bounce * 0.88 + rim * 0.94;
      b += bounce * 0.68 + rim * 0.78;

      const idx = (py * size + px) * 4;
      data[idx] = Math.round(Math.min(0.91, Math.max(0, r)) * 255);
      data[idx + 1] = Math.round(Math.min(0.89, Math.max(0, g)) * 255);
      data[idx + 2] = Math.round(Math.min(0.86, Math.max(0, b)) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return registry.register(tex);
}

function buildDustMoteSprite(registry: TextureRegistry): THREE.CanvasTexture {
  const size = 64;
  const { canvas, ctx } = createCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    0,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0.0, 'rgba(255, 240, 200, 0.95)');
  grad.addColorStop(0.35, 'rgba(248, 220, 164, 0.45)');
  grad.addColorStop(1.0, 'rgba(248, 220, 164, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return registry.register(tex);
}

/**
 * Muted terracotta, cream, and sage woven gallery runner rug (512x256).
 */
function buildWovenRug(registry: TextureRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for woven rug.');
  }
  const rand = mulberry32(2209);

  // Base muted terracotta weave
  ctx.fillStyle = PALETTE.rugBase;
  ctx.fillRect(0, 0, 512, 256);

  // Cream outer border + sage inner pinstripe
  ctx.strokeStyle = PALETTE.rugAccent;
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 18, 472, 220);

  ctx.strokeStyle = PALETTE.rugSage;
  ctx.lineWidth = 5;
  ctx.strokeRect(38, 34, 436, 188);

  // Quiet geometric diamond medallions down the center
  ctx.fillStyle = 'rgba(227, 209, 184, 0.36)';
  for (const cx of [140, 256, 372]) {
    ctx.beginPath();
    ctx.moveTo(cx, 88);
    ctx.lineTo(cx + 42, 128);
    ctx.lineTo(cx, 168);
    ctx.lineTo(cx - 42, 128);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(122, 140, 107, 0.32)';
    ctx.beginPath();
    ctx.moveTo(cx, 106);
    ctx.lineTo(cx + 22, 128);
    ctx.lineTo(cx, 150);
    ctx.lineTo(cx - 22, 128);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(227, 209, 184, 0.36)';
  }

  // Subtle woven thread lines across entire surface
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(245, 232, 212, 0.06)' : 'rgba(68, 46, 34, 0.06)';
    ctx.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 6) {
    ctx.fillStyle = 'rgba(68, 46, 34, 0.04)';
    ctx.fillRect(x, 0, 1, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registry.register(tex);
}

/**
 * Charming warm mid-century art-card placeholder for empty or not-yet-uploaded
 * exhibit slots. Every exhibit receives its own calm botanical/sun composition.
 */
export function buildExhibitPlaceholderTexture(
  registry: TextureRegistry,
  index: number,
  title: string,
  caption: string,
): THREE.CanvasTexture {
  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  // Soft ivory paper mat
  ctx.fillStyle = PALETTE.innerMat;
  ctx.fillRect(0, 0, size, size);

  // Subtle warm inner print box
  const pad = 44;
  const w = size - pad * 2;
  const h = size - pad * 2 - 42;
  const palettes: readonly [string, string, string, string][] = [
    ['#E8D5BE', '#C97B5A', '#7A8C6B', '#543D2E'],
    ['#E3D9C8', '#D1A05E', '#8E6A52', '#47362A'],
    ['#E9DAC7', '#B86E5C', '#6F8460', '#4A382C'],
    ['#E0D5C2', '#C28A5B', '#738570', '#45352A'],
    ['#ECE0CE', '#D4A85E', '#B56B4E', '#4F392A'],
  ];
  const [bg, accentA, accentB, ink] = palettes[index % palettes.length];

  ctx.fillStyle = bg;
  ctx.fillRect(pad, pad, w, h);

  // Minimal warm sculptural shapes (no clichés, soft gallery print aesthetic)
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, w, h);
  ctx.clip();

  if (index % 3 === 0) {
    // Warm rising sun + terraced hills
    ctx.fillStyle = accentA;
    ctx.beginPath();
    ctx.arc(pad + w * 0.56, pad + h * 0.44, w * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentB;
    ctx.beginPath();
    ctx.ellipse(pad + w * 0.25, pad + h * 0.92, w * 0.58, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.ellipse(pad + w * 0.8, pad + h * 0.96, w * 0.48, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (index % 3 === 1) {
    // Arched window + quiet botanical stem
    ctx.fillStyle = accentA;
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.arc(pad + w * 0.5, pad + h * 0.45, w * 0.28, Math.PI, 0);
    ctx.lineTo(pad + w * 0.78, pad + h * 0.9);
    ctx.lineTo(pad + w * 0.22, pad + h * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pad + w * 0.5, pad + h * 0.92);
    ctx.quadraticCurveTo(pad + w * 0.46, pad + h * 0.62, pad + w * 0.52, pad + h * 0.36);
    ctx.stroke();
    ctx.fillStyle = accentB;
    ctx.beginPath();
    ctx.ellipse(pad + w * 0.43, pad + h * 0.56, 30, 14, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(pad + w * 0.58, pad + h * 0.48, 28, 13, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Balanced warm mid-century blocks + brass disc
    ctx.fillStyle = accentB;
    ctx.fillRect(pad + w * 0.14, pad + h * 0.52, w * 0.36, h * 0.36);
    ctx.fillStyle = accentA;
    ctx.beginPath();
    ctx.arc(pad + w * 0.64, pad + h * 0.42, w * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad + w * 0.26, pad + h * 0.22, w * 0.52, h * 0.56);
  }
  ctx.restore();

  // Thin crisp inner print hairline
  ctx.strokeStyle = 'rgba(78, 58, 44, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, w, h);

  // Quiet serif/editorial caption tucked inside bottom mat
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.78;
  ctx.font = '600 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, size * 0.5, size - 48);
  ctx.globalAlpha = 0.52;
  ctx.font = '14px Georgia, serif';
  ctx.fillText(caption, size * 0.5, size - 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registry.register(tex);
}

export function createMuseumTextures(registry: TextureRegistry): MuseumTextureSet {
  return {
    wallPlaster: buildWallPlaster(registry),
    walnutFloor: buildWalnutFloor(registry),
    benchWood: buildBenchWood(registry),
    spotlightCone: buildSpotlightCone(registry),
    blobShadow: buildBlobShadow(registry),
    matcapClay: buildMatcapClay(registry),
    dustMote: buildDustMoteSprite(registry),
    wovenRug: buildWovenRug(registry),
  };
}
