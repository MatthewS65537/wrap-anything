import * as THREE from 'three';
import type { Ambient as Kind } from '../theme';

/**
 * Seasonal atmosphere behind the 3D object: snow, confetti, hearts, lanterns, embers or leaves.
 * It lives in its own scene with a fixed camera so it drifts continuously across slide changes,
 * and every position is a pure function of time so the preview and the exported video match.
 */

interface Spec {
  count: number;
  size: [number, number];
  speed: [number, number];
  /** +1 rises, -1 falls. */
  dir: 1 | -1;
  sway: number;
  tumble: number;
  flicker?: number;
}

const SPECS: Record<Exclude<Kind, 'none'>, Spec> = {
  snow: { count: 120, size: [0.035, 0.085], speed: [0.28, 0.6], dir: -1, sway: 0.22, tumble: 0 },
  confetti: { count: 90, size: [0.08, 0.13], speed: [0.45, 0.85], dir: -1, sway: 0.3, tumble: 2.6 },
  hearts: { count: 28, size: [0.09, 0.17], speed: [0.22, 0.42], dir: 1, sway: 0.18, tumble: 0.7 },
  lanterns: { count: 16, size: [0.32, 0.5], speed: [0.14, 0.26], dir: 1, sway: 0.08, tumble: 0 },
  embers: { count: 70, size: [0.05, 0.12], speed: [0.25, 0.55], dir: 1, sway: 0.2, tumble: 0, flicker: 0.45 },
  leaves: { count: 34, size: [0.12, 0.2], speed: [0.3, 0.5], dir: -1, sway: 0.55, tumble: 1.4 },
};

const NEAR = 5, FAR = 15, FOV = 30;

