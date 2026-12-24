import type { Style, Wrap } from './model';

/** Colour themes. Modern themes recolour the dark studio and its glossy objects; Classic themes re-stain the wood, metal, wax and leather. */

export type Ambient = 'none' | 'snow' | 'confetti' | 'hearts' | 'lanterns' | 'embers' | 'leaves';
export type Finish = 'gloss' | 'metal' | 'satin';

export interface ModernPreset {
  bg: string;
  /** Rotating object colours; the first is the main accent. */
  palette: string[];
  /** Ribbons, orbiting dots, the ring's marker. */
  trim: string;
  trimMetal?: boolean;
  /** Background glow; defaults to each slide's accent. */
  glowColor?: string;
  finish?: Finish;
  ambient?: Ambient;
  ambientColors?: string[];
}

export interface ClassicPreset {
  /** Three stops across the wood grain, plus the light streak colour as "r,g,b". */
  wood: [string, string, string];
  streak: string;
  /** Multiplied over the wood texture on 3D objects. */
  woodTint: string;
  metal: 'brass' | 'silver';
  /** Labels and rules on parchment. */
  ink: string;
  wax: string;
  leather: string[];
  ambient?: Ambient;
  ambientColors?: string[];
}

export interface Preset {
  id: string;
  name: string;
  modern?: ModernPreset;
  classic?: ClassicPreset;
}

export interface CustomColors { accent: string; second: string; background: string }

export const DEFAULT_CUSTOM: CustomColors = { accent: '#0a84ff', second: '#ff9f0a', background: '#0b0b0d' };

export const PRESETS: Preset[] = [
  {
    id: 'default', name: 'Original',
    modern: { bg: '#0b0b0d', palette: ['#0a84ff', '#ff9f0a', '#bf5af2', '#30d158', '#ff375f', '#64d2ff', '#ffd60a'], trim: '#f5f5f7' },
    classic: {
      wood: ['#4a1a0f', '#5c2214', '#45170d'], streak: '150,70,40', woodTint: '#d08a6a', metal: 'brass', ink: '#5a2014', wax: '#7b1c17',
      leather: ['#5e1a17', '#1f3b2c', '#1d2840', '#7a4a26', '#241713'],
    },
  },
  {
    id: 'christmas', name: 'Christmas',
    modern: {
      bg: '#08170f', palette: ['#e0313b', '#e6b450', '#2fb36e', '#f3ede1', '#b3172f', '#86d6b0'], trim: '#e9c46a', trimMetal: true, glowColor: '#d9a441',
      ambient: 'snow', ambientColors: ['#ffffff', '#eaf4ff'],
    },
    classic: {
      wood: ['#10301f', '#163d29', '#0e2a1b'], streak: '80,150,105', woodTint: '#b9cfc0', metal: 'brass', ink: '#1d4a32', wax: '#a3191f',
      leather: ['#8e1b1b', '#1d4a32', '#a32626', '#16382a', '#5c1414'], ambient: 'snow', ambientColors: ['#ffffff', '#fff6e4'],
    },
  },
  {
    id: 'new-year', name: "New Year's Eve",
    modern: {
      bg: '#06070e', palette: ['#e8c872', '#c9ced8', '#f6e7b8', '#8ea6ff', '#d29f3e', '#f5f5f7'], trim: '#f5f5f7', trimMetal: true, finish: 'metal',
      ambient: 'confetti', ambientColors: ['#e8c872', '#d8dce4', '#f6e7b8', '#c9a24a'],
    },
    classic: {
      wood: ['#15100d', '#1d1612', '#110d0b'], streak: '110,95,80', woodTint: '#c4bdb6', metal: 'silver', ink: '#1f2638', wax: '#1b1f2b',
      leather: ['#15171c', '#1d2840', '#2b2b30', '#4a1520', '#3b3f4a'], ambient: 'confetti', ambientColors: ['#dfe2e8', '#c9ced8', '#e8c872'],
    },
  },
  {
    id: 'valentines', name: "Valentine's Day",
    modern: {
      bg: '#17060d', palette: ['#ff4d7a', '#ffb3c6', '#d3123f', '#ff8f70', '#c2187a', '#ffd6e0'], trim: '#fff0f3', finish: 'satin',
      ambient: 'hearts', ambientColors: ['#ff4d7a', '#ff8fab', '#d3123f'],
    },
    classic: {
      wood: ['#3f0f19', '#4e1522', '#380d16'], streak: '170,70,90', woodTint: '#d79aa4', metal: 'brass', ink: '#7a1230', wax: '#b3123a',
      leather: ['#7a1230', '#e3a3ae', '#4e1522', '#b3123a', '#2a0a10'], ambient: 'hearts', ambientColors: ['#c8193f', '#e05a78'],
    },
  },
  {
    id: 'lunar', name: 'Lunar New Year',
    modern: {
      bg: '#1d0504', palette: ['#f2c14e', '#e8382c', '#ffd98a', '#c40f2b', '#33a58f', '#ff8a3d'], trim: '#f2c14e', trimMetal: true, glowColor: '#ff5a2a',
      ambient: 'lanterns', ambientColors: ['#ff4a2a', '#ff7a2e', '#ffb648'],
    },
    classic: {
      wood: ['#741209', '#86190f', '#690f07'], streak: '200,80,50', woodTint: '#f0a088', metal: 'brass', ink: '#8f1d14', wax: '#c8102e',
      leather: ['#8f1d14', '#1a1410', '#b8862b', '#1f5c4a', '#5c0f0a'], ambient: 'lanterns', ambientColors: ['#ff4a2a', '#ffb648'],
    },
  },
  {
    id: 'halloween', name: 'Halloween',
    modern: {
      bg: '#0c0912', palette: ['#ff7518', '#9b5de5', '#b5f23d', '#ffb347', '#6b2fa0', '#f04e23'], trim: '#efe6d2', finish: 'satin',
      ambient: 'embers', ambientColors: ['#ff7a1a', '#ffb347', '#a970ff'],
    },
  },
  {
    id: 'autumn', name: 'Autumn',
    modern: {
      bg: '#140d08', palette: ['#d9622b', '#e3a33b', '#a63d2a', '#8c9a45', '#f0c987', '#8c4a2f'], trim: '#f3e6cf', finish: 'satin',
      ambient: 'leaves', ambientColors: ['#d9622b', '#e3a33b', '#a63d2a', '#c0782f'],
    },
  },
];

