import * as THREE from 'three';
import { album } from '../config/wishes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BENCH_CONFIG,
  DOOR_SLOT,
  DUST_MOTE_CONFIG,
  PAINTING_SLOTS,
  PALETTE,
  PERFORMANCE,
  ROOM_DIMENSIONS,
} from '../config/museumConfig.ts';
import type { ExhibitConfig, ExhibitFitMode } from '../types/museum.ts';
import {
  buildExhibitPlaceholderTexture,
  type MuseumTextureSet,
  type TextureRegistry,
} from './textures.ts';

export interface DoorPortalHandle {
  readonly unlockAndOpen: () => void;
  readonly resetClosed: () => void;
  readonly isUnlocked: () => boolean;
  readonly update: (dt: number, elapsed: number) => void;
}

export interface RoomShellHandle {
  readonly root: THREE.Group;
  readonly ceilingGroup: THREE.Group;
  readonly entranceWallGroup: THREE.Group;
  readonly door: DoorPortalHandle;
}

export interface CapybaraHandle {
  readonly group: THREE.Group;
  readonly update: (elapsed: number, dt: number, x: number, z: number) => void;
}

interface GeometryBatchEntry {
  geometry: THREE.BufferGeometry;
  matrix?: THREE.Matrix4;
  colorHex?: string;
}

/**
 * Normalizes a list of geometries (non-indexed, matching attributes, optional
 * linear vertex colors) and merges them into a single BufferGeometry, disposing
 * every temporary source geometry afterward to prevent GPU leaks.
 */
function mergeNormalizedBatch(
  entries: GeometryBatchEntry[],
  options: { includeNormals: boolean; includeUV: boolean; includeColor?: boolean },
): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  const tempColor = new THREE.Color();

  for (const entry of entries) {
    const src = entry.geometry;
    const geom = src.index ? src.toNonIndexed() : src.clone();
    src.dispose();

    if (entry.matrix) {
      geom.applyMatrix4(entry.matrix);
    }

    if (options.includeNormals) {
      if (!geom.getAttribute('normal')) {
        geom.computeVertexNormals();
      }
    } else if (geom.getAttribute('normal')) {
      geom.deleteAttribute('normal');
    }

    if (!options.includeUV && geom.getAttribute('uv')) {
      geom.deleteAttribute('uv');
    }

    // Strip any stray attributes (e.g. tangent/uv1) so mergeGeometries never rejects
    for (const key of Object.keys(geom.attributes)) {
      if (key === 'position') continue;
      if (key === 'normal' && options.includeNormals) continue;
      if (key === 'uv' && options.includeUV) continue;
      if (key === 'color' && options.includeColor) continue;
      geom.deleteAttribute(key);
    }

    if (options.includeColor) {
      const posAttr = geom.getAttribute('position');
      const count = posAttr.count;
      const colors = new Float32Array(count * 3);
      tempColor.set(entry.colorHex ?? '#FFFFFF');
      for (let i = 0; i < count; i++) {
        colors[i * 3] = tempColor.r;
        colors[i * 3 + 1] = tempColor.g;
        colors[i * 3 + 2] = tempColor.b;
      }
      geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }

    prepared.push(geom);
  }

  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) {
    g.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge static museum geometries.');
  }
  return merged;
}

