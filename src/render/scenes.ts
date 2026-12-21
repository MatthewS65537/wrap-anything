import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { magnitude, percentOf, type Wrap } from '../model';
import { FONT, woodGrain } from './paint';
import { classicTheme, mix, modernTheme, type ClassicTheme, type Finish, type ModernTheme } from '../theme';
import { clamp, drop, easeInOutCubic, easeOutBack, easeOutCubic, lerp, seg, type Slide } from './timeline';

export interface Built {
  root: THREE.Group;
  /** World-space diameter the camera should frame. */
  fit: number;
  /** Height of the framing centre above the ground. */
  centerY: number;
  update(t: number): void;
  dispose(): void;
}

export const GROUND_Y = -1.1;

class Bag {
  items: { dispose(): void }[] = [];
  add<T extends { dispose(): void }>(x: T): T { this.items.push(x); return x; }
  dispose() { this.items.forEach(i => i.dispose()); this.items = []; }
}

const glossy = (bag: Bag, color: string | THREE.Color, roughness = 0.38, finish: Finish = 'gloss') =>
  bag.add(finish === 'metal'
    ? new THREE.MeshPhysicalMaterial({ color, roughness: roughness * 0.62, metalness: 0.88, clearcoat: 0.5, clearcoatRoughness: 0.2 })
    : finish === 'satin'
      ? new THREE.MeshPhysicalMaterial({ color, roughness: roughness + 0.16, clearcoat: 0.12, clearcoatRoughness: 0.6, sheen: 0.4, sheenColor: '#ffffff', sheenRoughness: 0.5 })
      : new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.35, clearcoatRoughness: 0.4 }));

/** Ribbons and orbiting dots: polished metal on festive themes, soft plastic otherwise. */
const trimMat = (bag: Bag, th: ModernTheme, roughness = 0.45) =>
  th.trimMetal
    ? bag.add(new THREE.MeshStandardMaterial({ color: th.trim, metalness: 1, roughness: 0.24 }))
    : glossy(bag, th.trim, roughness);
const plateMat = (bag: Bag, th: ModernTheme, roughness = 0.85) => bag.add(new THREE.MeshStandardMaterial({ color: th.plate, roughness }));

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

function tone(hex: string, dl: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, hsl.s, clamp(hsl.l + dl, 0.08, 0.9));
}

function valueCount(raw: string, lo: number, hi: number, scale: number) {
  const m = magnitude(raw);
  return Math.round(clamp(lo + Math.log10(m + 1) * scale, lo, hi));
}

function listHeights(slide: Slide, min: number, span: number) {
  const items = slide.stat!.items.slice(0, 5);
  const mags = items.map(i => magnitude(i.value));
  const max = Math.max(...mags, 0);
  return items.map((_, i) => (max > 0 ? min + span * (mags[i] / max) : min + span * (1 - i * 0.17)));
}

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

const brassMat = (bag: Bag, C: ClassicTheme, rough = 0.28) => bag.add(new THREE.MeshStandardMaterial({ color: C.metal3D, metalness: 1, roughness: rough }));
const woodMat = (bag: Bag, C: ClassicTheme, rotate = false) => {
  const tex = woodTexture(C).clone();
  tex.needsUpdate = true;
  if (rotate) { tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2; }
  bag.add(tex);
  return bag.add(new THREE.MeshStandardMaterial({ map: tex, color: C.woodTint, roughness: 0.42, metalness: 0 }));
};

// ================= modern =================

