import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { parseValue, percentOf } from '../../model';
import { mix, type ClassicTheme } from '../../theme';
import { FONT } from '../paint';
import { clamp, drop, easeInOutCubic, easeOutBack, easeOutCubic, lerp, seg, type Slide } from '../timeline';
import { arcRing, Bag, canvasTexture, glass, GROUND_Y, grow, lathe, liquid, listHeights, mesh, metalMat, puck, ribbon, turned, valueCount, woodMat, type Built } from './kit';
import { initial } from './modern';

type Maker = (slide: Slide, C: ClassicTheme) => Built;

const IVORY = '#ecdcb9', INK = '#2c1a10';
const box = (bag: Bag, w: number, h: number, d: number, r: number) => bag.add(new RoundedBoxGeometry(w, h, d, 3, r));
const matte = (bag: Bag, color: string, roughness = 0.7) => bag.add(new THREE.MeshStandardMaterial({ color, roughness }));
const waxMat = (bag: Bag, C: ClassicTheme) => bag.add(new THREE.MeshPhysicalMaterial({ color: C.wax, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.35 }));
/** Glass is drawn over the slide, so on parchment it needs a tint of its own to show. */
const crystal = (bag: Bag, geo: THREE.BufferGeometry, slide: Slide) => (slide.ground === 'paper' ? glass(bag, geo, '#b9c6bf', '#5f6f68') : glass(bag, geo, '#fff4e0', '#fff1d6'));

function lid(bag: Bag, wood: THREE.Material, brass: THREE.Material, w: number, d: number) {
  const pivot = new THREE.Group();
  const top = mesh(box(bag, w + 0.06, 0.26, d + 0.06, 0.05), wood);
  top.position.set(0, 0.13, d / 2);
  const rim = mesh(box(bag, w + 0.085, 0.045, d + 0.085, 0.015), brass);
  rim.position.set(0, 0.03, d / 2);
  const clasp = mesh(box(bag, 0.24, 0.26, 0.06, 0.02), brass);
  clasp.position.set(0, 0.02, d + 0.05);
  pivot.add(top, rim, clasp);
  return pivot;
}

/** A keepsake box: the lid lifts on a velvet lining, a tied scroll and a few coins. */
export function keepsakeBox(C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), chest = new THREE.Group();
  const wood = woodMat(bag, C, true), brass = metalMat(bag, C);
  const W = 2.1, D = 1.45, H = 0.92, T = 0.1;
  for (const [w, d, x, z] of [[W, T, 0, D / 2 - T / 2], [W, T, 0, -D / 2 + T / 2], [T, D, W / 2 - T / 2, 0], [T, D, -W / 2 + T / 2, 0]]) {
    const side = mesh(box(bag, w, H, d, 0.03), wood);
    side.position.set(x, H / 2, z);
    chest.add(side);
  }
  const velvet = mesh(box(bag, W - T * 2, 0.5, D - T * 2, 0.12), bag.add(new THREE.MeshPhysicalMaterial({ color: C.wax, roughness: 0.95, sheen: 1, sheenColor: mix(C.wax, '#ffffff', 0.45), sheenRoughness: 0.4 })));
  velvet.position.y = H - 0.36;
  const rim = mesh(box(bag, W + 0.03, 0.05, D + 0.03, 0.015), brass);
  rim.position.y = 0.05;
  const plaque = mesh(box(bag, 0.56, 0.22, 0.02, 0.008), brass);
  plaque.position.set(0, H * 0.46, D / 2 + 0.004);
  const scroll = new THREE.Group();
  const roll = mesh(bag.add(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 40)), matte(bag, IVORY, 0.85));
  const tie = mesh(bag.add(new THREE.CylinderGeometry(0.182, 0.182, 0.12, 40)), waxMat(bag, C));
  roll.rotation.z = tie.rotation.z = Math.PI / 2;
  scroll.add(roll, tie);
  scroll.position.set(-0.2, H + 0.04, -0.12);
  scroll.rotation.y = 0.42;
  const coinGeo = bag.add(coinGeometry());
  const coins = [[0.56, 0.05, 0.26, 0.1], [0.36, 0.09, 0.36, -0.24], [0.68, 0.03, -0.12, 0.3]].map(([x, y, z, r]) => {
    const c = mesh(coinGeo, brass);
    c.scale.setScalar(0.42);
    c.position.set(x, H - 0.09 + y, z);
    c.rotation.set(r, 0, r * 1.4);
    return c;
  });
  const cover = lid(bag, wood, brass, W, D);
  cover.position.set(0, H, -D / 2);
  const footGeo = bag.add(new THREE.SphereGeometry(0.1, 24, 12));
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const f = mesh(footGeo, brass);
    f.position.set(x * (W / 2 - 0.12), 0, z * (D / 2 - 0.12));
    chest.add(f);
  }
  chest.add(velvet, rim, plaque, scroll, ...coins, cover);
  root.add(chest);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      chest.position.y = GROUND_Y + 0.1;
      chest.rotation.y = -0.6 + easeOutCubic(seg(t, 0, 1.4)) * 0.2 + t * 0.07;
      const open = easeInOutCubic(seg(t, 0.55, 1.9));
      cover.rotation.x = -1.72 * open;
      scroll.position.y = 0.92 + 0.04 + open * 0.05;
    },
  };
}

