import * as THREE from 'three';
import {
  BENCH_CONFIG,
  CAMERA_CONFIG,
  DOOR_SLOT,
  EXHIBITS,
  loadCleanedExhibits,
  PALETTE,
  PERFORMANCE,
  PLAYER_CONFIG,
  PROXIMITY_CONFIG,
  ROOM_DIMENSIONS,
} from '../config/museumConfig.ts';
import type {
  AABB2D,
  DisposalSummary,
  MuseumSceneOptions,
  PlayerState,
  ProximityTarget,
} from '../types/museum.ts';
import { createVisitorCharacter, type VisitorCharacterHandle } from './character.ts';
import {
  buildBench,
  buildCapybaraWithStrawberry,
  buildCozyDecor,
  galleryButterflies,
  buildDustMotes,
  buildFramedExhibits,
  buildRoomShell,
  type CapybaraHandle,
  type DoorPortalHandle,
  type DustMotesHandle,
  type FramedExhibitsHandle,
} from './props.ts';
import { createMuseumTextures, TextureRegistry } from './textures.ts';

function disposeObjectSubtree(root: THREE.Object3D): {
  geometries: number;
  materials: number;
  textures: number;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      if (obj.geometry instanceof THREE.BufferGeometry) {
        geometries.add(obj.geometry);
      }
      const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of matList) {
        if (mat instanceof THREE.Material) {
          materials.add(mat);
          if ('map' in mat && mat.map instanceof THREE.Texture) {
            textures.add(mat.map);
          }
          if ('matcap' in mat && mat.matcap instanceof THREE.Texture) {
            textures.add(mat.matcap);
          }
        }
      }
    }
  });

  for (const geom of geometries) {
    geom.dispose();
  }
  for (const mat of materials) {
    mat.dispose();
  }
  for (const tex of textures) {
    tex.dispose();
  }

  return {
    geometries: geometries.size,
    materials: materials.size,
    textures: textures.size,
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) {
    diff -= Math.PI * 2;
  } else if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  return diff;
}

/**
 * Resolves circle-vs-AABB overlap on XZ plane cleanly across corners so the
 * player slides smoothly around the bench (zero per-frame allocations).
 */
function resolveCircleVsAABB(
  pos: { x: number; z: number },
  radius: number,
  box: AABB2D,
): void {
  const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
  const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return;
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
    return;
  }

  const penLeft = Math.abs(pos.x - box.minX);
  const penRight = Math.abs(box.maxX - pos.x);
  const penMinZ = Math.abs(pos.z - box.minZ);
  const penMaxZ = Math.abs(box.maxZ - pos.z);
  const minPen = Math.min(penLeft, penRight, penMinZ, penMaxZ);

  if (minPen === penLeft) {
    pos.x = box.minX - radius;
  } else if (minPen === penRight) {
    pos.x = box.maxX + radius;
  } else if (minPen === penMinZ) {
    pos.z = box.minZ - radius;
  } else {
    pos.z = box.maxZ + radius;
  }
}

function getEffectivePixelRatio(): number {
  const baseDpr = Math.min(window.devicePixelRatio || 1, PERFORMANCE.MAX_BASE_DPR);
  return baseDpr * PERFORMANCE.RENDER_SCALE;
}

/**
 * Pure Three.js (r188) museum room engine with zero React imports and ZERO
 * dynamic scene lights (baked vertical wall/floor warmth + 128px clay matcap).
 * Renders at 85% CSS-scaled resolution with merged static batches for silky
 * mobile & integrated-GPU frame rates.
 */
export class MuseumScene {
  private readonly container: HTMLElement;
  private readonly options: MuseumSceneOptions;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private timer: THREE.Timer | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private abortController: AbortController | null = null;
  private textureRegistry: TextureRegistry | null = null;
  private loadCompleted = false;
  private ceilingGroup: THREE.Group | null = null;
  private entranceWallGroup: THREE.Group | null = null;
  private doorHandle: DoorPortalHandle | null = null;
  private capybara: CapybaraHandle | null = null;
  private butterflies: ReturnType<typeof galleryButterflies> | null = null;
  private dustMotes: DustMotesHandle | null = null;
  private exhibitsHandle: FramedExhibitsHandle | null = null;
  private visitor: VisitorCharacterHandle | null = null;
  private activeProximityKey = '';
  private activeProximityTarget: ProximityTarget = null;

