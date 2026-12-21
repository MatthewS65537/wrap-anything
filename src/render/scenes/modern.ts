import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { percentOf, type Stat } from '../../model';
import { mix, onColor, type ModernTheme } from '../../theme';
import { FONT } from '../paint';
import { clamp, drop, easeInOutCubic, easeOutBack, easeOutCubic, lerp, seg, type Slide } from '../timeline';
import { arcRing, Bag, canvasTexture, glass, glossy, GROUND_Y, grow, lathe, liquid, listHeights, mesh, plateMat, puck, ribbon, tone, trimMat, valueCount, type Built } from './kit';

type Maker = (slide: Slide, th: ModernTheme) => Built;

const box = (bag: Bag, w: number, h: number, d: number, r: number, smooth = 3) => bag.add(new RoundedBoxGeometry(w, h, d, smooth, r));

// ---------- cover and closing ----------

/** Four ribbon loops, a knot and two tails: reads as a bow from every side. */
function bow(bag: Bag, mat: THREE.Material) {
  const group = new THREE.Group();
  const loopGeo = bag.add(ribbon([[0, 0.02], [0.2, 0.26], [0.48, 0.47], [0.76, 0.45], [0.86, 0.26], [0.68, 0.1], [0.34, 0.03]], 0.035, 0.3, true));
  const loops = [0, Math.PI, Math.PI / 2, -Math.PI / 2].map((a, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.y = a + 0.3;
    const l = mesh(loopGeo, mat);
    const size = i < 2 ? 1 : 0.74;
    l.rotation.z = i < 2 ? 0 : 0.42;
    pivot.add(l);
    group.add(pivot);
    return { l, size };
  });
  const tailGeo = bag.add(ribbon([[0, 0.05], [0.3, 0.1], [0.58, 0.03], [0.84, 0.03]], 0.03, 0.2));
  const tails = [-0.42, Math.PI + 0.95].map(a => {
    const t = mesh(tailGeo, mat);
    t.rotation.y = a;
    group.add(t);
    return t;
  });
  const knot = mesh(box(bag, 0.26, 0.22, 0.32, 0.09), mat);
  knot.position.y = 0.1;
  knot.rotation.y = 0.3;
  group.add(knot);
  const set = (k: (delay: number) => number) => {
    loops.forEach((o, i) => { const s = Math.max(0.001, k(i * 0.07)); o.l.scale.set(o.size * s, o.size * s, o.size * lerp(0.5, 1, s)); });
    tails.forEach(t => t.scale.set(Math.max(0.001, k(0.1)), 1, 1));
    grow(knot, k(0));
  };
  return { group, set };
}

export function gift(th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), pkg = new THREE.Group(), lid = new THREE.Group();
  const paper = glossy(bag, th.palette[0], 0.38, th.finish), band = trimMat(bag, th, 0.5);
  const body = mesh(box(bag, 1.8, 1.16, 1.8, 0.1), paper);
  body.position.y = 0.58;
  const bodyBand = box(bag, 1.83, 1.16, 0.3, 0.03);
  const b1 = mesh(bodyBand, band), b2 = mesh(bodyBand, band);
  b1.position.y = b2.position.y = 0.582;
  b2.rotation.y = Math.PI / 2;
  lid.add(mesh(box(bag, 1.96, 0.36, 1.96, 0.1), glossy(bag, tone(th.palette[0], 0.05), 0.38, th.finish)));
  const lidBand = box(bag, 1.99, 0.39, 0.3, 0.05);
  const l1 = mesh(lidBand, band), l2 = mesh(lidBand, band);
  l2.rotation.y = Math.PI / 2;
  const top = bow(bag, band);
  top.group.position.y = 0.19;
  lid.add(l1, l2, top.group);
  pkg.add(body, b1, b2, lid);
  root.add(pkg);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      pkg.position.y = GROUND_Y + (1 - drop(seg(t, 0, 0.7))) * 3.4;
      pkg.rotation.y = 0.5 + t * 0.2;
      const shut = seg(t, 0.4, 1.05);
      lid.position.y = 1.16 + 0.17 + (1 - drop(shut)) * 2.6;
      lid.rotation.y = (1 - easeOutCubic(shut)) * -0.5;
      top.set(delay => easeOutBack(seg(t, 0.95 + delay, 1.5 + delay)));
    },
  };
}