/** A loving cup on a plinth. */
export function trophy(C: ClassicTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), cup = new THREE.Group();
  const brass = metalMat(bag, C, 0.22);
  const bowl = bag.add(turned([[0, 0], [0.46, 0.01], [0.48, 0.06], [0.24, 0.14], [0.1, 0.28], [0.12, 0.38], [0.09, 0.48], [0.24, 0.6], [0.54, 0.82], [0.68, 1.14], [0.71, 1.5], [0.75, 1.56], [0.69, 1.55], [0.63, 1.16], [0.46, 0.86], [0, 0.74]], 64, 64));
  bowl.computeVertexNormals();
  const body = mesh(bowl, bag.add(new THREE.MeshStandardMaterial({ color: C.metal3D, metalness: 1, roughness: 0.22, side: THREE.DoubleSide })));
  const ear = new THREE.CatmullRomCurve3([[0.6, 0.78, 0], [0.86, 0.8, 0], [1.08, 1.02, 0], [1.08, 1.3, 0], [0.9, 1.46, 0], [0.7, 1.36, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const earGeo = bag.add(new THREE.TubeGeometry(ear, 56, 0.05, 14));
  const left = mesh(earGeo, brass), right = mesh(earGeo, brass);
  left.rotation.y = Math.PI;
  const wood = woodMat(bag, C, true);
  const plinth = mesh(box(bag, 1.24, 0.34, 1.24, 0.03), wood), foot = mesh(box(bag, 1.44, 0.14, 1.44, 0.03), wood);
  const plaque = mesh(box(bag, 0.72, 0.18, 0.02, 0.008), brass);
  foot.position.y = 0.07; plinth.position.y = 0.31; plaque.position.set(0, 0.31, 0.63);
  const metal = new THREE.Group();
  metal.add(body, left, right);
  cup.add(foot, plinth, plaque, metal);
  root.add(cup);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      cup.position.y = GROUND_Y;
      cup.rotation.y = -0.4 + t * 0.22;
      const p = seg(t, 0.1, 0.95);
      metal.position.y = 0.48 + (1 - drop(p)) * 2.6;
      metal.rotation.y = (1 - easeOutCubic(p)) * -1.4;
    },
  };
}

// ---------- number ----------

function coinGeometry() {
  return lathe([[0, -0.055], [0.49, -0.055], [0.53, -0.032], [0.53, 0.032], [0.49, 0.055], [0.43, 0.055], [0.41, 0.04], [0, 0.04]]);
}

const coins: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const n = valueCount(slide.stat!.value, 6, 21, 3.2);
  const geo = bag.add(coinGeometry());
  const mats = [metalMat(bag, C, 0.26), metalMat(bag, C, 0.34)];
  const stacks: [number, number, number][] = [[-0.62, 0.05, 0.5], [0.58, -0.22, 0.3], [0.08, 0.72, 0.2]];
  const all: { m: THREE.Mesh; y: number; delay: number }[] = [];
  let k = 0;
  stacks.forEach(([x, z, share], si) => {
    const c = si === stacks.length - 1 ? n - k : Math.max(1, Math.round(n * share));
    for (let j = 0; j < c && k < n; j++, k++) {
      const m = mesh(geo, mats[(j + si) % 2]);
      m.rotation.y = k * 1.7;
      m.position.set(x + Math.sin(k * 12.9898) * 0.025, 0, z + Math.cos(k * 78.233) * 0.025);
      set.add(m);
      all.push({ m, y: GROUND_Y + 0.055 + j * 0.112, delay: 0.15 + k * 0.06 });
    }
  });
  root.add(set);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = 0.4 + t * 0.2;
      for (const c of all) {
        const p = seg(t, c.delay, c.delay + 0.5);
        c.m.visible = p > 0;
        c.m.position.y = c.y + (1 - drop(p)) * 1.6;
      }
    },
  };
};

/** A bead frame set to the number itself: one bead above the bar is five, each bead below it is one. */
const abacus: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), frame = new THREE.Group();
  const p = parseValue(slide.stat!.value);
  const digits = (p.number === null ? '0' : Math.abs(p.number).toFixed(p.decimals)).replace('.', '').slice(0, 9);
  const rods = Math.max(5, digits.length + (digits.length % 2 ? 0 : 1));
  const shown = digits.padStart(rods, '0');
  const pitch = 0.36, W = rods * pitch + 0.2, H = 1.86, bar = 1.2;
  const wood = woodMat(bag, C, true), brass = metalMat(bag, C, 0.3);
  const rail = box(bag, W + 0.24, 0.15, 0.34, 0.04), post = box(bag, 0.15, H, 0.34, 0.04);
  for (const y of [0.075, H - 0.075]) { const r = mesh(rail, wood); r.position.y = y; frame.add(r); }
  for (const x of [-1, 1]) { const s = mesh(post, wood); s.position.set(x * (W / 2 + 0.045), H / 2, 0); frame.add(s); }
  const beam = mesh(box(bag, W, 0.07, 0.24, 0.02), brass);
  beam.position.y = bar;
  frame.add(beam);
  const rodGeo = bag.add(new THREE.CylinderGeometry(0.022, 0.022, H - 0.2, 12));
  const beadGeo = bag.add(lathe([[0.03, -0.085], [0.07, -0.085], [0.165, -0.012], [0.165, 0.012], [0.07, 0.085], [0.03, 0.085]], 40));
  const resting = matte(bag, mix(C.leather[0], '#1a0d08', 0.35), 0.35), counted = metalMat(bag, C, 0.24);
  const beads: { m: THREE.Mesh; from: number; to: number; delay: number }[] = [];
  for (let r = 0; r < rods; r++) {
    const x = (r - (rods - 1) / 2) * pitch, d = Number(shown[r]), ones = d % 5, delay = 0.4 + r * (0.8 / rods);
    const rod = mesh(rodGeo, brass);
    rod.position.set(x, H / 2, 0);
    frame.add(rod);
    const add = (from: number, to: number) => {
      const m = mesh(beadGeo, from === to ? resting : counted);
      m.position.x = x;
      frame.add(m);
      beads.push({ m, from, to, delay });
    };
    add(H - 0.24, d >= 5 ? bar + 0.125 : H - 0.24);
    for (let i = 0; i < 4; i++) add(0.24 + (3 - i) * 0.172, i < ones ? bar - 0.125 - i * 0.172 : 0.24 + (3 - i) * 0.172);
  }
  root.add(frame);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      frame.position.y = GROUND_Y;
      frame.rotation.y = -0.34 + Math.sin(t * 0.4) * 0.2;
      for (const b of beads) b.m.position.y = lerp(b.from, b.to, easeOutBack(seg(t, b.delay, b.delay + 0.45)));
    },
  };
};