export const presetsFor = (style: Style) => PRESETS.filter(p => (style === 'modern' ? p.modern : p.classic));

export const CUSTOM_SWATCHES = {
  accent: ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff6b2c', '#ffd60a', '#30d158', '#40c8e0'],
  second: ['#ff9f0a', '#ffd60a', '#ff375f', '#30d158', '#64d2ff', '#bf5af2', '#f5f5f7', '#c8a16e'],
  background: ['#0b0b0d', '#0a1222', '#08170f', '#1a0f1f', '#1a120c', '#f4f4f6', '#efe8dc', '#e6eef6'],
};

// ---------- colour maths ----------

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

export function mix(a: string, b: string, k: number) {
  const x = rgb(a), y = rgb(b);
  return toHex(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k);
}

export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Moves a colour toward white or black (whichever the background is not) until it reaches the ratio. */
export function ensureContrast(fg: string, bg: string, ratio: number) {
  if (contrast(fg, bg) >= ratio) return fg;
  const target = luminance(bg) > 0.18 ? '#000000' : '#ffffff';
  for (let k = 0.05; k <= 1; k += 0.05) {
    const c = mix(fg, target, k);
    if (contrast(c, bg) >= ratio) return c;
  }
  return target;
}

function hsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl(h: number, s: number, l: number) {
  const f = (n: number) => {
    const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return toHex(f(0), f(8), f(4));
}
export function shiftHue(hex: string, deg: number, dl = 0) {
  const [h, s, l] = hsl(hex);
  return fromHsl((((h + deg / 360) % 1) + 1) % 1, s, Math.max(0.12, Math.min(0.88, l + dl)));
}

/** Six object colours from two picks: the pair, then neighbours of each so stat slides still rotate. */
export function customPalette(c: CustomColors) {
  return [c.accent, c.second, shiftHue(c.accent, 32, 0.06), shiftHue(c.second, -28, -0.04), mix(c.accent, c.second, 0.5), shiftHue(c.accent, -26, 0.12)];
}

// ---------- resolved themes ----------

export interface ModernTheme {
  kind: 'modern';
  key: string;
  bg: string;
  light: boolean;
  plate: string;
  text: string;
  muted: string;
  soft: string;
  line: string;
  palette: string[];
  /** Accent colours safe to use as text on the background. */
  ink: string[];
  trim: string;
  trimMetal: boolean;
  finish: Finish;
  ambient: Ambient;
  ambientColors: string[];
  glow: number;
  glowColor?: string;
}

export interface ClassicTheme extends ClassicPreset {
  kind: 'classic';
  key: string;
  ambient: Ambient;
  ambientColors: string[];
  brass: string;
  brassLight: string;
  brassDeep: string;
  metal3D: string;
  goldStops: [string, string, string, string];
}

export type Theme = ModernTheme | ClassicTheme;

export const onColor = (c: string) => (contrast('#ffffff', c) >= 2.6 ? '#ffffff' : '#16161a');

function resolveModern(id: string, custom: CustomColors): ModernTheme {
  const p = id === 'custom'
    ? { bg: custom.background, palette: customPalette(custom), trim: '', finish: 'gloss' as Finish, ambient: 'none' as Ambient }
    : (PRESETS.find(x => x.id === id)?.modern ?? PRESETS[0].modern!);
  const bg = p.bg;
  const light = luminance(bg) > 0.3;
  const text = light ? '#17171c' : '#f5f5f7';
  const muted = ensureContrast(mix(text, bg, 0.36), bg, 4.6);
  const soft = ensureContrast(mix(text, bg, 0.16), bg, 7);
  const trim = p.trim || (light ? '#ffffff' : '#f5f5f7');
  return {
    kind: 'modern', key: '', bg, light, text, muted, soft,
    plate: light ? mix(bg, '#000000', 0.09) : mix(bg, '#f5f5f7', 0.12),
    line: light ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.09)',
    palette: p.palette, ink: p.palette.map(c => ensureContrast(c, bg, 3)),
    trim, trimMetal: !!p.trimMetal, finish: p.finish ?? 'gloss',
    ambient: p.ambient ?? 'none', ambientColors: p.ambientColors ?? p.palette,
    glow: light ? 0.2 : 0.26,
    glowColor: 'glowColor' in p ? p.glowColor : undefined,
  };
}