function modernIntro(th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), pkg = new THREE.Group();
  const body = mesh(bag.add(new RoundedBoxGeometry(1.7, 1.25, 1.7, 4, 0.14)), glossy(bag, th.palette[0], 0.38, th.finish));
  const ribbonMat = trimMat(bag, th, 0.5);
  const rA = mesh(bag.add(new RoundedBoxGeometry(1.75, 1.29, 0.28, 3, 0.06)), ribbonMat);
  const rB = rA.clone(); rB.rotation.y = Math.PI / 2;
  const loopGeo = bag.add(new THREE.TorusGeometry(0.3, 0.08, 20, 64));
  const loops = [-1, 1].map(s => {
    const l = mesh(loopGeo, ribbonMat);
    l.position.set(s * 0.27, 0.9, 0);
    l.rotation.set(0, s * 0.35, s * 0.6);
    l.scale.set(1, 0.8, 0.6);
    return l;
  });
  const knot = mesh(bag.add(new THREE.SphereGeometry(0.12, 24, 16)), ribbonMat);
  knot.position.y = 0.68;
  pkg.add(body, rA, rB, ...loops, knot);
  root.add(pkg);
  return {
    root, fit: 2.7, centerY: 0.75, dispose: () => bag.dispose(),
    update(t) {
      const p = seg(t, 0, 0.95);
      pkg.position.y = GROUND_Y + 0.625 + (1 - drop(p)) * 3.2 + (t > 1.4 ? Math.sin((t - 1.4) * 1.5) * 0.03 : 0);
      pkg.rotation.y = 0.55 + t * 0.32;
      pkg.rotation.x = 0.04 * Math.sin(t * 0.9);
      const pop = easeOutBack(seg(t, 1.1, 1.7));
      loops.forEach(l => { l.scale.set(pop, 0.8 * pop, 0.6 * pop); });
      knot.scale.setScalar(Math.max(0.001, pop));
    },
  };
}

const PACK_ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7];

function modernBlocks(slide: Slide, th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), stack = new THREE.Group();
  const n = valueCount(slide.stat!.value, 4, 14, 2.3);
  const geo = bag.add(new RoundedBoxGeometry(0.62, 0.62, 0.62, 4, 0.1));
  const tones = [0, 0.1, -0.07, 0.18, 0.04].map(d => glossy(bag, tone(slide.accent, d), 0.38, th.finish));
  const plate = mesh(bag.add(new RoundedBoxGeometry(2.5, 0.1, 2.5, 3, 0.05)), plateMat(bag, th), false);
  plate.position.y = GROUND_Y + 0.05;
  stack.add(plate);
  const blocks = Array.from({ length: n }, (_, i) => {
    const layer = Math.floor(i / 9), cell = PACK_ORDER[i % 9];
    const m = mesh(geo, tones[(i * 7 + layer) % tones.length]);
    const home = new THREE.Vector3((cell % 3 - 1) * 0.7, GROUND_Y + 0.1 + 0.31 + layer * 0.68, (Math.floor(cell / 3) - 1) * 0.7);
    stack.add(m);
    return { m, home, delay: 0.12 + i * 0.075, spin: (i % 2 ? 1 : -1) * 0.6 };
  });
  root.add(stack);
  return {
    root, fit: 2.9, centerY: 0.6, dispose: () => bag.dispose(),
    update(t) {
      stack.rotation.y = 0.62 + t * 0.22;
      for (const b of blocks) {
        const p = seg(t, b.delay, b.delay + 0.7);
        b.m.visible = p > 0;
        b.m.position.copy(b.home);
        b.m.position.y += (1 - drop(p)) * 3.2;
        b.m.rotation.y = (1 - easeOutCubic(p)) * b.spin;
      }
    },
  };
}

function arcRing(bag: Bag, mat: THREE.Material, radius: number, tube: number) {
  const group = new THREE.Group();
  const capGeo = bag.add(new THREE.SphereGeometry(tube, 32, 16));
  const capA = mesh(capGeo, mat), capB = mesh(capGeo, mat);
  let arc = -1, ring: THREE.Mesh | null = null;
  group.add(capA, capB);
  const set = (value: number) => {
    const a = Math.max(0.0001, Math.round(value * 720) / 720) * Math.PI * 2;
    if (a === arc) return;
    arc = a;
    if (ring) { group.remove(ring); ring.geometry.dispose(); }
    ring = mesh(new THREE.TorusGeometry(radius, tube, 24, Math.max(8, Math.ceil(160 * value)), a), mat);
    group.add(ring);
    capA.position.set(radius, 0, 0);
    capB.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    capA.visible = capB.visible = value > 0.002;
  };
  return { group, set, dispose: () => ring?.geometry.dispose() };
}