/** A small stand-in for one stat, in the shape of its type and the colour of its slide. */
function keepsake(bag: Bag, stat: Stat | undefined, color: string, th: ModernTheme) {
  const g = new THREE.Group();
  const mat = glossy(bag, color, 0.38, th.finish);
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z = 0) => { const m = mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  if (stat?.kind === 'percent') {
    add(bag.add(new THREE.TorusGeometry(0.3, 0.12, 14, 40)), 0, 0.96);
    add(box(bag, 0.5, 0.56, 0.5, 0.08, 2), 0, 0.28);
  } else if (stat?.kind === 'list') {
    [1.36, 1.08, 0.86].forEach((h, i) => add(box(bag, 0.2, h, 0.34, 0.06, 2), (i - 1) * 0.235, h / 2));
  } else if (stat?.kind === 'word') {
    const pill = add(bag.add(new THREE.CapsuleGeometry(0.24, 0.72, 8, 28)), 0, 0.74, 0);
    pill.rotation.set(0.12, 0, -0.32);
  } else {
    add(box(bag, 0.66, 0.66, 0.62, 0.09, 2), 0, 0.33);
    add(box(bag, 0.52, 0.52, 0.5, 0.08, 2), 0.04, 0.33 + 0.59).rotation.y = 0.4;
  }
  return g;
}

/** The cover's gift, opened: every stat packed inside in its own colour. */
export function openGift(stats: Stat[], th: ModernTheme): Built {
  const bag = new Bag(), root = new THREE.Group(), crate = new THREE.Group();
  const W = 2.5, D = 1.62, H = 0.86, T = 0.09;
  const paper = glossy(bag, th.palette[0], 0.38, th.finish), band = trimMat(bag, th, 0.5);
  const long = box(bag, W, H, T, 0.04), short = box(bag, T, H, D, 0.04);
  const wall = (geo: THREE.BufferGeometry, x: number, z: number) => { const m = mesh(geo, paper); m.position.set(x, H / 2, z); crate.add(m); };
  wall(long, 0, D / 2 - T / 2); wall(long, 0, -D / 2 + T / 2); wall(short, W / 2 - T / 2, 0); wall(short, -W / 2 + T / 2, 0);
  const floor = mesh(box(bag, W - 0.04, 0.06, D - 0.04, 0.02), paper);
  floor.position.y = 0.04;
  const strapLong = box(bag, 0.3, H + 0.015, 0.03, 0.012), strapShort = box(bag, 0.03, H + 0.015, 0.3, 0.012);
  for (const [geo, x, z] of [[strapLong, 0, D / 2], [strapLong, 0, -D / 2], [strapShort, W / 2, 0], [strapShort, -W / 2, 0]] as const) {
    const s = mesh(geo, band);
    s.position.set(x, H / 2, z);
    crate.add(s);
  }
  const lid = new THREE.Group();
  lid.add(mesh(box(bag, W + 0.14, 0.26, D + 0.14, 0.08), glossy(bag, tone(th.palette[0], 0.05), 0.38, th.finish)));
  const lidBand = mesh(box(bag, 0.3, 0.285, D + 0.17, 0.04), band);
  const top = bow(bag, band);
  top.group.position.y = 0.14;
  top.group.scale.setScalar(0.8);
  top.set(() => 1);
  lid.add(lidBand, top.group);
  lid.position.set(-0.2, 0.9, -D / 2 - 0.42);
  crate.add(lid);

  const count = clamp(stats.length, 4, 6);
  const slots: [number, number][] = [[-0.78, 0.36], [0, 0.36], [0.78, 0.36], [-0.78, -0.36], [0, -0.36], [0.78, -0.36]];
  const order = [4, 0, 2, 3, 5, 1];
  const items = Array.from({ length: count }, (_, i) => {
    const [x, z] = slots[order[i]];
    const g = keepsake(bag, stats[i], th.palette[i % th.palette.length], th);
    const lift = z < 0 ? 0.24 : 0.07;
    g.position.set(x, 0, z);
    g.rotation.y = Math.sin(i * 2.4) * 0.22;
    crate.add(g);
    return { g, lift, delay: 0.35 + i * 0.12 };
  });
  root.add(crate);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const land = drop(seg(t, 0, 0.6));
      crate.position.y = GROUND_Y + (1 - land) * 3;
      crate.rotation.y = 0.34 + Math.sin(t * 0.32) * 0.14;
      const open = easeInOutCubic(seg(t, 0.15, 0.85));
      lid.position.y = lerp(H + 0.13, 0.82, open);
      lid.position.z = lerp(0, -D / 2 - 0.5, open);
      lid.rotation.x = lerp(0, -1.18, open);
      for (const b of items) {
        const p = seg(t, b.delay + 0.3, b.delay + 0.95);
        b.g.visible = p > 0;
        b.g.position.y = b.lift + (1 - drop(p)) * 3;
      }
    },
  };
}