const METALS = {
  brass: { brass: '#b8914d', brassLight: '#e2c27c', brassDeep: '#8a6a32', metal3D: '#d1a75a', goldStops: ['#f3dc9c', '#c99c4f', '#b88a42', '#e9c983'] },
  silver: { brass: '#a9aeb8', brassLight: '#dfe2e8', brassDeep: '#6c717c', metal3D: '#cfd3da', goldStops: ['#f4f6fa', '#b7bcc6', '#9ca2ad', '#e4e7ed'] },
} as const;

function resolveClassic(id: string): ClassicTheme {
  const p = PRESETS.find(x => x.id === id)?.classic ?? PRESETS[0].classic!;
  const m = METALS[p.metal];
  return { ...p, ...m, goldStops: [...m.goldStops], kind: 'classic', key: '', ambient: p.ambient ?? 'none', ambientColors: p.ambientColors ?? ['#ffffff'] };
}

const memo = new WeakMap<Wrap, Theme>();

export function themeOf(w: Wrap): Theme {
  let t = memo.get(w);
  if (t) return t;
  t = w.style === 'modern' ? resolveModern(w.theme, w.custom) : resolveClassic(w.theme);
  t.key = w.style + ':' + (w.style === 'modern' && w.theme === 'custom' ? [w.custom.accent, w.custom.second, w.custom.background].join(',') : (PRESETS.find(p => p.id === w.theme && (w.style === 'modern' ? p.modern : p.classic))?.id ?? 'default'));
  memo.set(w, t);
  return t;
}

export function modernTheme(w: Wrap): ModernTheme {
  const t = themeOf(w);
  return t.kind === 'modern' ? t : resolveModern('default', DEFAULT_CUSTOM);
}
export function classicTheme(w: Wrap): ClassicTheme {
  const t = themeOf(w);
  return t.kind === 'classic' ? t : resolveClassic('default');
}

/** What to call the theme a wrap shows in. Empty for the style's original colours. */
export function themeName(w: Wrap) {
  if (w.style === 'modern' && w.theme === 'custom') return 'your colours';
  return w.theme === 'default' ? '' : PRESETS.find(p => p.id === w.theme && p[w.style])?.name ?? '';
}

/** Seeds the custom colours from whatever theme is showing, so customising starts where the user is. */
export function customFrom(w: Wrap): CustomColors {
  if (w.theme === 'custom') return w.custom;
  const p = (PRESETS.find(x => x.id === w.theme)?.modern ?? PRESETS[0].modern!);
  return { accent: p.palette[0], second: p.palette[1], background: p.bg };
}

/** CSS variables that carry the theme into the editor chrome. */
export function chromeVars(w: Wrap): Record<string, string> {
  const t = themeOf(w);
  if (t.kind === 'classic') return { '--accent': t.ink, '--accent-text': t.ink, '--accent-soft': hexA(t.ink, 0.1) };
  const accent = t.palette[0];
  const panel = '#131316';
  return {
    '--accent': accent,
    '--accent-text': ensureContrast(accent, panel, 4.5),
    '--accent-soft': hexA(accent, 0.18),
    '--on-accent': onColor(accent),
  };
}

export function hexA(hex: string, a: number) {
  const [r, g, b] = rgb(hex);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

export function sanitizeTheme(r: Record<string, unknown>, base: { theme: string; custom: CustomColors }) {
  const theme = typeof r.theme === 'string' && (r.theme === 'custom' || PRESETS.some(p => p.id === r.theme)) ? r.theme : base.theme;
  const c = (r.custom && typeof r.custom === 'object' ? r.custom : {}) as Record<string, unknown>;
  const pick = (k: keyof CustomColors) => (isHex(c[k]) ? (c[k] as string).toLowerCase() : base.custom[k]);
  return { theme, custom: { accent: pick('accent'), second: pick('second'), background: pick('background') } };
}