const hourglass: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), timer = new THREE.Group();
  const wood = woodMat(bag, C, true), brass = metalMat(bag, C);
  const discGeo = bag.add(puck(0.86, 0.16, 0.05)), ringGeo = bag.add(new THREE.TorusGeometry(0.62, 0.035, 14, 72));
  for (const s of [-1, 1]) {
    const disc = mesh(discGeo, wood), ring = mesh(ringGeo, brass);
    disc.position.y = s > 0 ? 1.04 : -1.2;
    ring.position.y = s * 1.02;
    ring.rotation.x = Math.PI / 2;
    timer.add(disc, ring);
  }
  const postGeo = bag.add(turned([[0.045, -1.05], [0.075, -0.95], [0.04, -0.8], [0.06, -0.3], [0.085, 0], [0.06, 0.3], [0.04, 0.8], [0.075, 0.95], [0.045, 1.05]], 48, 20));
  for (let i = 0; i < 4; i++) {
    const m = mesh(postGeo, brass), a = Math.PI / 4 + (i * Math.PI) / 2;
    m.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
    timer.add(m);
  }
  const half: [number, number][] = [[0.05, 0], [0.09, 0.09], [0.34, 0.3], [0.52, 0.56], [0.52, 0.8], [0.4, 0.99], [0.34, 1.02]];
  const wallGeo = bag.add(turned([...half.slice(1).reverse().map(([x, y]): [number, number] => [x, -y]), ...half], 56, 48));
  const walls = crystal(bag, wallGeo, slide);
  const sandColor = mix(C.brass, '#fff0c8', 0.25);
  const inner = half.map(([x, y]): [number, number] => [Math.max(0.02, x - 0.045), y]);
  const upper = liquid(bag, bag.add(turned([[0, 0.02], ...inner, [0, 1.02]], 40, 40)), sandColor, mix(sandColor, '#ffffff', 0.2));
  const heap = mesh(bag.add(turned([[0, -1.01], [0.3, -1.01], [0.43, -0.9], [0.46, -0.78], [0.3, -0.62], [0.1, -0.46], [0, -0.43]], 40, 48)), matte(bag, sandColor, 0.9));
  const stream = mesh(bag.add(new THREE.CylinderGeometry(0.018, 0.018, 1, 10)), matte(bag, sandColor, 0.9), false);
  timer.add(upper.group, heap, stream, walls);
  root.add(timer);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const turn = easeInOutCubic(seg(t, 0, 0.95));
      timer.position.y = GROUND_Y + 1.2 + Math.sin(Math.PI * turn) * 0.35;
      timer.rotation.z = (1 - turn) * Math.PI;
      root.rotation.y = 0.3 + t * 0.16;
      const run = clamp((t - 0.85) / 7);
      upper.set(lerp(0.78, 0.34, run));
      const k = lerp(0.42, 1, Math.sqrt(run));
      heap.scale.set(lerp(0.85, 1, k), k, lerp(0.85, 1, k));
      heap.position.y = -1.01 * (1 - k);
      stream.visible = turn >= 1;
      const floor = -1.01 + 0.58 * k;
      stream.scale.y = Math.max(0.001, -floor * seg(t, 0.95, 1.2));
      stream.position.y = -stream.scale.y / 2;
    },
  };
};

/** Nested brass rings around a small globe, unfolding from a single plane. */
const armillary: Maker = (_slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), sphere = new THREE.Group();
  const brass = metalMat(bag, C, 0.24), wood = woodMat(bag, C, true);
  const band = (r: number, w: number) => {
    const g = bag.add(new THREE.CylinderGeometry(r, r, w, 120, 1, true));
    const m = mesh(g, bag.add(new THREE.MeshStandardMaterial({ color: C.metal3D, metalness: 1, roughness: 0.24, side: THREE.DoubleSide })));
    return m;
  };
  const hoop = (r: number, tube = 0.03) => mesh(bag.add(new THREE.TorusGeometry(r, tube, 14, 128)), brass);
  const meridian = hoop(0.98, 0.04), equator = band(0.9, 0.12), ecliptic = band(0.8, 0.16), polar = hoop(0.88, 0.022), polar2 = hoop(0.88, 0.022);
    const globe = mesh(bag.add(new THREE.SphereGeometry(0.27, 40, 24)), waxMat(bag, C));
  const axis = mesh(bag.add(new THREE.CylinderGeometry(0.018, 0.018, 2.3, 12)), brass);
  const tipGeo = bag.add(new THREE.SphereGeometry(0.055, 20, 12));
  for (const s of [-1, 1]) { const tip = mesh(tipGeo, brass); tip.position.y = s * 1.15; axis.add(tip); }
  const spin = new THREE.Group();
  spin.add(equator, ecliptic, polar, polar2, globe, axis);
  const tilt = new THREE.Group();
  tilt.add(meridian, spin);
  tilt.rotation.z = -0.41;
  tilt.position.y = 1.62;
  const stem = mesh(bag.add(turned([[0.3, 0], [0.3, 0.05], [0.12, 0.1], [0.06, 0.2], [0.1, 0.3], [0.05, 0.4], [0.07, 0.62], [0, 0.64]], 60, 40)), brass);
  stem.position.y = 0.14;
  const base = mesh(bag.add(puck(0.66, 0.16, 0.05)), wood);
  sphere.add(base, stem, tilt);
  root.add(sphere);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      sphere.position.y = GROUND_Y;
      sphere.rotation.y = 0.35 + t * 0.12;
      const k = easeOutCubic(seg(t, 0.1, 1.5));
      grow(globe, easeOutBack(seg(t, 0.5, 1.1)));
      spin.rotation.y = t * 0.35;
      equator.rotation.x = (1 - k) * Math.PI / 2;
      ecliptic.rotation.x = lerp(Math.PI / 2, 0.41, k);
      polar.rotation.y = lerp(0, 0.35, k);
      polar2.rotation.y = lerp(0, 0.35 + Math.PI / 2, k);
    },
  };
};

// ---------- percentage ----------