function makeTransformMatrix(
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Matrix4 {
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  mat.compose(new THREE.Vector3(x, y, z), quat, new THREE.Vector3(1, 1, 1));
  return mat;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

/**
 * Builds the closed interior museum shell with ZERO dynamic lights:
 * all static architectural surfaces use MeshBasicMaterial paired with baked
 * vertical wall warmth / walnut plank tone variation, and matching static
 * sub-parts are merged so visible room draw calls drop from ~59 down to 8
 * (plus 3 for the cutaway entrance wall when visible).
 */
function createPortalGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm sunlit golden portal glow shining out from the birthday room
    const base = ctx.createLinearGradient(0, 0, 0, size);
    base.addColorStop(0.0, '#FFF1CC');
    base.addColorStop(0.42, '#FFE09E');
    base.addColorStop(0.78, '#F2BE68');
    base.addColorStop(1.0, '#D99B4A');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    const core = ctx.createRadialGradient(
      size * 0.5,
      size * 0.46,
      size * 0.05,
      size * 0.5,
      size * 0.48,
      size * 0.56,
    );
    core.addColorStop(0.0, 'rgba(255, 250, 232, 0.96)');
    core.addColorStop(0.45, 'rgba(255, 230, 168, 0.58)');
    core.addColorStop(1.0, 'rgba(232, 178, 92, 0.0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 1;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createFloorSpillTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, 'rgba(255, 232, 174, 0.72)');
    grad.addColorStop(0.35, 'rgba(248, 214, 144, 0.34)');
    grad.addColorStop(0.75, 'rgba(238, 194, 118, 0.08)');
    grad.addColorStop(1.0, 'rgba(238, 194, 118, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(size * 0.16, 0);
    ctx.lineTo(size * 0.84, 0);
    ctx.lineTo(size * 0.98, size);
    ctx.lineTo(size * 0.02, size);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 1;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function buildRoomShell(
  textures: MuseumTextureSet,
  initialDoorUnlocked = false,
): RoomShellHandle {
  const group = new THREE.Group();
  group.name = 'museum-room-shell';

  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'museum-ceiling-cutaway';
  group.add(ceilingGroup);

  const entranceWallGroup = new THREE.Group();
  entranceWallGroup.name = 'museum-entrance-wall-cutaway';
  group.add(entranceWallGroup);

  const { width, depth, height, halfWidth, halfDepth } = ROOM_DIMENSIONS;

  // All static architecture uses MeshBasicMaterial (zero per-fragment light math)
  const wallMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: textures.wallPlaster,
    side: THREE.FrontSide,
  });

  const lowerWallMat = new THREE.MeshBasicMaterial({
    color: PALETTE.wallTrim,
    side: THREE.FrontSide,
  });

  const floorMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: textures.walnutFloor,
    side: THREE.FrontSide,
  });

  const ceilingMat = new THREE.MeshBasicMaterial({
    color: PALETTE.ceiling,
    side: THREE.FrontSide,
  });

  // Vertex-colored static trim keeps subtle bevel/depth cues without lights
  const trimMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });

  const brassMat = new THREE.MeshBasicMaterial({
    color: PALETTE.antiqueBrass,
  });

  const spotlightMat = new THREE.MeshBasicMaterial({
    map: textures.spotlightCone,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const doorSpotMat = new THREE.MeshBasicMaterial({
    map: textures.spotlightCone,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const lampLensMat = new THREE.MeshBasicMaterial({
    color: PALETTE.ambientGlow,
  });

  // 1) Floor (+Y normal)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.name = 'floor';
  floor.rotation.x = -Math.PI / 2;
  floor.matrixAutoUpdate = false;
  floor.updateMatrix();
  group.add(floor);

  // 2) Main visible walls (far, left, right) merged into 1 draw call
  const mainWallMesh = new THREE.Mesh(
    mergeNormalizedBatch(
      [
        {
          geometry: new THREE.PlaneGeometry(width, height),
          matrix: makeTransformMatrix(0, height / 2, -halfDepth),
        },
        {
          geometry: new THREE.PlaneGeometry(depth, height),
          matrix: makeTransformMatrix(-halfWidth, height / 2, 0, 0, Math.PI / 2),
        },
        {
          geometry: new THREE.PlaneGeometry(depth, height),
          matrix: makeTransformMatrix(halfWidth, height / 2, 0, 0, -Math.PI / 2),
        },
      ],
      { includeNormals: false, includeUV: true },
    ),
    wallMat,
  );
  mainWallMesh.name = 'walls-main';
  mainWallMesh.matrixAutoUpdate = false;
  mainWallMesh.updateMatrix();
  group.add(mainWallMesh);

  // Entrance back wall kept separate for cutaway visibility
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMat);
  backWall.name = 'wall-entrance';
  backWall.position.set(0, height / 2, halfDepth);
  backWall.rotation.y = Math.PI;
  backWall.matrixAutoUpdate = false;
  backWall.updateMatrix();
  entranceWallGroup.add(backWall);

  // Ceiling plane inside cutaway group
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), ceilingMat);
  ceiling.name = 'ceiling';
  ceiling.position.y = height;
  ceiling.rotation.x = Math.PI / 2;
  ceiling.matrixAutoUpdate = false;
  ceiling.updateMatrix();
  ceilingGroup.add(ceiling);

  // Architectural moldings & doorway dimensions
  const wainscotH = 0.82;
  const railY = 0.84;
  const railH = 0.045;
  const railD = 0.032;
  const baseboardH = 0.16;
  const baseboardD = 0.042;
  const corniceH = 0.12;
  const corniceD = 0.055;

  const dw = DOOR_SLOT.width;
  const dh = DOOR_SLOT.height;
  const jambW = 0.11;
  const jambD = 0.1;

  const doorHalfW = dw / 2 + jambW;
  const farLeftSpan = DOOR_SLOT.x - doorHalfW - -halfWidth;
  const farRightSpan = halfWidth - (DOOR_SLOT.x + doorHalfW);
  const farLeftCenter = -halfWidth + farLeftSpan / 2;
  const farRightCenter = halfWidth - farRightSpan / 2;

  // 3) Lower wainscoting planes (main room merged into 1 draw call)
  const wainscotMain = new THREE.Mesh(
    mergeNormalizedBatch(
      [
        {
          geometry: new THREE.PlaneGeometry(depth, wainscotH),
          matrix: makeTransformMatrix(-halfWidth + 0.004, wainscotH / 2, 0, 0, Math.PI / 2),
        },
        {
          geometry: new THREE.PlaneGeometry(depth, wainscotH),
          matrix: makeTransformMatrix(halfWidth - 0.004, wainscotH / 2, 0, 0, -Math.PI / 2),
        },
        {
          geometry: new THREE.PlaneGeometry(farLeftSpan, wainscotH),
          matrix: makeTransformMatrix(farLeftCenter, wainscotH / 2, -halfDepth + 0.004),
        },
        {
          geometry: new THREE.PlaneGeometry(farRightSpan, wainscotH),
          matrix: makeTransformMatrix(farRightCenter, wainscotH / 2, -halfDepth + 0.004),
        },
      ],
      { includeNormals: false, includeUV: false },
    ),
    lowerWallMat,
  );
  wainscotMain.name = 'wainscot-main';
  wainscotMain.matrixAutoUpdate = false;
  wainscotMain.updateMatrix();
  group.add(wainscotMain);

  // Entrance wall wainscot (separate for cutaway visibility)
  const entranceWainscot = new THREE.Mesh(
    new THREE.PlaneGeometry(width, wainscotH),
    lowerWallMat,
  );
  entranceWainscot.name = 'wainscot-entrance';
  entranceWainscot.position.set(0, wainscotH / 2, halfDepth - 0.004);
  entranceWainscot.rotation.y = Math.PI;
  entranceWainscot.matrixAutoUpdate = false;
  entranceWainscot.updateMatrix();
  entranceWallGroup.add(entranceWainscot);

  // Subtle shade variations baked as vertex colors so trim reads crisply with 0 lights
  const baseboardColor = PALETTE.baseboard;
  const chairRailColor = '#8A674B';
  const doorInsetColor = '#533725';
  const jambColor = '#6B4D38';
  const headerColor = '#7D5C43';

  // 4) Main room trim (chair rails + baseboards + door insets + jambs + header -> 1 draw call)
  const trimMainEntries: GeometryBatchEntry[] = [
    // Chair rails
    {
      geometry: new THREE.BoxGeometry(railD, railH, depth),
      matrix: makeTransformMatrix(-halfWidth + railD / 2, railY, 0),
      colorHex: chairRailColor,
    },
    {
      geometry: new THREE.BoxGeometry(railD, railH, depth),
      matrix: makeTransformMatrix(halfWidth - railD / 2, railY, 0),
      colorHex: chairRailColor,
    },
    {
      geometry: new THREE.BoxGeometry(farLeftSpan, railH, railD),
      matrix: makeTransformMatrix(farLeftCenter, railY, -halfDepth + railD / 2),
      colorHex: chairRailColor,
    },
    {
      geometry: new THREE.BoxGeometry(farRightSpan, railH, railD),
      matrix: makeTransformMatrix(farRightCenter, railY, -halfDepth + railD / 2),
      colorHex: chairRailColor,
    },
    // Baseboards
    {
      geometry: new THREE.BoxGeometry(baseboardD, baseboardH, depth),
      matrix: makeTransformMatrix(-halfWidth + baseboardD / 2, baseboardH / 2, 0),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(baseboardD, baseboardH, depth),
      matrix: makeTransformMatrix(halfWidth - baseboardD / 2, baseboardH / 2, 0),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(farLeftSpan, baseboardH, baseboardD),
      matrix: makeTransformMatrix(farLeftCenter, baseboardH / 2, -halfDepth + baseboardD / 2),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(farRightSpan, baseboardH, baseboardD),
      matrix: makeTransformMatrix(
        farRightCenter,
        baseboardH / 2,
        -halfDepth + baseboardD / 2,
      ),
      colorHex: baseboardColor,
    },
    // Door jambs + header architrave
    {
      geometry: new THREE.BoxGeometry(jambW, dh + jambW, jambD),
      matrix: makeTransformMatrix(
        DOOR_SLOT.x - dw / 2 - jambW / 2,
        (dh + jambW) / 2,
        -halfDepth + jambD / 2,
      ),
      colorHex: jambColor,
    },
    {
      geometry: new THREE.BoxGeometry(jambW, dh + jambW, jambD),
      matrix: makeTransformMatrix(
        DOOR_SLOT.x + dw / 2 + jambW / 2,
        (dh + jambW) / 2,
        -halfDepth + jambD / 2,
      ),
      colorHex: jambColor,
    },
    {
      geometry: new THREE.BoxGeometry(dw + jambW * 2 + 0.08, jambW + 0.03, jambD + 0.025),
      matrix: makeTransformMatrix(
        DOOR_SLOT.x,
        dh + (jambW + 0.03) / 2,
        -halfDepth + (jambD + 0.025) / 2,
      ),
      colorHex: headerColor,
    },
  ];
  const trimMainMesh = new THREE.Mesh(
    mergeNormalizedBatch(trimMainEntries, {
      includeNormals: false,
      includeUV: false,
      includeColor: true,
    }),
    trimMat,
  );
  trimMainMesh.name = 'trim-and-door-frame';
  trimMainMesh.matrixAutoUpdate = false;
  trimMainMesh.updateMatrix();
  group.add(trimMainMesh);

  // Entrance wall trim (chair rail + baseboard merged into 1 draw call)
  const entranceTrimMesh = new THREE.Mesh(
    mergeNormalizedBatch(
      [
        {
          geometry: new THREE.BoxGeometry(width, railH, railD),
          matrix: makeTransformMatrix(0, railY, halfDepth - railD / 2),
          colorHex: chairRailColor,
        },
        {
          geometry: new THREE.BoxGeometry(width, baseboardH, baseboardD),
          matrix: makeTransformMatrix(0, baseboardH / 2, halfDepth - baseboardD / 2),
          colorHex: baseboardColor,
        },
      ],
      { includeNormals: false, includeUV: false, includeColor: true },
    ),
    trimMat,
  );
  entranceTrimMesh.name = 'trim-entrance';
  entranceTrimMesh.matrixAutoUpdate = false;
  entranceTrimMesh.updateMatrix();
  entranceWallGroup.add(entranceTrimMesh);

  // 5) Warm golden glowing portal behind the doorway (revealed once unlocked)
  const portalTex = createPortalGlowTexture();
  const paintSky = animatePortal(portalTex);
  const portalMat = new THREE.MeshBasicMaterial({
    map: portalTex,
    side: THREE.FrontSide,
  });
  const portalPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(dw + 0.02, dh + 0.02),
    portalMat,
  );
  portalPlane.name = 'door-portal-glow';
  portalPlane.position.set(DOOR_SLOT.x, dh / 2, -halfDepth + 0.014);
  portalPlane.visible = initialDoorUnlocked;
  portalPlane.matrixAutoUpdate = false;
  portalPlane.updateMatrix();
  group.add(portalPlane);

  // Subtle warm light spill across the honey-oak floor in front of open doorway
  const spillTex = createFloorSpillTexture();
  const spillMat = new THREE.MeshBasicMaterial({
    map: spillTex,
    transparent: true,
    opacity: initialDoorUnlocked ? 0.52 : 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const spillPlane = new THREE.Mesh(new THREE.PlaneGeometry(dw + 1.15, 2.35), spillMat);
  spillPlane.name = 'door-light-spill';
  spillPlane.rotation.x = -Math.PI / 2;
  spillPlane.position.set(DOOR_SLOT.x, 0.007, -halfDepth + 1.16);
  spillPlane.visible = initialDoorUnlocked;
  spillPlane.matrixAutoUpdate = false;
  spillPlane.updateMatrix();
  group.add(spillPlane);

  // 6) Hinged door leaf + insets + brass handle merged into 1 single draw call
  // Hinged cleanly at the door's left jamb so positive Y rotation swings it inward.
  const doorHinge = new THREE.Group();
  doorHinge.name = 'door-hinge-pivot';
  doorHinge.position.set(DOOR_SLOT.x - dw / 2, 0, -halfDepth + 0.032);
  const doorOpenAngle = -1.46;

  const hingedDoorMesh = new THREE.Mesh(
    mergeNormalizedBatch(
      [
        {
          geometry: new THREE.BoxGeometry(dw, dh, 0.05),
          matrix: makeTransformMatrix(dw / 2, dh / 2, 0),
          colorHex: PALETTE.doorWood,
        },
        {
          geometry: new THREE.BoxGeometry(dw - 0.34, 0.88, 0.018),
          matrix: makeTransformMatrix(dw / 2, 1.78, 0.03),
          colorHex: doorInsetColor,
        },
        {
          geometry: new THREE.BoxGeometry(dw - 0.34, 0.88, 0.018),
          matrix: makeTransformMatrix(dw / 2, 0.72, 0.03),
          colorHex: doorInsetColor,
        },
        {
          geometry: new THREE.BoxGeometry(0.055, 0.24, 0.012),
          matrix: makeTransformMatrix(dw - 0.16, 1.06, 0.033),
          colorHex: PALETTE.antiqueBrass,
        },
        {
          geometry: new THREE.CylinderGeometry(0.012, 0.012, 0.18, 10),
          matrix: makeTransformMatrix(dw - 0.16, 1.06, 0.073),
          colorHex: PALETTE.antiqueBrass,
        },
        {
          geometry: new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8),
          matrix: makeTransformMatrix(dw - 0.16, 1.13, 0.053, Math.PI / 2),
          colorHex: PALETTE.antiqueBrass,
        },
        {
          geometry: new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8),
          matrix: makeTransformMatrix(dw - 0.16, 0.99, 0.053, Math.PI / 2),
          colorHex: PALETTE.antiqueBrass,
        },
      ],
      { includeNormals: false, includeUV: false, includeColor: true },
    ),
    trimMat,
  );
  hingedDoorMesh.name = 'door-leaf-merged';
  doorHinge.add(hingedDoorMesh);
  doorHinge.rotation.y = initialDoorUnlocked ? doorOpenAngle : 0;
  group.add(doorHinge);

  let doorUnlocked = initialDoorUnlocked;
  let doorAnimProgress = initialDoorUnlocked ? 1 : 0;
  let doorOpening = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doorOpenDuration = reducedMotion ? 0.001 : 1.25;

  const doorHandle: DoorPortalHandle = {
    unlockAndOpen: () => {
      if (doorUnlocked) {
        return;
      }
      doorUnlocked = true;
      doorOpening = true;
      doorAnimProgress = reducedMotion ? 0 : -0.58;
      portalPlane.visible = true;
      spillPlane.visible = true;
    },
    resetClosed: () => {
      doorUnlocked = false;
      doorOpening = false;
      doorAnimProgress = 0;
      doorHinge.rotation.y = 0;
      portalPlane.visible = false;
      spillPlane.visible = false;
      spillMat.opacity = 0;
    },
    isUnlocked: () => doorUnlocked,
    update: (dt: number, elapsed: number) => {
      if (doorUnlocked) paintSky(reducedMotion ? 0 : elapsed);
      if (doorOpening) {
        doorAnimProgress = Math.min(1, doorAnimProgress + dt / doorOpenDuration);
        const ease = THREE.MathUtils.smootherstep(doorAnimProgress, 0.06, 0.86);
        const eased =
          ease +
          0.018 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(doorAnimProgress, 0.68, 1));
        doorHinge.rotation.y = doorOpenAngle * eased;
        spillMat.opacity = 0.5 * THREE.MathUtils.smoothstep(doorAnimProgress, 0, 0.74);
        if (doorAnimProgress >= 1) {
          doorOpening = false;
        }
      }
      if (doorUnlocked && !doorOpening) {
        const breath = reducedMotion ? 1 : 0.92 + Math.sin(elapsed * 1.9) * 0.08;
        spillMat.opacity = 0.5 * breath;
      }
    },
  };

  // Ceiling cornice + track rail stubs merged inside cutaway ceilingGroup (0 draws when hidden)
  const ceilingTrimEntries: GeometryBatchEntry[] = [
    {
      geometry: new THREE.BoxGeometry(corniceD, corniceH, depth),
      matrix: makeTransformMatrix(-halfWidth + corniceD / 2, height - corniceH / 2, 0),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(corniceD, corniceH, depth),
      matrix: makeTransformMatrix(halfWidth - corniceD / 2, height - corniceH / 2, 0),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(width, corniceH, corniceD),
      matrix: makeTransformMatrix(0, height - corniceH / 2, -halfDepth + corniceD / 2),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(width, corniceH, corniceD),
      matrix: makeTransformMatrix(0, height - corniceH / 2, halfDepth - corniceD / 2),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(0.04, 0.035, 5.4),
      matrix: makeTransformMatrix(-halfWidth + 1.3, height - 0.08, 0),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(0.04, 0.035, 5.4),
      matrix: makeTransformMatrix(halfWidth - 1.3, height - 0.08, 0),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(4.8, 0.035, 0.04),
      matrix: makeTransformMatrix(-1.1, height - 0.08, -halfDepth + 1.3),
      colorHex: baseboardColor,
    },
    {
      geometry: new THREE.BoxGeometry(0.04, 0.035, 1.4),
      matrix: makeTransformMatrix(BENCH_CONFIG.x, height - 0.08, BENCH_CONFIG.z),
      colorHex: baseboardColor,
    },
  ];
  const ceilingTrimMesh = new THREE.Mesh(
    mergeNormalizedBatch(ceilingTrimEntries, {
      includeNormals: false,
      includeUV: false,
      includeColor: true,
    }),
    trimMat,
  );
  ceilingTrimMesh.name = 'ceiling-cornice-and-tracks';
  ceilingTrimMesh.matrixAutoUpdate = false;
  ceilingTrimMesh.updateMatrix();
  ceilingGroup.add(ceilingTrimMesh);

  // Merge painting spotlight pools (1 draw call) + track cans/lenses (inside cutaway ceilingGroup)
  const spotEntries: GeometryBatchEntry[] = [];
  const canEntries: GeometryBatchEntry[] = [];
  const lensEntries: GeometryBatchEntry[] = [];
  const helperObj = new THREE.Object3D();
  const aimVec = new THREE.Vector3();
  const localCanMatrix = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const localLensMatrix = new THREE.Matrix4().makeTranslation(0, 0, 0.076);

  const pushTrackCan = (
    posX: number,
    posY: number,
    posZ: number,
    ax: number,
    ay: number,
    az: number,
  ) => {
    helperObj.position.set(posX, posY, posZ);
    aimVec.set(ax, ay, az);
    helperObj.lookAt(aimVec);
    helperObj.updateMatrix();

    canEntries.push({
      geometry: new THREE.CylinderGeometry(0.052, 0.062, 0.15, 10),
      matrix: helperObj.matrix.clone().multiply(localCanMatrix),
    });
    lensEntries.push({
      geometry: new THREE.CircleGeometry(0.048, 10),
      matrix: helperObj.matrix.clone().multiply(localLensMatrix),
    });
  };

  for (const slot of PAINTING_SLOTS) {
    let ry = 0;
    if (slot.wall === 'left') {
      ry = Math.PI / 2;
    } else if (slot.wall === 'right') {
      ry = -Math.PI / 2;
    }

    spotEntries.push({
      geometry: new THREE.PlaneGeometry(2.25, 2.75),
      matrix: makeTransformMatrix(
        slot.position.x + slot.normal.x * 0.016,
        slot.position.y + 0.18,
        slot.position.z + slot.normal.z * 0.016,
        0,
        ry,
      ),
    });

    pushTrackCan(
      slot.position.x + slot.normal.x * 1.3,
      height - 0.14,
      slot.position.z + slot.normal.z * 1.3,
      slot.position.x,
      slot.position.y + 0.1,
      slot.position.z,
    );
  }

  // 7) Painting spotlight pools merged into 1 draw call
  const spotPoolsMesh = new THREE.Mesh(
    mergeNormalizedBatch(spotEntries, { includeNormals: false, includeUV: true }),
    spotlightMat,
  );
  spotPoolsMesh.name = 'spotlight-pools';
  spotPoolsMesh.matrixAutoUpdate = false;
  spotPoolsMesh.updateMatrix();
  group.add(spotPoolsMesh);

  // 8) Subtle wash above the doorway
  const doorPool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), doorSpotMat);
  doorPool.name = 'door-spotlight-pool';
  doorPool.position.set(DOOR_SLOT.x, DOOR_SLOT.height + 0.12, -halfDepth + 0.018);
  doorPool.matrixAutoUpdate = false;
  doorPool.updateMatrix();
  group.add(doorPool);

  pushTrackCan(
    DOOR_SLOT.x,
    height - 0.14,
    -halfDepth + 1.3,
    DOOR_SLOT.x,
    DOOR_SLOT.height - 0.5,
    -halfDepth,
  );
  pushTrackCan(
    BENCH_CONFIG.x + 0.45,
    height - 0.14,
    BENCH_CONFIG.z + 0.55,
    BENCH_CONFIG.x + 0.55,
    BENCH_CONFIG.seatHeight + 0.16,
    BENCH_CONFIG.z,
  );

  const trackCansMesh = new THREE.Mesh(
    mergeNormalizedBatch(canEntries, { includeNormals: false, includeUV: false }),
    brassMat,
  );
  trackCansMesh.name = 'ceiling-track-cans';
  trackCansMesh.matrixAutoUpdate = false;
  trackCansMesh.updateMatrix();
  ceilingGroup.add(trackCansMesh);

  const trackLensMesh = new THREE.Mesh(
    mergeNormalizedBatch(lensEntries, { includeNormals: false, includeUV: false }),
    lampLensMat,
  );
  trackLensMesh.name = 'ceiling-track-lenses';
  trackLensMesh.matrixAutoUpdate = false;
  trackLensMesh.updateMatrix();
  ceilingGroup.add(trackLensMesh);

  return { root: group, ceilingGroup, entranceWallGroup, door: doorHandle };
}