  private mounted = false;
  private disposed = false;
  private paused = false;
  private contextLost = false;
  private elapsedSeconds = 0;
  private revealTime = -1;
  private portalTime = -1;
  private touch = false;
  private compass: SVGSVGElement | null = null;
  private instruction: HTMLSpanElement | null = null;
  private cleaned: ReadonlySet<string> = new Set();
  private nextGuideTime = 0;
  private lastFrame = 0;
  private fullRateUntil = 0;
  setTouchMode(value: boolean) {
    this.touch = value;
    this.keysPressed.clear();
  }
  guide(
    arrow: SVGSVGElement | null,
    instruction: HTMLSpanElement | null,
    ids: ReadonlySet<string>,
  ) {
    this.compass = arrow;
    this.instruction = instruction;
    this.cleaned = ids;
    this.nextGuideTime = 0;
  }
  private guidePlayer() {
    if (!this.compass || !this.instruction || this.elapsedSeconds < this.nextGuideTime)
      return;
    this.nextGuideTime = this.elapsedSeconds + 0.12;
    const { x, z } = this.player;
    let goalX: number = DOOR_SLOT.x,
      goalZ: number = DOOR_SLOT.z,
      nearest = Infinity;
    let label = 'Açıq qapıya yaxınlaş';
    for (const item of EXHIBITS) {
      if (this.cleaned.has(item.id)) continue;
      const distance = Math.hypot(item.position.x - x, item.position.z - z);
      if (distance >= nearest) continue;
      nearest = distance;
      goalX = item.position.x;
      goalZ = item.position.z;
      label = item.title + ' · Çərçivəyə yaxınlaş';
    }
    const sign = Math.sign(goalZ - BENCH_CONFIG.z);
    if (sign * (z - BENCH_CONFIG.z) < -0.58 && Math.abs(x) < 1.55 && Math.abs(goalX) < 3.5) {
      goalX = (x < -0.1 || (x < 0.1 && goalX < 0) ? -1 : 1) * 1.84;
      goalZ = BENCH_CONFIG.z - sign * 0.91;
      label = 'Skamyanın yanından keç';
    }
    if (this.instruction.textContent !== label) this.instruction.textContent = label;
    this.compass.style.transform = 'rotate(' + Math.atan2(goalX - x, z - goalZ) + 'rad)';
  }
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly viewTarget = new THREE.Vector3();

  enterPortal(): void {
    this.portalTime = 0;
    this.keysPressed.clear();
    this.joyX = this.joyY = this.velX = this.velZ = 0;
  }

  // Player & input state (strictly mutable class fields, ZERO React state in RAF)
  private readonly player: PlayerState = {
    x: PLAYER_CONFIG.spawn.x,
    z: PLAYER_CONFIG.spawn.z,
    yaw: PLAYER_CONFIG.spawn.yaw,
    speedFactor: 0,
    walkPhase: 0,
  };
  private velX = 0;
  private velZ = 0;
  private joyX = 0;
  private joyY = 0;
  private readonly keysPressed = new Set<string>();

  // Pre-allocated scratch containers for zero-allocation RAF loop
  private readonly tempInput = { x: 0, z: 0 };
  private readonly tempPos = { x: 0, z: 0 };

  // Dev-only perf readout accumulators (direct DOM textContent, zero React state)
  private readonly perfReadoutEl: HTMLElement | null;
  private perfFrameCount = 0;
  private perfAccumMs = 0;
  private perfLastUpdateMs = 0;
  private cachedBufferW = 0;
  private cachedBufferH = 0;

  // Elevated 3rd-person follow camera parameters (interpolated by aspect ratio)
  private camFov: number = CAMERA_CONFIG.landscape.fov;
  private camOffsetY: number = CAMERA_CONFIG.landscape.offsetY;
  private camOffsetZ: number = CAMERA_CONFIG.landscape.offsetZ;
  private lookOffsetY: number = CAMERA_CONFIG.landscape.lookOffsetY;
  private lookOffsetZ: number = CAMERA_CONFIG.landscape.lookOffsetZ;
  private readonly camCurrentPos = new THREE.Vector3();
  private readonly camGoalPos = new THREE.Vector3();
  private readonly lookCurrent = new THREE.Vector3();
  private readonly lookGoal = new THREE.Vector3();