function modernRing(slide: Slide, th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), tilt = new THREE.Group();
  const pct = percentOf(slide.stat!);
  const base = mesh(bag.add(new THREE.TorusGeometry(1.0, 0.2, 24, 128)), plateMat(bag, th, 0.6));
  const arc = arcRing(bag, glossy(bag, slide.accent, 0.3, th.finish), 1.0, 0.205);
  bag.add(arc);
  arc.group.rotation.z = Math.PI / 2;
  arc.group.scale.x = -1;
  const dot = mesh(bag.add(new THREE.SphereGeometry(0.22, 32, 16)), trimMat(bag, th, 0.4));
  tilt.add(base, arc.group, dot);
  tilt.rotation.x = -1.05;
  root.add(tilt);
  return {
    root, fit: 2.75, centerY: 0.95, dispose: () => bag.dispose(),
    update(t) {
      const show = easeOutBack(seg(t, 0, 0.7));
      tilt.scale.setScalar(Math.max(0.001, lerp(0.6, 1, show)));
      tilt.position.y = 0.05 + Math.sin(t * 1.2) * 0.05;
      tilt.rotation.z = Math.sin(t * 0.5) * 0.1;
      root.rotation.y = Math.sin(t * 0.45) * 0.28;
      const k = easeOutCubic(seg(t, 0.3, 1.9));
      arc.set(pct * k);
      dot.scale.setScalar(Math.max(0.001, easeOutBack(seg(t, 0.2, 0.8))));
    },
  };
}

function modernBars(slide: Slide, th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const hs = listHeights(slide, 0.3, 1.9);
  const pitch = 0.62, width = (hs.length - 1) * pitch;
  const plate = mesh(bag.add(new RoundedBoxGeometry(width + 0.95, 0.1, 1.1, 3, 0.05)), plateMat(bag, th), false);
  plate.position.y = GROUND_Y + 0.05;
  set.add(plate);
  const pal = th.palette;
  const bars = hs.map((h, i) => {
    const g = bag.add(new RoundedBoxGeometry(0.44, h, 0.44, 4, 0.08));
    g.translate(0, h / 2, 0);
    const m = mesh(g, glossy(bag, pal[(slide.tone + i) % pal.length], 0.38, th.finish));
    m.position.set(-width / 2 + i * pitch, GROUND_Y + 0.1, 0);
    set.add(m);
    return m;
  });
  root.add(set);
  return {
    root, fit: Math.max(2.4, width + 0.9), centerY: 0.95, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = -0.42 + Math.sin(t * 0.5) * 0.12;
      set.rotation.x = 0.05;
      bars.forEach((b, i) => {
        const p = seg(t, 0.35 + i * 0.13, 1.25 + i * 0.13);
        b.scale.y = Math.max(0.001, easeOutBack(p));
        b.visible = p > 0;
      });
    },
  };
}

function modernPill(slide: Slide, th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), pill = new THREE.Group();
  const body = mesh(bag.add(new THREE.CapsuleGeometry(0.5, 1.05, 16, 48)), glossy(bag, slide.accent, 0.3, th.finish));
  pill.add(body);
  pill.rotation.z = 0.95;
  const next = th.palette[(slide.tone + 2) % th.palette.length];
  const moons = [
    { m: mesh(bag.add(new THREE.SphereGeometry(0.17, 32, 16)), trimMat(bag, th, 0.38)), r: 1.35, speed: 0.9, phase: 0, tilt: 0.35 },
    { m: mesh(bag.add(new THREE.SphereGeometry(0.11, 32, 16)), glossy(bag, next, 0.38, th.finish)), r: 1.15, speed: -1.25, phase: 2.2, tilt: -0.5 },
  ];
  root.add(pill, ...moons.map(o => o.m));
  return {
    root, fit: 2.9, centerY: 1.05, dispose: () => bag.dispose(),
    update(t) {
      const s = easeOutBack(seg(t, 0.05, 0.75));
      pill.scale.setScalar(Math.max(0.001, s));
      pill.position.y = 0.05 + Math.sin(t * 1.6) * 0.07;
      pill.rotation.y = t * 0.5;
      moons.forEach(o => {
        const a = o.phase + t * o.speed, k = easeOutCubic(seg(t, 0.4, 1.2));
        o.m.position.set(Math.cos(a) * o.r * k, 0.05 + Math.sin(a) * o.r * o.tilt * k, Math.sin(a) * o.r * k);
        o.m.scale.setScalar(Math.max(0.001, k));
      });
    },
  };
}

