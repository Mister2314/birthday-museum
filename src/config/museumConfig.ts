import { msg } from '../i18n';
import type { AABB2D, ExhibitConfig, PaintingSlot } from '../types/museum.ts';

import { album, persist } from './wishes';

export const PALETTE = {
  ticket: '#EED070',
  ink: '#1E1B16',
  backdrop: '#2E2723',
  museumWalls: '#C9B39A',
  wallTrim: '#A6896E',
  baseboard: '#73553F',
  ceiling: '#B59D84',
  walnutFloor: '#9E754F',
  benchSeat: '#82593B',
  doorWood: '#63432E',
  antiqueBrass: '#C9A258',
  innerMat: '#F4EDE1',
  strawberry: '#B84A47',
  strawberrySeed: '#D9B382',
  sage: '#6B7E5C',
  terracottaPot: '#B56B4E',
  rugBase: '#B98B6F',
  rugAccent: '#E3D1B8',
  rugSage: '#7A8C6B',
  capybaraBody: '#A68666',
  capybaraSnout: '#6E543D',
  capybaraEye: '#2C221B',
  ambientGlow: '#FFE6B8',
  hemiSky: '#FFF0D8',
  dirLight: '#F7E2BC',
} as const;

export const DUST_MOTE_CONFIG = {
  count: 48,
} as const;

export const PROXIMITY_CONFIG = {
  exhibitRadius: 1.95,
  doorRadius: 1.85,
} as const;

export const PERFORMANCE = {
  RENDER_SCALE: 1,
  MAX_BASE_DPR: 1.25,
  ENABLE_ANTIALIAS: false,
  MAX_DELTA: 0.05,
  DUST_CLEAR_THRESHOLD: 0.72,
  MAX_PROCEDURAL_TEXTURE_SIZE: 512,
  MAX_EXTERNAL_TEXTURE_SIZE: 1024,
} as const;

export const ROOM_CONFIG = {
  paintingCount: 5,
  paintingsPath: '/images/paintings',
  audioPath: '/audio',
} as const;

export const ROOM_DIMENSIONS = {
  width: 9.0,
  depth: 10.0,
  height: 3.8,
  halfWidth: 4.5,
  halfDepth: 5.0,
} as const;

/**
 * Facing convention across the museum:
 *   yaw = 0 faces -Z (toward the far gallery door).
 *   Rotating local -Z around +Y by `yaw` yields (-sin(yaw), 0, -cos(yaw)).
 */
export const PLAYER_CONFIG = {
  spawn: { x: 0, z: 2.35, yaw: 0 },
  targetHeight: 1.5,
  collisionRadius: 0.38,
  moveSpeed: 3.15,
  accelRate: 8.5,
  decelRate: 7.8,
  turnSpeed: 9.2,
} as const;

export const PLAYER_SPAWN = PLAYER_CONFIG.spawn;

export const CAMERA_CONFIG = {
  landscapeAspect: 1.15,
  portraitAspect: 0.85,
  landscape: {
    fov: 46,
    offsetX: 0,
    offsetY: 3.35,
    offsetZ: 5.15,
    lookOffsetY: 0.95,
    lookOffsetZ: -0.45,
  },
  portrait: {
    fov: 60,
    offsetX: 0,
    offsetY: 4.15,
    offsetZ: 6.45,
    lookOffsetY: 0.95,
    lookOffsetZ: -0.45,
  },
  followLerpSpeed: 6.0,
  followClampX: 2.1,
  followClampZMin: -2.2,
  followClampZMax: 3.0,
  maxYawLeadRad: 0.08,
  cutawayZThreshold: ROOM_DIMENSIONS.halfDepth - 0.15,
} as const;

const BENCH_X = 0;
const BENCH_Z = -1.08;
const BENCH_WIDTH = 1.9;
const BENCH_DEPTH = 0.62;
const BENCH_COLLISION_MARGIN = 0.12;