/**
 * Non-interactive decorative wooden museum bench rendered with soft clay
 * MeshMatcapMaterial (zero dynamic lights) and merged legs/stretchers -> 3 draws.
 */
export function buildBench(textures: MuseumTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'gallery-bench';
  group.position.set(BENCH_CONFIG.x, 0, BENCH_CONFIG.z);

  const { width, depth, seatHeight, seatThickness } = BENCH_CONFIG;

  const seatMat = new THREE.MeshMatcapMaterial({
    matcap: textures.matcapClay,
    color: 0xffffff,
    map: textures.benchWood,
  });

  const legMat = new THREE.MeshMatcapMaterial({
    matcap: textures.matcapClay,
    color: PALETTE.baseboard,
  });

  // 1) Soft chamfered plank seat via ExtrudeGeometry
  const bevel = 0.012;
  const seatShape = createRoundedRectShape(width - bevel * 2, depth - bevel * 2, 0.045);
  const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: Math.max(0.01, seatThickness - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  });
  seatGeo.rotateX(-Math.PI / 2);
  seatGeo.center();

  const seat = new THREE.Mesh(seatGeo, seatMat);
  seat.name = 'bench-seat';
  seat.position.y = seatHeight - seatThickness / 2;
  group.add(seat);

  // 2) Merged apron + 4 tapered legs + stretcher + end rungs -> 1 draw call
  const apronHeight = 0.045;
  const legHeight = seatHeight - seatThickness + 0.01;
  const legOffsetX = width / 2 - 0.24;
  const legOffsetZ = depth / 2 - 0.14;

  const legCoords: readonly [number, number][] = [
    [-legOffsetX, -legOffsetZ],
    [legOffsetX, -legOffsetZ],
    [-legOffsetX, legOffsetZ],
    [legOffsetX, legOffsetZ],
  ];

  const frameEntries: GeometryBatchEntry[] = [
    {
      geometry: new THREE.BoxGeometry(width - 0.34, apronHeight, depth - 0.24),
      matrix: makeTransformMatrix(0, seatHeight - seatThickness - apronHeight / 2 + 0.005, 0),
    },
    {
      geometry: new THREE.BoxGeometry(legOffsetX * 2, 0.028, 0.038),
      matrix: makeTransformMatrix(0, 0.15, 0),
    },
    {
      geometry: new THREE.BoxGeometry(0.032, 0.028, legOffsetZ * 2),
      matrix: makeTransformMatrix(-legOffsetX, 0.15, 0),
    },
    {
      geometry: new THREE.BoxGeometry(0.032, 0.028, legOffsetZ * 2),
      matrix: makeTransformMatrix(legOffsetX, 0.15, 0),
    },
  ];
  for (const [lx, lz] of legCoords) {
    frameEntries.push({
      geometry: new THREE.CylinderGeometry(0.036, 0.026, legHeight, 8),
      matrix: makeTransformMatrix(lx, legHeight / 2, lz),
    });
  }

  const frameMesh = new THREE.Mesh(
    mergeNormalizedBatch(frameEntries, { includeNormals: true, includeUV: false }),
    legMat,
  );
  frameMesh.name = 'bench-frame';
  group.add(frameMesh);

  // 3) Static baked contact shadow on floor just under bench
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.blobShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.45, depth + 0.42),
    shadowMat,
  );
  shadowPlane.name = 'bench-shadow';
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  return group;
}

