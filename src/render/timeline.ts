import type { Format, Stat, StatKind, Style, Wrap } from '../model';
import { modernTheme, themeOf } from '../theme';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;
export const easeInCubic = (p: number) => p * p * p;
export const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
export const easeOutExpo = (p: number) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
export const easeOutBack = (p: number) => {
  const c1 = 1.5, c3 = c1 + 1;
  return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
};
/** A fall that lands with one small settle; stays at or above the resting point. */
export const drop = (p: number) => (p < 0.72 ? (p / 0.72) ** 2 : 1 - 0.06 * Math.sin((Math.PI * (p - 0.72)) / 0.28));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type SlideKind = 'intro' | 'stat' | 'outro';

export interface Slide {
  kind: SlideKind;
  stat?: Stat;
  statIndex: number;
  duration: number;
  accent: string;
  /** Position of the accent in the theme palette, so neighbours can follow it. */
  tone: number;
  /** Classic only: which ground the slide sits on. */
  ground: 'paper' | 'wood';
  key: string;
}

export function buildSlides(w: Wrap): Slide[] {
  const out: Slide[] = [];
  const theme = themeOf(w).key;
  const pal = modernTheme(w).palette;
  out.push({ kind: 'intro', statIndex: -1, duration: w.pace, accent: pal[0], tone: 0, ground: 'wood', key: '' });
  w.stats.forEach((stat, i) => {
    out.push({
      kind: 'stat', stat, statIndex: i,
      duration: w.pace + (stat.kind === 'list' ? 1 : 0),
      accent: pal[i % pal.length], tone: i % pal.length,
      ground: i % 2 === 0 ? 'paper' : 'wood', key: '',
    });
  });
  out.push({ kind: 'outro', statIndex: -1, duration: w.pace + 1, accent: pal[0], tone: 0, ground: 'wood', key: '' });
  for (const s of out) {
    const { id: _id, ...stat } = s.stat ?? ({} as Stat);
    s.key = JSON.stringify([theme, s.kind, s.accent, s.ground, stat,
      s.kind === 'outro' ? [w.stats.length, w.stats.map(x => x.value)] : 0, s.kind === 'intro' ? w.owner : 0]);
  }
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

export function layoutFor(format: Format, kind: SlideKind, statKind?: StatKind): Layout {
  const [W, H] = DIMS[format];
  const list = kind === 'stat' && statKind === 'list';
  if (format === 'story') {
    if (kind === 'intro') return { W, H, obj: { x: 0, y: 220, w: W, h: 900 }, text: { x: 96, y: 1150, w: 888, h: 600 }, vAlign: 'bottom' };
    if (kind === 'outro') return { W, H, obj: { x: 0, y: 150, w: W, h: 600 }, text: { x: 96, y: 760, w: 888, h: 1000 }, vAlign: 'bottom' };
    if (list) return { W, H, obj: { x: 0, y: 170, w: W, h: 700 }, text: { x: 96, y: 880, w: 888, h: 880 }, vAlign: 'bottom' };
    return { W, H, obj: { x: 0, y: 200, w: W, h: 960 }, text: { x: 96, y: 1180, w: 888, h: 580 }, vAlign: 'bottom' };
  }
  if (format === 'square') {
    if (kind === 'outro' || list) return { W, H, obj: { x: 600, y: 140, w: 440, h: 800 }, text: { x: 84, y: 90, w: 540, h: 900 }, vAlign: 'center' };
    return { W, H, obj: { x: 0, y: 50, w: W, h: 540 }, text: { x: 90, y: 590, w: 900, h: 420 }, vAlign: 'bottom' };
  }
  return { W, H, obj: { x: 980, y: 80, w: 860, h: 920 }, text: { x: 140, y: 110, w: 800, h: 860 }, vAlign: 'center' };
}

export type { Style };