  constructor(container: HTMLElement, options: MuseumSceneOptions = {}) {
    this.container = container;
    this.options = options;
    this.perfReadoutEl = options.perfReadoutEl ?? null;
  }

  mount(): void {
    if (this.mounted || this.disposed) {
      return;
    }
    this.mounted = true;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    const effectivePixelRatio = getEffectivePixelRatio();
    const renderer = new THREE.WebGLRenderer({
      antialias: PERFORMANCE.ENABLE_ANTIALIAS,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
    renderer.setPixelRatio(effectivePixelRatio);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false;
    renderer.domElement.className = 'museum-canvas';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    this.cachedBufferW = renderer.domElement.width;
    this.cachedBufferH = renderer.domElement.height;

    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    if (import.meta.env.DEV) {
      this.logActiveWebGLRenderer(renderer, effectivePixelRatio);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.backdrop);
    this.scene = scene;

    this.updateCameraTuningForAspect(aspect);
    const camera = new THREE.PerspectiveCamera(this.camFov, aspect, 0.1, 45);
    this.camera = camera;

    // ZERO dynamic lights: room architecture uses baked warmth inside
    // MeshBasicMaterial, and figurines/bench use a single 128x128 clay matcap.

    const registry = new TextureRegistry();
    this.textureRegistry = registry;
    const textures = createMuseumTextures(registry);

    const initialCleanedIds = loadCleanedExhibits();
    const initialDoorUnlocked = initialCleanedIds.size >= EXHIBITS.length;

    const roomShell = buildRoomShell(textures, initialDoorUnlocked);
    this.ceilingGroup = roomShell.ceilingGroup;
    this.entranceWallGroup = roomShell.entranceWallGroup;
    this.doorHandle = roomShell.door;
    // Open-top miniature diorama view for elevated 3rd-person camera
    roomShell.ceilingGroup.visible = false;
    scene.add(roomShell.root);

    const bench = buildBench(textures);
    scene.add(bench);

    const capybara = buildCapybaraWithStrawberry(textures);
    this.capybara = capybara;
    scene.add(capybara.group);

    // Runner rug and gallery details
    const cozyDecor = buildCozyDecor(textures);
    scene.add(cozyDecor);
    this.butterflies = galleryButterflies();
    scene.add(this.butterflies.mesh);

    // Gentle warm floating dust motes (single THREE.Points draw call)
    const dustMotes = buildDustMotes(textures);
    this.dustMotes = dustMotes;
    scene.add(dustMotes.points);

    const visitor = createVisitorCharacter(textures);
    this.visitor = visitor;
    scene.add(visitor.root);

    // Snap elevated 3rd-person camera cleanly to initial player framing
    this.computeCameraGoals();
    this.camCurrentPos.copy(this.camGoalPos);
    this.lookCurrent.copy(this.lookGoal);
    this.applyFollowCamera();

    // THREE.Timer (r188 replacement for deprecated THREE.Clock)
    const timer = new THREE.Timer();
    timer.connect(document);
    this.timer = timer;

    // Events & ResizeObserver
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(this.handleResize);
      ro.observe(this.container);
      this.resizeObserver = ro;
    } else {
      window.addEventListener('resize', this.handleResize);
    }

    // Create AbortController BEFORE mounting exhibits so optional PNG/JPG photos
    // load safely with cancellation on unmount.
    const ac = new AbortController();
    this.abortController = ac;

    const exhibitsHandle = buildFramedExhibits(
      textures,
      registry,
      EXHIBITS,
      initialCleanedIds,
      ac.signal,
    );
    this.exhibitsHandle = exhibitsHandle;
    scene.add(exhibitsHandle.group);

    void this.finalizeSceneReady();
  }

  retryLoad() {
    void this.finalizeSceneReady();
  }

  private async finalizeSceneReady(): Promise<void> {
    if (this.disposed || this.loadCompleted) {
      return;
    }
    const renderer = this.renderer;
    const scene = this.scene;
    const camera = this.camera;
    if (!renderer || !scene || !camera) {
      return;
    }

    this.loadCompleted = true;
    try {
      await renderer.compileAsync(scene, camera);
    } catch {
      // Rendering also compiles on browsers without parallel shader compilation.
    }
    if (this.disposed) return;
    try {
      renderer.render(scene, camera);
    } catch {
      this.loadCompleted = false;
      this.options.onLoadError?.('Zalı göstərmək mümkün olmadı.');
      return;
    }

    this.timer?.reset();
    this.perfLastUpdateMs = performance.now();
    this.startLoop();
    this.options.onReady?.();
  }

  /**
   * Virtual joystick / external movement input in screen-aligned coordinates:
   *   x: -1 (left / -X) .. +1 (right / +X)
   *   y: -1 (down / +Z toward entrance) .. +1 (up / -Z toward far door)
   */
  setMoveInput(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.joyX = x / mag;
      this.joyY = y / mag;
    } else {
      this.joyX = x;
      this.joyY = y;
    }
  }