// ---------- number ----------

const PACK_ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7];

const blocks: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), stack = new THREE.Group();
  const n = valueCount(slide.stat!.value, 4, 14, 2.3);
  const geo = box(bag, 0.62, 0.62, 0.62, 0.1);
  const tones = [0, 0.1, -0.07, 0.18, 0.04].map(d => glossy(bag, tone(slide.accent, d), 0.38, th.finish));
  const plate = mesh(box(bag, 2.26, 0.1, 2.26, 0.05), plateMat(bag, th), false);
  plate.position.y = GROUND_Y + 0.05;
  stack.add(plate);
  const cubes = Array.from({ length: n }, (_, i) => {
    const layer = Math.floor(i / 9), cell = PACK_ORDER[i % 9];
    const m = mesh(geo, tones[(i * 7 + layer) % tones.length]);
    m.position.set((cell % 3 - 1) * 0.7, 0, (Math.floor(cell / 3) - 1) * 0.7);
    stack.add(m);
    return { m, y: GROUND_Y + 0.41 + layer * 0.63, delay: 0.12 + i * 0.075, spin: (i % 2 ? 1 : -1) * 0.6 };
  });
  root.add(stack);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      stack.rotation.y = 0.62 + t * 0.2;
      for (const c of cubes) {
        const p = seg(t, c.delay, c.delay + 0.7);
        c.m.visible = p > 0;
        c.m.position.y = c.y + (1 - drop(p)) * 3.2;
        c.m.rotation.y = (1 - easeOutCubic(p)) * c.spin;
      }
    },
  };
};

/** Balls heaped in a shallow dish: a hexagon, then three, then one on top. */
const marbles: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const n = valueCount(slide.stat!.value, 4, 11, 1.7);
  const r = 0.37;
  const dish = mesh(bag.add(lathe([[0, 0], [1.1, 0], [1.28, 0.06], [1.36, 0.2], [1.34, 0.27], [1.28, 0.25], [1.2, 0.12], [1.08, 0.08], [0, 0.08]], 96)), plateMat(bag, th, 0.6));
  dish.position.y = GROUND_Y;
  set.add(dish);
  const spots: [number, number, number][] = [[0, 0, 0]];
  for (const i of [0, 2, 4, 1, 3, 5]) spots.push([Math.cos(i * Math.PI / 3) * 2 * r, 0, Math.sin(i * Math.PI / 3) * 2 * r]);
  for (const i of [0, 1, 2]) spots.push([Math.cos(Math.PI / 6 + i * Math.PI * 2 / 3) * r * 1.155, r * 1.633, Math.sin(Math.PI / 6 + i * Math.PI * 2 / 3) * r * 1.155]);
  spots.push([0, r * 3.266, 0]);
  const geo = bag.add(new THREE.SphereGeometry(r, 40, 24));
  const mats = [0, 0.13, -0.07, 0.05, 0.2].map(d => glossy(bag, tone(slide.accent, d), 0.24, th.finish));
  const pearl = trimMat(bag, th, 0.24);
  const balls = spots.slice(0, n).map(([x, y, z], i) => {
    const m = mesh(geo, i === n - 1 ? pearl : mats[(i * 3) % mats.length]);
    set.add(m);
    return { m, x, y: GROUND_Y + 0.08 + r + y, z, delay: 0.15 + i * 0.09 };
  });
  root.add(set);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = 0.3 + t * 0.2;
      grow(dish, easeOutBack(seg(t, 0, 0.5)));
      for (const b of balls) {
        const p = seg(t, b.delay, b.delay + 0.75), out = 1 + (1 - easeOutCubic(p)) * 0.5;
        b.m.visible = p > 0;
        b.m.position.set(b.x * out, b.y + (1 - drop(p)) * 3.2, b.z * out);
      }
    },
  };
};

