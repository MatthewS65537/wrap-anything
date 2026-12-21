import * as THREE from 'three';
import { magnitude, type Stat } from '../../model';
import type { ClassicTheme, Finish, ModernTheme } from '../../theme';
import { woodGrain } from '../paint';
import { clamp } from '../timeline';

export interface Built {
  root: THREE.Group;
  /** Poses the scene for a moment on the slide; a pure function of time. */
  update(t: number): void;
  dispose(): void;
}

export const GROUND_Y = -1.1;

export class Bag {
  items: { dispose(): void }[] = [];
  add<T extends { dispose(): void }>(x: T): T { this.items.push(x); return x; }
  dispose() { this.items.forEach(i => i.dispose()); this.items = []; }
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** Scale that never reaches zero, which would make the normal matrix singular. */
export const grow = (o: THREE.Object3D, k: number) => { o.scale.setScalar(Math.max(0.001, k)); o.visible = k > 0; };

export function tone(hex: string, dl: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, hsl.s, clamp(hsl.l + dl, 0.08, 0.9));
}

export function valueCount(raw: string, lo: number, hi: number, scale: number) {
  return Math.round(clamp(lo + Math.log10(magnitude(raw) + 1) * scale, lo, hi));
}

/** Bar heights for a ranked list: true to the values when there are any, else a gentle descent. */
export function listHeights(stat: Stat, min: number, span: number) {
  const items = stat.items.slice(0, 5);
  const mags = items.map(i => magnitude(i.value));
  const max = Math.max(...mags, 0);
  return items.map((_, i) => (max > 0 ? min + span * (mags[i] / max) : min + span * (1 - i * 0.17)));
}

// ---------- materials ----------

export const glossy = (bag: Bag, color: string | THREE.Color, roughness = 0.38, finish: Finish = 'gloss') =>
  bag.add(finish === 'metal'
    ? new THREE.MeshPhysicalMaterial({ color, roughness: roughness * 0.62, metalness: 0.88, clearcoat: 0.5, clearcoatRoughness: 0.2 })
    : finish === 'satin'
      ? new THREE.MeshPhysicalMaterial({ color, roughness: roughness + 0.16, clearcoat: 0.12, clearcoatRoughness: 0.6, sheen: 0.4, sheenColor: '#ffffff', sheenRoughness: 0.5 })
      : new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.35, clearcoatRoughness: 0.4 }));

/** Ribbons, posts and marker balls: polished metal on festive themes, soft plastic otherwise. */
export const trimMat = (bag: Bag, th: ModernTheme, roughness = 0.45) =>
  th.trimMetal
    ? bag.add(new THREE.MeshStandardMaterial({ color: th.trim, metalness: 1, roughness: 0.24 }))
    : glossy(bag, th.trim, roughness);

export const plateMat = (bag: Bag, th: ModernTheme, roughness = 0.85) => bag.add(new THREE.MeshStandardMaterial({ color: th.plate, roughness }));

export const metalMat = (bag: Bag, C: ClassicTheme, rough = 0.28) => bag.add(new THREE.MeshStandardMaterial({ color: C.metal3D, metalness: 1, roughness: rough }));

const woodTex = new Map<string, THREE.CanvasTexture>();
function woodTexture(C: ClassicTheme) {
  const key = C.wood.join() + C.streak;
  let tex = woodTex.get(key);
  if (tex) return tex;
  tex = new THREE.CanvasTexture(woodGrain(C));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  woodTex.set(key, tex);
  return tex;
}

export const woodMat = (bag: Bag, C: ClassicTheme, rotate = false) => {
  const tex = woodTexture(C).clone();
  tex.needsUpdate = true;
  if (rotate) { tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2; }
  bag.add(tex);
  return bag.add(new THREE.MeshStandardMaterial({ map: tex, color: C.woodTint, roughness: 0.46, envMapIntensity: 0.7 }));
};

/** Glass drawn as its edges and its reflections: a rim that brightens where the surface turns away, over a faint glossy body. */
export function glass(bag: Bag, geo: THREE.BufferGeometry, tint: string, rim: string, strength = 0.85) {
  const body = mesh(geo, bag.add(new THREE.MeshPhysicalMaterial({
    color: tint, transparent: true, opacity: 0.16, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false, envMapIntensity: 2.4,
  })), false);
  const edge = new THREE.Mesh(geo, bag.add(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { rim: { value: new THREE.Color(rim).convertLinearToSRGB() }, strength: { value: strength } },
    vertexShader: 'varying vec3 n; varying vec3 v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 rim; uniform float strength; varying vec3 n; varying vec3 v; void main() { float k = 1. - abs(dot(normalize(n), normalize(v))); float a = strength * pow(k, 2.6); gl_FragColor = vec4(rim * a, a); }',
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })));
  body.renderOrder = edge.renderOrder = 2;
  const group = new THREE.Group();
  group.add(body, edge);
  return group;
}

