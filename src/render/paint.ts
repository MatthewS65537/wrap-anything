import { formatProgress, parseValue, toRoman, type Stat, type Style, type Wrap } from '../model';
import { classicTheme, modernTheme, onColor, type ClassicTheme } from '../theme';
import { easeInCubic, easeOutCubic, easeOutExpo, easeOutQuart, layoutFor, seg, type Box, type Layout, type Slide } from './timeline';

export const FONT = {
  sans: '"Inter Variable", "Inter", system-ui, sans-serif',
  display: '"Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif',
  body: '"EB Garamond Variable", "EB Garamond", Georgia, serif',
};

const FACES: Record<Style, string[]> = {
  modern: ['400 40px "Inter Variable"', '600 40px "Inter Variable"', '760 40px "Inter Variable"'],
  classic: [
    '500 40px "Cormorant Garamond Variable"', '700 40px "Cormorant Garamond Variable"', 'italic 600 40px "Cormorant Garamond Variable"',
    '400 40px "EB Garamond Variable"', 'italic 400 40px "EB Garamond Variable"',
  ],
};

/** Loads only the faces this wrap's style draws with, in the alphabets its words use. */
export async function ensureFonts(w: Wrap) {
  const text = 'Wrap 0123456789 Anything ' + [w.title, w.subtitle, w.owner, w.period, w.outro, w.note,
    ...w.stats.flatMap(s => [s.label, s.value, s.unit, s.caption, ...s.items.flatMap(i => [i.name, i.value])])].join(' ');
  await Promise.all(FACES[w.style].map(f => document.fonts.load(f, text).catch(() => null)));
}

type Ctx = CanvasRenderingContext2D;

export const CLASSIC = {
  paper: '#e7d8b8', paperEdge: '#cdb68b', ink: '#2c1a10', mahogany: '#5a2014', oxblood: '#6e1f1a',
  wood: '#3a140c', woodDeep: '#1f0a06', brass: '#b8914d', brassLight: '#e2c27c', brassDeep: '#8a6a32', vellum: '#efe3c8',
};

// ---------- procedural textures (built once, no network) ----------

let seedState = 11;
const rnd = () => ((seedState = (seedState * 16807) % 2147483647) / 2147483647);

let paperTile: HTMLCanvasElement | null = null;
function paperGrain(): HTMLCanvasElement {
  if (paperTile) return paperTile;
  seedState = 11;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const img = g.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 238 + (rnd() - 0.5) * 30;
    img.data[i] = v; img.data[i + 1] = v * 0.975; img.data[i + 2] = v * 0.93; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = 'rgba(' + (rnd() > 0.5 ? '90,60,30' : '255,245,220') + ',' + (0.05 + rnd() * 0.08) + ')';
    g.lineWidth = 0.5 + rnd() * 1.1;
    const x = rnd() * 512, y = rnd() * 512, a = rnd() * Math.PI, l = 6 + rnd() * 28;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return (paperTile = c);
}

const woodSheets = new Map<string, HTMLCanvasElement>();
/** Vertical wood grain stained in the theme's colours. Also used as a 3D texture. */
export function woodGrain(th: Pick<ClassicTheme, 'wood' | 'streak'>): HTMLCanvasElement {
  const key = th.wood.join() + th.streak;
  const hit = woodSheets.get(key);
  if (hit) return hit;
  seedState = 7;
  const w = 512, h = 1024;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, th.wood[0]); grad.addColorStop(0.5, th.wood[1]); grad.addColorStop(1, th.wood[2]);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 220; i++) {
    const x0 = rnd() * w, amp = 2 + rnd() * 10, freq = 0.002 + rnd() * 0.006, ph = rnd() * 6.28;
    g.strokeStyle = rnd() > 0.35 ? 'rgba(25,6,2,' + (0.06 + rnd() * 0.16) + ')' : 'rgba(' + th.streak + ',' + (0.04 + rnd() * 0.08) + ')';
    g.lineWidth = 0.6 + rnd() * 3.2;
    g.beginPath();
    for (let y = 0; y <= h; y += 12) g.lineTo(x0 + Math.sin(y * freq + ph) * amp + Math.sin(y * 0.03 + ph) * 1.2, y);
    g.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const y = rnd() * h, x = rnd() * w;
    const r = g.createRadialGradient(x, y, 0, x, y, 30 + rnd() * 60);
    r.addColorStop(0, 'rgba(' + th.streak + ',0.12)'); r.addColorStop(1, 'rgba(' + th.streak + ',0)');
    g.fillStyle = r; g.fillRect(x - 100, y - 100, 200, 200);
  }
  woodSheets.set(key, c);
  return c;
}

