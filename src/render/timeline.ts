import type { Format, Stat, StatKind, Wrap } from '../model';
import { assignObjects, type ObjectId } from '../objects';
import { modernTheme, themeOf } from '../theme';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;
export const easeInCubic = (p: number) => p * p * p;
export const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
export const easeOutQuart = (p: number) => 1 - (1 - p) ** 4;
export const easeOutExpo = (p: number) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
export const easeOutBack = (p: number) => {
  const c1 = 1.5, c3 = c1 + 1;
  return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
};
/** Swells slightly before it goes; the way out for things that came in with easeOutBack. */
export const easeInBack = (p: number) => 2.4 * p * p * p - 1.4 * p * p;
/** A fall that lands with one small settle; stays at or above the resting point. */
export const drop = (p: number) => (p < 0.72 ? (p / 0.72) ** 2 : 1 - 0.06 * Math.sin((Math.PI * (p - 0.72)) / 0.28));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type SlideKind = 'intro' | 'stat' | 'outro';

export interface Slide {
  kind: SlideKind;
  stat?: Stat;
  statIndex: number;
  /** The 3D object a stat slide shows. */
  object?: ObjectId;
  duration: number;
  accent: string;
  /** Position of the accent in the theme palette, so neighbours can follow it. */
  tone: number;
  /** Classic only: which ground the slide sits on. */
  ground: 'paper' | 'wood';
  /** Everything the 3D scene is built from. Text-only edits leave it alone, so they never rebuild a scene. */
  key: string;
}

function sceneKey(w: Wrap, s: Slide) {
  const theme = themeOf(w).key;
  if (!s.stat) return JSON.stringify([theme, s.kind, s.kind === 'outro' ? w.stats.slice(0, 6).map(x => x.kind) : 0]);
  return JSON.stringify([theme, s.object, s.tone, s.ground, s.stat.kind === 'list' ? s.stat.items.map(i => i.value) : s.stat.value]);
}

/** The same slide drawn as a different object, for the picker's thumbnails. */
export function withObject(w: Wrap, slide: Slide, object: ObjectId): Slide {
  const s = { ...slide, object };
  s.key = sceneKey(w, s);
  return s;
}

/** Extra seconds for reading a note, on top of the usual time for the closing slide. Scripts written without spaces say more per character. */
function readingTime(note: string) {
  const dense = note.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)?.length ?? 0;
  return (note.length + dense) / 20;
}

export function buildSlides(w: Wrap): Slide[] {
  const out: Slide[] = [];
  const objects = assignObjects(w.stats, w.style);
  const pal = modernTheme(w).palette;
  out.push({ kind: 'intro', statIndex: -1, duration: w.pace, accent: pal[0], tone: 0, ground: 'wood', key: '' });
  w.stats.forEach((stat, i) => {
    out.push({
      kind: 'stat', stat, statIndex: i, object: objects[i],
      duration: w.pace + (stat.kind === 'list' ? 1 : 0),
      accent: pal[i % pal.length], tone: i % pal.length,
      ground: i % 2 === 0 ? 'paper' : 'wood', key: '',
    });
  });
  out.push({ kind: 'outro', statIndex: -1, duration: w.pace + 1 + readingTime(w.note), accent: pal[0], tone: 0, ground: 'wood', key: '' });
  for (const s of out) s.key = sceneKey(w, s);
  return out;
}

export const totalDuration = (slides: Slide[]) => slides.reduce((a, s) => a + s.duration, 0);

export function locate(slides: Slide[], time: number): { index: number; local: number } {
  let t = time;
  for (let i = 0; i < slides.length; i++) {
    if (t < slides[i].duration || i === slides.length - 1) return { index: i, local: Math.min(t, slides[i].duration) };
    t -= slides[i].duration;
  }
  return { index: 0, local: 0 };
}

export const startOf = (slides: Slide[], index: number) => slides.slice(0, index).reduce((a, s) => a + s.duration, 0);

/** The moment a slide is fully on screen; used for stills. */
export const restTime = (s: Slide) => Math.min(s.duration - 0.6, 2.6 + (s.stat?.kind === 'list' ? 0.6 : 0));

export const DIMS: Record<Format, [number, number]> = { story: [1080, 1920], square: [1080, 1080], wide: [1920, 1080] };

export interface Box { x: number; y: number; w: number; h: number }
export interface Layout { W: number; H: number; obj: Box; text: Box; vAlign: 'top' | 'center' | 'bottom' }

/** Where things may go. In stacked layouts the text decides its own height and the object takes the rest. */
export function layoutFor(format: Format, kind: SlideKind, statKind?: StatKind, note = false): Layout {
  const [W, H] = DIMS[format];
  const list = kind === 'stat' && statKind === 'list';
  if (format === 'story') {
    if (kind === 'intro') return { W, H, obj: { x: 0, y: 150, w: W, h: 970 }, text: { x: 96, y: 1150, w: 888, h: 600 }, vAlign: 'bottom' };
    if (kind === 'outro' && note) return { W, H, obj: { x: 0, y: 120, w: W, h: 430 }, text: { x: 96, y: 580, w: 888, h: 1180 }, vAlign: 'bottom' };
    if (kind === 'outro') return { W, H, obj: { x: 0, y: 120, w: W, h: 610 }, text: { x: 96, y: 760, w: 888, h: 1000 }, vAlign: 'bottom' };
    if (list) return { W, H, obj: { x: 0, y: 120, w: W, h: 730 }, text: { x: 96, y: 880, w: 888, h: 880 }, vAlign: 'bottom' };
    return { W, H, obj: { x: 0, y: 150, w: W, h: 1000 }, text: { x: 96, y: 1180, w: 888, h: 580 }, vAlign: 'bottom' };
  }
  if (format === 'square') {
    if (note) return { W, H, obj: { x: 716, y: 140, w: 316, h: 800 }, text: { x: 84, y: 84, w: 600, h: 912 }, vAlign: 'center' };
    if (kind === 'outro' || list) return { W, H, obj: { x: 620, y: 140, w: 420, h: 800 }, text: { x: 84, y: 90, w: 520, h: 900 }, vAlign: 'center' };
    return { W, H, obj: { x: 0, y: 50, w: W, h: 540 }, text: { x: 90, y: 590, w: 900, h: 420 }, vAlign: 'bottom' };
  }
  return { W, H, obj: { x: 980, y: 80, w: 860, h: 920 }, text: { x: 140, y: 110, w: 800, h: 860 }, vAlign: 'center' };
}