const CRATE_SLOTS: { p: [number, number]; s: [number, number, number]; base?: number }[] = [
  { p: [-0.88, -0.42], s: [0.86, 0.82, 0.78] }, { p: [0.08, -0.46], s: [0.94, 1.12, 0.7] }, { p: [0.98, -0.44], s: [0.74, 0.62, 0.74] },
  { p: [-0.92, 0.44], s: [0.78, 0.56, 0.84] }, { p: [0.04, 0.42], s: [0.98, 0.7, 0.8] }, { p: [0.98, 0.46], s: [0.72, 0.92, 0.7] },
  { p: [-0.92, 0.44], s: [0.66, 0.5, 0.66], base: 0.56 }, { p: [0.04, 0.42], s: [0.7, 0.46, 0.6], base: 0.7 }, { p: [0.98, -0.44], s: [0.56, 0.42, 0.56], base: 0.62 },
];

function modernCrate(wrap: Wrap, th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), crate = new THREE.Group();
  const plate = mesh(bag.add(new RoundedBoxGeometry(3.05, 0.12, 2.15, 3, 0.06)), plateMat(bag, th), false);
  plate.position.y = GROUND_Y + 0.06;
  const edge = new THREE.LineSegments(bag.add(new THREE.EdgesGeometry(bag.add(new THREE.BoxGeometry(3.05, 1.35, 2.15)))), bag.add(new THREE.LineBasicMaterial({ color: th.light ? '#000000' : '#ffffff', transparent: true, opacity: 0.16 })));
  edge.position.y = GROUND_Y + 0.12 + 0.675;
  crate.add(plate, edge);
  const count = Math.min(9, Math.max(6, wrap.stats.length));
  const boxes = CRATE_SLOTS.slice(0, count).map((slot, i) => {
    const m = mesh(bag.add(new RoundedBoxGeometry(...slot.s, 4, 0.08)), glossy(bag, th.palette[i % th.palette.length], 0.38, th.finish));
    const home = new THREE.Vector3(slot.p[0], GROUND_Y + 0.12 + (slot.base ?? 0) + slot.s[1] / 2, slot.p[1]);
    crate.add(m);
    return { m, home, delay: 0.15 + i * 0.12 };
  });
  root.add(crate);
  return {
    root, fit: 3.5, centerY: 0.7, dispose: () => bag.dispose(),
    update(t) {
      crate.rotation.y = -0.5 + t * 0.12;
      for (const b of boxes) {
        const p = seg(t, b.delay, b.delay + 0.7);
        b.m.visible = p > 0;
        b.m.position.copy(b.home);
        b.m.position.y += (1 - drop(p)) * 3;
      }
      (edge.material as THREE.LineBasicMaterial).opacity = 0.16 * easeOutCubic(seg(t, 0, 0.6));
    },
  };
}

// ================= classic =================

function classicIntro(C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), box = new THREE.Group();
  const wood = woodMat(bag, C, true), brass = brassMat(bag, C);
  const bodyH = 0.9;
  const body = mesh(bag.add(new RoundedBoxGeometry(2.0, bodyH, 1.4, 3, 0.05)), wood);
  body.position.y = bodyH / 2;
  const glow = new THREE.Mesh(bag.add(new THREE.PlaneGeometry(1.86, 1.26)), bag.add(new THREE.MeshBasicMaterial({ color: '#f6d896', toneMapped: false })));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = bodyH + 0.002;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, bodyH, -0.7);
  const lid = mesh(bag.add(new RoundedBoxGeometry(2.06, 0.22, 1.46, 3, 0.05)), wood);
  lid.position.set(0, 0.11, 0.7);
  const band = mesh(bag.add(new RoundedBoxGeometry(2.08, 0.05, 0.12, 2, 0.02)), brass);
  band.position.set(0, 0.11, 0.7 + 0.5);
  const clasp = mesh(bag.add(new RoundedBoxGeometry(0.24, 0.3, 0.06, 2, 0.02)), brass);
  clasp.position.set(0, -0.02, 0.7 + 0.74);
  lidPivot.add(lid, clasp);
  const plate = mesh(bag.add(new RoundedBoxGeometry(0.5, 0.18, 0.02, 2, 0.008)), brass);
  plate.position.set(0, bodyH * 0.48, 0.705);
  const footGeo = bag.add(new THREE.SphereGeometry(0.09, 24, 12));
  const feet = [[-0.88, -0.6], [0.88, -0.6], [-0.88, 0.6], [0.88, 0.6]].map(([x, z]) => {
    const f = mesh(footGeo, brass); f.position.set(x, 0.0, z); return f;
  });
  box.add(body, glow, lidPivot, plate, ...feet);
  void band;
  root.add(box);
  return {
    root, fit: 2.7, centerY: 0.65, dispose: () => bag.dispose(),
    update(t) {
      const rise = easeOutCubic(seg(t, 0, 1.1));
      box.position.y = GROUND_Y + 0.09 + (1 - rise) * -0.35;
      box.rotation.y = -0.55 + t * 0.16;
      lidPivot.rotation.x = -1.05 * easeInOutCubic(seg(t, 1.0, 2.3));
    },
  };
}

