import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Wrap } from '../model';
import { themeOf, type Theme } from '../theme';
import { AmbientLayer } from './ambient';
import { composeText, drawText, paintBackground, paintClassicFrame, type Placed } from './paint';
import { buildScene, GROUND_Y, type Built } from './scenes';
import { buildSlides, DIMS, easeInBack, easeInOutCubic, easeOutCubic, easeOutQuart, locate, restTime, seg, startOf, totalDuration, type Box, type Layout, type Slide } from './timeline';

/** Seconds a Classic page takes to arrive or leave, and how long its contents wait for it. */
const TURN = 0.75, WAIT_ARRIVE = 0.34, WAIT_LEAVE = 0.24;
/** Seconds a Modern slide takes to pack itself away. */
const EXIT = 0.42;
const FILL_W = 0.86, FILL_H = 0.9;
const VIEW = new THREE.Vector3(0, 0.36, 1).normalize();
const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3().crossVectors(VIEW, RIGHT);

interface Framing { target: THREE.Vector3; distance: number }

/**
 * Draws one frame of a wrap into a 2D canvas: background, then the 3D object (rendered by an
 * offscreen WebGL canvas), then the type. The live deck and the video exporter both call this,
 * so what you scrub is exactly what gets encoded.
 */
export class WrapRenderer {
  canvas: HTMLCanvasElement;
  /** Reduced motion: slides fade in already at rest instead of assembling. */
  calm = false;
  /** Called when something outside the wrap changes how it draws, such as a font arriving. */
  onStale: (() => void) | null = null;
  private ctx: CanvasRenderingContext2D;
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private holder = new THREE.Group();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  private tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
  private hemi = new THREE.HemisphereLight('#ffffff', '#202024', 0.5);
  private key = new THREE.DirectionalLight('#ffffff', 2.2);
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  private env: THREE.WebGLRenderTarget;
  /** Built scenes, oldest first. Kept a while after they leave the wrap so typing and undo don't rebuild or recompile. */
  private scenes = new Map<string, Built>();
  private points = new WeakMap<Built, Float32Array>();
  private framings = new WeakMap<Built, Framing & { box: string }>();
  private backgrounds = new Map<string, HTMLCanvasElement>();
  private masks = new Map<string, HTMLCanvasElement>();
  private placed = new WeakMap<Slide, Placed>();
  private held: { slide: Slide; canvas: HTMLCanvasElement } | null = null;
  private wrap: Wrap | null = null;
  private lit = '';
  private ambient: AmbientLayer;
  private starts: number[] = [];
  slides: Slide[] = [];
  duration = 0;
  private pxW = 1;
  private pxH = 1;

