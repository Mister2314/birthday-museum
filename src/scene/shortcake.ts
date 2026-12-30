import { wishes } from '../config/wishes';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const tilt = 0.37,
  up = cos(tilt),
  depth = sin(tilt);
const full = [
  [-102, 54, 60],
  [-35, 99, 58],
  [35, 99, 58],
  [102, 54, 68],
];
const layouts = [[full[0], full[3]], [full[0], [0, 99, 58], full[3]], full];
const points = layouts.map((candles) =>
  candles.map(([x, z, h]) => [180 + x, 289 + z * depth - h * up]),
);
export const wicks = () => points[wishes.length - 1];
export type Spin = {
  angle: number;
  target: number;
  finger: number;
  last: number;
};
const milk = '#fff1d7',
  berry = '#ea3949',
  pink = '#f88b8d',
  cocoa = '#542f32',
  honey = '#f7bb59';

// Bake a warm key and a cool underside into the vertices, then batch by joint.
export function shortcake(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(360, 600, false);
  const camera = new T.OrthographicCamera(-180, 180, 300, -300, 1, 1600);
  camera.position.set(0, 800 * depth, 800 * up);
  camera.lookAt(0, 0, 0);
  const scene = new T.Scene(),
    root = new T.Group();
  scene.add(root);
  const material = new T.MeshBasicMaterial({ vertexColors: true });
  const batches = new Map<T.Group, T.BufferGeometry[]>();
  function joint(parent: T.Group, x: number, y: number, z: number) {
    const group = new T.Group();
    parent.add(group);
    group.position.set(x, y, z);
    return group;
  }
  function add(
    parent: T.Group,
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    rz = 0,
    ry = 0,
  ) {
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    const normal = g.getAttribute('normal'),
      p = g.getAttribute('position'),
      base = new T.Color(color);
    const rgb = new Float32Array(normal.count * 3);
    for (let i = 0; i < normal.count; i++) {
      const k =
        0.69 +
        0.31 * normal.getY(i) -
        0.13 * normal.getX(i) +
        0.08 * normal.getZ(i) +
        0.023 * sin(p.getX(i) * 15 + p.getY(i));
      rgb.set([base.r * (k + 0.14), base.g * k, base.b * (k + 0.04)], i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    if (!batches.has(parent)) batches.set(parent, []);
    batches.get(parent)!.push(g);
  }
  function ball(
    parent: T.Group,
    color: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    d: number,
    rz = 0,
    ry = 0,
  ) {
    const n = a > 18 ? 26 : a > 5 ? 12 : 7;
    add(
      parent,
      new T.SphereGeometry(1, n, Math.ceil(n * 0.65)).scale(a, b, d),
      color,
      x,
      y,
      z,
      rz,
      ry,
    );
  }
  function disk(r: number, y: number, h: number, color: string) {
    add(root, new T.CylinderGeometry(r, r, h, 72), color, 0, y, 0);
  }
  disk(144, -76, 6, '#ad6770');
  disk(151, -72, 5, honey);
  disk(149, -69, 4, milk);
  disk(128, -35, 65, '#ef9b83');
  disk(129, -51, 10, '#ffc7b0');
  disk(129, -32, 19, milk);
  disk(130, -17, 8, berry);
  disk(131, -7, 14, milk);
  for (let i = 0; i < 44; i++) {
    const a = (i * PI) / 22,
      x = sin(a),
      z = cos(a);
    ball(root, milk, x * 126, -8, z * 126, 11, 12 + 4 * cos(i * 2.2), 7, 0, a);
    ball(root, '#ffdbc0', x * 128, -63, z * 128, 10, 6, 7, 0, a);
    if (i % 2 === 0) {
      ball(root, berry, x * 128, -32, z * 128, 10, 8, 2, 0, a);
      ball(root, '#ff9084', x * 130, -32, z * 130, 7, 6, 1, 0, a);
    }
  }
  function strawberry(
    parent: T.Group,
    x: number,
    y: number,
    z: number,
    r: number,
    angle: number,
  ) {
    const fruit = joint(parent, x, y, z);
    fruit.rotation.z = angle;
    const g = new T.SphereGeometry(1, 18, 14),
      p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const f = 1 + 0.32 * p.getY(i);
      p.setXYZ(i, p.getX(i) * f * r, p.getY(i) * r * 1.28, p.getZ(i) * f * r);
    }
    g.computeVertexNormals();
    add(fruit, g, berry, 0, 0, 0);
    for (let i = 0; i < 20; i++) {
      const v = Math.floor(i / 5) * 0.42 - 0.67,
        a = (i * 2 * PI) / 5 + v * 1.9;
      const radius = Math.sqrt(1 - v * v) * (1 + 0.32 * v) * r;
      ball(fruit, '#ffcc88', radius * sin(a), v * 1.28 * r, radius * cos(a), 0.8, 1.5, 0.8);
    }
    for (let i = 0; i < 5; i++) {
      const a = i * PI * 0.4;
      ball(
        fruit,
        '#679158',
        sin(a) * r * 0.34,
        r * 1.17,
        cos(a) * r * 0.34,
        r * 0.23,
        r * 0.13,
        r * 0.58,
        0,
        a,
      );
    }
    ball(fruit, '#ff9780', -r * 0.45, r * 0.53, r * 0.84, r * 0.14, r * 0.23, 1, -0.5);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8,
      x = sin(a) * 110,
      z = cos(a) * 110;
    if (i % 2 === 0) strawberry(root, x, 16, z, 13, sin(i + 1) * 0.38);
    else
      for (let j = 0; j < 6; j++) {
        const b = (j * PI) / 3;
        ball(root, milk, x + cos(b) * 6, 9, z + sin(b) * 6, 7, 12, 7, -0.33, b);
      }
  }
  // The little sculpted companion has independent head, eyelids and forepaws.
  const body = joint(root, 0, 0, -32),
    head = joint(body, 0, 85, 0),
    arms = joint(body, 0, 34, 41);
  ball(body, '#bd7347', 0, 39, 0, 45, 49, 38);
  ball(body, '#e7a766', 0, 34, 17, 36, 38, 26);
  ball(head, '#d99254', 0, 0, 0, 53, 42, 44);
  ball(head, '#ab6443', 0, -7, 35, 28, 20, 18);
  const eyes = joint(head, 0, 6, 0);
  for (const s of [-1, 1]) {
    ball(head, '#99533b', s * 34, 32, -5, 10, 12, 8, -s * 0.4);
    ball(head, '#693735', s * 35, 34, 1, 6, 7, 4);
    ball(eyes, cocoa, s * 30, 0, 35, 4.4, 5.8, 3);
    ball(eyes, milk, s * 30 - 1, 2, 38, 1.4, 1.5, 1);
    ball(head, '#f68c74', s * 35, -4, 32, 7, 3, 2, 0, 0.62 * s);
    ball(head, cocoa, s * 6, 0, 52, 3.3, 2.3, 2, s * 0.3);
    ball(body, '#9e5b39', s * 29, 8, 24, 16, 10, 18);
    ball(arms, '#b76e42', s * 23, 3, 4, 10, 19, 11, -s * 0.82);
    ball(arms, '#975237', s * 15, -2, 19, 8, 8, 7);
    for (const toe of [-1, 1])
      ball(arms, '#733e32', s * 14 + toe * 2, -4, 25, 1, 2, 1, -s * 0.4);
  }
  const line = new T.QuadraticBezierCurve3(
    new T.Vector3(-10, -8, 52),
    new T.Vector3(0, -19, 55),
    new T.Vector3(10, -8, 52),
  );
  add(head, new T.TubeGeometry(line, 16, 1.55, 6, false), cocoa, 0, 0, 0);
  strawberry(arms, 0, 0, 9, 17, -0.16);
  const blooms = layouts[wishes.length - 1].map(([x, z, h], i) => {
    add(
      root,
      new T.CylinderGeometry(5, 5, h - 6, 16),
      i === wishes.length ? honey : pink,
      x,
      (h - 6) / 2,
      z,
    );
    for (let j = 6; j < h - 7; j += 12)
      add(root, new T.CylinderGeometry(5.15, 5.15, 4, 16), milk, x, j, z, -0.18);
    add(root, new T.CylinderGeometry(1, 1, 7, 6), cocoa, x, h - 3, z);
    const bloom = joint(root, x, 7, z + 7);
    for (let j = 0; j < 6; j++)
      ball(
        bloom,
        i === 1 ? pink : milk,
        7 * cos((j * PI) / 3),
        7 * sin((j * PI) / 3),
        0,
        4,
        4,
        3,
      );
    ball(bloom, honey, 0, 0, 3, 4, 4, 3);
    return bloom;
  });
  const meshes: T.Mesh[] = [];
  for (const [parent, parts] of batches) {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    parent.add(mesh);
    meshes.push(mesh);
    parts.forEach((g) => g.dispose());
  }
  batches.clear();
  let lost = false;
  function lose(e: Event) {
    e.preventDefault();
    lost = true;
  }
  function restore() {
    lost = false;
  }
  canvas.addEventListener('webglcontextlost', lose);
  canvas.addEventListener('webglcontextrestored', restore);
  void renderer.compileAsync(scene, camera).catch(() => {});
  return {
    draw(
      t: number,
      spin: Spin,
      lit: number[],
      bloom: number,
      drop: number,
      exit: number,
      quiet: boolean,
    ) {
      if (lost) return;
      const a = spin.angle;
      root.rotation.y = a;
      root.position.y = (11 - drop - exit * 490) / up;
      root.scale.y = 1 - Math.max(0, drop) * 0.003;
      body.scale.y = 1 + 0.014 * sin(t * 2.31);
      head.rotation.z =
        0.062 * sin(t * 1.27) + 0.12 * sin(t * 2.6) * Math.max(0, sin(t * 0.86));
      head.rotation.x = -0.28 + 0.055 * cos(t * 1.97);
      eyes.scale.y = quiet ? 1 : 1 - 0.94 * Math.pow(Math.max(0, cos(t * 1.47 + 1)), 120);
      arms.position.y =
        34 + 2 * sin(t * 2.31 - 0.45) + 6 * Math.pow(Math.max(0, sin(t * 1.06)), 4);
      blooms.forEach((flower, i) => {
        flower.visible = lit.includes(i);
        flower.scale.setScalar(lit.at(-1) === i ? Math.max(0.001, bloom) : 1);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lose);
      canvas.removeEventListener('webglcontextrestored', restore);
      meshes.forEach((mesh) => mesh.geometry.dispose());
      material.dispose();
      renderer.dispose();
    },
  };
}