/** A stacking toy: wide ring at the bottom, narrow at the top. More rings for bigger numbers. */
const rings: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), toy = new THREE.Group();
  const n = valueCount(slide.stat!.value, 3, 7, 0.95);
  const tube = 0.18, step = tube * 1.72;
  const base = mesh(bag.add(puck(1.12, 0.16, 0.07)), plateMat(bag, th, 0.6));
  const height = 0.16 + n * step + 0.12;
  const post = mesh(bag.add(puck(0.11, height, 0.05, 32)), trimMat(bag, th, 0.4));
  const cap = mesh(bag.add(new THREE.SphereGeometry(0.22, 40, 24)), trimMat(bag, th, 0.34));
  toy.add(base, post, cap);
  const hoops = Array.from({ length: n }, (_, i) => {
    const k = n === 1 ? 0 : i / (n - 1);
    const m = mesh(bag.add(new THREE.TorusGeometry(lerp(0.86, 0.36, k), tube, 18, 72)), glossy(bag, tone(slide.accent, lerp(-0.08, 0.2, k)), 0.32, th.finish));
    m.rotation.x = Math.PI / 2;
    toy.add(m);
    return { m, y: 0.16 + tube * 0.95 + i * step, delay: 0.25 + i * 0.13 };
  });
  toy.position.y = GROUND_Y;
  root.add(toy);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      toy.rotation.y = t * 0.3;
      toy.rotation.z = Math.sin(t * 0.7) * 0.02;
      grow(base, easeOutBack(seg(t, 0, 0.5)));
      post.scale.y = Math.max(0.001, easeOutBack(seg(t, 0.12, 0.6)));
      for (const h of hoops) {
        const p = seg(t, h.delay, h.delay + 0.6);
        h.m.visible = p > 0;
        h.m.position.y = h.y + (1 - drop(p)) * 2.8;
      }
      const last = hoops[n - 1].delay + 0.35, p = seg(t, last, last + 0.6);
      cap.visible = p > 0;
      cap.position.y = height + 0.14 + (1 - drop(p)) * 2.4;
    },
  };
};

/** A spiral stair with a ball that hops up as each step swings into place. */
const spiral: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), stair = new THREE.Group();
  const n = valueCount(slide.stat!.value, 7, 14, 1.7);
  const rise = 0.17, turn = 0.46;
  const base = mesh(bag.add(puck(1.22, 0.12, 0.05)), plateMat(bag, th));
  const height = 0.12 + n * rise + 0.14;
  const post = mesh(bag.add(puck(0.13, height, 0.06, 32)), trimMat(bag, th, 0.4));
  stair.add(base, post);
  const geo = box(bag, 1.0, 0.13, 0.46, 0.05);
  geo.translate(0.56, 0, 0);
  const steps = Array.from({ length: n }, (_, i) => {
    const m = mesh(geo, glossy(bag, tone(slide.accent, lerp(-0.1, 0.16, i / (n - 1))), 0.36, th.finish));
    m.position.y = 0.12 + rise * (i + 0.5);
    stair.add(m);
    return { m, angle: -i * turn };
  });
  const r = 0.17;
  const ball = mesh(bag.add(new THREE.SphereGeometry(r, 36, 20)), trimMat(bag, th, 0.3));
  stair.add(ball);
  stair.position.y = GROUND_Y;
  root.add(stair);
  const pace = 1.35 / n;
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      stair.rotation.y = 0.9 + n * turn * 0.5 + t * 0.24;
      grow(base, easeOutBack(seg(t, 0, 0.45)));
      post.scale.y = Math.max(0.001, easeOutCubic(seg(t, 0.05, 0.9)));
      steps.forEach((s, i) => {
        const p = easeOutBack(seg(t, 0.2 + i * pace, 0.62 + i * pace));
        s.m.visible = p > 0;
        s.m.scale.set(Math.max(0.001, p), 1, 1);
        s.m.rotation.y = s.angle + (1 - p) * 0.7;
      });
      const at = clamp((t - 0.55) / pace, 0, n - 1), i = Math.floor(at), k = easeInOutCubic(at - i);
      const a = lerp(i, Math.min(n - 1, i + 1), k) * turn;
      ball.visible = t > 0.45;
      ball.scale.setScalar(Math.max(0.001, easeOutBack(seg(t, 0.45, 0.7))));
      ball.position.set(Math.cos(a) * 0.8, 0.12 + rise * (i + 1 + (i < n - 1 ? k : 0)) - 0.02 + r + Math.sin(Math.PI * k) * 0.2, Math.sin(a) * 0.8);
    },
  };
};