  constructor(canvas: HTMLCanvasElement = document.createElement('canvas')) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.gl = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.gl.setClearColor(0x000000, 0);
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.localClippingEnabled = true;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.setPixelRatio(1);
    this.gl.setScissorTest(true);
    const pm = new THREE.PMREMGenerator(this.gl), room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04);
    room.dispose();
    pm.dispose();
    this.scene.environment = this.env.texture;
    this.key.position.set(3, 7, 4.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.radius = 6;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.03;
    Object.assign(this.key.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 20 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.45 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = GROUND_Y;
    this.ground.receiveShadow = true;
    this.scene.add(this.hemi, this.key, this.ground, this.holder);
    this.ambient = new AmbientLayer(this.env.texture);
    document.fonts.addEventListener('loadingdone', this.fontsChanged);
  }

  private fontsChanged = () => {
    this.placed = new WeakMap();
    this.held = null;
    this.onStale?.();
  };

  /** Points the renderer at another canvas, so the preview and the full-screen deck share one GPU context. */
  attach(canvas: HTMLCanvasElement) {
    if (canvas === this.canvas) return;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.pxW = this.pxH = 0;
  }

  setWrap(wrap: Wrap) {
    if (wrap === this.wrap) return;
    this.wrap = wrap;
    this.slides = buildSlides(wrap);
    this.duration = totalDuration(this.slides);
    this.starts = this.slides.map((_, i) => startOf(this.slides, i));
    const theme = themeOf(wrap);
    this.ambient.set(theme.ambient, theme.ambientColors);
  }

  private light(theme: Theme) {
    if (this.lit === theme.key) return;
    this.lit = theme.key;
    const classic = theme.kind === 'classic';
    const light = theme.kind === 'modern' && theme.light;
    this.hemi.color.set(classic ? '#fff0d4' : '#ffffff');
    this.hemi.groundColor.set(classic ? '#3a160c' : theme.plate);
    this.hemi.intensity = classic ? 0.55 : 0.5;
    this.key.color.set(classic ? '#ffe3b8' : '#ffffff');
    this.key.intensity = classic ? 2.4 : 1.9;
    this.key.position.set(classic ? -3 : 3, 7, 4.5);
    this.scene.environmentIntensity = classic ? 0.9 : 0.6;
    this.ground.material.color.set(classic ? '#1e0a04' : '#000000');
    this.ground.material.opacity = classic ? 0.42 : light ? 0.24 : 0.5;
  }

  /** Output size in device pixels; the logical layout always uses the format's design size. */
  resize(pxW: number, pxH: number) {
    pxW = Math.max(2, Math.round(pxW)); pxH = Math.max(2, Math.round(pxH));
    if (pxW === this.pxW && pxH === this.pxH) return;
    this.pxW = pxW; this.pxH = pxH;
    this.canvas.width = pxW; this.canvas.height = pxH;
    this.gl.setSize(pxW, pxH, false);
    this.backgrounds.clear();
    this.held = null;
  }

  get dims() { return DIMS[this.wrap!.format]; }

  renderTime(time: number) {
    const { index, local } = locate(this.slides, time);
    this.renderSlide(index, local);
    return index;
  }

  renderSlide(index: number, t: number) {
    const wrap = this.wrap!, slide = this.slides[index];
    if (!slide) return;
    const { L } = this.place(slide);
    const prev = this.slides[index - 1];
    const { ctx } = this;
    // The canvas is rounded to whole pixels, so its two scales can differ by a hair; using one would leave a bare edge.
    ctx.setTransform(this.pxW / L.W, 0, 0, this.pxH / L.H, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const at = this.starts[index] + t;

    if (this.calm) {
      this.paintBase(ctx, slide, 1);
      this.paintAmbient(ctx, L, 2, this.airy(slide));
      this.paintContent(ctx, index, restTime(slide), easeOutCubic(seg(t, 0, 0.4)));
      return;
    }

    if (wrap.style === 'modern') {
      const cross = prev ? 1 - seg(t, 0, 0.5) : 0;
      this.paintBase(ctx, slide, 1);
      if (cross > 0) this.paintBase(ctx, prev, cross);
      this.paintAmbient(ctx, L, at, 1);
      this.paintContent(ctx, index, t);
      return;
    }

    // Classic is a stack of parchment on a wooden desk: a page slides in over the wood, or off it.
    const turning = !!prev && t < TURN, over = turning && prev.ground !== slide.ground;
    if (!turning) {
      this.paintBase(ctx, slide, 1);
      this.paintAmbient(ctx, L, at, this.airy(slide));
      this.paintContent(ctx, index, t);
    } else if (!over) {
      const k = easeInOutCubic(seg(t, 0, TURN * 0.7));
      this.paintBase(ctx, slide, 1);
      this.paintAmbient(ctx, L, at, this.airy(slide));
      this.paintHeld(ctx, index - 1, 1 - k);
      this.paintContent(ctx, index, t, k);
    } else if (slide.ground === 'paper') {
      const away = 1 - easeOutQuart(seg(t, 0, TURN));
      this.paintBase(ctx, prev, 1);
      this.paintAmbient(ctx, L, at, this.airy(prev));
      this.paintHeld(ctx, index - 1, 1);
      this.page(ctx, L, away, 1, () => { this.paintBase(ctx, slide, 1); this.paintContent(ctx, index, t); });
    } else {
      const away = easeInOutCubic(seg(t, 0, TURN * 0.92));
      this.paintBase(ctx, slide, 1);
      this.paintAmbient(ctx, L, at, this.airy(slide));
      this.paintContent(ctx, index, t);
      if (away < 1) this.page(ctx, L, away, -1, () => { this.paintBase(ctx, prev, 1); this.paintHeld(ctx, index - 1, 1); });
    }
  }

  /** Does ahead of time what the next slide would otherwise do on its first frame: build, upload and compile. */
  prepare(index: number) {
    const slide = this.slides[index], classic = this.wrap!.style === 'classic';
    if (!slide) return;
    this.background(slide);
    if (!this.scenes.has(slide.key)) {
      const built = this.sceneFor(slide);
      this.draw3D(built, restTime(slide), { x: 0, y: 0, w: 8, h: 8 }, 8, 8);
    }
    if (classic && index > 0 && !this.calm) this.hold(index - 1);
  }

  /** Draws one slide's object on a clear ground, for pickers. Leaves the preview as it is. */
  still(target: HTMLCanvasElement, wrap: Wrap, slide: Slide) {
    const w = Math.min(target.width, this.gl.domElement.width), h = Math.min(target.height, this.gl.domElement.height);
    const built = this.sceneFor(slide, wrap);
    this.light(themeOf(wrap));
    this.holder.scale.setScalar(1);
    this.holder.position.y = this.holder.rotation.y = 0;
    this.draw3D(built, restTime(slide), { x: 0, y: 0, w, h }, w, h);
    const g = target.getContext('2d')!;
    g.clearRect(0, 0, target.width, target.height);
    g.drawImage(this.gl.domElement, 0, this.gl.domElement.height - h, w, h, 0, 0, target.width, target.height);
  }

  // ---------- layers ----------

  private airy(s: Slide) { return this.wrap!.style === 'modern' || s.ground === 'wood' ? 1 : 0; }

  private paintBase(ctx: CanvasRenderingContext2D, slide: Slide, alpha: number) {
    const { L } = this.place(slide);
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * alpha;
    ctx.drawImage(this.background(slide), 0, 0, L.W, L.H);
    ctx.globalAlpha = before;
  }

  private paintAmbient(ctx: CanvasRenderingContext2D, L: Layout, time: number, alpha: number) {
    if (!this.ambient.active || alpha <= 0) return;
    this.ambient.update(time, L.W / L.H, this.textMask(L));
    this.gl.setViewport(0, 0, this.pxW, this.pxH);
    this.gl.setScissor(0, 0, this.pxW, this.pxH);
    this.gl.render(this.ambient.scene, this.ambient.camera);
    ctx.drawImage(this.gl.domElement, 0, 0, L.W, L.H);
  }

  /** The object, the type and Classic's brass frame: everything that belongs to the slide itself. */
  private paintContent(ctx: CanvasRenderingContext2D, index: number, time: number, alpha = 1) {
    const wrap = this.wrap!, slide = this.slides[index], place = this.place(slide), { L, obj } = place;
    const prev = this.slides[index - 1], modern = wrap.style === 'modern';
    const waits = !this.calm && !modern && prev && prev.ground !== slide.ground;
    const t = waits ? Math.max(0, time - (slide.ground === 'paper' ? WAIT_ARRIVE : WAIT_LEAVE)) : time;
    const leaving = modern && !this.calm && index < this.slides.length - 1 ? seg(t, slide.duration - EXIT, slide.duration - 0.03) : 0;

    const built = this.sceneFor(slide);
    this.light(themeOf(wrap));
    const shrink = Math.max(0.001, 1 - easeInBack(leaving));
    this.holder.scale.setScalar(shrink);
    this.holder.position.y = (1 - shrink) * (GROUND_Y + 0.9);
    this.holder.rotation.y = leaving * leaving * 0.7;
    // Only the part of the frame the object and its shadow can reach is rendered.
    const x = L.vAlign === 'center' ? Math.max(0, obj.x - 230) : 0, y1 = Math.min(L.H, obj.y + obj.h + 110);
    const region = { x, y: 0, w: L.W - x, h: y1 };
    const sx = this.pxW / L.W, sy = this.pxH / L.H, rw = Math.ceil(region.w * sx), rh = Math.ceil(region.h * sy);
    this.draw3D(built, t, obj, rw, rh, region, L);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.save();
    ctx.globalAlpha *= easeOutCubic(seg(t, 0, 0.25));
    ctx.drawImage(this.gl.domElement, 0, this.pxH - rh, rw, rh, region.x, region.y, rw / sx, rh / sy);
    ctx.restore();
    drawText(ctx, place, wrap.style, t, leaving);
    if (!modern) paintClassicFrame(ctx, wrap, L, slide.ground);
    ctx.restore();
  }

  /** A slide's finished contents, kept as one picture while its page turns. */
  private hold(index: number) {
    const slide = this.slides[index];
    if (this.held?.slide === slide) return this.held.canvas;
    const canvas = this.held?.canvas ?? document.createElement('canvas');
    if (canvas.width !== this.pxW || canvas.height !== this.pxH) { canvas.width = this.pxW; canvas.height = this.pxH; }
    const g = canvas.getContext('2d')!, { L } = this.place(slide);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.pxW, this.pxH);
    g.setTransform(this.pxW / L.W, 0, 0, this.pxH / L.H, 0, 0);
    this.paintContent(g, index, slide.duration);
    this.held = { slide, canvas };
    return canvas;
  }

  private paintHeld(ctx: CanvasRenderingContext2D, index: number, alpha: number) {
    const { L } = this.place(this.slides[index]);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(this.hold(index), 0, 0, L.W, L.H);
    ctx.restore();
  }

  /** Draws a sheet part way through sliding off to one side (`side` 1 is right), with the shadow it casts ahead of it. */
  private page(ctx: CanvasRenderingContext2D, L: Layout, away: number, side: 1 | -1, draw: () => void) {
    ctx.save();
    ctx.translate(L.W / 2 + side * away * L.W * 1.18, L.H * (1 + away * 0.05));
    ctx.rotate(side * away * 0.1);
    ctx.translate(-L.W / 2, -L.H);
    const reach = 90, edge = side > 0 ? 0 : L.W;
    const g = ctx.createLinearGradient(edge, 0, edge - side * reach, 0);
    g.addColorStop(0, 'rgba(18,5,2,0.55)'); g.addColorStop(0.35, 'rgba(18,5,2,0.2)'); g.addColorStop(1, 'rgba(18,5,2,0)');
    ctx.fillStyle = g;
    ctx.fillRect(side > 0 ? -reach : L.W, 0, reach, L.H);
    draw();
    ctx.restore();
  }

  // ---------- 3D ----------

  private sceneFor(slide: Slide, wrap = this.wrap!) {
    let built = this.scenes.get(slide.key);
    if (built) this.scenes.delete(slide.key);
    else built = buildScene(wrap, slide);
    this.scenes.set(slide.key, built);
    for (const [key, old] of this.scenes) {
      if (this.scenes.size <= 28) break;
      if (this.slides.some(s => s.key === key) || old.root.parent) continue;
      old.dispose();
      this.scenes.delete(key);
    }
    return built;
  }

  private show(built: Built) {
    if (built.root.parent === this.holder) return;
    this.holder.clear();
    this.holder.add(built.root);
  }

  /**
   * Renders the object into the bottom-left of the GL canvas. `box` is where it should sit in the slide,
   * `region` the part of the slide being rendered; without a slide the two are the same.
   */
  private draw3D(built: Built, t: number, box: Box, w: number, h: number, region: Box = box, L?: Layout) {
    this.show(built);
    const W = L?.W ?? box.w, H = L?.H ?? box.h, cam = this.camera, f = this.frame(built, box, H);
    built.update(t); // after framing, which poses the object to measure it
    cam.aspect = W / H;
    cam.position.copy(f.target).addScaledVector(VIEW, f.distance);
    cam.near = Math.max(0.1, f.distance - 10); cam.far = f.distance + 20;
    cam.lookAt(f.target);
    cam.setViewOffset(W, H, W / 2 - (box.x + box.w / 2) + region.x, H / 2 - (box.y + box.h / 2) + region.y, region.w, region.h);
    this.gl.setViewport(0, 0, w, h);
    this.gl.setScissor(0, 0, w, h);
    this.gl.render(this.scene, cam);
  }

  /** Vertices of the scene at rest and as it turns, so framing follows what is really there. */
  private outline(built: Built) {
    let out = this.points.get(built);
    if (out) return out;
    const list: number[] = [], v = new THREE.Vector3(), m = new THREE.Matrix4();
    const { scale, position, rotation } = this.holder;
    const keep = [scale.x, position.y, rotation.y];
    scale.setScalar(1); position.y = rotation.y = 0;
    this.show(built);
    for (const t of [2.4, 3.2, 4, 5, 6.2]) {
      built.update(t);
      built.root.updateWorldMatrix(true, true);
      built.root.traverseVisible(o => {
        if (!(o instanceof THREE.Mesh) || o.renderOrder > 2) return;
        const pos = o.geometry.attributes.position as THREE.BufferAttribute, inst = o instanceof THREE.InstancedMesh ? o : null;
        const samples = Math.min(pos.count, inst ? 12 : 220);
        for (let k = 0; k < (inst ? inst.count : 1); k++) {
          if (inst) { inst.getMatrixAt(k, m); m.premultiply(o.matrixWorld); }
          for (let i = 0; i < samples; i++) {
            v.fromBufferAttribute(pos, (i * 7919) % pos.count).applyMatrix4(inst ? m : o.matrixWorld);
            list.push(v.x, v.y, v.z);
          }
        }
      });
    }
    scale.setScalar(keep[0]); position.y = keep[1]; rotation.y = keep[2];
    out = new Float32Array(list);
    this.points.set(built, out);
    return out;
  }

  /** Centres the object in its box and moves the camera until it fills it, whatever its proportions. */
  private frame(built: Built, box: Box, H: number): Framing {
    const key = box.w + 'x' + box.h + '/' + H, hit = this.framings.get(built);
    if (hit?.box === key) return hit;
    const pts = this.outline(built), target = new THREE.Vector3(0, 0, 0), px = (2 * this.tan) / H;
    let distance = 10;
    for (let pass = 0; pass < 7; pass++) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < pts.length; i += 3) {
        const x = pts[i] - target.x, y = pts[i + 1] - target.y, z = pts[i + 2] - target.z;
        const depth = distance - (y * VIEW.y + z * VIEW.z);
        const sx = x / depth / px, sy = (y * UP.y + z * UP.z) / depth / px;
        if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
      }
      target.addScaledVector(RIGHT, ((x0 + x1) / 2) * px * distance).addScaledVector(UP, ((y0 + y1) / 2) * px * distance);
      distance *= Math.max((x1 - x0) / (box.w * FILL_W), (y1 - y0) / (box.h * FILL_H));
    }
    const f = { target, distance, box: key };
    this.framings.set(built, f);
    return f;
  }

  // ---------- caches ----------

  private place(slide: Slide) {
    let p = this.placed.get(slide);
    if (!p) { p = composeText(this.ctx, this.wrap!, slide); this.placed.set(slide, p); }
    return p;
  }

  /** Backgrounds don't move, so each is painted once. Only the few around the current slide are kept. */
  private background(slide: Slide) {
    const { L, obj } = this.place(slide);
    const key = [themeOf(this.wrap!).key, slide.accent, slide.ground, obj.x, Math.round(obj.y), obj.w, Math.round(obj.h), L.W].join('|');
    let c = this.backgrounds.get(key);
    if (c) this.backgrounds.delete(key);
    else {
      const old = this.backgrounds.size >= 4 ? this.backgrounds.entries().next().value : undefined;
      if (old) this.backgrounds.delete(old[0]);
      c = old?.[1] ?? document.createElement('canvas');
      if (c.width !== this.pxW || c.height !== this.pxH) { c.width = this.pxW; c.height = this.pxH; }
      const g = c.getContext('2d')!;
      g.setTransform(this.pxW / L.W, 0, 0, this.pxH / L.H, 0, 0);
      paintBackground(g, this.wrap!, slide, { ...L, obj });
    }
    this.backgrounds.set(key, c);
    return c;
  }

  /** A feathered shape over the text area, so drifting particles thin out behind the words. */
  private textMask(L: Layout) {
    const { x, y, w, h } = L.text;
    const key = [x, y, w, h, L.W, L.H].join('|');
    let c = this.masks.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.round(L.W / 4); c.height = Math.round(L.H / 4);
      const g = c.getContext('2d')!;
      const k = c.width / L.W, pad = 70;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.filter = 'blur(' + (36 * k).toFixed(1) + 'px)';
      g.fillStyle = 'rgba(0,0,0,0.8)';
      g.fillRect(x - pad / 2, y - pad / 2, w + pad, h + pad);
      this.masks.set(key, c);
    }
    return c;
  }

  dispose() {
    document.fonts.removeEventListener('loadingdone', this.fontsChanged);
    this.holder.clear();
    for (const b of this.scenes.values()) b.dispose();
    this.scenes.clear();
    this.backgrounds.clear();
    this.masks.clear();
    this.held = null;
    this.ambient.dispose();
    this.env.dispose();
    this.key.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