const dial: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), face = new THREE.Group();
  const pct = percentOf(slide.stat!);
  const brass = metalMat(bag, C);
  const base = mesh(bag.add(new THREE.CylinderGeometry(1.3, 1.34, 0.16, 96)), woodMat(bag, C));
  const bezel = mesh(bag.add(new THREE.TorusGeometry(1.22, 0.05, 16, 128)), brass);
  bezel.rotation.x = -Math.PI / 2; bezel.position.y = 0.085;
  const card = mesh(bag.add(new THREE.CylinderGeometry(1.18, 1.18, 0.02, 96)), matte(bag, IVORY, 0.92));
  card.position.y = 0.085;
  face.add(base, bezel, card);
  const ink = matte(bag, '#3b2013', 0.6);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  for (const long of [true, false]) {
    const marks = Array.from({ length: 40 }, (_, i) => i).filter(i => (i % 10 === 0) === long);
    const set = bag.add(new THREE.InstancedMesh(bag.add(long ? new THREE.BoxGeometry(0.035, 0.014, 0.18) : new THREE.BoxGeometry(0.02, 0.012, 0.1)), ink, marks.length));
    marks.forEach((i, k) => {
      const a = (i / 40) * Math.PI * 2, r = long ? 1.0 : 1.03;
      set.setMatrixAt(k, m4.compose(at.set(Math.sin(a) * r, 0.1, -Math.cos(a) * r), q.setFromAxisAngle(up, -a), one));
    });
    set.receiveShadow = true;
    face.add(set);
  }
  const arc = arcRing(bag, brass, 0.78, 0.065);
  arc.group.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  arc.group.scale.x = -1;
  arc.group.position.y = 0.13;
  const pivot = new THREE.Group();
  pivot.position.y = 0.16;
  const needleGeo = bag.add(new THREE.BoxGeometry(0.045, 0.03, 0.9));
  needleGeo.translate(0, 0, -0.36);
  pivot.add(mesh(needleGeo, waxMat(bag, C)), mesh(bag.add(new THREE.SphereGeometry(0.09, 24, 12)), brass));
  face.add(arc.group, pivot);
  root.add(face);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const show = easeOutCubic(seg(t, 0, 0.9));
      face.position.y = lerp(-0.6, -0.35, show);
      face.rotation.x = lerp(0.35, 0.86, show);
      face.rotation.y = Math.sin(t * 0.4) * 0.12;
      const k = easeOutCubic(seg(t, 0.4, 2.0));
      arc.set(pct * k);
      pivot.rotation.y = -(pct * k + Math.sin(t * 9) * 0.006 * Math.exp(-2.5 * Math.max(0, t - 1.7)) * seg(t, 1.5, 1.8)) * Math.PI * 2;
    },
  };
};

/** Port in a cut-glass decanter, poured to the percentage. */
const decanter: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), vessel = new THREE.Group();
  const pct = percentOf(slide.stat!);
  const brass = metalMat(bag, C);
  const outer: [number, number][] = [[0, 0.02], [0.78, 0.02], [0.92, 0.1], [0.9, 0.34], [0.66, 0.72], [0.36, 1.02], [0.2, 1.26], [0.17, 1.6], [0.25, 1.78], [0.29, 1.82]];
  const body = crystal(bag, bag.add(turned(outer, 48, 56)), slide);
  const top = 1.18, floor = 0.07;
  const wine = liquid(bag, bag.add(turned([[0, floor], [0.74, floor], [0.86, 0.14], [0.84, 0.33], [0.6, 0.7], [0.3, 1.02], [0.15, top + 0.08], [0, top + 0.1]], 48, 56)), mix(C.wax, '#200206', 0.62), mix(C.wax, '#200206', 0.25));
  const collar = mesh(bag.add(new THREE.TorusGeometry(0.2, 0.035, 14, 48)), brass);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.3;
  const stopper = new THREE.Group();
  const ball = mesh(bag.add(new THREE.IcosahedronGeometry(0.27, 1)), bag.add(new THREE.MeshPhysicalMaterial({ color: slide.ground === 'paper' ? '#b9c4bd' : '#f6e9cf', roughness: 0.08, flatShading: true, transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 2 })));
  const neck = mesh(bag.add(puck(0.12, 0.2, 0.03, 32)), brass);
  ball.position.y = 0.38;
  stopper.add(ball, neck);
  const coaster = mesh(bag.add(puck(1.12, 0.12, 0.04)), woodMat(bag, C, true));
  const gallery = mesh(bag.add(new THREE.TorusGeometry(1.1, 0.04, 14, 96)), brass);
  gallery.rotation.x = Math.PI / 2;
  gallery.position.y = 0.13;
  const bottle = new THREE.Group();
  bottle.position.y = 0.12;
  bottle.add(wine.group, collar, body, stopper);
  vessel.add(coaster, gallery, bottle);
  root.add(vessel);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      vessel.position.y = GROUND_Y;
      vessel.rotation.y = 0.3 + t * 0.14;
      const k = easeOutCubic(seg(t, 0.35, 1.9));
      wine.set(lerp(floor - 0.01, top, pct * k), Math.sin(t * 6) * 0.1 * Math.exp(-1.5 * Math.max(0, t - 1)) * seg(t, 0.35, 0.7));
      const p = seg(t, 1.5, 2.1);
      stopper.position.y = 1.72 + (1 - drop(p)) * 1.6;
      stopper.visible = p > 0;
    },
  };
};

/** A hundred holes, one brass peg per percent. */
const pegs: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), board = new THREE.Group();
  const on = Math.round(percentOf(slide.stat!) * 100);
  board.add(mesh(box(bag, 2.7, 0.2, 2.7, 0.05), woodMat(bag, C)));
  const inlay = mesh(box(bag, 2.5, 0.02, 2.5, 0.008), metalMat(bag, C, 0.34));
  inlay.position.y = 0.096;
  const field = mesh(box(bag, 2.44, 0.03, 2.44, 0.01), woodMat(bag, C, true));
  field.position.y = 0.097;
  board.add(inlay, field);
  const holes = bag.add(new THREE.InstancedMesh(bag.add(new THREE.CylinderGeometry(0.05, 0.05, 0.006, 20)), matte(bag, '#120704', 0.9), 100));
  const pegGeo = bag.add(turned([[0.045, -0.06], [0.045, 0.06], [0.06, 0.09], [0.092, 0.15], [0.088, 0.21], [0.05, 0.245], [0, 0.25]], 14, 14));
  const set = bag.add(new THREE.InstancedMesh(pegGeo, metalMat(bag, C, 0.24), Math.max(1, on)));
  set.count = on;
  set.castShadow = set.receiveShadow = holes.receiveShadow = true;
  holes.frustumCulled = set.frustumCulled = false;
  const spot = (i: number): [number, number] => [(i % 10 - 4.5) * 0.236, (4.5 - Math.floor(i / 10)) * 0.236];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 100; i++) { const [x, z] = spot(i); holes.setMatrixAt(i, m4.makeTranslation(x, 0.114, z)); }
  board.add(holes, set);
  board.rotation.x = 0.72;
  root.add(board);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      board.position.y = 0.05;
      root.rotation.y = 0.3 + Math.sin(t * 0.4) * 0.16;
      for (let i = 0; i < on; i++) {
        const [x, z] = spot(i), p = seg(t, 0.3 + i * 0.013, 0.65 + i * 0.013);
        const k = p > 0 ? 1 : 0.001;
        m4.makeScale(k, k, k).setPosition(x, 0.13 + (1 - drop(p)) * 0.9, z);
        set.setMatrixAt(i, m4);
      }
      set.instanceMatrix.needsUpdate = true;
    },
  };
};