  pause(): void {
    if (this.paused || this.disposed) {
      return;
    }
    this.paused = true;
    this.keysPressed.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.velX = 0;
    this.velZ = 0;
    this.renderer?.setAnimationLoop(null);
  }

  resume(): void {
    if (!this.paused || this.disposed || this.contextLost) {
      return;
    }
    this.paused = false;
    this.fullRateUntil = performance.now() + 1450;
    this.timer?.reset();
    this.perfLastUpdateMs = performance.now();
    this.startLoop();
  }

  dispose(): DisposalSummary {
    if (this.disposed) {
      return {
        geometries: 0,
        materials: 0,
        textures: 0,
        drawCallsBeforeDispose: 0,
        trianglesBeforeDispose: 0,
      };
    }
    this.disposed = true;

    this.abortController?.abort();
    this.abortController = null;

    const renderer = this.renderer;
    const drawCallsBeforeDispose = renderer?.info.render.calls ?? 0;
    const trianglesBeforeDispose = renderer?.info.render.triangles ?? 0;

    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored,
      );
    }

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    } else {
      window.removeEventListener('resize', this.handleResize);
    }

    this.timer?.dispose();
    this.timer = null;

    let sceneDisposed = { geometries: 0, materials: 0, textures: 0 };
    if (this.scene) {
      sceneDisposed = disposeObjectSubtree(this.scene);
      this.scene.clear();
      this.scene = null;
    }

    this.exhibitsHandle?.disposeExtraTextures();
    this.exhibitsHandle = null;

    const registryTextures = this.textureRegistry?.dispose() ?? 0;
    this.textureRegistry = null;

    if (renderer) {
      renderer.dispose();
      renderer.domElement.remove();
      this.renderer = null;
    }

    this.camera = null;
    this.ceilingGroup = null;
    this.entranceWallGroup = null;
    this.doorHandle = null;
    this.capybara = null;
    this.butterflies = null;
    this.dustMotes = null;
    this.visitor = null;
    this.activeProximityKey = '';
    this.activeProximityTarget = null;

    const summary: DisposalSummary = {
      geometries: sceneDisposed.geometries,
      materials: sceneDisposed.materials,
      textures: Math.max(sceneDisposed.textures, registryTextures),
      drawCallsBeforeDispose,
      trianglesBeforeDispose,
    };

    if (import.meta.env.DEV) {
      console.info(
        `[MuseumScene] disposed — geometries: ${summary.geometries}, materials: ${summary.materials}, textures: ${summary.textures}, drawCalls: ${summary.drawCallsBeforeDispose}, triangles: ${summary.trianglesBeforeDispose}`,
      );
    }

    return summary;
  }

  private logActiveWebGLRenderer(
    renderer: THREE.WebGLRenderer,
    effectivePixelRatio: number,
  ): void {
    let gpuName = 'unavailable';
    try {
      const gl = renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        const unmasked = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        if (typeof unmasked === 'string' && unmasked.length > 0) {
          gpuName = unmasked;
        }
      } else {
        const basic = gl.getParameter(gl.RENDERER);
        if (typeof basic === 'string' && basic.length > 0) {
          gpuName = basic;
        }
      }
    } catch {
      gpuName = 'blocked-by-browser';
    }
    console.info(
      `[MuseumScene] WebGL renderer: "${gpuName}" | pixelRatio: ${effectivePixelRatio.toFixed(2)} (scale ${PERFORMANCE.RENDER_SCALE}) | buffer: ${this.cachedBufferW}x${this.cachedBufferH} | AA: ${PERFORMANCE.ENABLE_ANTIALIAS}`,
    );
  }

  private startLoop(): void {
    const renderer = this.renderer;
    if (
      !renderer ||
      this.disposed ||
      this.contextLost ||
      this.paused ||
      !this.loadCompleted ||
      document.hidden
    ) {
      return;
    }
    renderer.setAnimationLoop(this.tick);
  }

  private updateCameraTuningForAspect(aspect: number): void {
    const span = CAMERA_CONFIG.landscapeAspect - CAMERA_CONFIG.portraitAspect;
    const t = THREE.MathUtils.clamp(
      (aspect - CAMERA_CONFIG.portraitAspect) / Math.max(0.001, span),
      0,
      1,
    );
    const { portrait, landscape } = CAMERA_CONFIG;
    this.camFov = THREE.MathUtils.lerp(portrait.fov, landscape.fov, t);
    this.camOffsetY = THREE.MathUtils.lerp(portrait.offsetY, landscape.offsetY, t);
    this.camOffsetZ = THREE.MathUtils.lerp(portrait.offsetZ, landscape.offsetZ, t);
    this.lookOffsetY = THREE.MathUtils.lerp(portrait.lookOffsetY, landscape.lookOffsetY, t);
    this.lookOffsetZ = THREE.MathUtils.lerp(portrait.lookOffsetZ, landscape.lookOffsetZ, t);
  }

  private computeCombinedInput(): void {
    let kbX = 0;
    let kbY = 0;
    if (this.keysPressed.has('KeyA')) {
      kbX -= 1;
    }
    if (this.keysPressed.has('KeyD')) {
      kbX += 1;
    }
    if (this.keysPressed.has('KeyW')) {
      kbY += 1;
    }
    if (this.keysPressed.has('KeyS')) {
      kbY -= 1;
    }

    let inX = this.joyX + kbX;
    let inY = this.joyY + kbY;
    const mag = Math.hypot(inX, inY);
    if (mag > 1) {
      inX /= mag;
      inY /= mag;
    }

    // Screen-up (y > 0) walks toward -Z (far gallery door)
    this.tempInput.x = inX;
    this.tempInput.z = -inY;
  }

  private stepPlayer(dt: number): void {
    this.computeCombinedInput();
    const inX = this.tempInput.x;
    const inZ = this.tempInput.z;
    const hasInput = Math.hypot(inX, inZ) > 0.01;

    const targetVx = inX * PLAYER_CONFIG.moveSpeed;
    const targetVz = inZ * PLAYER_CONFIG.moveSpeed;
    const rate = hasInput ? PLAYER_CONFIG.accelRate : PLAYER_CONFIG.decelRate;
    const blend = 1 - Math.exp(-rate * dt);

    this.velX += (targetVx - this.velX) * blend;
    this.velZ += (targetVz - this.velZ) * blend;

    const r = PLAYER_CONFIG.collisionRadius;
    const minRoomX = -ROOM_DIMENSIONS.halfWidth + r;
    const maxRoomX = ROOM_DIMENSIONS.halfWidth - r;
    const minRoomZ = -ROOM_DIMENSIONS.halfDepth + r;
    const maxRoomZ = ROOM_DIMENSIONS.halfDepth - r;

    // Axis-separated sliding collision using pre-allocated tempPos
    const pos = this.tempPos;
    pos.x = this.player.x;
    pos.z = this.player.z;

    pos.x = THREE.MathUtils.clamp(pos.x + this.velX * dt, minRoomX, maxRoomX);
    resolveCircleVsAABB(pos, r, BENCH_CONFIG.collisionBox);

    pos.z = THREE.MathUtils.clamp(pos.z + this.velZ * dt, minRoomZ, maxRoomZ);
    resolveCircleVsAABB(pos, r, BENCH_CONFIG.collisionBox);

    // Final safety clamp inside interior room perimeter
    pos.x = THREE.MathUtils.clamp(pos.x, minRoomX, maxRoomX);
    pos.z = THREE.MathUtils.clamp(pos.z, minRoomZ, maxRoomZ);

    const movedDist = Math.hypot(pos.x - this.player.x, pos.z - this.player.z);
    const actualSpeed = dt > 0.0001 ? movedDist / dt : 0;

    this.player.x = pos.x;
    this.player.z = pos.z;
    this.player.speedFactor = THREE.MathUtils.clamp(
      actualSpeed / PLAYER_CONFIG.moveSpeed,
      0,
      1,
    );

    let yawVelocity = 0;
    if (hasInput) {
      // Facing convention: local -Z faces (inX, inZ) => yaw = atan2(-x, -z)
      const desiredYaw = Math.atan2(-inX, -inZ);
      const diff = shortestAngleDiff(this.player.yaw, desiredYaw);
      const turnBlend = 1 - Math.exp(-PLAYER_CONFIG.turnSpeed * dt);
      const yawDelta = diff * turnBlend;
      this.player.yaw += yawDelta;
      yawVelocity = dt > 0.0001 ? yawDelta / dt : 0;
    }

    if (this.visitor) {
      this.visitor.root.position.set(this.player.x, 0, this.player.z);
      this.visitor.root.rotation.y = this.player.yaw;
      this.visitor.update(dt, this.player.speedFactor, actualSpeed, yawVelocity);
    }
  }

  private computeCameraGoals(): void {
    const clampedX = THREE.MathUtils.clamp(
      this.player.x * 0.72,
      -CAMERA_CONFIG.followClampX,
      CAMERA_CONFIG.followClampX,
    );
    const clampedZ = THREE.MathUtils.clamp(
      this.player.z,
      CAMERA_CONFIG.followClampZMin,
      CAMERA_CONFIG.followClampZMax,
    );
    const speedRatioX = THREE.MathUtils.clamp(this.velX / PLAYER_CONFIG.moveSpeed, -1, 1);
    const yawLeadX = speedRatioX * CAMERA_CONFIG.maxYawLeadRad * 4.0;
    // Look slightly toward the nearest wall while she stops beside a portrait.
    const target = this.activeProximityTarget;
    const exhibit =
      target?.kind === 'exhibit' ? EXHIBITS.find((item) => item.id === target.id) : null;
    const focus =
      exhibit && !this.reduced
        ? (1 - this.player.speedFactor) *
          (1 -
            THREE.MathUtils.smoothstep(
              Math.hypot(
                exhibit.position.x - this.player.x,
                exhibit.position.z - this.player.z,
              ),
              0.7,
              PROXIMITY_CONFIG.exhibitRadius,
            ))
        : 0;

    this.camGoalPos.set(clampedX, this.camOffsetY, clampedZ + this.camOffsetZ);
    this.lookGoal.set(
      THREE.MathUtils.clamp(this.player.x * 0.85 + yawLeadX, -2.5, 2.5),
      this.lookOffsetY,
      clampedZ + this.lookOffsetZ,
    );
    if (exhibit && focus > 0) {
      this.lookGoal.x += (exhibit.position.x - this.lookGoal.x) * focus * 0.33;
      this.lookGoal.y += focus * 0.18;
      this.camGoalPos.z -= focus * 0.29;
    }
  }

  private applyFollowCamera(): void {
    const camera = this.camera;
    if (!camera) {
      return;
    }

    camera.position.copy(this.camCurrentPos);
    const target = this.viewTarget.copy(this.lookCurrent);
    if (!this.reduced) {
      // The first shot descends from above the bench, easing onto her shoulder.
      const p = THREE.MathUtils.smootherstep(this.elapsedSeconds, 0.14, 2.42);
      camera.position.x -= (1 - p) * 1.25;
      camera.position.y += (1 - p) * 1.12;
      camera.position.z += (1 - p) * 0.86;
      target.z -= (1 - p) * 1.48;
      if (this.revealTime >= 0) {
        const t = this.revealTime;
        const focus =
          THREE.MathUtils.smootherstep(t, 0, 1.18) *
          (1 - THREE.MathUtils.smootherstep(t, 3.15, 4.48));
        const distance = Math.min(
          7,
          Math.max(4.05, 1.32 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)),
        );
        const drift = 0.42 * THREE.MathUtils.smootherstep(t, 0.74, 3.48);
        camera.position.x += (DOOR_SLOT.x + 0.24 - drift - camera.position.x) * focus;
        camera.position.y +=
          (1.53 - camera.position.y) * focus + 0.38 * Math.sin(Math.PI * focus);
        camera.position.z += (DOOR_SLOT.z + distance - drift - camera.position.z) * focus;
        target.x += (DOOR_SLOT.x - target.x) * focus;
        target.y += (1.27 - target.y) * focus;
        target.z += (DOOR_SLOT.z - target.z) * focus;
      }
      if (this.portalTime >= 0) {
        const push = THREE.MathUtils.smootherstep(this.portalTime, 0, 1.42);
        camera.position.x *= 1 - push;
        camera.position.y += (1.65 - camera.position.y) * push;
        camera.position.z += (DOOR_SLOT.z + 1.3 - camera.position.z) * push;
        target.x *= 1 - push;
        target.y += (1.36 - target.y) * push;
        target.z += (DOOR_SLOT.z - target.z) * push;
      }
    }
    camera.lookAt(target);

    // Auto-cutaway entrance wall when elevated camera sits behind it (+Z)
    if (this.entranceWallGroup) {
      this.entranceWallGroup.visible = camera.position.z < CAMERA_CONFIG.cutawayZThreshold;
    }
    if (this.ceilingGroup) {
      this.ceilingGroup.visible = false;
    }
  }

  private readonly tick = (): void => {
    if (
      this.disposed ||
      this.paused ||
      this.contextLost ||
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.timer
    ) {
      return;
    }

    // Preserve full-rate input and camera motion, but avoid rendering the static room
    // at 90/120 Hz while the visitor reads. Timer keeps the actual elapsed delta.
    const frameStartMs = performance.now();
    const idle =
      this.elapsedSeconds > 2.6 &&
      this.revealTime < 0 &&
      this.portalTime < 0 &&
      !this.keysPressed.size &&
      !this.joyX &&
      !this.joyY &&
      this.player.speedFactor < 0.01 &&
      frameStartMs > this.fullRateUntil;
    if (idle && frameStartMs - this.lastFrame < 31) return;
    this.lastFrame = frameStartMs;

    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), PERFORMANCE.MAX_DELTA);
    this.elapsedSeconds += dt;

    if (this.portalTime >= 0) {
      this.portalTime += dt;
      if (this.visitor && !this.reduced) {
        // Let her finish the last step and face the portal before the camera passes.
        const desired = Math.atan2(this.player.x - DOOR_SLOT.x, this.player.z - DOOR_SLOT.z);
        const turn = shortestAngleDiff(this.player.yaw, desired) * (1 - Math.exp(-8 * dt));
        this.player.yaw += turn;
        this.visitor.root.rotation.y = this.player.yaw;
        this.visitor.update(dt, 0, 0, turn / Math.max(dt, 0.001));
      }
    } else if (this.revealTime >= 0) {
      this.revealTime += dt;
      if (this.revealTime >= 4.48) this.endReveal();
    } else this.stepPlayer(dt);
    this.computeCameraGoals();

    const camSmooth = 1 - Math.exp(-CAMERA_CONFIG.followLerpSpeed * dt);
    this.camCurrentPos.lerp(this.camGoalPos, camSmooth);
    this.lookCurrent.lerp(this.lookGoal, camSmooth);
    this.applyFollowCamera();

    if (!this.reduced) {
      this.capybara?.update(this.elapsedSeconds, dt, this.player.x, this.player.z);
      this.butterflies?.update(this.elapsedSeconds);
      this.dustMotes?.update(this.elapsedSeconds);
    }
    this.doorHandle?.update(dt, this.elapsedSeconds);
    this.updateProximityTarget();
    this.guidePlayer();
    this.renderer.render(this.scene, this.camera);

    // Dev-only perf readout updated at most every 500ms via direct DOM textContent
    if (import.meta.env.DEV && this.perfReadoutEl) {
      const frameEndMs = performance.now();
      this.perfFrameCount += 1;
      this.perfAccumMs += frameEndMs - frameStartMs;
      const elapsedSinceLast = frameEndMs - this.perfLastUpdateMs;
      if (elapsedSinceLast >= 500) {
        const fps = Math.round((this.perfFrameCount * 1000) / elapsedSinceLast);
        const avgMs = (this.perfAccumMs / this.perfFrameCount).toFixed(1);
        const draws = this.renderer.info.render.calls;
        const tris = this.renderer.info.render.triangles;
        this.perfReadoutEl.textContent = `${fps} FPS | ${avgMs} ms | ${draws} draws | ${tris} tris | ${this.cachedBufferW}x${this.cachedBufferH}`;
        this.perfFrameCount = 0;
        this.perfAccumMs = 0;
        this.perfLastUpdateMs = frameEndMs;
      }
    }
  };

  /**
   * Switches a wall exhibit from its baked warm-dust state to its crisp,
   * vibrant full-color version (zero extra draw calls).
   */
  markExhibitCleaned(id: string): void {
    this.exhibitsHandle?.markCleaned(id);
  }

  /**
   * Unlocks the museum doorway and smoothly swings it open to reveal the
   * warm golden birthday cake portal glow behind it.
   */
  unlockAndOpenDoor(): void {
    this.fullRateUntil = performance.now() + 1800;
    if (!this.reduced) {
      this.revealTime = 0;
      this.container.parentElement?.setAttribute('data-door-shot', '');
    }
    this.doorHandle?.unlockAndOpen();
  }

  private endReveal() {
    this.revealTime = -1;
    this.container.parentElement?.removeAttribute('data-door-shot');
  }

  cover(id: string) {
    this.endReveal();
    this.exhibitsHandle?.cover(id);
    this.doorHandle?.resetClosed();
  }

  /**
   * Returns the nearest interactive exhibit or door within proximity radius.
   */
  getProximityTarget(): ProximityTarget {
    return this.activeProximityTarget;
  }

  private updateProximityTarget(): void {
    let bestKey = '';
    let bestTarget: ProximityTarget = null;
    let bestDist = Infinity;

    for (const exhibit of EXHIBITS) {
      // Measure from comfortable viewing spot 0.65m in front of the frame
      const anchorX = exhibit.position.x + exhibit.normal.x * 0.65;
      const anchorZ = exhibit.position.z + exhibit.normal.z * 0.65;
      const dist = Math.hypot(this.player.x - anchorX, this.player.z - anchorZ);
      if (dist <= PROXIMITY_CONFIG.exhibitRadius && dist < bestDist) {
        bestDist = dist;
        bestKey = exhibit.id;
        bestTarget = {
          kind: 'exhibit',
          id: exhibit.id,
          title: exhibit.title,
          caption: exhibit.caption,
          distance: dist,
        };
      }
    }

    const doorDist = Math.hypot(
      this.player.x - DOOR_SLOT.x,
      this.player.z - (DOOR_SLOT.z + 0.75),
    );
    if (doorDist <= PROXIMITY_CONFIG.doorRadius && doorDist < bestDist) {
      bestKey = 'door';
      bestTarget = { kind: 'door', distance: doorDist };
    }

    if (bestKey !== this.activeProximityKey) {
      this.activeProximityKey = bestKey;
      this.activeProximityTarget = bestTarget;
      this.options.onProximityChange?.(bestTarget);
    }
  }

  private readonly handleResize = (): void => {
    if (this.disposed || !this.renderer || !this.camera) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    this.updateCameraTuningForAspect(aspect);
    this.camera.fov = this.camFov;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(getEffectivePixelRatio());
    this.renderer.setSize(width, height, false);
    this.cachedBufferW = this.renderer.domElement.width;
    this.cachedBufferH = this.renderer.domElement.height;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.paused || this.revealTime >= 0 || this.portalTime >= 0 || !this.loadCompleted)
      return;
    if (
      this.touch ||
      !/^Key[WASD]$/.test(event.code) ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey
    )
      return;
    event.preventDefault();
    this.keysPressed.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keysPressed.delete(event.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.keysPressed.clear();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysPressed.clear();
      this.joyX = this.joyY = 0;
      this.renderer?.setAnimationLoop(null);
    } else if (!this.paused) {
      this.timer?.reset();
      this.startLoop();
    }
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.keysPressed.clear();
    this.renderer?.setAnimationLoop(null);
    this.options.onContextLostChange?.(true);
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.timer?.reset();
    this.perfLastUpdateMs = performance.now();
    this.options.onContextLostChange?.(false);
    if (!this.paused) {
      this.startLoop();
    }
  };
}