function buildProceduralCapybara(textures: MuseumTextureSet): {
  root: THREE.Group;
  breatheTarget: THREE.Group;
  head: THREE.Group;
  berry: THREE.Group;
} {
  const root = new THREE.Group();
  root.name = 'procedural-capybara';

  // Soft oval contact shadow directly on bench surface (1 draw call)
  const contactMat = new THREE.MeshBasicMaterial({
    map: textures.blobShadow,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), contactMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.004, -0.01);
  root.add(contact);

  // Breathing inner pivot anchored at paws on bench (y = 0)
  const breatheTarget = new THREE.Group();
  breatheTarget.name = 'capybara-body-pivot';
  root.add(breatheTarget);

  const entries: GeometryBatchEntry[] = [];

  // Rounded calm loaf torso via LatheGeometry (aligned along +Z front)
  const torsoPoints = [
    new THREE.Vector2(0.0, -0.145),
    new THREE.Vector2(0.055, -0.135),
    new THREE.Vector2(0.095, -0.095),
    new THREE.Vector2(0.106, -0.025),
    new THREE.Vector2(0.098, 0.055),
    new THREE.Vector2(0.078, 0.115),
    new THREE.Vector2(0.042, 0.14),
    new THREE.Vector2(0.0, 0.145),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPoints, 16);
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(1.0, 0.86, 1.0);
  entries.push({
    geometry: torsoGeo,
    matrix: makeTransformMatrix(0, 0.094, -0.01),
    colorHex: PALETTE.capybaraBody,
  });

  // Tucked seated stubby paws (resting flush at y = 0)
  const pawCoords: readonly [number, number][] = [
    [-0.06, 0.085],
    [0.06, 0.085],
    [-0.068, -0.095],
    [0.068, -0.095],
  ];
  for (const [px, pz] of pawCoords) {
    const pawGeo = new THREE.SphereGeometry(0.027, 10, 8);
    pawGeo.scale(0.95, 0.68, 1.32);
    entries.push({
      geometry: pawGeo,
      matrix: makeTransformMatrix(px, 0.019, pz),
      colorHex: PALETTE.capybaraSnout,
    });
  }

  const torsoParts = entries.splice(0);
  const headMatrix = makeTransformMatrix(0, 0.172, 0.112, -0.06, 0, 0);

  const craniumGeo = new THREE.SphereGeometry(0.072, 14, 12);
  craniumGeo.scale(0.88, 0.88, 1.06);
  entries.push({
    geometry: craniumGeo,
    matrix: headMatrix.clone(),
    colorHex: PALETTE.capybaraBody,
  });

  const snoutGeo = new THREE.SphereGeometry(0.056, 12, 10);
  snoutGeo.scale(0.86, 0.78, 1.08);
  entries.push({
    geometry: snoutGeo,
    matrix: headMatrix.clone().multiply(makeTransformMatrix(0, -0.008, 0.058)),
    colorHex: PALETTE.capybaraSnout,
  });

  // Nostrils
  for (const sx of [-0.014, 0.014]) {
    entries.push({
      geometry: new THREE.SphereGeometry(0.0065, 6, 6),
      matrix: headMatrix.clone().multiply(makeTransformMatrix(sx, 0.008, 0.113)),
      colorHex: PALETTE.capybaraEye,
    });
  }

  // Ears
  const earLeftGeo = new THREE.SphereGeometry(0.02, 8, 8);
  earLeftGeo.scale(0.55, 1.0, 0.9);
  entries.push({
    geometry: earLeftGeo,
    matrix: headMatrix
      .clone()
      .multiply(makeTransformMatrix(-0.047, 0.047, -0.022, -0.22, 0, 0.35)),
    colorHex: PALETTE.capybaraSnout,
  });

  const earRightGeo = new THREE.SphereGeometry(0.02, 8, 8);
  earRightGeo.scale(0.55, 1.0, 0.9);
  entries.push({
    geometry: earRightGeo,
    matrix: headMatrix
      .clone()
      .multiply(makeTransformMatrix(0.047, 0.047, -0.022, -0.22, 0, -0.35)),
    colorHex: PALETTE.capybaraSnout,
  });

  // Calm closed-eye curved matte lines
  for (const side of [-1, 1] as const) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.054, 0.016, 0.012),
      new THREE.Vector3(side * 0.059, 0.009, 0.027),
      new THREE.Vector3(side * 0.054, 0.016, 0.041),
    );
    entries.push({
      geometry: new THREE.TubeGeometry(curve, 6, 0.0032, 5, false),
      matrix: headMatrix.clone(),
      colorHex: PALETTE.capybaraEye,
    });
  }

  const headParts = entries.splice(0);
  const berryMatrix = headMatrix
    .clone()
    .multiply(makeTransformMatrix(0, 0.059, 0.004, 0.04, 0, 0.08));

  const berryPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.012, 0.006),
    new THREE.Vector2(0.025, 0.02),
    new THREE.Vector2(0.031, 0.036),
    new THREE.Vector2(0.028, 0.05),
    new THREE.Vector2(0.018, 0.058),
    new THREE.Vector2(0.0, 0.06),
  ];
  entries.push({
    geometry: new THREE.LatheGeometry(berryPoints, 12),
    matrix: berryMatrix.clone(),
    colorHex: PALETTE.strawberry,
  });

  // 5-petal matte sage calyx leaf
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const leafGeo = new THREE.ConeGeometry(0.0085, 0.022, 4);
    leafGeo.scale(1.0, 1.0, 0.32);
    entries.push({
      geometry: leafGeo,
      matrix: berryMatrix
        .clone()
        .multiply(
          makeTransformMatrix(
            Math.cos(angle) * 0.012,
            0.059,
            Math.sin(angle) * 0.012,
            1.24,
            -angle + Math.PI / 2,
          ),
        ),
      colorHex: PALETTE.sage,
    });
  }

  // Tiny stem nib
  entries.push({
    geometry: new THREE.CylinderGeometry(0.0022, 0.003, 0.014, 5),
    matrix: berryMatrix.clone().multiply(makeTransformMatrix(0, 0.067, 0, 0, 0, 0.14)),
    colorHex: PALETTE.sage,
  });

  // Restrained seed accents around berry belly
  const seedAngles = [0, 1.25, 2.5, 3.75, 5.0];
  for (const ang of seedAngles) {
    entries.push({
      geometry: new THREE.SphereGeometry(0.0021, 5, 4),
      matrix: berryMatrix
        .clone()
        .multiply(makeTransformMatrix(Math.cos(ang) * 0.028, 0.036, Math.sin(ang) * 0.028)),
      colorHex: PALETTE.strawberrySeed,
    });
  }
  const lowerAngles = [0.62, 2.1, 4.1];
  for (const ang of lowerAngles) {
    entries.push({
      geometry: new THREE.SphereGeometry(0.0021, 5, 4),
      matrix: berryMatrix
        .clone()
        .multiply(makeTransformMatrix(Math.cos(ang) * 0.022, 0.02, Math.sin(ang) * 0.022)),
      colorHex: PALETTE.strawberrySeed,
    });
  }

  // Batch by joint. Keep the paws planted while the head turns and the fruit follows.
  const material = new THREE.MeshMatcapMaterial({
    matcap: textures.matcapClay,
    color: 0xffffff,
    vertexColors: true,
  });
  function part(parts: GeometryBatchEntry[], parent: THREE.Group, y: number, z: number) {
    const geometry = mergeNormalizedBatch(parts, {
      includeNormals: true,
      includeUV: false,
      includeColor: true,
    });
    geometry.translate(0, -y, -z);
    parent.add(new THREE.Mesh(geometry, material));
  }
  const head = new THREE.Group();
  head.position.set(0, 0.172, 0.112);
  breatheTarget.add(head);
  const berry = new THREE.Group();
  berry.position.set(0, 0.059, 0);
  head.add(berry);
  part(torsoParts, breatheTarget, 0, 0);
  part(headParts, head, 0.172, 0.112);
  part(entries, berry, 0.231, 0.112);
  return { root, breatheTarget, head, berry };
}