function hash(i: number, k: number) {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function spriteTexture(draw: (g: CanvasRenderingContext2D, s: number) => void, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const softDisc = () => spriteTexture((g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});

const glowDisc = () => spriteTexture((g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.75)'); r.addColorStop(0.45, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});

/** A paper lantern: warm halo, ribbed red body, gold caps and a tassel. Tinted per instance. */
const lanternTexture = () => spriteTexture((g, s) => {
  const cx = s / 2;
  const halo = g.createRadialGradient(cx, s * 0.46, 0, cx, s * 0.46, s * 0.5);
  halo.addColorStop(0, 'rgba(255,150,80,0.55)'); halo.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = halo; g.fillRect(0, 0, s, s);
  const bw = s * 0.27, bh = s * 0.21, by = s * 0.46;
  const body = g.createRadialGradient(cx - bw * 0.2, by - bh * 0.3, 2, cx, by, bw * 1.1);
  body.addColorStop(0, '#ffd08a'); body.addColorStop(0.45, '#f0442c'); body.addColorStop(1, '#a3121c');
  g.fillStyle = body;
  g.beginPath(); g.ellipse(cx, by, bw, bh, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(120,10,10,0.45)'; g.lineWidth = s * 0.008;
  for (const k of [-0.62, -0.25, 0.25, 0.62]) { g.beginPath(); g.ellipse(cx, by, Math.abs(k) * bw, bh, 0, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#f2c14e';
  g.fillRect(cx - bw * 0.48, by - bh - s * 0.03, bw * 0.96, s * 0.04);
  g.fillRect(cx - bw * 0.48, by + bh - s * 0.012, bw * 0.96, s * 0.04);
  g.fillRect(cx - s * 0.006, by - bh - s * 0.1, s * 0.012, s * 0.07);
  g.fillStyle = '#e8382c';
  g.fillRect(cx - s * 0.018, by + bh + s * 0.03, s * 0.036, s * 0.12);
}, 256);

function heartGeometry() {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.5);
  sh.bezierCurveTo(-0.15, -0.32, -0.6, -0.12, -0.6, 0.18);
  sh.bezierCurveTo(-0.6, 0.45, -0.3, 0.6, 0, 0.34);
  sh.bezierCurveTo(0.3, 0.6, 0.6, 0.45, 0.6, 0.18);
  sh.bezierCurveTo(0.6, -0.12, 0.15, -0.32, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 4, curveSegments: 18 });
  g.center();
  return g;
}

function leafGeometry() {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.55);
  sh.quadraticCurveTo(0.5, -0.2, 0.08, 0.5);
  sh.lineTo(0, 0.6);
  sh.lineTo(-0.08, 0.5);
  sh.quadraticCurveTo(-0.5, -0.2, 0, -0.55);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 10 });
  g.center();
  return g;
}

interface P { u: number; z: number; size: number; speed: number; phase: number; freq: number; spin: THREE.Vector3; offset: number }

export class AmbientLayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
  private mesh: THREE.InstancedMesh | null = null;
  private disposables: { dispose(): void }[] = [];
  private spec: Spec | null = null;
  private parts: P[] = [];
  private key = '';
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private veil: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private veils = new Map<HTMLCanvasElement, THREE.CanvasTexture>();

  constructor(env: THREE.Texture) {
    // Thins particles behind the text: a screen-sized quad that scales what is already drawn by (1 - its alpha).
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.veil.renderOrder = 10;
    this.veil.position.z = -1;
    this.veil.frustumCulled = false;
    this.camera.add(this.veil);
    this.scene.add(this.camera);
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.7;
    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(2, 4, 3);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#303036', 0.7), key);
  }

  get active() { return !!this.mesh; }

  set(kind: Kind, colors: string[]) {
    const key = kind + colors.join();
    if (key === this.key) return;
    this.key = key;
    this.clear();
    if (kind === 'none') return;
    const spec = SPECS[kind];
    this.spec = spec;
    let geo: THREE.BufferGeometry, mat: THREE.Material;
    const add = <T extends { dispose(): void }>(x: T) => { this.disposables.push(x); return x; };
    if (kind === 'snow' || kind === 'embers' || kind === 'lanterns') {
      geo = add(new THREE.PlaneGeometry(1, 1));
      const map = add(kind === 'snow' ? softDisc() : kind === 'embers' ? glowDisc() : lanternTexture());
      mat = add(new THREE.MeshBasicMaterial({
        map, transparent: true, depthWrite: false, toneMapped: false,
        blending: kind === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending,
        opacity: kind === 'snow' ? 0.9 : 1,
      }));
    } else if (kind === 'confetti') {
      geo = add(new THREE.BoxGeometry(1, 0.55, 0.04));
      mat = add(new THREE.MeshStandardMaterial({ metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
    } else if (kind === 'hearts') {
      geo = add(heartGeometry());
      mat = add(new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
    } else {
      geo = add(leafGeometry());
      mat = add(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }));
    }
    const mesh = new THREE.InstancedMesh(geo, mat, spec.count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const c = new THREE.Color();
    this.parts = Array.from({ length: spec.count }, (_, i) => {
      c.set(kind === 'lanterns' ? '#ffffff' : colors[i % colors.length]);
      if (kind === 'lanterns') c.lerp(new THREE.Color(colors[i % colors.length]), 0.25);
      mesh.setColorAt(i, c);
      return {
        u: hash(i, 1) * 2 - 1,
        z: -(NEAR + hash(i, 2) * (FAR - NEAR)),
        size: spec.size[0] + hash(i, 3) * (spec.size[1] - spec.size[0]),
        speed: spec.speed[0] + hash(i, 4) * (spec.speed[1] - spec.speed[0]),
        phase: hash(i, 5) * Math.PI * 2,
        freq: 0.35 + hash(i, 6) * 0.8,
        spin: new THREE.Vector3(hash(i, 7) - 0.5, hash(i, 8) - 0.5, hash(i, 9) - 0.5).multiplyScalar(2),
        offset: hash(i, 10),
      };
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.mesh = mesh;
    this.scene.add(mesh);
  }

  update(time: number, aspect: number, veil: HTMLCanvasElement) {
    const mesh = this.mesh, spec = this.spec;
    if (!mesh || !spec) return;
    const cam = this.camera;
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    let tex = this.veils.get(veil);
    if (!tex) {
      if (this.veils.size > 8) { this.veils.forEach(t => t.dispose()); this.veils.clear(); }
      tex = new THREE.CanvasTexture(veil);
      this.veils.set(veil, tex);
    }
    if (this.veil.material.map !== tex) { this.veil.material.map = tex; this.veil.material.needsUpdate = true; }
    this.veil.scale.set(tan * 2 * aspect, tan * 2, 1);
    this.parts.forEach((p, i) => {
      const depth = -p.z, hh = tan * depth * 1.12, hw = hh * aspect;
      const range = hh * 2 + p.size * 4;
      const travel = (time * p.speed + p.offset * range) % range;
      const y = spec.dir < 0 ? hh + p.size * 2 - travel : -hh - p.size * 2 + travel;
      const x = p.u * hw + Math.sin(time * p.freq + p.phase) * spec.sway;
      this.v.set(x, y, p.z);
      const t = spec.tumble;
      if (t) this.e.set(p.phase + time * p.spin.x * t, p.phase * 0.7 + time * p.spin.y * t, p.phase * 0.3 + time * p.spin.z * t * 0.5);
      else this.e.set(0, 0, Math.sin(time * p.freq + p.phase) * 0.08);
      this.q.setFromEuler(this.e);
      const f = spec.flicker ? 1 - spec.flicker * (0.5 + 0.5 * Math.sin(time * (5 + p.freq * 6) + p.phase)) : 1;
      this.s.setScalar(p.size * f);
      this.m.compose(this.v, this.q, this.s);
      mesh.setMatrixAt(i, this.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  private clear() {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = null;
    this.spec = null;
    this.disposables.forEach(d => d.dispose());
    this.disposables = [];
  }

  dispose() {
    this.clear();
    this.veils.forEach(t => t.dispose());
    this.veils.clear();
    this.veil.geometry.dispose();
    this.veil.material.dispose();
  }
}