export const BENCH_CONFIG = {
  x: BENCH_X,
  z: BENCH_Z,
  width: BENCH_WIDTH,
  depth: BENCH_DEPTH,
  seatHeight: 0.48,
  seatThickness: 0.06,
  collisionMargin: BENCH_COLLISION_MARGIN,
  collisionBox: {
    minX: BENCH_X - BENCH_WIDTH / 2 - BENCH_COLLISION_MARGIN,
    maxX: BENCH_X + BENCH_WIDTH / 2 + BENCH_COLLISION_MARGIN,
    minZ: BENCH_Z - BENCH_DEPTH / 2 - BENCH_COLLISION_MARGIN,
    maxZ: BENCH_Z + BENCH_DEPTH / 2 + BENCH_COLLISION_MARGIN,
  } satisfies AABB2D,
} as const;

export const DOOR_SLOT = {
  x: 0.0,
  z: -ROOM_DIMENSIONS.halfDepth,
  width: 1.55,
  height: 2.45,
} as const;

export const PAINTING_SLOTS: readonly PaintingSlot[] = [
  {
    id: 'painting-1',
    position: { x: -ROOM_DIMENSIONS.halfWidth, y: 1.72, z: 1.6 },
    normal: { x: 1, y: 0, z: 0 },
    wall: 'left',
  },
  {
    id: 'painting-2',
    position: { x: -ROOM_DIMENSIONS.halfWidth, y: 1.72, z: -1.6 },
    normal: { x: 1, y: 0, z: 0 },
    wall: 'left',
  },
  {
    id: 'painting-3',
    position: { x: ROOM_DIMENSIONS.halfWidth, y: 1.72, z: 1.6 },
    normal: { x: -1, y: 0, z: 0 },
    wall: 'right',
  },
  {
    id: 'painting-4',
    position: { x: ROOM_DIMENSIONS.halfWidth, y: 1.72, z: -1.6 },
    normal: { x: -1, y: 0, z: 0 },
    wall: 'right',
  },
  {
    id: 'painting-5',
    position: { x: -2.45, y: 1.72, z: -ROOM_DIMENSIONS.halfDepth },
    normal: { x: 0, y: 0, z: 1 },
    wall: 'far',
  },
] as const;

export const EXHIBITS: readonly ExhibitConfig[] = [
  {
    id: 'painting-1',
    get title() {
      return msg('memory') + ' I';
    },
    caption: '',
    imageUrl: '',
    wall: 'left',
    position: PAINTING_SLOTS[0].position,
    normal: PAINTING_SLOTS[0].normal,
    frameSize: { width: 1.38, height: 1.06 },
    aspectRatio: 1.38 / 1.06,
    fit: 'contain',
  },
  {
    id: 'painting-2',
    get title() {
      return msg('memory') + ' II';
    },
    caption: '',
    imageUrl: '',
    wall: 'left',
    position: PAINTING_SLOTS[1].position,
    normal: PAINTING_SLOTS[1].normal,
    frameSize: { width: 1.12, height: 1.36 },
    aspectRatio: 1.12 / 1.36,
    fit: 'contain',
  },
  {
    id: 'painting-3',
    get title() {
      return msg('memory') + ' III';
    },
    caption: '',
    imageUrl: '',
    wall: 'right',
    position: PAINTING_SLOTS[2].position,
    normal: PAINTING_SLOTS[2].normal,
    frameSize: { width: 1.38, height: 1.06 },
    aspectRatio: 1.38 / 1.06,
    fit: 'contain',
  },
  {
    id: 'painting-4',
    get title() {
      return msg('memory') + ' IV';
    },
    caption: '',
    imageUrl: '',
    wall: 'right',
    position: PAINTING_SLOTS[3].position,
    normal: PAINTING_SLOTS[3].normal,
    frameSize: { width: 1.12, height: 1.36 },
    aspectRatio: 1.12 / 1.36,
    fit: 'contain',
  },
  {
    id: 'painting-5',
    get title() {
      return msg('memory') + ' V';
    },
    caption: '',
    imageUrl: '',
    wall: 'far',
    position: PAINTING_SLOTS[4].position,
    normal: PAINTING_SLOTS[4].normal,
    frameSize: { width: 1.48, height: 1.12 },
    aspectRatio: 1.48 / 1.12,
    fit: 'contain',
  },
] as const;

export function loadCleanedExhibits() {
  return new Set(
    EXHIBITS.filter((item) => album.photos[item.id]?.clean).map((item) => item.id),
  );
}

export function saveCleanedExhibits(ids: ReadonlySet<string>) {
  for (const id of ids) if (album.photos[id]) album.photos[id].clean = true;
  persist();
}