/**
 * Places the calm matte-clay capybara + single strawberry on the right side of
 * the bench seat, leaving most of the bench calmly open.
 */
export function buildCapybaraWithStrawberry(textures: MuseumTextureSet): CapybaraHandle {
  const group = new THREE.Group();
  group.name = 'capybara-anchor';
  // Calmly tucked near the right edge of the bench seat
  group.position.set(BENCH_CONFIG.x + 0.22, BENCH_CONFIG.seatHeight, BENCH_CONFIG.z + 0.02);
  group.rotation.y = 0.44;

  const procedural = buildProceduralCapybara(textures);
  procedural.root.scale.setScalar(1.38);
  group.add(procedural.root);

  const currentPivot: THREE.Object3D = procedural.breatheTarget;
  let attention = 0;

  return {
    group,
    update: (elapsed, dt, x, z) => {
      const dx = x - group.position.x,
        dz = z - group.position.z;
      const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz), 0.8, 2.9);
      const previous = attention;
      attention += (near - attention) * (1 - Math.exp(-3.6 * dt));
      currentPivot.scale.y = 1 + Math.sin(elapsed * 1.45) * 0.019;

      const head = procedural.head;
      const look = THREE.MathUtils.clamp(
        Math.atan2(dx, Math.max(0.25, dz)) - 0.44,
        -0.62,
        0.62,
      );
      head.rotation.y += (look * attention - head.rotation.y) * (1 - Math.exp(-5 * dt));
      head.rotation.x = -0.24 * attention + 0.045 * Math.sin(elapsed * 1.23);
      head.rotation.z = 0.14 * attention * Math.sin(elapsed * 1.84);
      procedural.berry.rotation.x +=
        (0.1 * attention - procedural.berry.rotation.x) * (1 - Math.exp(-6 * dt)) +
        (attention - previous) * 0.72;
      procedural.berry.rotation.z = 0.05 * Math.sin(elapsed * 1.84 - 0.67);
    },
  };
}