let modernNoise: HTMLCanvasElement | null = null;
function fineNoise(): HTMLCanvasElement {
  if (modernNoise) return modernNoise;
  seedState = 3;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 10;
  }
  g.putImageData(img, 0, 0);
  return (modernNoise = c);
}

// ---------- backgrounds ----------

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

export function paintBackground(ctx: Ctx, wrap: Wrap, slide: Slide, L: Layout) {
  const { W, H, obj } = L;
  if (wrap.style === 'modern') {
    const th = modernTheme(wrap);
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, W, H);
    const cx = obj.x + obj.w / 2, cy = obj.y + obj.h * 0.52, r = Math.max(obj.w, obj.h) * 0.85;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const tint = th.glowColor ?? slide.accent;
    glow.addColorStop(0, hexA(tint, th.glow));
    glow.addColorStop(0.45, hexA(tint, th.glow * 0.3));
    glow.addColorStop(1, hexA(tint, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ctx.createPattern(fineNoise(), 'repeat')!;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  if (slide.ground === 'paper') {
    const g = ctx.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.1, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    g.addColorStop(0, '#efe2c4'); g.addColorStop(0.6, CLASSIC.paper); g.addColorStop(1, CLASSIC.paperEdge);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = ctx.createPattern(paperGrain(), 'repeat')!;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else {
    const wood = woodGrain(classicTheme(wrap));
    ctx.drawImage(wood, 0, 0, W, H);
    const v = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    v.addColorStop(0, 'rgba(60,20,8,0)'); v.addColorStop(1, 'rgba(12,3,1,0.72)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    const lamp = ctx.createRadialGradient(obj.x + obj.w / 2, obj.y + obj.h * 0.45, 0, obj.x + obj.w / 2, obj.y + obj.h * 0.45, Math.max(obj.w, obj.h) * 0.7);
    lamp.addColorStop(0, 'rgba(255,190,110,0.16)'); lamp.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, W, H);
  }
}

/** A double brass rule with small diamonds at the corners, the classic deck's constant frame. */
export function paintClassicFrame(ctx: Ctx, wrap: Wrap, L: Layout, ground: 'paper' | 'wood') {
  const C = classicTheme(wrap);
  const { W, H } = L;
  ctx.save();
  ctx.strokeStyle = ground === 'paper' ? hexA(C.brassDeep, 0.75) : hexA(C.brassLight, 0.6);
  const o1 = 40, o2 = 54;
  ctx.lineWidth = 3; ctx.strokeRect(o1, o1, W - o1 * 2, H - o1 * 2);
  ctx.lineWidth = 1.2; ctx.strokeRect(o2, o2, W - o2 * 2, H - o2 * 2);
  ctx.fillStyle = ctx.strokeStyle;
  for (const [x, y] of [[o1, o1], [W - o1, o1], [o1, H - o1], [W - o1, H - o1]]) diamond(ctx, x, y, 9);
  ctx.restore();
}

function diamond(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
}

// ---------- text helpers ----------

function setFont(ctx: Ctx, weight: number | string, size: number, family: string, italic = false, tracking = 0) {
  ctx.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + family;
  if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = (tracking * size).toFixed(2) + 'px';
}

function wrapLines(ctx: Ctx, text: string, maxW: number, maxLines = 99): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? cur + ' ' + word : word;
    if (ctx.measureText(next).width <= maxW || !cur) cur = next;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1] + '…';
    while (ctx.measureText(last).width > maxW && last.length > 2) last = last.slice(0, -2) + '…';
    kept[maxLines - 1] = last;
    return kept;
  }
  return lines;
}

const graphemes = 'Segmenter' in Intl ? new Intl.Segmenter() : null;
const letters = (word: string) => (graphemes ? Array.from(graphemes.segment(word), g => g.segment) : Array.from(word));

/** Wraps a note at spaces and at its own line breaks. A run too long for a line, such as a web address or Chinese, breaks inside. */
function breakNote(ctx: Ctx, note: string, maxW: number): string[] {
  const fits = (s: string) => ctx.measureText(s).width <= maxW;
  return note.split('\n').flatMap(part => wrapLines(ctx, part, maxW)).flatMap(line => {
    if (fits(line)) return [line];
    const out: string[] = [];
    let cur = '';
    for (const ch of letters(line)) {
      if (!cur || fits(cur + ch) || /^[，。、！？；：）」』”’,.!?;:)]/.test(ch)) cur += ch;
      else { out.push(cur); cur = ch; }
    }
    return [...out, cur];
  });
}

/** The narrowest setting that takes no more lines, so a note doesn't end on a word by itself. */
function noteLines(ctx: Ctx, note: string, maxW: number): string[] {
  let best = breakNote(ctx, note, maxW);
  for (let k = 0.97; k > 0.6; k -= 0.03) {
    const lines = breakNote(ctx, note, maxW * k);
    if (lines.length > best.length) break;
    best = lines;
  }
  return best;
}