export function canvasTexture(bag: Bag, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const tex = bag.add(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------- geometry ----------

export function lathe(points: [number, number][], segments = 64) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);
}

/** Smooths a rough profile into a turned one. */
export function turned(points: [number, number][], samples = 48, segments = 56) {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.LatheGeometry(curve.getPoints(samples).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), segments);
}

/** A disc or column with softly rounded edges, sitting on y = 0. */
export function puck(radius: number, height: number, bevel: number, segments = 56) {
  const pts: [number, number][] = [[0, 0]];
  const arc = (cy: number, from: number) => {
    for (let i = 0; i <= 5; i++) {
      const a = from + (i / 5) * (Math.PI / 2);
      pts.push([radius - bevel + Math.cos(a) * bevel, cy + Math.sin(a) * bevel]);
    }
  };
  arc(bevel, -Math.PI / 2);
  arc(height - bevel, 0);
  pts.push([0, height]);
  return lathe(pts, segments);
}

/** A band of ribbon that follows a path in the XY plane, with its width along Z. */
export function ribbon(path: [number, number][], thickness: number, width: number, closed = false) {
  const pts = new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed).getPoints(closed ? 36 : 18);
  if (closed) pts.pop();
  const n = pts.length;
  const side = (s: number) => pts.map((p, i) => {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    return new THREE.Vector2(p.x - (dy / len) * s * thickness * 0.5, p.y + (dx / len) * s * thickness * 0.5);
  });
  const outer = side(-1), inner = side(1);
  const shape = new THREE.Shape(closed ? outer : [...outer, ...inner.reverse()]);
  if (closed) shape.holes.push(new THREE.Path(inner));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, steps: 1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 1, curveSegments: 1 });
  geo.translate(0, 0, -width / 2);
  return geo;
}

/**
 * Coloured liquid inside a vessel. The solid is cut by a level plane that stays level while the vessel
 * tilts, and its back faces are drawn flat in a lighter colour, which reads as the surface.
 */
export function liquid(bag: Bag, geo: THREE.BufferGeometry, color: string | THREE.Color, surface: string | THREE.Color) {
  const plane = new THREE.Plane();
  const point = new THREE.Vector3();
  const body = mesh(geo, bag.add(new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2, clippingPlanes: [plane], clipShadows: true })));
  const top = mesh(geo, bag.add(new THREE.MeshBasicMaterial({ color: surface, side: THREE.BackSide, clippingPlanes: [plane] })), false);
  const group = new THREE.Group();
  group.add(body, top);
  /** Level in the vessel's own space, plus a slosh angle. */
  const set = (level: number, slosh = 0) => {
    group.updateWorldMatrix(true, false);
    group.localToWorld(point.set(0, level, 0));
    plane.normal.set(Math.sin(slosh), -Math.cos(slosh), 0);
    plane.constant = -plane.normal.dot(point);
  };
  return { group, set };
}

/** A ring that fills along its length. One torus is drawn part way, so filling it uploads nothing. */
export function arcRing(bag: Bag, mat: THREE.Material, radius: number, tube: number) {
  const group = new THREE.Group();
  const capGeo = bag.add(new THREE.SphereGeometry(tube, 32, 16));
  const capA = mesh(capGeo, mat), capB = mesh(capGeo, mat);
  let drawn = -1;
  const full = bag.add(new THREE.TorusGeometry(radius, tube, 24, 180));
  // The torus index runs row by row around the tube, so the arc is re-ordered to grow along the ring.
  const src = full.index!.array, ordered = new Uint16Array(src.length);
  for (let j = 0, k = 0; j < 180; j++) for (let i = 0; i < 24; i++) for (let v = 0; v < 6; v++) ordered[k++] = src[(i * 180 + j) * 6 + v];
  full.setIndex(new THREE.BufferAttribute(ordered, 1));
  group.add(mesh(full, mat), capA, capB);
  capA.position.x = radius;
  const set = (value: number) => {
    if (value === drawn) return;
    drawn = value;
    const a = value * Math.PI * 2;
    full.setDrawRange(0, Math.floor(value * 180) * 24 * 6);
    capB.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    capA.visible = capB.visible = value > 0.002;
  };
  return { group, set };
}