export interface DustMotesHandle {
  readonly points: THREE.Points;
  readonly count: number;
  readonly update: (elapsed: number) => void;
}

/**
 * Woven runner and gallery details.
 */
export function buildCozyDecor(textures: MuseumTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'museum-cozy-decor';

  // 1) Woven runner rug anchored cleanly under center gallery walkway
  const rugMat = new THREE.MeshBasicMaterial({
    map: textures.wovenRug,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), rugMat);
  rug.name = 'cozy-woven-rug';
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.005, 0.58);
  rug.matrixAutoUpdate = false;
  rug.updateMatrix();
  group.add(rug);

  group.add(galleryDetails());

  return group;
}

// Fit the local photo to the wall frame without cropping faces.
async function loadFittedExhibitTexture(
  imageUrl: string,
  targetAspect: number,
  fit: ExhibitFitMode,
  signal: AbortSignal,
): Promise<THREE.CanvasTexture | null> {
  if (!imageUrl.trim()) {
    return null;
  }

  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = imageUrl;
    });

    if (!img || signal.aborted || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      return null;
    }

    const maxEdge = Math.min(1024, PERFORMANCE.MAX_EXTERNAL_TEXTURE_SIZE);
    const canvasW =
      targetAspect >= 1 ? maxEdge : Math.max(64, Math.round(maxEdge * targetAspect));
    const canvasH =
      targetAspect >= 1 ? Math.max(64, Math.round(maxEdge / targetAspect)) : maxEdge;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    // Warm ivory backing visible cleanly when fit === 'contain'
    ctx.fillStyle = PALETTE.innerMat;
    ctx.fillRect(0, 0, canvasW, canvasH);

    const srcAspect = img.naturalWidth / img.naturalHeight;
    if (fit === 'contain') {
      let drawW = canvasW;
      let drawH = canvasH;
      if (srcAspect > targetAspect) {
        drawH = canvasW / srcAspect;
      } else {
        drawW = canvasH * srcAspect;
      }
      ctx.drawImage(img, (canvasW - drawW) * 0.5, (canvasH - drawH) * 0.5, drawW, drawH);
    } else {
      // Cover crop centered without stretching
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (srcAspect > targetAspect) {
        sw = img.naturalHeight * targetAspect;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / targetAspect;
        sy = (img.naturalHeight - sh) * 0.5;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvasW, canvasH);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 1;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  } catch {
    return null;
  }
}

export interface FramedExhibitsHandle {
  readonly group: THREE.Group;
  readonly markCleaned: (id: string) => void;
  readonly cover: (id: string) => void;
  readonly disposeExtraTextures: () => void;
}

// One opaque cover shared by every frame, independent of the hidden images.
function createDustyCanvasTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = PALETTE.innerMat;
    ctx.fillRect(0, 0, w, h);

    // Warm antique dusty sepia/beige veil
    const veil = ctx.createLinearGradient(0, 0, w, h);
    veil.addColorStop(0, 'rgba(196, 174, 146, 0.62)');
    veil.addColorStop(0.5, 'rgba(182, 158, 128, 0.56)');
    veil.addColorStop(1, 'rgba(160, 134, 108, 0.66)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);

    // Soft dusty corner vignette
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.16,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.68,
    );
    vig.addColorStop(0, 'rgba(120, 96, 74, 0)');
    vig.addColorStop(1, 'rgba(92, 70, 52, 0.30)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Fine deterministic dust grain & soft speckles
    let seed = 4409;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 320; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 0.8 + rand() * 2.0;
      ctx.fillStyle = rand() > 0.42 ? 'rgba(244, 232, 206, 0.32)' : 'rgba(104, 82, 62, 0.25)';
      ctx.fillRect(sx, sy, sr, sr);
    }
  }

  const dustyTex = new THREE.CanvasTexture(canvas);
  dustyTex.colorSpace = THREE.SRGBColorSpace;
  dustyTex.anisotropy = 1;
  dustyTex.generateMipmaps = false;
  dustyTex.minFilter = THREE.LinearFilter;
  dustyTex.magFilter = THREE.LinearFilter;
  return dustyTex;
}

/**
 * Builds PNG/JPG-ready framed gallery exhibits:
 *   - All 5 antique-brass outer frames + ivory mat boards merged into 1 draw call.
 *   - 5 individual artwork planes showing muted warm-dusty texture until cleaned,
 *     switching instantly to their crisp vibrant full-color version once wiped.
 */
export function buildFramedExhibits(
  textures: MuseumTextureSet,
  registry: TextureRegistry,
  exhibits: readonly ExhibitConfig[],
  initialCleanedIds: ReadonlySet<string>,
  signal: AbortSignal,
): FramedExhibitsHandle {
  const group = new THREE.Group();
  group.name = 'gallery-framed-exhibits';

  const frameEntries: GeometryBatchEntry[] = [];
  const frameDepth = 0.055;
  const barThickness = 0.068;
  const matThickness = 0.022;

  const extraTextures = new Set<THREE.Texture>();
  const exhibitEntries = new Map<
    string,
    {
      mat: THREE.MeshBasicMaterial;
      cleanTex: THREE.CanvasTexture;
      dustyTex: THREE.CanvasTexture;
      isCleaned: boolean;
    }
  >();

  const dustyPlaceholderTex = createDustyCanvasTexture();
  extraTextures.add(dustyPlaceholderTex);
  exhibits.forEach((exhibit, index) => {
    let ry = 0;
    if (exhibit.wall === 'left') {
      ry = Math.PI / 2;
    } else if (exhibit.wall === 'right') {
      ry = -Math.PI / 2;
    }

    const baseMatrix = makeTransformMatrix(
      exhibit.position.x + exhibit.normal.x * 0.022,
      exhibit.position.y,
      exhibit.position.z + exhibit.normal.z * 0.022,
      0,
      ry,
    );

    const fw = exhibit.frameSize.width;
    const fh = exhibit.frameSize.height;
    const outerW = fw + barThickness * 2;

    // 4 antique-brass frame rails
    frameEntries.push({
      geometry: new THREE.BoxGeometry(outerW, barThickness, frameDepth),
      matrix: baseMatrix
        .clone()
        .multiply(makeTransformMatrix(0, fh / 2 + barThickness / 2, frameDepth / 2)),
      colorHex: PALETTE.antiqueBrass,
    });
    frameEntries.push({
      geometry: new THREE.BoxGeometry(outerW, barThickness, frameDepth),
      matrix: baseMatrix
        .clone()
        .multiply(makeTransformMatrix(0, -(fh / 2 + barThickness / 2), frameDepth / 2)),
      colorHex: PALETTE.antiqueBrass,
    });
    frameEntries.push({
      geometry: new THREE.BoxGeometry(barThickness, fh, frameDepth),
      matrix: baseMatrix
        .clone()
        .multiply(makeTransformMatrix(-(fw / 2 + barThickness / 2), 0, frameDepth / 2)),
      colorHex: PALETTE.antiqueBrass,
    });
    frameEntries.push({
      geometry: new THREE.BoxGeometry(barThickness, fh, frameDepth),
      matrix: baseMatrix
        .clone()
        .multiply(makeTransformMatrix(fw / 2 + barThickness / 2, 0, frameDepth / 2)),
      colorHex: PALETTE.antiqueBrass,
    });

    // Warm ivory backing mat inside the brass rails
    frameEntries.push({
      geometry: new THREE.BoxGeometry(fw, fh, matThickness),
      matrix: baseMatrix.clone().multiply(makeTransformMatrix(0, 0, matThickness / 2)),
      colorHex: PALETTE.innerMat,
    });

    // Individual artwork plane with baked dusty & crisp texture pair (0 extra draw calls)
    const cleanPlaceholderTex = buildExhibitPlaceholderTexture(
      registry,
      index,
      exhibit.title,
      exhibit.caption,
    );

    const startsCleaned = initialCleanedIds.has(exhibit.id);
    const artMat = new THREE.MeshBasicMaterial({
      map: startsCleaned ? cleanPlaceholderTex : dustyPlaceholderTex,
    });

    exhibitEntries.set(exhibit.id, {
      mat: artMat,
      cleanTex: cleanPlaceholderTex,
      dustyTex: dustyPlaceholderTex,
      isCleaned: startsCleaned,
    });

    const artW = fw * 0.92;
    const artH = fh * 0.92;
    const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), artMat);
    artPlane.name = `exhibit-art-${exhibit.id}`;
    artPlane.position.set(
      exhibit.position.x + exhibit.normal.x * (0.022 + matThickness + 0.008),
      exhibit.position.y,
      exhibit.position.z + exhibit.normal.z * (0.022 + matThickness + 0.008),
    );
    artPlane.rotation.y = ry;
    artPlane.matrixAutoUpdate = false;
    artPlane.updateMatrix();
    group.add(artPlane);

    if (startsCleaned) display(exhibit.id);
  });

  async function display(id: string) {
    const entry = exhibitEntries.get(id);
    const photo = album.photos[id];
    const exhibit = exhibits.find((item) => item.id === id);
    if (!entry || !photo || !exhibit) return;
    const texture = await loadFittedExhibitTexture(
      photo.url,
      exhibit.aspectRatio,
      exhibit.fit,
      signal,
    );
    if (!texture) return;
    if (signal.aborted || photo !== album.photos[id]) return texture.dispose();
    if (extraTextures.delete(entry.cleanTex)) entry.cleanTex.dispose();
    extraTextures.add(texture);
    entry.cleanTex = texture;
    if (entry.isCleaned) entry.mat.map = texture;
  }

  // 1 single merged clay-matcap draw call for all 5 brass frames + mat backings
  const framesMat = new THREE.MeshMatcapMaterial({
    matcap: textures.matcapClay,
    color: 0xffffff,
    vertexColors: true,
  });
  const framesMesh = new THREE.Mesh(
    mergeNormalizedBatch(frameEntries, {
      includeNormals: true,
      includeUV: false,
      includeColor: true,
    }),
    framesMat,
  );
  framesMesh.name = 'gallery-frames-merged';
  framesMesh.matrixAutoUpdate = false;
  framesMesh.updateMatrix();
  group.add(framesMesh);

  return {
    group,
    markCleaned: (id: string) => {
      const entry = exhibitEntries.get(id);
      if (!entry || entry.isCleaned) {
        return;
      }
      entry.isCleaned = true;
      void display(id);
      entry.mat.map = entry.cleanTex;
      entry.mat.needsUpdate = true;
    },
    cover: (id: string) => {
      const entry = exhibitEntries.get(id);
      if (entry) {
        entry.isCleaned = false;
        entry.mat.map = entry.dustyTex;
        entry.mat.needsUpdate = true;
      }
    },
    disposeExtraTextures: () => {
      for (const tex of extraTextures) {
        tex.dispose();
      }
      extraTextures.clear();
    },
  };
}