// ---------- top list ----------

const books: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), shelf = new THREE.Group();
  const hs = listHeights(slide.stat!, 0.95, 0.95);
  const pitch = 0.44, width = (hs.length - 1) * pitch;
  const plank = mesh(box(bag, width + 1.0, 0.14, 1.1, 0.03), woodMat(bag, C, true));
  plank.position.y = GROUND_Y + 0.07;
  shelf.add(plank);
  const brass = metalMat(bag, C, 0.3);
  const row = hs.map((h, i) => {
    const g = new THREE.Group();
    const spine = mesh(box(bag, 0.38, h, 0.86, 0.035), matte(bag, C.leather[i % C.leather.length], 0.62));
    spine.position.y = h / 2;
    const bandGeo = box(bag, 0.392, 0.035, 0.872, 0.012);
    for (const k of [0.12, 0.17, 0.84]) { const b = mesh(bandGeo, brass, false); b.position.y = h * k; g.add(b); }
    const label = mesh(bag.add(new THREE.BoxGeometry(0.28, h * 0.17, 0.01)), matte(bag, '#1a0e08', 0.5), false);
    label.position.set(0, h * 0.66, 0.436);
    g.add(spine, label);
    g.position.x = -width / 2 + i * pitch;
    shelf.add(g);
    return g;
  });
  root.add(shelf);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      shelf.rotation.y = -0.5 + Math.sin(t * 0.45) * 0.1;
      row.forEach((b, i) => {
        const p = seg(t, 0.3 + i * 0.14, 1.0 + i * 0.14);
        b.visible = p > 0;
        b.position.y = GROUND_Y + 0.14 + (1 - drop(p)) * 2.2;
        b.rotation.z = (1 - easeOutCubic(p)) * 0.25 * (i % 2 ? 1 : -1);
      });
    },
  };
};

/** Tapers in brass holders, one per item, lit in order. */
const candles: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const hs = listHeights(slide.stat!, 0.35, 1.1);
  const pitch = 0.62, width = (hs.length - 1) * pitch;
  const brass = metalMat(bag, C), wax = bag.add(new THREE.MeshPhysicalMaterial({ color: '#f2e6cb', roughness: 0.55, sheen: 0.4, sheenColor: '#ffd9a0' }));
  const tray = mesh(box(bag, width + 0.86, 0.12, 0.86, 0.04), woodMat(bag, C, true));
  tray.position.y = 0.06;
  set.add(tray);
  const holder = bag.add(turned([[0, 0], [0.27, 0.01], [0.27, 0.05], [0.1, 0.09], [0.07, 0.17], [0.13, 0.24], [0.14, 0.32], [0.1, 0.33]], 32, 36));
  const flameGeo = bag.add(turned([[0, -0.09], [0.05, -0.05], [0.062, 0.02], [0.03, 0.12], [0, 0.2]], 30, 20));
  const flameMat = bag.add(new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false }));
  const haloMat = bag.add(new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false, color: '#ffb35c', opacity: slide.ground === 'paper' ? 0.5 : 0.75,
    map: canvasTexture(bag, 128, 128, g => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.3, 'rgba(255,255,255,0.32)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    }),
  }));
  const haloGeo = bag.add(new THREE.PlaneGeometry(0.85, 0.85)), wickGeo = bag.add(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 8)), wickMat = matte(bag, '#1a0e08');
  const row = hs.map((h, i) => {
    const g = new THREE.Group();
    const taper = mesh(bag.add(lathe([[0, 0], [0.09, 0], [0.078, h - 0.03], [0.06, h], [0, h + 0.005]], 32)), wax);
    taper.position.y = 0.22;
    const wick = mesh(wickGeo, wickMat, false);
    wick.position.y = 0.22 + h + 0.03;
    const flame = mesh(flameGeo, flameMat, false), halo = new THREE.Mesh(haloGeo, haloMat);
    flame.receiveShadow = false;
    flame.position.y = halo.position.y = 0.22 + h + 0.13;
    halo.renderOrder = 3;
    g.add(mesh(holder, brass), taper, wick, flame, halo);
    g.position.set(-width / 2 + i * pitch, 0.12, (i % 2 ? -1 : 1) * 0.1);
    set.add(g);
    return { g, flame, halo };
  });
  root.add(set);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const yaw = -0.3 + Math.sin(t * 0.4) * 0.12;
      set.position.y = GROUND_Y;
      set.rotation.y = yaw;
      row.forEach((c, i) => {
        const rise = seg(t, 0.1 + i * 0.1, 0.8 + i * 0.1);
        c.g.visible = rise > 0;
        c.g.position.y = 0.12 + (1 - drop(rise)) * 2.2;
        const lit = easeOutBack(seg(t, 0.95 + i * 0.16, 1.25 + i * 0.16));
        const f = 1 + Math.sin(t * 11 + i * 2.1) * 0.05 + Math.sin(t * 17.3 + i) * 0.04;
        c.flame.visible = c.halo.visible = lit > 0;
        c.flame.scale.set(Math.max(0.001, lit * (2 - f)), Math.max(0.001, lit * f), Math.max(0.001, lit * (2 - f)));
        c.flame.rotation.z = Math.sin(t * 3.1 + i * 1.7) * 0.06;
        c.halo.scale.setScalar(Math.max(0.001, lit * (0.94 + f * 0.06)));
        c.halo.rotation.y = -yaw;
      });
    },
  };
};