// ---------- percentage ----------

const ring: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), tilt = new THREE.Group();
  const pct = percentOf(slide.stat!);
  const arc = arcRing(bag, glossy(bag, slide.accent, 0.3, th.finish), 1.0, 0.235);
  arc.group.rotation.z = Math.PI / 2;
  arc.group.scale.x = -1;
  const dot = mesh(bag.add(new THREE.SphereGeometry(0.24, 32, 16)), trimMat(bag, th, 0.4));
  tilt.add(mesh(bag.add(new THREE.TorusGeometry(1.0, 0.19, 24, 128)), plateMat(bag, th, 0.6)), arc.group, dot);
  root.add(tilt);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      grow(tilt, lerp(0.6, 1, easeOutBack(seg(t, 0, 0.7))));
      tilt.rotation.x = lerp(-1.6, -0.86, easeOutCubic(seg(t, 0, 0.9)));
      tilt.position.y = 0.05 + Math.sin(t * 1.2) * 0.05;
      tilt.rotation.z = Math.sin(t * 0.5) * 0.1;
      root.rotation.y = Math.sin(t * 0.45) * 0.28;
      arc.set(pct * easeOutCubic(seg(t, 0.3, 1.9)));
      grow(dot, easeOutBack(seg(t, 0.2, 0.8)));
    },
  };
};

/** A glass capsule filled to the percentage. The liquid stays level while the tube sways. */
const tube: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), pill = new THREE.Group();
  const pct = percentOf(slide.stat!);
  const R = 0.66, L = 1.3;
  const shell = glass(bag, bag.add(new THREE.CapsuleGeometry(R, L, 14, 56)), th.light ? '#c4d0de' : '#ffffff', th.light ? '#7d8a9c' : '#ffffff');
  const inner = R - 0.07;
  const fill = liquid(bag, bag.add(new THREE.CapsuleGeometry(inner, L, 14, 56)), slide.accent, tone(slide.accent, 0.16));
  const bandGeo = bag.add(new THREE.TorusGeometry(R, 0.022, 14, 96));
  const trim = trimMat(bag, th, 0.35);
  const half = L / 2 + inner;
  const bands = [0.25, 0.5, 0.75].map(k => {
    const b = mesh(bandGeo, trim);
    b.rotation.x = Math.PI / 2;
    b.position.y = lerp(-half, half, k);
    pill.add(b);
    return b;
  });
  pill.add(fill.group, shell);
  root.add(pill);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      grow(pill, lerp(0.7, 1, easeOutBack(seg(t, 0, 0.7))));
      pill.position.y = 0.4 + Math.sin(t * 1.2) * 0.05;
      pill.rotation.z = -0.2 + Math.sin(t * 0.8) * 0.07;
      pill.rotation.x = 0.12;
      const k = easeOutCubic(seg(t, 0.3, 1.8));
      fill.set(lerp(-half - 0.02, half + 0.02, pct * k), 0.3 * Math.sin(t * 5.5) * Math.exp(-1.4 * Math.max(0, t - 0.5)) * seg(t, 0.2, 0.6) + Math.sin(t * 0.8 + 0.6) * 0.025);
      bands.forEach((b, i) => grow(b, easeOutBack(seg(t, 0.35 + i * 0.1, 0.85 + i * 0.1))));
    },
  };
};