/**
 * Single lightweight THREE.Points draw call for gentle warm floating dust motes.
 * Zero per-frame allocations: updates pre-allocated position buffer in place.
 */
export function buildDustMotes(textures: MuseumTextureSet): DustMotesHandle {
  const count = DUST_MOTE_CONFIG.count;
  const positions = new Float32Array(count * 3);
  const baseX = new Float32Array(count);
  const baseY = new Float32Array(count);
  const baseZ = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  // Deterministic PRNG for calm balanced distribution inside room volume
  let seed = 2222;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const x = (nextRand() - 0.5) * (ROOM_DIMENSIONS.width - 1.2);
    const y = 0.55 + nextRand() * 2.55;
    const z = (nextRand() - 0.5) * (ROOM_DIMENSIONS.depth - 1.4);
    baseX[i] = x;
    baseY[i] = y;
    baseZ[i] = z;
    phases[i] = nextRand() * Math.PI * 2;
    speeds[i] = 0.22 + nextRand() * 0.28;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);

  const mat = new THREE.PointsMaterial({
    map: textures.dustMote,
    color: PALETTE.ambientGlow,
    size: 0.085,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'cozy-dust-motes';
  points.frustumCulled = false;

  return {
    points,
    count,
    update: (elapsed: number) => {
      for (let i = 0; i < count; i++) {
        const t = elapsed * speeds[i] + phases[i];
        positions[i * 3] = baseX[i] + Math.sin(t * 0.7) * 0.14;
        positions[i * 3 + 1] = baseY[i] + Math.sin(t * 0.45) * 0.18;
        positions[i * 3 + 2] = baseZ[i] + Math.cos(t * 0.6) * 0.14;
      }
      posAttr.needsUpdate = true;
    },
  };
}

// A single vertex-coloured batch for the gallery's carved trim, garlands and botanicals.
function galleryDetails() {
  const parts: GeometryBatchEntry[] = [];
  const gold = '#c79257',
    cream = '#ffe0a0',
    rose = '#bb5059',
    leaf = '#688060',
    port = '#783f43';
  function add(
    geometry: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    colorHex: string,
    angle = 0,
  ) {
    parts.push({ geometry: geometry.rotateZ(angle).translate(x, y, z), colorHex });
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
  ) {
    add(new THREE.BoxGeometry(w, h, d), x, y, z, color);
  }
  function oval(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    a = 0,
  ) {
    add(new THREE.SphereGeometry(1, 7, 5).scale(w, h, d), x, y, z, color, a);
  }
  function bouquet(x: number, y: number, z: number, k: number) {
    add(
      new THREE.CylinderGeometry(0.14 * k, 0.115 * k, 0.29 * k, 12),
      x,
      y + 0.145 * k,
      z,
      port,
    );
    add(
      new THREE.CylinderGeometry(0.15 * k, 0.15 * k, 0.032 * k, 12),
      x,
      y + 0.28 * k,
      z,
      gold,
    );
    for (let i = -2; i <= 2; i++) {
      const dx = i * 0.107 * k,
        h = (0.36 + 0.07 * Math.cos(i * 2)) * k;
      const base = y + 0.27 * k;
      add(
        new THREE.CylinderGeometry(0.009 * k, 0.009 * k, Math.hypot(dx, h), 5),
        x + dx / 2,
        base + h / 2,
        z,
        leaf,
        -Math.atan2(dx, h),
      );
      oval(
        x + dx * 0.74,
        base + h * 0.48,
        z + 0.023 * k,
        0.05 * k,
        0.145 * k,
        0.042 * k,
        i % 2 ? leaf : '#9fa15d',
        -0.54 * i,
      );
      for (let j = 0; j < 5; j++) {
        const angle = (j * 2 * Math.PI) / 5;
        oval(
          x + dx + 0.052 * k * Math.cos(angle),
          base + h + 0.052 * k * Math.sin(angle),
          z + 0.028 * k,
          0.049 * k,
          0.052 * k,
          0.039 * k,
          i % 2 ? cream : rose,
        );
      }
      oval(x + dx, base + h, z + 0.066 * k, 0.036 * k, 0.036 * k, 0.024 * k, gold);
    }
  }
  // The bench, flowers and book stack share one physical footprint.
  const { seatHeight: y, z } = BENCH_CONFIG;
  bouquet(-0.68, y, z, 0.77);
  for (let i = 0; i < 3; i++) {
    box(0.65, y + 0.035 + i * 0.065, z, 0.34 - i * 0.023, 0.064, 0.24, [port, leaf, port][i]);
    box(0.65, y + 0.035 + i * 0.065, z + 0.121, 0.29 - i * 0.023, 0.039, 0.005, cream);
  }
  for (const side of [-1, 1]) {
    for (const height of [0.17, 0.69, 0.75, 3.52, 3.59]) {
      const paint = height === 0.75 || height === 3.59 ? gold : '#966647';
      box(side * 2.72, height, -4.97, 3.52, 0.033, 0.054, paint);
      box(side * 4.47, height, 0, 0.05, 0.033, 9.98, paint);
    }
    for (let j = 0; j < 5; j++) {
      box(side * (1.04 + j * 0.828), 0.422, -4.962, 0.026, 0.5, 0.045, '#ac815d');
      box(side * 4.455, 0.422, -4.8 + j * 2.12, 0.045, 0.5, 0.033, '#ac815d');
    }
    box(side * 0.96, 1.31, -4.92, 0.07, 2.62, 0.09, gold);
    // Scalloped strands with small suspended brass stars.
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 3.52, -4.86),
      new THREE.Vector3(side * 2.1, 2.04, -4.86),
      new THREE.Vector3(side * 4.48, 3.47, -4.86),
    );
    add(new THREE.TubeGeometry(curve, 26, 0.012, 4, false), 0, 0, 0, gold);
    for (let j = 1; j <= 11; j++) {
      const p = curve.getPoint(j / 12),
        r = j % 3 === 0 ? 0.095 : 0.039;
      oval(p.x, p.y, -4.85, r, r, r, cream);
      if (j % 3 === 0) {
        box(p.x, p.y - 0.14, -4.85, 0.012, 0.28, 0.01, gold);
        add(
          new THREE.OctahedronGeometry(0.104).scale(0.74, 1.35, 0.37),
          p.x,
          p.y - 0.31,
          -4.85,
          cream,
        );
      }
    }
    for (const slot of [-3.52, 0, 3.46]) {
      box(side * 4.343, 1.02, slot, 0.31, 0.06, 0.89, '#704639');
      bouquet(side * 4.28, 1.05, slot, 1.08);
    }
    // Fringed carpet ends.
    for (let i = 0; i < 28; i++)
      box(side * 2.246, 0.009, -0.48 + i * 0.078, 0.12, 0.008, 0.022, i % 3 ? cream : gold);
  }
  box(0, 2.63, -4.91, 1.98, 0.063, 0.103, gold);
  add(new THREE.TorusGeometry(0.276, 0.018, 5, 36), 0, 3.02, -4.9, gold);
  for (const angle of [0, Math.PI / 2]) {
    add(new THREE.OctahedronGeometry(0.23).scale(0.29, 1, 0.5), 0, 3.02, -4.88, cream, angle);
  }
  // A low, inset reading shelf on the empty right-hand wall.
  for (let i = 0; i < 3; i++) {
    box(2.58, 0.47 + i * 0.57, -4.82, 2.52, 0.065, 0.32, '#8c5739');
    for (let j = 0; j < 16; j++) {
      const h = 0.26 + 0.135 * Math.cos(j * 1.64 + i);
      box(
        1.45 + j * 0.145,
        0.51 + i * 0.57 + h / 2,
        -4.82,
        0.127,
        h,
        0.25,
        [port, leaf, '#bb7456', '#8d7562'][j % 4],
      );
      box(1.45 + j * 0.145, 0.53 + i * 0.57 + h * 0.62, -4.685, 0.109, 0.019, 0.012, gold);
    }
  }
  bouquet(1.65, 1.63, -4.82, 1.25);
  const mesh = new THREE.Mesh(
    mergeNormalizedBatch(parts, {
      includeNormals: false,
      includeUV: false,
      includeColor: true,
    }),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  mesh.name = 'gallery-inlay';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// All butterflies share one dynamic buffer. Each pair of wings hinges about its own body.
export function galleryButterflies() {
  const perWing = 5,
    count = 5;
  const positions = new THREE.BufferAttribute(
    new Float32Array(count * perWing * 6),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  const colors: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < count * 2; i++) {
    const n = i * perWing;
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3, n, n + 3, n + 4);
    for (const shade of [
      '#734044',
      '#ffdc86',
      i % 4 < 2 ? '#ed8657' : '#ebac66',
      '#ffefac',
      '#c65c49',
    ]) {
      const color = new THREE.Color(shade);
      colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }),
  );
  mesh.frustumCulled = false;
  const homes = [
    [-1.21, 1.06, -1.14],
    [1.76, 1.48, -0.55],
    [-3.27, 1.7, 1.35],
    [2.88, 2, -2.1],
    [0.95, 2.31, -4.12],
  ];
  function update(t: number) {
    for (let i = 0; i < count; i++) {
      const a = t * (0.61 + i * 0.079) + i * 3.21;
      const [hx, hy, hz] = homes[i];
      const x = hx + 0.67 * Math.cos(a),
        y = hy + 0.29 * Math.sin(a * 2) + 0.047 * Math.cos(t * 5 + i),
        z = hz + 0.43 * Math.sin(a);
      const flap = Math.sin(t * (12 + i * 0.72) + i * 2.7);
      for (let j = 0; j < 2; j++) {
        const n = (2 * i + j) * perWing,
          dx = (j === 0 ? -1 : 1) * (0.096 + 0.052 * flap),
          dy = 0.067 * flap;
        positions.setXYZ(n, x, y, z);
        positions.setXYZ(n + 1, x + dx * 0.45, y + 0.079 + dy, z - 0.06);
        positions.setXYZ(n + 2, x + dx, y + 0.08 + dy, z);
        positions.setXYZ(n + 3, x + dx * 0.71, y + dy, z + 0.024);
        positions.setXYZ(n + 4, x + dx * 0.53, y - 0.046 + dy, z + 0.063);
      }
    }
    positions.needsUpdate = true;
  }
  update(0);
  return { mesh, update };
}