/** How many summary rows the closing slide lists. A note takes its room from the rows rather than shrinking everything. */
const closingRows = (rows: number, rowH: number, box: Box, rest: number, least: number) =>
  Math.min(rows, Math.max(least, Math.floor((box.h * 1.06 - rest) / rowH)));

function ellipsize(ctx: Ctx, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

/** Largest size (≤ max) at which the text fits maxW on at most maxLines lines. */
function fitSize(ctx: Ctx, text: string, maxW: number, max: number, min: number, apply: (size: number) => void, maxLines = 1) {
  for (let size = max; size > min; size -= Math.max(2, size * 0.04)) {
    apply(size);
    const lines = wrapLines(ctx, text, maxW);
    if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= maxW)) return size;
  }
  apply(min);
  return min;
}

interface Block { h: number; gap?: number; at: number; draw(ctx: Ctx, y: number, t: number): void }

/** A slide's text, measured once and drawn every frame. */
export interface Placed {
  L: Layout;
  /** Where the 3D object goes: everything the text leaves free. */
  obj: Box;
  /** The area the text covers. */
  text: Box;
  blocks: Block[];
  tops: number[];
  fit: number;
  anchorX: number;
}

const REVEAL = 0.62;

export function composeText(ctx: Ctx, wrap: Wrap, slide: Slide): Placed {
  const L = layoutFor(wrap.format, slide.kind, slide.stat?.kind, slide.kind === 'outro' && !!wrap.note);
  const box = L.text;
  ctx.save();
  const blocks = wrap.style === 'modern' ? composeModern(ctx, wrap, slide, L) : composeClassic(ctx, wrap, slide, L);
  ctx.restore();
  const total = blocks.reduce((a, b, i) => a + b.h + (i < blocks.length - 1 ? b.gap ?? 0 : 0), 0);
  const fit = Math.min(1, box.h / total), height = total * fit;
  const top = box.y + (L.vAlign === 'center' ? (box.h - height) / 2 : L.vAlign === 'bottom' ? box.h - height : 0);
  let y = top;
  const tops = blocks.map(b => { const at = y; y += b.h + (b.gap ?? 0); return at; });
  const obj = L.vAlign === 'bottom' ? { ...L.obj, h: top - 44 - L.obj.y } : { ...L.obj };
  // Classic slides have a brass frame to stay inside.
  if (wrap.style === 'classic' && L.vAlign === 'bottom') { obj.x += 54; obj.w -= 108; obj.y += 24; obj.h -= 24; }
  return { L, obj, text: { x: box.x, y: top, w: box.w, h: height }, blocks, tops, fit, anchorX: wrap.style === 'modern' ? box.x : box.x + box.w / 2 };
}

/**
 * Modern type slides up from behind an edge and leaves the same way. Classic type inks in where it stands.
 * `leaving` runs 0 to 1 as the slide goes.
 */
export function drawText(ctx: Ctx, p: Placed, style: Style, t: number, leaving = 0) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = style === 'modern' ? 'left' : 'center';
  if (p.fit < 1) { ctx.translate(p.anchorX, p.text.y); ctx.scale(p.fit, p.fit); ctx.translate(-p.anchorX, -p.text.y); }
  p.blocks.forEach((b, i) => {
    const k = seg(t, b.at, b.at + REVEAL);
    if (k <= 0) return;
    ctx.save();
    if (style === 'classic') {
      ctx.globalAlpha *= easeOutCubic(k);
      ctx.translate(0, (1 - easeOutCubic(k)) * 10);
    } else {
      const out = leaving > 0 ? easeInCubic(seg(leaving, i * 0.06, 0.8 + i * 0.03)) : 0;
      if (out >= 1) { ctx.restore(); return; }
      if (k < 1 || out > 0) {
        const pad = 30, travel = b.h + pad * 2;
        ctx.beginPath(); ctx.rect(0, p.tops[i] - pad * 0.5, p.L.W, b.h + pad * 1.5); ctx.clip();
        ctx.translate(0, (1 - easeOutQuart(k)) * travel - out * travel);
      }
    }
    b.draw(ctx, p.tops[i], t);
    ctx.restore();
  });
  ctx.restore();
}

function gradientMetal(ctx: Ctx, y0: number, y1: number, stops: readonly string[]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, stops[0]); g.addColorStop(0.45, stops[1]); g.addColorStop(0.55, stops[2]); g.addColorStop(1, stops[3]);
  return g;
}

// ---------- slide text ----------

const statSummaryValue = (s: Stat) => (s.kind === 'list' ? s.items[0]?.name ?? '' : s.value + (s.unit && s.kind !== 'word' ? (s.unit === '%' ? '%' : ' ' + s.unit) : ''));

