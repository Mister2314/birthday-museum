import * as THREE from 'three';
import type { MuseumTextureSet } from './textures';

export type VisitorCharacterHandle = ReturnType<typeof createVisitorCharacter>;

// A little travelling bear. All parts share one sphere and the gallery matcap.
export function createVisitorCharacter(textures: MuseumTextureSet) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  root.add(body);
  body.add(head);
  head.position.y = 1.08;
  const shape = new THREE.SphereGeometry(1, 18, 12);
  const material = (color: string) =>
    new THREE.MeshMatcapMaterial({ color, matcap: textures.matcapClay });
  const fur = material('#d49a62'),
    honey = material('#ffd69d'),
    ink = material('#402331');
  const scarf = material('#c64845'),
    coat = material('#699b98'),
    gold = material('#ffd26c');
  function oval(
    parent: THREE.Object3D,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new THREE.Mesh(shape, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  oval(body, coat, 0, 0.57, 0, 0.305, 0.356, 0.24);
  oval(head, fur, 0, 0, 0, 0.38, 0.33, 0.327);
  oval(head, honey, 0, -0.075, -0.29, 0.17, 0.114, 0.083);
  oval(head, ink, 0, -0.036, -0.365, 0.057, 0.039, 0.031);
  oval(body, scarf, 0, 0.82, 0, 0.322, 0.088, 0.3);
  const tail = oval(body, scarf, 0.105, 0.647, 0.251, 0.065, 0.213, 0.046);
  oval(body, gold, 0, 0.62, -0.24, 0.033, 0.033, 0.02);
  oval(body, gold, 0, 0.476, -0.23, 0.033, 0.033, 0.02);
  const limbs = [-1, 1].map((side) => {
    oval(head, fur, side * 0.275, 0.24, 0, 0.128, 0.14, 0.086);
    oval(head, honey, side * 0.275, 0.24, -0.05, 0.079, 0.085, 0.046);
    const eye = oval(head, ink, side * 0.159, 0.02, -0.3, 0.033, 0.048, 0.023);
    const leg = new THREE.Group(),
      arm = new THREE.Group();
    body.add(leg, arm);
    leg.position.set(side * 0.14, 0.37, 0);
    arm.position.set(side * 0.24, 0.73, 0);
    oval(leg, fur, 0, -0.17, -0.025, 0.121, 0.198, 0.138);
    oval(arm, coat, side * 0.05, -0.128, 0, 0.091, 0.174, 0.1);
    oval(arm, fur, side * 0.055, -0.253, 0, 0.084, 0.088, 0.092);
    return { side, leg, arm, eye };
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.84),
    new THREE.MeshBasicMaterial({
      map: textures.blobShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  root.add(shadow);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stride = 0,
    time = 0;
  return {
    root,
    update(dt: number, speed: number, distance: number, turn: number) {
      if (reduced) return;
      time += dt;
      stride += distance * dt * 5.3;
      const step = Math.sin(stride) * speed;
      body.position.y = 0.012 + 0.009 * Math.sin(time * 1.92) + 0.044 * step * step;
      body.rotation.z = 0.066 * step;
      head.rotation.z = -step * 0.043;
      head.rotation.y = THREE.MathUtils.damp(
        head.rotation.y,
        THREE.MathUtils.clamp(turn * 0.054, -0.32, 0.32),
        6,
        dt,
      );
      tail.rotation.z = 0.19 + 0.22 * Math.sin(stride - 0.62) * speed;
      for (const { leg, arm, eye, side } of limbs) {
        leg.rotation.x = side * step * 0.59;
        arm.rotation.x = -side * Math.sin(stride - 0.19) * speed * 0.47;
        eye.scale.y = 0.048 * (1 - 0.95 * Math.pow(Math.max(0, Math.sin(time * 1.47)), 210));
      }
    },
  };
}