/** A hundred tiles, one per percent. */
const tiles: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), board = new THREE.Group();
  const on = Math.round(percentOf(slide.stat!) * 100);
  const plate = mesh(box(bag, 2.62, 0.14, 2.62, 0.06), plateMat(bag, th, 0.7));
  board.add(plate);
  const geo = box(bag, 0.2, 0.16, 0.2, 0.045, 1);
  const field = (mat: THREE.Material, count: number) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    m.count = count;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    bag.add(m);
    board.add(m);
    return m;
  };
  const lit = field(glossy(bag, '#ffffff', 0.34, th.finish), on);
  const idle = field(bag.add(new THREE.MeshStandardMaterial({ color: th.light ? mix(th.plate, '#ffffff', 0.55) : mix(th.plate, '#ffffff', 0.14), roughness: 0.7 })), 100);
  idle.castShadow = false;
  const spot = (i: number): [number, number] => [(i % 10 - 4.5) * 0.243, (4.5 - Math.floor(i / 10)) * 0.243];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 100; i++) {
    const [x, z] = spot(i);
    if (i < on) lit.setColorAt(i, tone(slide.accent, Math.sin(i * 12.9) * 0.05 + (Math.floor(i / 10) / 9) * 0.1 - 0.03));
    idle.setMatrixAt(i, m4.makeTranslation(x, 0.09, z));
  }
  board.rotation.x = 0.72;
  root.add(board);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      grow(board, lerp(0.7, 1, easeOutBack(seg(t, 0, 0.6))));
      board.position.y = 0.1 + Math.sin(t * 1.1) * 0.03;
      root.rotation.y = -0.34 + Math.sin(t * 0.4) * 0.2;
      for (let i = 0; i < on; i++) {
        const [x, z] = spot(i), p = seg(t, 0.35 + i * 0.013, 0.8 + i * 0.013), k = p > 0 ? 1.04 : 0.001;
        lit.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(x, 0.155 + Math.sin(Math.PI * p) * 0.3, z));
      }
      lit.instanceMatrix.needsUpdate = true;
    },
  };
};

// ---------- top list ----------

const bars: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const hs = listHeights(slide.stat!, 0.45, 1.75);
  const pitch = 0.6, width = (hs.length - 1) * pitch;
  const plate = mesh(box(bag, width + 0.86, 0.1, 0.9, 0.05), plateMat(bag, th), false);
  plate.position.y = GROUND_Y + 0.05;
  set.add(plate);
  const columns = hs.map((h, i) => {
    const g = box(bag, 0.48, h, 0.48, 0.09);
    g.translate(0, h / 2, 0);
    const m = mesh(g, glossy(bag, th.palette[(slide.tone + i) % th.palette.length], 0.38, th.finish));
    m.position.set(-width / 2 + i * pitch, GROUND_Y + 0.1, 0);
    set.add(m);
    return m;
  });
  root.add(set);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = -0.4 + Math.sin(t * 0.5) * 0.1;
      columns.forEach((b, i) => {
        const p = seg(t, 0.2 + i * 0.13, 1.0 + i * 0.13);
        b.scale.y = Math.max(0.001, easeOutBack(p));
        b.visible = p > 0;
      });
    },
  };
};

/** First place in the middle, the rest stepping down to either side. */
const podium: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const hs = listHeights(slide.stat!, 0.35, 1.25);
  const side = [0, -1, 1, -2, 2];
  const columns = hs.map((h, i) => {
    const m = mesh(bag.add(puck(0.37, h, 0.09)), glossy(bag, th.palette[(slide.tone + i) % th.palette.length], 0.34, th.finish));
    m.position.set(side[i] * 0.7, GROUND_Y, Math.abs(side[i]) * 0.2 - 0.2);
    set.add(m);
    return { m, delay: 0.15 + (hs.length - 1 - i) * 0.14 };
  });
  const winner = mesh(bag.add(new THREE.SphereGeometry(0.27, 40, 24)), trimMat(bag, th, 0.3));
  winner.position.set(0, 0, -0.2);
  set.add(winner);
  root.add(set);
  const land = columns[0].delay + 0.5;
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = Math.sin(t * 0.45) * 0.24;
      for (const c of columns) {
        const p = seg(t, c.delay, c.delay + 0.75);
        c.m.visible = p > 0;
        c.m.scale.y = Math.max(0.001, easeOutBack(p));
      }
      const p = seg(t, land, land + 0.7);
      winner.visible = p > 0;
      winner.position.y = GROUND_Y + hs[0] + 0.26 + (1 - drop(p)) * 2.4;
    },
  };
};