function coinGeometry() {
  const pts = [[0, -0.055], [0.49, -0.055], [0.53, -0.032], [0.53, 0.032], [0.49, 0.055], [0.43, 0.055], [0.41, 0.04], [0, 0.04]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 72);
}

function classicCoins(slide: Slide, C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const n = valueCount(slide.stat!.value, 6, 21, 3.2);
  const geo = bag.add(coinGeometry());
  const mats = [brassMat(bag, C, 0.26), brassMat(bag, C, 0.34)];
  const stacks: [number, number, number][] = [[-0.62, 0.05, 0.5], [0.58, -0.22, 0.3], [0.08, 0.72, 0.2]];
  const coins: { m: THREE.Mesh; home: THREE.Vector3; delay: number }[] = [];
  let k = 0;
  stacks.forEach(([x, z, share], si) => {
    const c = si === stacks.length - 1 ? n - k : Math.max(1, Math.round(n * share));
    for (let j = 0; j < c && k < n; j++, k++) {
      const m = mesh(geo, mats[(j + si) % 2]);
      const jx = Math.sin(k * 12.9898) * 0.025, jz = Math.cos(k * 78.233) * 0.025;
      m.rotation.y = k * 1.7;
      const home = new THREE.Vector3(x + jx, GROUND_Y + 0.055 + j * 0.112, z + jz);
      set.add(m);
      coins.push({ m, home, delay: 0.15 + k * 0.06 });
    }
  });
  root.add(set);
  return {
    root, fit: 2.6, centerY: 0.55, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = 0.4 + t * 0.2;
      for (const c of coins) {
        const p = seg(t, c.delay, c.delay + 0.5);
        c.m.visible = p > 0;
        c.m.position.copy(c.home);
        c.m.position.y += (1 - drop(p)) * 1.6;
      }
    },
  };
}

function classicGauge(slide: Slide, C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), dial = new THREE.Group();
  const pct = percentOf(slide.stat!);
  const brass = brassMat(bag, C);
  const base = mesh(bag.add(new THREE.CylinderGeometry(1.3, 1.34, 0.16, 96)), woodMat(bag, C));
  const bezel = mesh(bag.add(new THREE.TorusGeometry(1.22, 0.05, 16, 128)), brass);
  bezel.rotation.x = -Math.PI / 2; bezel.position.y = 0.085;
  const face = mesh(bag.add(new THREE.CylinderGeometry(1.18, 1.18, 0.02, 96)), bag.add(new THREE.MeshStandardMaterial({ color: '#ecdcb9', roughness: 0.92 })));
  face.position.y = 0.085;
  dial.add(base, bezel, face);
  const tickGeo = bag.add(new THREE.BoxGeometry(0.02, 0.012, 0.1));
  const tickLong = bag.add(new THREE.BoxGeometry(0.03, 0.014, 0.18));
  const ink = bag.add(new THREE.MeshStandardMaterial({ color: '#3b2013', roughness: 0.6 }));
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, long = i % 10 === 0;
    const tk = mesh(long ? tickLong : tickGeo, ink, false);
    const r = long ? 1.0 : 1.03;
    tk.position.set(Math.sin(a) * r, 0.1, -Math.cos(a) * r);
    tk.rotation.y = -a;
    dial.add(tk);
  }
  const arc = arcRing(bag, brass, 0.78, 0.06);
  bag.add(arc);
  arc.group.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  arc.group.scale.x = -1;
  arc.group.position.y = 0.13;
  const needlePivot = new THREE.Group();
  needlePivot.position.y = 0.16;
  const needleGeo = bag.add(new THREE.BoxGeometry(0.035, 0.025, 0.86));
  needleGeo.translate(0, 0, -0.38);
  const needle = mesh(needleGeo, bag.add(new THREE.MeshPhysicalMaterial({ color: C.wax, roughness: 0.35, clearcoat: 0.6 })));
  const cap = mesh(bag.add(new THREE.SphereGeometry(0.08, 24, 12)), brass);
  needlePivot.add(needle, cap);
  dial.add(arc.group, needlePivot);
  root.add(dial);
  return {
    root, fit: 2.75, centerY: 0.6, dispose: () => bag.dispose(),
    update(t) {
      const show = easeOutCubic(seg(t, 0, 0.9));
      dial.position.y = GROUND_Y + 0.2 + 0.55 + (1 - show) * -0.3;
      dial.rotation.x = 0.82;
      dial.rotation.y = Math.sin(t * 0.4) * 0.12;
      const k = easeOutCubic(seg(t, 0.4, 2.0));
      arc.set(pct * k);
      needlePivot.rotation.y = -pct * k * Math.PI * 2;
    },
  };
}