function composeModern(ctx: Ctx, wrap: Wrap, slide: Slide, L: Layout): Block[] {
  const MODERN = modernTheme(wrap);
  const box = L.text, x = box.x, maxW = box.w;
  const blocks: Block[] = [];
  if (slide.kind === 'intro') {
    if (wrap.period) {
      setFont(ctx, 650, 38, FONT.sans, false, 0);
      const pw = ctx.measureText(wrap.period).width + 48;
      blocks.push({ h: 66, gap: 40, at: 0.25, draw: (ctx, y) => {
        ctx.fillStyle = slide.accent;
        ctx.beginPath(); ctx.roundRect(x, y, pw, 66, 33); ctx.fill();
        setFont(ctx, 650, 38, FONT.sans);
        ctx.fillStyle = onColor(slide.accent); ctx.fillText(wrap.period, x + 24, y + 46);
      } });
    }
    const title = wrap.title || 'Untitled wrap';
    const size = fitSize(ctx, title, maxW, L.W > L.H ? 132 : 140, 64, s => setFont(ctx, 760, s, FONT.sans, false, -0.04), 3);
    setFont(ctx, 760, size, FONT.sans, false, -0.04);
    const lines = wrapLines(ctx, title, maxW, 3);
    const lh = size * 0.98;
    blocks.push({ h: lh * lines.length, gap: 34, at: 0.4, draw: (ctx, y) => {
      setFont(ctx, 760, size, FONT.sans, false, -0.04);
      ctx.fillStyle = MODERN.text;
      lines.forEach((l, i) => ctx.fillText(l, x - size * 0.04, y + size * 0.8 + i * lh));
    } });
    if (wrap.subtitle) {
      setFont(ctx, 450, 46, FONT.sans, false, -0.01);
      const sl = wrapLines(ctx, wrap.subtitle, maxW, 2);
      blocks.push({ h: sl.length * 60, gap: 36, at: 0.6, draw: (ctx, y) => {
        setFont(ctx, 450, 46, FONT.sans, false, -0.01);
        ctx.fillStyle = MODERN.muted;
        sl.forEach((l, i) => ctx.fillText(l, x, y + 44 + i * 60));
      } });
    }
    if (wrap.owner) blocks.push({ h: 44, at: 0.8, draw: (ctx, y) => {
      setFont(ctx, 600, 36, FONT.sans, false, -0.005);
      ctx.fillStyle = MODERN.soft;
      ctx.fillText(ellipsize(ctx, 'Made for ' + wrap.owner, maxW), x, y + 36);
    } });
    return blocks;
  }

  if (slide.kind === 'outro') {
    const title = wrap.outro || 'That was your year';
    const size = fitSize(ctx, title, maxW, L.W > L.H ? 104 : 112, 56, s => setFont(ctx, 760, s, FONT.sans, false, -0.04), 2);
    setFont(ctx, 760, size, FONT.sans, false, -0.04);
    const lines = wrapLines(ctx, title, maxW, 2);
    blocks.push({ h: lines.length * size, gap: wrap.note ? 30 : 56, at: 0.25, draw: (ctx, y) => {
      setFont(ctx, 760, size, FONT.sans, false, -0.04);
      ctx.fillStyle = MODERN.text;
      lines.forEach((l, i) => ctx.fillText(l, x - size * 0.04, y + size * 0.8 + i * size));
    } });
    const cols = maxW > 700 ? 2 : 1;
    let stats = wrap.stats.slice(0, 6), late = 0;
    if (wrap.note) {
      setFont(ctx, 450, 42, FONT.sans, false, -0.008);
      const note = noteLines(ctx, wrap.note, Math.min(maxW, 820)), h = note.length * 58;
      blocks.push({ h, gap: 50, at: 0.45, draw: (ctx, y) => {
        setFont(ctx, 450, 42, FONT.sans, false, -0.008);
        ctx.fillStyle = MODERN.soft;
        note.forEach((l, i) => ctx.fillText(l, x, y + 42 + i * 58));
      } });
      stats = stats.slice(0, cols * closingRows(Math.ceil(stats.length / cols), 150, box, lines.length * size + h + 80 + 80, cols === 2 ? 1 : 2));
      late = 0.2;
    }
    const colW = (maxW - (cols - 1) * 40) / cols;
    const rowH = 150;
    for (let r = 0; r < Math.ceil(stats.length / cols); r++) {
      const row = stats.slice(r * cols, r * cols + cols).map(s => {
        setFont(ctx, 550, 32, FONT.sans, false, -0.005);
        const label = ellipsize(ctx, s.label, colW - 30);
        const size = fitSize(ctx, statSummaryValue(s), colW - 30, 64, 34, z => setFont(ctx, 720, z, FONT.sans, false, -0.03));
        return { label, size, value: ellipsize(ctx, statSummaryValue(s), colW - 30), ink: MODERN.ink[wrap.stats.indexOf(s) % MODERN.ink.length] };
      });
      blocks.push({ h: rowH - 24, gap: 24, at: 0.5 + late + r * 0.14, draw: (ctx, y) => {
        row.forEach((s, c) => {
          const cx = x + c * (colW + 40);
          ctx.fillStyle = s.ink;
          ctx.beginPath(); ctx.roundRect(cx, y + 2, 6, rowH - 30, 3); ctx.fill();
          setFont(ctx, 550, 32, FONT.sans, false, -0.005);
          ctx.fillStyle = MODERN.muted;
          ctx.fillText(s.label, cx + 28, y + 34);
          setFont(ctx, 720, s.size, FONT.sans, false, -0.03);
          ctx.fillStyle = MODERN.text;
          ctx.fillText(s.value, cx + 26, y + 108);
        });
      } });
    }
    const foot = [wrap.owner, wrap.period].filter(Boolean).join(', ');
    if (foot) blocks.push({ h: 40, at: 0.5 + late + Math.ceil(stats.length / cols) * 0.14 + 0.1, draw: (ctx, y) => {
      setFont(ctx, 500, 32, FONT.sans);
      ctx.fillStyle = MODERN.muted;
      ctx.fillText(ellipsize(ctx, foot, maxW), x, y + 32);
    } });
    blocks[blocks.length - 2 >= 0 ? blocks.length - 2 : 0].gap = 40;
    return blocks;
  }

  const stat = slide.stat!;
  setFont(ctx, 600, 46, FONT.sans, false, -0.012);
  const label = ellipsize(ctx, stat.label, maxW);
  const labelBlock: Block = { h: 56, gap: 20, at: 0.2, draw: (ctx, y) => {
    setFont(ctx, 600, 46, FONT.sans, false, -0.012);
    ctx.fillStyle = MODERN.muted;
    ctx.fillText(label, x, y + 44);
  } };
  blocks.push(labelBlock);

  if (stat.kind === 'list') {
    const items = stat.items.slice(0, 5);
    const rowH = L.W > L.H || L.W === L.H ? 104 : 116;
    items.forEach((item, i) => {
      setFont(ctx, 500, 42, FONT.sans, false, -0.01);
      const room = maxW - 80 - ctx.measureText(item.value).width - 30;
      setFont(ctx, 640, 52, FONT.sans, false, -0.02);
      const name = ellipsize(ctx, item.name, room);
      blocks.push({ h: rowH, at: 0.45 + i * 0.13, draw: (ctx, y) => {
        ctx.fillStyle = MODERN.line;
        ctx.fillRect(x, y, maxW, 2);
        setFont(ctx, 720, 44, FONT.sans, false, -0.02);
        ctx.fillStyle = MODERN.ink[(slide.tone + i) % MODERN.ink.length];
        ctx.fillText(String(i + 1), x, y + rowH / 2 + 16);
        setFont(ctx, 500, 42, FONT.sans, false, -0.01);
        ctx.textAlign = 'right';
        ctx.fillStyle = MODERN.muted;
        ctx.fillText(item.value, x + maxW, y + rowH / 2 + 15);
        ctx.textAlign = 'left';
        setFont(ctx, 640, 52, FONT.sans, false, -0.02);
        ctx.fillStyle = MODERN.text;
        ctx.fillText(name, x + 80, y + rowH / 2 + 18);
      } });
    });
    labelBlock.gap = 28;
  } else if (stat.kind === 'word') {
    const size = fitSize(ctx, stat.value || '—', maxW, 200, 72, s => setFont(ctx, 760, s, FONT.sans, false, -0.045), 2);
    setFont(ctx, 760, size, FONT.sans, false, -0.045);
    const lines = wrapLines(ctx, stat.value || '—', maxW, 2);
    blocks.push({ h: size * 0.95 * lines.length, gap: 34, at: 0.35, draw: (ctx, y) => {
      setFont(ctx, 760, size, FONT.sans, false, -0.045);
      ctx.fillStyle = MODERN.text;
      lines.forEach((l, i) => ctx.fillText(l, x - size * 0.05, y + size * 0.78 + i * size * 0.95));
    } });
  } else {
    const p = parseValue(stat.value || '0');
    const unit = stat.kind === 'percent' && !stat.unit ? '%' : stat.unit;
    const tight = unit === '%';
    setFont(ctx, 680, 72, FONT.sans, false, -0.02);
    const unitW = unit ? ctx.measureText(unit).width : 0;
    const fullText = p.raw || '0';
    const size = fitSize(ctx, fullText, maxW - (unit && !tight ? unitW + 24 : 0) - (tight ? 120 : 0), 260, 80, s => setFont(ctx, 760, s, FONT.sans, false, -0.05));
    setFont(ctx, 760, size, FONT.sans, false, -0.05);
    const finalW = ctx.measureText(fullText).width;
    blocks.push({ h: size * 0.86, gap: 38, at: 0.35, draw: (ctx, y, t) => {
      const k = easeOutExpo(seg(t, 0.35, 1.9));
      setFont(ctx, 760, size, FONT.sans, false, -0.05);
      ctx.fillStyle = MODERN.text;
      const shown = formatProgress(p, k);
      const base = y + size * 0.78;
      ctx.fillText(shown, x - size * 0.05, base);
      if (unit) {
        // Digits on the way up can be wider than the final ones, so the unit makes room for them.
        const w = shown === fullText ? finalW : Math.max(finalW, ctx.measureText(shown).width);
        if (tight) { setFont(ctx, 700, size * 0.46, FONT.sans, false, -0.02); }
        else setFont(ctx, 680, Math.min(72, size * 0.34), FONT.sans, false, -0.02);
        ctx.fillStyle = MODERN.ink[slide.tone];
        ctx.fillText(unit, x - size * 0.05 + w + (tight ? size * 0.04 : 22), tight ? base - size * 0.34 : base);
      }
    } });
  }
  if (stat.caption) {
    setFont(ctx, 450, 42, FONT.sans, false, -0.008);
    const lines = wrapLines(ctx, stat.caption, Math.min(maxW, 860), 3);
    const at = stat.kind === 'list' ? 0.45 + Math.min(5, stat.items.length) * 0.13 + 0.1 : 0.95;
    const last = blocks[blocks.length - 1];
    last.gap = stat.kind === 'list' ? 30 : last.gap ?? 34;
    blocks.push({ h: lines.length * 58, at, draw: (ctx, y) => {
      setFont(ctx, 450, 42, FONT.sans, false, -0.008);
      ctx.fillStyle = MODERN.soft;
      lines.forEach((l, i) => ctx.fillText(l, x, y + 42 + i * 58));
    } });
  }
  return blocks;
}