/** One ball per item, sized by its value and packed together on the floor. */
const bubbles: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), set = new THREE.Group();
  const hs = listHeights(slide.stat!, 0.02, 0.98);
  const radii = hs.map(h => clamp(0.74 * Math.sqrt(h), 0.24, 0.74));
  const placed: { x: number; z: number; r: number }[] = [];
  const gap = (a: number, b: number) => 2 * Math.sqrt(a * b) + 0.02;
  for (const r of radii) {
    if (!placed.length) { placed.push({ x: 0, z: 0, r }); continue; }
    if (placed.length === 1) { placed.push({ x: gap(placed[0].r, r) * 0.94, z: gap(placed[0].r, r) * 0.34, r }); continue; }
    // Balls on a floor touch at 2√(ab) apart, so each new one sits against two already there.
    let best = { x: 0, z: 0, r }, score = Infinity;
    for (const a of placed) for (const b of placed) {
      if (a === b) continue;
      const da = gap(a.r, r), db = gap(b.r, r), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > da + db || d < Math.abs(da - db)) continue;
      const along = (da * da - db * db + d * d) / (2 * d), off = Math.sqrt(Math.max(0, da * da - along * along));
      const x = a.x + (dx * along - dz * off) / d, z = a.z + (dz * along + dx * off) / d;
      if (placed.some(p => Math.hypot(p.x - x, p.z - z) < gap(p.r, r) - 0.01)) continue;
      const s = Math.hypot(x, z) - z * 0.9;
      if (s < score) { score = s; best = { x, z, r }; }
    }
    placed.push(best);
  }
  const cx = placed.reduce((a, p) => a + p.x, 0) / (placed.length || 1), cz = placed.reduce((a, p) => a + p.z, 0) / (placed.length || 1);
  const balls = placed.map((p, i) => {
    const m = mesh(bag.add(new THREE.SphereGeometry(p.r, 48, 28)), glossy(bag, th.palette[(slide.tone + i) % th.palette.length], 0.24, th.finish));
    set.add(m);
    return { m, x: p.x - cx, z: p.z - cz, y: GROUND_Y + p.r, delay: 0.1 + i * 0.14 };
  });
  root.add(set);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      set.rotation.y = -0.1 + Math.sin(t * 0.4) * 0.22;
      for (const b of balls) {
        const p = seg(t, b.delay, b.delay + 0.75);
        b.m.position.set(b.x, b.y + (1 - drop(p)) * 2.6, b.z);
        grow(b.m, easeOutCubic(seg(t, b.delay, b.delay + 0.4)));
      }
    },
  };
};

// ---------- word ----------

const pill: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), body = new THREE.Group();
  body.add(mesh(bag.add(new THREE.CapsuleGeometry(0.56, 1.1, 16, 56)), glossy(bag, slide.accent, 0.3, th.finish)));
  body.rotation.z = 0.95;
  const next = th.palette[(slide.tone + 2) % th.palette.length];
  const moons = [
    { m: mesh(bag.add(new THREE.SphereGeometry(0.2, 32, 16)), trimMat(bag, th, 0.38)), r: 1.36, speed: 0.9, phase: 0, tilt: 0.35 },
    { m: mesh(bag.add(new THREE.SphereGeometry(0.13, 32, 16)), glossy(bag, next, 0.38, th.finish)), r: 1.2, speed: -1.25, phase: 2.2, tilt: -0.5 },
  ];
  root.add(body, ...moons.map(o => o.m));
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      grow(body, easeOutBack(seg(t, 0.05, 0.75)));
      body.position.y = 0.05 + Math.sin(t * 1.6) * 0.07;
      body.rotation.y = Math.sin(t * 0.7 - 0.9) * 0.5;
      moons.forEach(o => {
        const a = o.phase + t * o.speed, k = easeOutCubic(seg(t, 0.4, 1.2));
        o.m.position.set(Math.cos(a) * o.r * k, 0.05 + Math.sin(a) * o.r * o.tilt * k, Math.sin(a) * o.r * k);
        grow(o.m, k);
      });
    },
  };
};