const FOOT: [number, number][] = [[0, 0], [0.31, 0], [0.33, 0.05], [0.28, 0.11], [0.29, 0.15], [0.2, 0.22]];
const PIECES: { profile: [number, number][]; top: number }[] = [
  { profile: [...FOOT, [0.12, 0.5], [0.1, 0.95], [0.2, 1.04], [0.12, 1.09], [0.15, 1.16], [0.24, 1.44], [0.2, 1.5], [0.06, 1.58], [0, 1.59]], top: 1.59 },
  { profile: [...FOOT, [0.12, 0.48], [0.1, 0.86], [0.19, 0.94], [0.12, 0.99], [0.14, 1.06], [0.24, 1.32], [0.16, 1.34], [0.1, 1.4], [0, 1.42]], top: 1.42 },
  { profile: [...FOOT, [0.11, 0.46], [0.09, 0.74], [0.17, 0.81], [0.1, 0.86], [0.17, 0.99], [0.16, 1.1], [0.06, 1.24], [0, 1.26]], top: 1.26 },
  { profile: [...FOOT, [0.17, 0.42], [0.16, 0.7], [0.24, 0.78], [0.24, 0.94], [0.17, 0.95], [0.16, 0.88], [0, 0.87]], top: 0.94 },
  { profile: [...FOOT, [0.1, 0.4], [0.09, 0.5], [0.16, 0.55], [0.09, 0.6], [0.17, 0.72], [0.15, 0.84], [0.06, 0.91], [0, 0.92]], top: 0.91 },
];

/** Five ranks for up to five places: king, queen, bishop, rook, pawn. */
const chessmen: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const n = Math.min(5, slide.stat!.items.length);
  const cell = 0.66, W = n * cell;
  const frame = mesh(box(bag, W + 0.26, 0.16, cell * 2 + 0.26, 0.04), woodMat(bag, C, true));
  frame.position.y = 0.08;
  set.add(frame);
  const light = matte(bag, '#d9bf8f', 0.5), dark = matte(bag, mix(C.wood[1], '#120604', 0.45), 0.5);
  const tileGeo = bag.add(new THREE.BoxGeometry(cell, 0.02, cell));
  for (let i = 0; i < n; i++) for (const row of [0, 1]) {
    const m = mesh(tileGeo, (i + row) % 2 ? dark : light, false);
    m.position.set((i - (n - 1) / 2) * cell, 0.165, (row - 0.5) * cell);
    set.add(m);
  }
  const brass = metalMat(bag, C, 0.24);
  const polish = bag.add(new THREE.MeshPhysicalMaterial({ color: slide.ground === 'paper' ? mix(C.wood[0], '#1a0a06', 0.45) : '#eadbb8', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  const men = PIECES.slice(0, n).map((p, i) => {
    const g = new THREE.Group(), mat = i === 0 ? brass : polish;
    g.add(mesh(bag.add(turned(p.profile, 60, 40)), mat));
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => { const m = mesh(bag.add(geo), mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };
    if (i === 0) { add(new THREE.BoxGeometry(0.06, 0.22, 0.05), 0, p.top + 0.09, 0); add(new THREE.BoxGeometry(0.17, 0.06, 0.05), 0, p.top + 0.11, 0); }
    if (i === 1) { for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; add(new THREE.SphereGeometry(0.038, 12, 8), Math.cos(a) * 0.215, 1.34, Math.sin(a) * 0.215); } add(new THREE.SphereGeometry(0.06, 16, 12), 0, p.top + 0.03, 0); }
    if (i === 2) add(new THREE.SphereGeometry(0.05, 16, 12), 0, p.top + 0.02, 0);
    if (i === 3) for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; add(new THREE.BoxGeometry(0.12, 0.1, 0.07), Math.sin(a) * 0.2, 0.98, Math.cos(a) * 0.2, a); }
    g.position.set((i - (n - 1) / 2) * cell, 0, (i % 2 ? -0.5 : 0.5) * cell);
    set.add(g);
    return g;
  });
  root.add(set);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      set.position.y = GROUND_Y;
      set.rotation.y = -0.3 + Math.sin(t * 0.4) * 0.14;
      men.forEach((m, i) => {
        const p = seg(t, 0.25 + i * 0.16, 0.85 + i * 0.16);
        m.visible = p > 0;
        m.position.y = 0.175 + (1 - drop(p)) * 2.2;
      });
    },
  };
};

// ---------- word ----------

/** Turns a greyscale relief into a normal map and a matching shaded colour, so a stamp reads from any light. */
function relief(bag: Bag, color: string, draw: (g: CanvasRenderingContext2D) => void) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.filter = 'blur(3px)';
  draw(g);
  const h = g.getImageData(0, 0, S, S).data;
  const normal = g.createImageData(S, S), shade = g.createImageData(S, S);
  const base = new THREE.Color(color).convertLinearToSRGB();
  const at = (x: number, y: number) => h[(Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))) * 4];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const dx = (at(x - 1, y) - at(x + 1, y)) / 255, dy = (at(x, y + 1) - at(x, y - 1)) / 255;
    const len = Math.hypot(dx * 9, dy * 9, 1);
    normal.data[i] = (dx * 9 / len) * 127.5 + 127.5; normal.data[i + 1] = (dy * 9 / len) * 127.5 + 127.5; normal.data[i + 2] = 127.5 / len + 127.5; normal.data[i + 3] = 255;
    const k = 0.62 + (h[i] / 255) * 0.62;
    shade.data[i] = base.r * 255 * k; shade.data[i + 1] = base.g * 255 * k; shade.data[i + 2] = base.b * 255 * k; shade.data[i + 3] = 255;
  }
  const map = canvasTexture(bag, S, S, k => k.putImageData(shade, 0, 0));
  const normalMap = canvasTexture(bag, S, S, k => k.putImageData(normal, 0, 0));
  normalMap.colorSpace = THREE.NoColorSpace;
  return { map, normalMap };
}