function ornament(ctx: Ctx, cx: number, y: number, w: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx - 22, y); ctx.moveTo(cx + 22, y); ctx.lineTo(cx + w / 2, y); ctx.stroke();
  diamond(ctx, cx, y, 9);
  ctx.beginPath(); ctx.arc(cx - 32, y, 3, 0, Math.PI * 2); ctx.arc(cx + 32, y, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function leaderRow(ctx: Ctx, x: number, y: number, w: number, left: string, right: string, lf: () => void, rf: () => void, dotColor: string, leftX = x) {
  rf();
  const rw = ctx.measureText(right).width;
  ctx.textAlign = 'right';
  ctx.fillText(right, x + w, y);
  ctx.textAlign = 'left';
  lf();
  const name = ellipsize(ctx, left, w - (leftX - x) - rw - 60);
  ctx.fillText(name, leftX, y);
  const lw = ctx.measureText(name).width;
  ctx.save();
  ctx.fillStyle = dotColor;
  for (let dx = leftX + lw + 18; dx < x + w - rw - 16; dx += 14) { ctx.beginPath(); ctx.arc(dx, y - 6, 1.7, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

function composeClassic(ctx: Ctx, wrap: Wrap, slide: Slide, L: Layout): Block[] {
  const th = classicTheme(wrap);
  const C = { ...CLASSIC, mahogany: th.ink, brass: th.brass, brassLight: th.brassLight, brassDeep: th.brassDeep };
  const gradientGold = (c: Ctx, y0: number, y1: number) => gradientMetal(c, y0, y1, th.goldStops);
  const box = L.text, cx = box.x + box.w / 2, maxW = box.w;
  const onWood = slide.ground === 'wood';
  const ink = onWood ? C.vellum : C.ink;
  const soft = onWood ? 'rgba(239,227,200,0.78)' : 'rgba(44,26,16,0.78)';
  const accent = onWood ? C.brassLight : C.mahogany;
  const brass = onWood ? C.brassLight : C.brassDeep;
  const blocks: Block[] = [];

  if (slide.kind === 'intro') {
    const year = Number(wrap.period);
    const anno = wrap.period ? (Number.isInteger(year) && year > 0 && year < 4000 ? 'Anno ' + toRoman(year) : wrap.period) : '';
    if (anno) blocks.push({ h: 54, gap: 30, at: 0.2, draw: (ctx, y) => {
      setFont(ctx, 'italic 500', 46, FONT.display, false, 0.04);
      ctx.fillStyle = C.brassLight;
      ctx.fillText(anno, cx, y + 42);
    } });
    const title = wrap.title || 'Untitled';
    const size = fitSize(ctx, title, maxW, L.W > L.H ? 140 : 150, 64, s => setFont(ctx, 600, s, FONT.display, false, -0.01), 3);
    setFont(ctx, 600, size, FONT.display, false, -0.01);
    const lines = wrapLines(ctx, title, maxW, 3);
    const lh = size * 1.0;
    blocks.push({ h: lh * lines.length, gap: 30, at: 0.4, draw: (ctx, y) => {
      setFont(ctx, 600, size, FONT.display, false, -0.01);
      ctx.fillStyle = gradientGold(ctx, y, y + lh * lines.length);
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      lines.forEach((l, i) => ctx.fillText(l, cx, y + size * 0.78 + i * lh));
      ctx.shadowColor = 'transparent';
    } });
    blocks.push({ h: 24, gap: 34, at: 0.55, draw: (ctx, y, t) => ornament(ctx, cx, y + 12, Math.min(420, maxW * 0.6) * easeOutCubic(seg(t, 0.4, 1.3)), C.brassLight) });
    if (wrap.subtitle) {
      setFont(ctx, 'italic 400', 46, FONT.body);
      const sl = wrapLines(ctx, wrap.subtitle, maxW * 0.9, 2);
      blocks.push({ h: sl.length * 62, gap: 30, at: 0.7, draw: (ctx, y) => {
        setFont(ctx, 'italic 400', 46, FONT.body);
        ctx.fillStyle = 'rgba(239,227,200,0.86)';
        sl.forEach((l, i) => ctx.fillText(l, cx, y + 46 + i * 62));
      } });
    }
    if (wrap.owner) blocks.push({ h: 46, at: 0.85, draw: (ctx, y) => {
      setFont(ctx, 400, 36, FONT.body, false, 0.02);
      ctx.fillStyle = hexA(C.brassLight, 0.9);
      ctx.fillText(ellipsize(ctx, 'Prepared for ' + wrap.owner, maxW), cx, y + 36);
    } });
    return blocks;
  }

  if (slide.kind === 'outro') {
    const title = wrap.outro || 'Fin';
    const size = fitSize(ctx, title, maxW, L.W > L.H ? 110 : 120, 56, s => setFont(ctx, 'italic 600', s, FONT.display), 2);
    setFont(ctx, 'italic 600', size, FONT.display);
    const lines = wrapLines(ctx, title, maxW, 2);
    blocks.push({ h: lines.length * size, gap: 26, at: 0.25, draw: (ctx, y) => {
      setFont(ctx, 'italic 600', size, FONT.display);
      ctx.fillStyle = gradientGold(ctx, y, y + lines.length * size);
      lines.forEach((l, i) => ctx.fillText(l, cx, y + size * 0.78 + i * size));
    } });
    blocks.push({ h: 24, gap: 40, at: 0.4, draw: (ctx, y, t) => ornament(ctx, cx, y + 12, Math.min(420, maxW * 0.6) * easeOutCubic(seg(t, 0.4, 1.3)), C.brassLight) });
    let stats = wrap.stats.slice(0, 7), late = 0;
    if (wrap.note) {
      setFont(ctx, 'italic 400', 44, FONT.body);
      const note = noteLines(ctx, wrap.note, Math.min(maxW, 800)), h = note.length * 58;
      blocks.splice(1, 0, { h, gap: 32, at: 0.45, draw: (ctx, y) => {
        setFont(ctx, 'italic 400', 44, FONT.body);
        ctx.fillStyle = 'rgba(239,227,200,0.94)';
        note.forEach((l, i) => ctx.fillText(l, cx, y + 42 + i * 58));
      } });
      stats = stats.slice(0, closingRows(stats.length, 84, box, lines.length * size + 26 + h + 32 + 64 + 78, 2));
      late = 0.2;
    }
    stats.forEach((s, i) => {
      blocks.push({ h: 84, at: 0.55 + late + i * 0.12, draw: (ctx, y) => {
        leaderRow(ctx, box.x, y + 56, maxW, s.label, statSummaryValue(s),
          () => { setFont(ctx, 400, 38, FONT.body); ctx.fillStyle = 'rgba(239,227,200,0.88)'; },
          () => { setFont(ctx, 600, 46, FONT.display); ctx.fillStyle = C.brassLight; },
          hexA(C.brassLight, 0.45));
      } });
    });
    const foot = wrap.owner ? 'With compliments, ' + wrap.owner : '';
    if (foot) {
      blocks[blocks.length - 1].gap = 34;
      blocks.push({ h: 44, at: 0.55 + late + stats.length * 0.12 + 0.1, draw: (ctx, y) => {
        setFont(ctx, 'italic 400', 36, FONT.body);
        ctx.fillStyle = 'rgba(239,227,200,0.7)';
        ctx.textAlign = 'center';
        ctx.fillText(ellipsize(ctx, foot, maxW), cx, y + 36);
      } });
    }
    return blocks;
  }

  const stat = slide.stat!;
  setFont(ctx, 'italic 500', 58, FONT.display);
  const label = ellipsize(ctx, stat.label, maxW);
  blocks.push({ h: 62, gap: 18, at: 0.2, draw: (ctx, y) => {
    setFont(ctx, 'italic 500', 58, FONT.display);
    ctx.fillStyle = accent;
    ctx.fillText(label, cx, y + 48);
  } });
  blocks.push({ h: 24, gap: 26, at: 0.3, draw: (ctx, y, t) => ornament(ctx, cx, y + 12, Math.min(360, maxW * 0.5) * easeOutCubic(seg(t, 0.3, 1.1)), brass) });

  if (stat.kind === 'list') {
    const items = stat.items.slice(0, 5);
    const rowH = L.W >= L.H ? 92 : 104;
    items.forEach((item, i) => {
      blocks.push({ h: rowH, at: 0.45 + i * 0.13, draw: (ctx, y) => {
        const base = y + rowH / 2 + 16;
        setFont(ctx, 'italic 600', 44, FONT.display);
        ctx.fillStyle = brass;
        ctx.textAlign = 'left';
        ctx.fillText(toRoman(i + 1) + '.', box.x, base);
        leaderRow(ctx, box.x, base, maxW, item.name, item.value,
          () => { setFont(ctx, 400, 46, FONT.body); ctx.fillStyle = ink; },
          () => { setFont(ctx, 600, 50, FONT.display); ctx.fillStyle = ink; },
          onWood ? hexA(C.brassLight, 0.4) : hexA(C.mahogany, 0.35), box.x + 100);
        ctx.textAlign = 'center';
      } });
    });
  } else if (stat.kind === 'word') {
    const size = fitSize(ctx, stat.value || '—', maxW, 200, 72, s => setFont(ctx, 'italic 600', s, FONT.display), 2);
    setFont(ctx, 'italic 600', size, FONT.display);
    const lines = wrapLines(ctx, stat.value || '—', maxW, 2);
    blocks.push({ h: size * lines.length * 0.98, gap: 26, at: 0.4, draw: (ctx, y) => {
      setFont(ctx, 'italic 600', size, FONT.display);
      ctx.fillStyle = onWood ? gradientGold(ctx, y, y + size * lines.length) : ink;
      lines.forEach((l, i) => ctx.fillText(l, cx, y + size * 0.76 + i * size * 0.98));
    } });
  } else {
    const p = parseValue(stat.value || '0');
    const unit = stat.kind === 'percent' && !stat.unit ? '%' : stat.unit;
    const tight = unit === '%';
    const full = p.raw + (tight ? '%' : '');
    const size = fitSize(ctx, full, maxW, 280, 84, s => setFont(ctx, 600, s, FONT.display, false, -0.015));
    // Old-style 3, 4, 5, 7 and 9 hang below the baseline, so the block is as deep as this number needs.
    setFont(ctx, 600, size, FONT.display, false, -0.015);
    const depth = size * 0.72 + Math.max(size * 0.06, ctx.measureText(full).actualBoundingBoxDescent);
    blocks.push({ h: depth, gap: unit && !tight ? 8 : 34, at: 0.4, draw: (ctx, y, t) => {
      const k = easeOutExpo(seg(t, 0.4, 2.0));
      setFont(ctx, 600, size, FONT.display, false, -0.015);
      ctx.fillStyle = onWood ? gradientGold(ctx, y, y + size * 0.8) : ink;
      ctx.fillText(formatProgress(p, k) + (tight ? '%' : ''), cx, y + size * 0.72);
    } });
    if (unit && !tight) blocks.push({ h: 60, gap: 26, at: 0.6, draw: (ctx, y) => {
      setFont(ctx, 'italic 500', 56, FONT.display);
      ctx.fillStyle = brass;
      ctx.fillText(unit, cx, y + 46);
    } });
  }
  if (stat.caption) {
    setFont(ctx, 400, 42, FONT.body);
    const lines = wrapLines(ctx, stat.caption, Math.min(maxW, 820), 3);
    const at = stat.kind === 'list' ? 0.55 + Math.min(5, stat.items.length) * 0.13 : 0.95;
    blocks[blocks.length - 1].gap = stat.kind === 'list' ? 30 : blocks[blocks.length - 1].gap;
    blocks.push({ h: lines.length * 60, at, draw: (ctx, y) => {
      setFont(ctx, 400, 42, FONT.body);
      ctx.fillStyle = soft;
      ctx.textAlign = 'center';
      lines.forEach((l, i) => ctx.fillText(l, cx, y + 42 + i * 60));
    } });
  }
  return blocks;
}
