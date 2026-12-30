export type AppPhase = 'ticket' | 'opening' | 'museum' | 'universe';

export type PaintingId =
  | 'painting-1'
  | 'painting-2'
  | 'painting-3'
  | 'painting-4'
  | 'painting-5';

export type WallSide = 'left' | 'right' | 'far';

export type ExhibitFitMode = 'cover' | 'contain';

export type PreviewViewpointId = 'room' | 'bench' | 'door';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface AABB2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface MovementInput {
  readonly x: number;
  readonly y: number;
}

export interface PlayerState {
  x: number;
  z: number;
  yaw: number;
  speedFactor: number;
  walkPhase: number;
}

export interface PaintingSlot {
  readonly id: PaintingId;
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly wall: WallSide;
}

export interface PaintingMeta {
  readonly id: PaintingId;
  readonly title: string;
  readonly year?: string;
  readonly caption: string;
  readonly imageUrl: string;
}

export interface ExhibitConfig {
  readonly id: PaintingId;
  readonly title: string;
  readonly caption: string;
  readonly imageUrl: string;
  readonly wall: WallSide;
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly frameSize: { readonly width: number; readonly height: number };
  readonly aspectRatio: number;
  readonly fit: ExhibitFitMode;
}

export type ProximityTarget =
  | {
      readonly kind: 'exhibit';
      readonly id: PaintingId;
      readonly title: string;
      readonly caption: string;
      readonly distance: number;
    }
  | {
      readonly kind: 'door';
      readonly distance: number;
    }
  | null;

export interface MuseumCallbacks {
  readonly onReady?: () => void;
  readonly onSelectPainting?: (id: PaintingId) => void;
  readonly onDustCleared?: () => void;
  readonly onContextLost?: () => void;
  readonly onContextRestored?: () => void;
}

export interface MuseumSceneOptions {
  readonly onContextLostChange?: (lost: boolean) => void;
  readonly onLoadProgress?: (ratio: number | null, stageLabel: string) => void;
  readonly onReady?: () => void;
  readonly onLoadError?: (message: string) => void;
  readonly onProximityChange?: (target: ProximityTarget) => void;
  readonly perfReadoutEl?: HTMLElement | null;
}

export interface DisposalSummary {
  readonly geometries: number;
  readonly materials: number;
  readonly textures: number;
  readonly drawCallsBeforeDispose: number;
  readonly trianglesBeforeDispose: number;
}