/** Pressed wax: an uneven raised lip around a sunken face stamped with the word's first letter. */
const seal: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), stamp = new THREE.Group();
  const lip: [number, number][] = [[0.8, 0.1], [0.81, 0.17], [0.88, 0.23], [0.98, 0.2], [1.06, 0.1], [1.05, 0], [0.96, -0.08], [0, -0.08]];
  const geo = bag.add(turned(lip, 26, 140));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    const a = Math.atan2(z, x), edge = clamp((r - 0.82) / 0.24);
    const k = 1 + edge * (0.055 * Math.sin(a * 5 + 0.6) + 0.035 * Math.sin(a * 9 + 1.9) + 0.012 * Math.sin(a * 17));
    pos.setXYZ(i, x * k, pos.getY(i) * (1 + edge * 0.16 * Math.sin(a * 7 + 2)), z * k);
  }
  geo.computeVertexNormals();
  const wax = waxMat(bag, C);
  const press = relief(bag, C.wax, g => {
    g.strokeStyle = '#9a9a9a'; g.lineWidth = 12;
    g.beginPath(); g.arc(256, 256, 214, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#9a9a9a';
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.beginPath(); g.arc(256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190, 6, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    const ch = initial(slide.stat!);
    g.font = '700 310px ' + FONT.display;
    const m = g.measureText(ch), scale = Math.min(1, 270 / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
    g.translate(256, 256); g.scale(scale, scale);
    g.lineWidth = 7; g.strokeStyle = '#fff'; g.lineJoin = 'round';
    const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    g.fillText(ch, x, y); g.strokeText(ch, x, y);
  });
  const face = mesh(bag.add(new THREE.CircleGeometry(0.83, 96)), bag.add(new THREE.MeshPhysicalMaterial({ ...press, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.4 })));
  face.position.z = 0.115;
  const disc = mesh(geo, wax);
  disc.rotation.x = Math.PI / 2;
  const silk = bag.add(new THREE.MeshPhysicalMaterial({ color: mix(C.brassLight, C.brass, 0.5), roughness: 0.5, sheen: 0.8, sheenColor: C.brassLight, sheenRoughness: 0.35, side: THREE.DoubleSide }));
  const tailShape = new THREE.Shape([[-0.19, 0], [0.19, 0], [0.19, -1.02], [0, -0.86], [-0.19, -1.02]].map(([x, y]) => new THREE.Vector2(x, y)));
  const tailGeo = bag.add(new THREE.ExtrudeGeometry(tailShape, { depth: 0.02, bevelEnabled: false }));
  const tails = [-1, 1].map(s => {
    const m = mesh(tailGeo, silk);
    m.position.set(s * 0.22, -0.62, -0.13 - (s > 0 ? 0.03 : 0));
    m.rotation.z = s * 0.3;
    return m;
  });
  stamp.add(...tails, disc, face);
  root.add(stamp);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const p = seg(t, 0.05, 0.55), k = drop(p);
      grow(stamp, lerp(1.12, 1, k));
      stamp.position.set(0, 0.2 + Math.sin(t * 1.1) * 0.03 * seg(t, 1, 1.6), (1 - k) * 0.7);
      stamp.rotation.y = Math.sin(t * 0.6) * 0.3 * seg(t, 0.5, 1.4);
      stamp.rotation.x = -0.1;
      tails.forEach((m, i) => { m.rotation.z = (i ? 1 : -1) * (0.3 - (1 - easeOutCubic(seg(t, 0.4, 0.95))) * 0.28); });
    },
  };
};

/** A quill standing in its inkwell, over a card with the word written out. */
const quill: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), desk = new THREE.Group();
  const brass = metalMat(bag, C);
  const blotter = mesh(box(bag, 2.5, 0.08, 1.7, 0.03), matte(bag, C.leather[1 % C.leather.length], 0.7));
  blotter.position.y = 0.04;
  const word = slide.stat!.value.trim() || '…';
  const card = mesh(box(bag, 1.7, 0.016, 1.0, 0.006), matte(bag, '#f3e8cd', 0.9));
  card.position.set(-0.28, 0.094, 0.24);
  card.rotation.y = 0.12;
  const writing = new THREE.Mesh(bag.add(new THREE.PlaneGeometry(1.62, 0.94)), bag.add(new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false,
    map: canvasTexture(bag, 1024, 594, g => {
      g.fillStyle = INK; g.strokeStyle = C.ink;
      g.textAlign = 'center';
      let size = 250;
      do { size -= 10; g.font = 'italic 600 ' + size + 'px ' + FONT.display; } while (g.measureText(word).width > 860 && size > 60);
      g.fillText(word, 512, 330 + size * 0.1);
      g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(270, 450); g.bezierCurveTo(400, 400, 620, 500, 760, 436); g.stroke();
    }),
  })));
  writing.rotation.x = -Math.PI / 2;
  writing.position.y = 0.0095;
  card.add(writing);
  const well = new THREE.Group();
  const jar = mesh(bag.add(turned([[0, 0], [0.36, 0], [0.4, 0.06], [0.38, 0.3], [0.24, 0.44], [0.18, 0.48], [0.18, 0.54], [0.23, 0.57]], 50, 48)), bag.add(new THREE.MeshPhysicalMaterial({ color: '#141a26', roughness: 0.12, clearcoat: 1, side: THREE.DoubleSide })));
  const collar = mesh(bag.add(new THREE.TorusGeometry(0.21, 0.035, 12, 40)), brass);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.56;
  well.add(jar, collar);
  well.position.set(0.82, 0.08, -0.34);

  const feather = new THREE.Group();
  const L = 2.05, rows = 60, cols = 9;
  const vane = new THREE.PlaneGeometry(1, 1, cols - 1, rows);
  const vp = vane.attributes.position;
  const spine = (v: number) => -0.3 * v * v;
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, v = 1 - r / rows, u = (c / (cols - 1)) * 2 - 1;
    const from = clamp((v - 0.2) / 0.8);
    const width = 0.25 * Math.sin(Math.PI * Math.pow(from, 0.62)) ** 0.8 * (u < 0 ? 1.12 : 0.8);
    const notch = 1 - 0.09 * Math.max(0, Math.sin(v * 46 + (u < 0 ? 0 : 2))) * Math.abs(u) ** 4;
    vp.setXYZ(i, spine(v) + u * width * notch, v * L - Math.abs(u) * width * 0.7, -0.35 * u * u * width);
  }
  vane.computeVertexNormals();
  bag.add(vane);
  const featherTone = slide.ground === 'paper' ? C.wax : '#f1e6cf';
  feather.add(mesh(vane, bag.add(new THREE.MeshPhysicalMaterial({ color: featherTone, roughness: 0.75, sheen: 0.7, sheenColor: '#ffffff', sheenRoughness: 0.5, side: THREE.DoubleSide }))));
  const shaft = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const v = (i / 11) * 0.97; return new THREE.Vector3(spine(v), v * L, 0.006); }));
  feather.add(mesh(bag.add(new THREE.TubeGeometry(shaft, 40, 0.017, 8)), brass));
  feather.position.set(0.02, 0.12, 0);
  well.add(feather);
  desk.add(blotter, card, well);
  root.add(desk);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      desk.position.y = GROUND_Y;
      desk.rotation.y = 0.22 + Math.sin(t * 0.4) * 0.12;
      const p = seg(t, 0.3, 1.05);
      feather.visible = p > 0;
      feather.position.y = 0.12 + (1 - easeOutCubic(p)) * 1.6;
      feather.rotation.z = 0.1 + Math.sin(t * 1.3) * 0.025 + (1 - easeOutCubic(p)) * 0.5;
      feather.rotation.y = -0.25;
      (writing.material as THREE.MeshBasicMaterial).opacity = easeOutCubic(seg(t, 0.9, 1.6));
    },
  };
};