function animatePortal(texture: THREE.CanvasTexture) {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = base.height = 256;
  const art = base.getContext('2d');
  if (!art || !ctx) return () => {};
  art.drawImage(canvas, 0, 0);
  const dusk = art.createLinearGradient(0, 0, 0, 256);
  dusk.addColorStop(0, '#863a50');
  dusk.addColorStop(0.28, '#e88a43cc');
  dusk.addColorStop(0.54, '#fff6c400');
  dusk.addColorStop(1, '#d8663d');
  art.fillStyle = dusk;
  art.fillRect(0, 0, 256, 256);
  // Nested arches frame a little sunlit valley.
  for (let i = 0; i < 3; i++) {
    art.strokeStyle = ['#fff5cc', '#ffda8da6', '#fff4bb80'][i];
    art.lineWidth = i === 0 ? 2 : 1;
    const d = 10 + i * 8;
    art.beginPath();
    art.moveTo(d, 256);
    art.lineTo(d, 90);
    art.bezierCurveTo(d, 37, 100, d + 23, 128, d);
    art.bezierCurveTo(156, d + 23, 256 - d, 37, 256 - d, 90);
    art.lineTo(256 - d, 256);
    art.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const y = 145 + i * 21;
    art.fillStyle = ['#ffca70', '#f9a653', '#dc7145', '#a64943'][i];
    art.beginPath();
    art.moveTo(0, y - 26);
    art.quadraticCurveTo(43, y - 15 + i * 6, 128, y + 12);
    art.quadraticCurveTo(190, y - 6 * i, 256, y - 14);
    art.lineTo(256, 256);
    art.lineTo(0, 256);
    art.fill();
  }
  art.fillStyle = '#fff2b3';
  art.beginPath();
  art.moveTo(128, 152);
  art.bezierCurveTo(190, 174, 42, 183, 186, 256);
  art.lineTo(70, 256);
  art.bezierCurveTo(0, 186, 174, 176, 128, 152);
  art.fill();
  let frame = -1;
  return (time: number) => {
    const next = Math.floor(time * 22);
    if (frame === next) return;
    frame = next;
    ctx.drawImage(base, 0, 0);
    ctx.save();
    ctx.translate(128, 126);
    ctx.scale(1, 0.64);
    const radius = 86 + 7 * Math.sin(time * 1.63);
    const sun = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    sun.addColorStop(0, '#ffffef');
    sun.addColorStop(0.21, '#fff9ca');
    sun.addColorStop(1, '#ffdb6300');
    ctx.fillStyle = sun;
    ctx.fillRect(-100, -100, 200, 200);
    ctx.fillStyle = '#fffee9';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff9d3';
    for (let i = 1; i <= 44; i++) {
      const x = 12 + ((i * 89) % 232) + 6 * Math.sin(time + i);
      const y = 256 - ((i * 67 + time * (6 + (i % 9))) % 256);
      const r =
        (i % 5 === 0 ? 6 : 2.4) * (0.68 + 0.32 * Math.sin(i + time * (1.4 + (i % 3))));
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.fill();
    }
    texture.needsUpdate = true;
  };
}