export const initial = (stat: Stat) => (Array.from(stat.value.trim())[0] ?? '?').toUpperCase();

/** A toy block that tumbles in and lands with the word's first letter facing you. */
const letter: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group(), cube = new THREE.Group();
  const size = 1.62;
  const ink = onColor(slide.accent);
  const map = canvasTexture(bag, 512, 512, g => {
    g.fillStyle = slide.accent;
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = ink;
    g.globalAlpha = 0.9;
    g.lineWidth = 16;
    g.beginPath(); g.roundRect(62, 62, 388, 388, 46); g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.font = '760 300px ' + FONT.sans;
    const m = g.measureText(initial(slide.stat!));
    g.fillText(initial(slide.stat!), 256, 256 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  });
  const mat = glossy(bag, '#ffffff', 0.34, th.finish);
  mat.map = map;
  cube.add(mesh(box(bag, size, size, size, 0.16), mat));
  root.add(cube);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      const p = seg(t, 0, 0.85), turn = 1 - easeOutCubic(p);
      cube.position.y = GROUND_Y + size / 2 + (1 - drop(p)) * 3.4 + Math.sin(Math.min(1, turn * 1.3) * Math.PI) * 0.32;
      cube.rotation.set(-turn * Math.PI, 0, turn * Math.PI * 0.5);
      root.rotation.y = -0.42 + Math.sin(t * 0.45) * 0.24;
    },
  };
};

const speech: Maker = (slide, th) => {
  const bag = new Bag(), root = new THREE.Group();
  const bubble = (w: number, h: number, depth: number, tail: 1 | -1, color: string) => {
    const s = new THREE.Shape(), r = h * 0.42, x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y);
    const a = tail > 0 ? -x + r + 0.02 : x - r - 0.42;
    s.lineTo(a, -y);
    if (tail > 0) { s.lineTo(a - 0.08, -y - 0.36); s.lineTo(a + 0.42, -y); }
    else { s.lineTo(a + 0.5, -y - 0.3); s.lineTo(a + 0.42, -y); }
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    const geo = bag.add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.1, bevelSegments: 8, curveSegments: 20 }));
    geo.translate(0, 0, -depth / 2);
    return mesh(geo, glossy(bag, color, 0.32, th.finish));
  };
  const front = new THREE.Group(), back = new THREE.Group();
  front.add(bubble(1.9, 1.24, 0.3, 1, slide.accent));
  back.add(bubble(1.15, 0.78, 0.22, -1, th.palette[(slide.tone + 2) % th.palette.length]));
  const dotGeo = bag.add(new THREE.SphereGeometry(0.15, 32, 20)), dotMat = trimMat(bag, th, 0.34);
  const dots = [-1, 0, 1].map(i => {
    const d = mesh(dotGeo, dotMat);
    d.position.set(i * 0.47, 0, 0.27);
    front.add(d);
    return d;
  });
  root.add(front, back);
  return {
    root, dispose: () => bag.dispose(),
    update(t) {
      grow(front, easeOutBack(seg(t, 0.05, 0.7)));
      front.position.set(-0.22, 0.1 + Math.sin(t * 1.4) * 0.05, 0.15);
      front.rotation.y = 0.3 + Math.sin(t * 0.6) * 0.12;
      grow(back, easeOutBack(seg(t, 0.4, 1.0)));
      back.position.set(0.84, 0.98 + Math.sin(t * 1.4 + 1.2) * 0.06, -0.5);
      back.rotation.y = 0.12 + Math.sin(t * 0.6 + 0.8) * 0.12;
      dots.forEach((d, i) => {
        grow(d, easeOutBack(seg(t, 0.6 + i * 0.14, 1.0 + i * 0.14)));
        d.position.y = Math.max(0, Math.sin(t * 4.2 - i * 0.7)) * 0.1;
      });
    },
  };
};

export const MODERN = { blocks, marbles, rings, spiral, ring, tube, tiles, bars, podium, bubbles, pill, letter, speech };