function classicBooks(slide: Slide, C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), shelf = new THREE.Group();
  const hs = listHeights(slide, 0.95, 1.15);
  const pitch = 0.4, width = (hs.length - 1) * pitch;
  const plank = mesh(bag.add(new RoundedBoxGeometry(width + 1.2, 0.14, 1.05, 3, 0.03)), woodMat(bag, C, true));
  plank.position.y = GROUND_Y + 0.07;
  shelf.add(plank);
  const brass = brassMat(bag, C, 0.3);
  const books = hs.map((h, i) => {
    const g = new THREE.Group();
    const leather = bag.add(new THREE.MeshStandardMaterial({ color: C.leather[i % C.leather.length], roughness: 0.62 }));
    const spine = mesh(bag.add(new RoundedBoxGeometry(0.34, h, 0.82, 3, 0.035)), leather);
    spine.position.y = h / 2;
    const bandGeo = bag.add(new THREE.BoxGeometry(0.352, 0.035, 0.832));
    const b1 = mesh(bandGeo, brass, false); b1.position.y = h * 0.14;
    const b2 = mesh(bandGeo, brass, false); b2.position.y = h * 0.84;
    const label = mesh(bag.add(new THREE.BoxGeometry(0.354, h * 0.16, 0.5)), bag.add(new THREE.MeshStandardMaterial({ color: '#1a0e08', roughness: 0.5 })), false);
    label.position.y = h * 0.66;
    g.add(spine, b1, b2, label);
    g.position.set(-width / 2 + i * pitch, GROUND_Y + 0.14, 0);
    shelf.add(g);
    return g;
  });
  root.add(shelf);
  return {
    root, fit: Math.max(2.6, width + 1.4), centerY: 0.85, dispose: () => bag.dispose(),
    update(t) {
      shelf.rotation.y = -0.55 + Math.sin(t * 0.45) * 0.1;
      books.forEach((b, i) => {
        const p = seg(t, 0.35 + i * 0.14, 1.05 + i * 0.14);
        b.visible = p > 0;
        b.position.y = GROUND_Y + 0.14 + (1 - drop(p)) * 2.2;
        b.rotation.z = (1 - easeOutCubic(p)) * 0.25 * (i % 2 ? 1 : -1);
      });
    },
  };
}

