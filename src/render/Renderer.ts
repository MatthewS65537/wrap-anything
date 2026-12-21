import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Wrap } from '../model';
import { themeOf } from '../theme';
import { AmbientLayer } from './ambient';
import { contentAlpha, paintBackground, paintClassicFrame, paintText } from './paint';
import { buildScene, GROUND_Y, type Built } from './scenes';
import { buildSlides, DIMS, layoutFor, locate, seg, startOf, totalDuration, type Layout, type Slide } from './timeline';

/**
 * Draws one frame of a wrap into a 2D canvas: background, then the 3D object (rendered by an
 * offscreen WebGL canvas), then the type. The live deck and the video exporter both call this,
 * so what you scrub is exactly what gets encoded.
 */
export class WrapRenderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  private hemi = new THREE.HemisphereLight('#ffffff', '#202024', 0.5);
  private key = new THREE.DirectionalLight('#ffffff', 2.2);
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  private env: THREE.Texture;
  private cache = new Map<string, Built>();
  private bgCache = new Map<string, HTMLCanvasElement>();
  private maskCache = new Map<string, HTMLCanvasElement>();
  private current: Built | null = null;
  private wrap: Wrap | null = null;
  private themeKey = '';
  private ambient: AmbientLayer;
  private starts: number[] = [];
  slides: Slide[] = [];
  duration = 0;
  private pxW = 1;
  private pxH = 1;

  constructor(canvas: HTMLCanvasElement = document.createElement('canvas')) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    const glCanvas = document.createElement('canvas');
    this.gl = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.gl.setClearColor(0x000000, 0);
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(this.gl);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.scene.environment = this.env;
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
    this.scene.add(this.hemi, this.key, this.ground);
    this.ambient = new AmbientLayer(this.env);
  }

  setWrap(wrap: Wrap) {
    const theme = themeOf(wrap);
    const styleChanged = this.themeKey !== theme.key;
    this.themeKey = theme.key;
    this.wrap = wrap;
    this.slides = buildSlides(wrap);
    this.duration = totalDuration(this.slides);
    this.starts = this.slides.map((_, i) => startOf(this.slides, i));
    this.ambient.set(theme.ambient, theme.ambientColors);
    const keep = new Set(this.slides.map(s => s.key));
    for (const [k, b] of this.cache) if (!keep.has(k)) { if (this.current === b) this.detach(); b.dispose(); this.cache.delete(k); }
    if (styleChanged) this.applyStyle();
  }

  private applyStyle() {
    const theme = themeOf(this.wrap!);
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
    this.gl.setPixelRatio(1);
    this.gl.setSize(pxW, pxH, false);
  }

  get dims() { return DIMS[this.wrap!.format]; }

  renderTime(time: number) {
    const { index, local } = locate(this.slides, time);
    this.renderSlide(index, local);
    return index;
  }

  private sceneFor(slide: Slide) {
    let b = this.cache.get(slide.key);
    if (!b) { b = buildScene(this.wrap!, slide); this.cache.set(slide.key, b); }
    return b;
  }

  private detach() {
    if (this.current) this.scene.remove(this.current.root);
    this.current = null;
  }

  renderSlide(index: number, t: number) {
    const wrap = this.wrap!;
    const slide = this.slides[index];
    if (!slide) return;
    const L = layoutFor(wrap.format, slide.kind, slide.stat?.kind);
    const scale = this.pxW / L.W;
    const ctx = this.ctx;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.background(slide, L), 0, 0);
    const prev = this.slides[index - 1];
    const cross = 1 - seg(t, 0, 0.5);
    if (prev && cross > 0) {
      ctx.globalAlpha = cross;
      ctx.drawImage(this.background(prev, layoutFor(wrap.format, prev.kind, prev.stat?.kind)), 0, 0);
      ctx.globalAlpha = 1;
    }
    const onWood = (s: Slide) => (wrap.style === 'modern' || s.ground === 'wood' ? 1 : 0);
    const atmosphere = prev && cross > 0 ? onWood(slide) * (1 - cross) + onWood(prev) * cross : onWood(slide);
    if (this.ambient.active && atmosphere > 0) {
      this.ambient.update(this.starts[index] + t, L.W / L.H, this.textMask(L));
      this.gl.render(this.ambient.scene, this.ambient.camera);
      ctx.globalAlpha = atmosphere;
      ctx.drawImage(this.gl.domElement, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const alpha = contentAlpha(t, slide.duration, index === this.slides.length - 1);
    const built = this.sceneFor(slide);
    if (this.current !== built) { this.detach(); this.scene.add(built.root); this.current = built; }
    built.update(t);
    this.frameCamera(L, built);
    this.gl.render(this.scene, this.camera);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.gl.domElement, 0, 0);
    ctx.restore();

    paintText({ ctx, wrap, slide, slides: this.slides, L, t, alpha });
    if (wrap.style === 'classic') {
      paintClassicFrame(ctx, wrap, L, slide.ground);
      if (prev && prev.ground !== slide.ground && cross > 0) {
        ctx.save(); ctx.globalAlpha = cross; paintClassicFrame(ctx, wrap, L, prev.ground); ctx.restore();
      }
    }
  }

  /** Backgrounds are static per slide, so each is painted once per size and reused every frame. */
  private background(slide: Slide, L: Layout) {
    const key = [this.themeKey, slide.accent, slide.ground, L.obj.x, L.obj.y, L.obj.w, L.obj.h, this.pxW, this.pxH].join('|');
    let c = this.bgCache.get(key);
    if (!c) {
      if (this.bgCache.size > 24) this.bgCache.clear();
      c = document.createElement('canvas');
      c.width = this.pxW; c.height = this.pxH;
      const g = c.getContext('2d')!;
      g.setTransform(this.pxW / L.W, 0, 0, this.pxW / L.W, 0, 0);
      paintBackground(g, this.wrap!, slide, L);
      this.bgCache.set(key, c);
    }
    return c;
  }

  /** A feathered shape over the text area, so drifting particles thin out behind the words. */
  private textMask(L: Layout) {
    const { x, y, w, h } = L.text;
    const key = [x, y, w, h, L.W, L.H].join('|');
    let c = this.maskCache.get(key);
    if (!c) {
      if (this.maskCache.size > 12) this.maskCache.clear();
      c = document.createElement('canvas');
      c.width = Math.round(L.W / 4); c.height = Math.round(L.H / 4);
      const g = c.getContext('2d')!;
      const k = c.width / L.W, pad = 70;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.filter = 'blur(' + (36 * k).toFixed(1) + 'px)';
      g.fillStyle = 'rgba(0,0,0,0.8)';
      g.fillRect(x - pad / 2, y - pad / 2, w + pad, h + pad);
      this.maskCache.set(key, c);
    }
    return c;
  }

  private frameCamera(L: Layout, b: Built) {
    const { W, H, obj } = L;
    const cam = this.camera;
    cam.aspect = W / H;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const k = 0.84;
    const d = (b.fit * H) / (2 * tan * k * Math.min(obj.w, obj.h));
    const target = new THREE.Vector3(0, GROUND_Y + b.centerY, 0);
    const dir = new THREE.Vector3(0, 0.36, 1).normalize();
    cam.position.copy(target).addScaledVector(dir, d);
    cam.near = Math.max(0.1, d - 10); cam.far = d + 20;
    cam.lookAt(target);
    const cx = obj.x + obj.w / 2, cy = obj.y + obj.h / 2;
    const sx = this.pxW / W;
    cam.setViewOffset(this.pxW, this.pxH, (W / 2 - cx) * sx, (H / 2 - cy) * sx, this.pxW, this.pxH);
    cam.updateProjectionMatrix();
  }

  dispose() {
    this.detach();
    for (const b of this.cache.values()) b.dispose();
    this.cache.clear();
    this.bgCache.clear();
    this.maskCache.clear();
    this.ambient.dispose();
    this.env.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