/** A bound volume that falls open at an illuminated initial. */
const openBook: Maker = (slide, C) => {
  const bag = new Bag(), root = new THREE.Group(), book = new THREE.Group();
  const PW = 1.28, PD = 1.78, seg2 = 26;
  const curve = (u: number) => 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.15) ** 0.6) * (1 - u * 0.35) + 0.12;
  const leaf = (side: 1 | -1) => {
    const top = new THREE.PlaneGeometry(PW, PD, seg2, 1);
    top.rotateX(-Math.PI / 2);
    const p = top.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / PW + 0.5; p.setXYZ(i, side * (side > 0 ? u : 1 - u) * PW, curve(side > 0 ? u : 1 - u), p.getZ(i)); }
    top.computeVertexNormals();
    const pts: [number, number][] = [[0, 0.03]];
    for (let i = 0; i <= seg2; i++) pts.push([side * (i / seg2) * PW, curve(i / seg2) - 0.004]);
    pts.push([side * PW, 0.03]);
    const block = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: PD - 0.02, bevelEnabled: false });
    block.translate(0, 0, -(PD - 0.02) / 2);
    bag.add(top); bag.add(block);
    return { top, block };
  };
  const page = (draw: (g: CanvasRenderingContext2D) => void) => canvasTexture(bag, 736, 1024, g => {
    g.fillStyle = '#f1e5c9'; g.fillRect(0, 0, 736, 1024);
    g.strokeStyle = C.brassDeep; g.lineWidth = 3; g.strokeRect(58, 58, 620, 908);
    g.fillStyle = INK; g.strokeStyle = 'rgba(44,26,16,0.5)';
    draw(g);
  });
  const lines = (g: CanvasRenderingContext2D, x: number, y: number, w: number, n: number) => {
    g.lineWidth = 7; g.lineCap = 'round';
    for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(x, y + i * 44); g.lineTo(x + w * (i === n - 1 ? 0.55 : 0.94 + 0.06 * Math.sin(i * 7)), y + i * 44); g.stroke(); }
  };
  const right = page(g => {
    g.fillStyle = C.wax; g.beginPath(); g.roundRect(110, 112, 300, 300, 8); g.fill();
    g.strokeStyle = C.brassLight; g.lineWidth = 6; g.strokeRect(126, 128, 268, 268);
    g.fillStyle = '#f6ead0'; g.textAlign = 'center'; g.font = '700 270px ' + FONT.display;
    const ch = initial(slide.stat!), m = g.measureText(ch);
    g.fillText(ch, 260, 262 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.strokeStyle = 'rgba(44,26,16,0.5)';
    lines(g, 446, 140, 180, 7); lines(g, 112, 470, 512, 11);
  });
  const left = page(g => {
    g.fillStyle = C.brassDeep;
    g.beginPath(); g.moveTo(368, 196); g.lineTo(396, 224); g.lineTo(368, 252); g.lineTo(340, 224); g.closePath(); g.fill();
    g.fillRect(170, 222, 146, 4); g.fillRect(420, 222, 146, 4);
    lines(g, 112, 330, 512, 14);
  });
  const leather = matte(bag, C.leather[0], 0.6), edge = matte(bag, '#d8c39a', 0.9);
  const halves = ([[-1, left], [1, right]] as const).map(([side, map]) => {
    const g = new THREE.Group(), { top, block } = leaf(side);
    const cover = mesh(box(bag, PW + 0.1, 0.06, PD + 0.16, 0.02), leather);
    cover.position.set(side * (PW + 0.1) / 2, 0, 0);
    const paper = bag.add(new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
    g.add(cover, mesh(block, edge), mesh(top, paper));
    book.add(g);
    return { g, side };
  });
  const mark = mesh(bag.add(ribbon([[0, 0.3], [0.03, 0.27], [0.05, 0.12], [0.18, -0.03]], 0.012, 0.12)), waxMat(bag, C));
  mark.rotation.y = -Math.PI / 2;
  mark.position.set(0, 0, PD / 2 - 0.02);
  book.add(mark);
  book.rotation.x = 0.5;
  root.add(book);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const open = easeInOutCubic(seg(t, 0.15, 1.15));
      for (const h of halves) h.g.rotation.z = h.side * lerp(1.5, 0.07, open);
      book.position.y = -0.4 + Math.sin(t * 1.0) * 0.025;
      root.rotation.y = lerp(0.9, -0.2, easeOutCubic(seg(t, 0, 1.3))) + Math.sin(t * 0.45) * 0.1;
      grow(mark, seg(t, 0.9, 1.1));
    },
  };
};

export const CLASSIC = { coins, abacus, hourglass, armillary, dial, decanter, pegs, books, candles, chessmen, seal, quill, book: openBook };