function monogramTexture(letter: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7a7a7a';
  g.fillRect(0, 0, 512, 512);
  g.filter = 'blur(6px)';
  g.strokeStyle = '#e6e6e6';
  g.lineWidth = 14;
  g.beginPath(); g.arc(256, 256, 196, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 5;
  g.beginPath(); g.arc(256, 256, 170, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 600 280px ' + FONT.display;
  g.save();
  g.translate(256, 268);
  g.scale(-1, 1);
  g.fillText(letter, 0, 0);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.center.set(0.5, 0.5);
  tex.rotation = -Math.PI / 2;
  return tex;
}

function classicSeal(slide: Slide, C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), seal = new THREE.Group();
  const geo = bag.add(new THREE.CylinderGeometry(1, 1, 0.24, 160, 2));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    if (r < 0.95) continue;
    const a = Math.atan2(z, x);
    const k = 1 + 0.045 * Math.sin(a * 7 + 0.4) + 0.03 * Math.sin(a * 13 + 1.7) + 0.02 * Math.sin(a * 29);
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  const letter = (slide.stat!.value.trim().charAt(0) || '·').toUpperCase();
  const bump = bag.add(monogramTexture(letter));
  const wax = bag.add(new THREE.MeshPhysicalMaterial({ color: C.wax, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.35 }));
  const face = bag.add(new THREE.MeshPhysicalMaterial({ color: C.wax, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.35, bumpMap: bump, bumpScale: 6 }));
  const disc = mesh(geo, [wax, face, wax]);
  disc.rotation.x = Math.PI / 2;
  const silk = bag.add(new THREE.MeshStandardMaterial({ color: mix(C.brassLight, C.brass, 0.5), roughness: 0.45, metalness: 0.25 }));
  const tails = [-1, 1].map(s => {
    const tail = mesh(bag.add(new THREE.BoxGeometry(0.34, 1.45, 0.03)), silk);
    tail.position.set(s * 0.32, -0.85, -0.16);
    tail.rotation.z = s * 0.28;
    return tail;
  });
  seal.add(...tails, disc);
  root.add(seal);
  return {
    root, fit: 2.9, centerY: 1.0, dispose: () => bag.dispose(),
    update(t) {
      const press = easeOutCubic(seg(t, 0.1, 0.75));
      seal.scale.setScalar(lerp(1.35, 1, press));
      seal.position.set(0, 0.2 + Math.sin(t * 1.1) * 0.04, (1 - press) * 0.8);
      seal.rotation.y = Math.sin(t * 0.6) * 0.35;
      seal.rotation.x = -0.12;
    },
  };
}

function classicTrophy(C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), cup = new THREE.Group();
  const brass = brassMat(bag, C, 0.22);
  const pts = [[0, 0], [0.5, 0], [0.5, 0.06], [0.42, 0.1], [0.2, 0.16], [0.11, 0.3], [0.09, 0.55], [0.13, 0.68], [0.3, 0.78], [0.54, 0.96], [0.66, 1.2], [0.7, 1.5], [0.67, 1.52], [0.62, 1.25], [0.5, 1.02], [0.2, 0.92], [0, 0.9]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const body = mesh(bag.add(new THREE.LatheGeometry(pts, 96)), brass);
  const handleGeo = bag.add(new THREE.TorusGeometry(0.26, 0.045, 16, 48, Math.PI * 1.15));
  const handles = [-1, 1].map(s => {
    const h = mesh(handleGeo, brass);
    h.position.set(s * 0.62, 1.12, 0);
    h.rotation.z = s > 0 ? -Math.PI * 0.55 : Math.PI * 0.4 + Math.PI;
    return h;
  });
  const plinth = mesh(bag.add(new RoundedBoxGeometry(1.3, 0.42, 1.3, 3, 0.04)), woodMat(bag, C, true));
  plinth.position.y = 0.21;
  const plaque = mesh(bag.add(new RoundedBoxGeometry(0.7, 0.18, 0.02, 2, 0.008)), brass);
  plaque.position.set(0, 0.21, 0.655);
  body.position.y = 0.42;
  handles.forEach(h => { h.position.y += 0.42; });
  cup.add(plinth, plaque, body, ...handles);
  root.add(cup);
  return {
    root, fit: 2.6, centerY: 0.95, dispose: () => bag.dispose(),
    update(t) {
      const rise = easeOutCubic(seg(t, 0, 1.1));
      cup.position.y = GROUND_Y + (1 - rise) * -0.4;
      cup.rotation.y = -0.4 + t * 0.3;
    },
  };
}

export function buildScene(wrap: Wrap, slide: Slide): Built {
  if (wrap.style === 'modern') {
    const th = modernTheme(wrap);
    if (slide.kind === 'intro') return modernIntro(th);
    if (slide.kind === 'outro') return modernCrate(wrap, th);
    switch (slide.stat!.kind) {
      case 'percent': return modernRing(slide, th);
      case 'list': return modernBars(slide, th);
      case 'word': return modernPill(slide, th);
      default: return modernBlocks(slide, th);
    }
  }
  const C = classicTheme(wrap);
  if (slide.kind === 'intro') return classicIntro(C);
  if (slide.kind === 'outro') return classicTrophy(C);
  switch (slide.stat!.kind) {
    case 'percent': return classicGauge(slide, C);
    case 'list': return classicBooks(slide, C);
    case 'word': return classicSeal(slide, C);
    default: return classicCoins(slide, C);
  }
}
