import { strFromU8, strToU8, deflateSync, inflateSync } from 'fflate';
import { compactPicks, sanitizePicks, type ObjectPicks } from './objects';
import { DEFAULT_CUSTOM, sanitizeTheme, type CustomColors } from './theme';

export type Style = 'modern' | 'classic';
export type Format = 'story' | 'square' | 'wide';
export type StatKind = 'number' | 'percent' | 'list' | 'word';

export interface ListItem { name: string; value: string }

export interface Stat {
  id: string;
  kind: StatKind;
  label: string;
  value: string;
  unit: string;
  caption: string;
  items: ListItem[];
  /** The 3D object picked for each style. Unset means it is chosen automatically. */
  object?: ObjectPicks;
}

export interface Wrap {
  title: string;
  subtitle: string;
  owner: string;
  period: string;
  outro: string;
  /** A sentence or two of the maker's own under the closing line. Empty for none. */
  note: string;
  style: Style;
  /** A preset id from theme.ts, or 'custom' (Modern only) to use the custom colours. */
  theme: string;
  custom: CustomColors;
  format: Format;
  pace: number;
  stats: Stat[];
}

export const KIND_LABEL: Record<StatKind, string> = {
  number: 'Number',
  percent: 'Percentage',
  list: 'Top list',
  word: 'Word',
};

export const FORMAT_LABEL: Record<Format, string> = { story: 'Story 9:16', square: 'Square 1:1', wide: 'Wide 16:9' };

export const uid = () => Math.random().toString(36).slice(2, 10);

export const MAX_STATS = 12;
export const MAX_ITEMS = 5;
export const MAX_NOTE = 160;
const MAX_NOTE_LINES = 4;

/** Keeps a note to its length, with room for a few line breaks of its own (a sign-off, say) but no empty lines. */
export function tidyNote(text: string) {
  const [first, ...rest] = text.replace(/\r\n?/g, '\n').replace(/\n[^\S\n]*(?=\n)/g, '').replace(/^\n+/, '').slice(0, MAX_NOTE).replace(/[\uD800-\uDBFF]$/, '').split('\n');
  return rest.reduce((out, line, i) => out + (i < MAX_NOTE_LINES - 1 ? '\n' : ' ') + line, first);
}

export function blankStat(kind: StatKind = 'number'): Stat {
  return {
    id: uid(), kind,
    label: kind === 'list' ? 'Most played' : kind === 'percent' ? 'Share of days' : kind === 'word' ? 'In one word' : 'New stat',
    value: kind === 'percent' ? '50' : kind === 'word' ? 'Curious' : kind === 'list' ? '' : '100',
    unit: kind === 'percent' ? '%' : '',
    caption: '',
    items: kind === 'list' ? [{ name: 'First', value: '30' }, { name: 'Second', value: '20' }, { name: 'Third', value: '12' }] : [],
  };
}

const s = (kind: StatKind, label: string, value: string, unit = '', caption = '', items: ListItem[] = []): Stat =>
  ({ id: uid(), kind, label, value, unit, caption, items });

/** `cover` is the slide whose object stands for the example in the start screen. */
export interface Example { id: string; name: string; cover: number; wrap: () => Wrap }

export const EXAMPLES: Example[] = [
  {
    id: 'listening', name: 'A year of listening', cover: 1,
    wrap: () => ({
      title: 'Your 2026 in sound', subtitle: 'Every song, counted.', owner: 'Matthew', period: '2026',
      outro: 'That was your year', note: '', style: 'modern', theme: 'default', custom: { ...DEFAULT_CUSTOM }, format: 'story', pace: 4.5,
      stats: [
        s('number', 'Minutes listened', '48,213', 'min', 'That is 33 full days of music, mostly after midnight.'),
        s('list', 'Top artists', '', '', 'You kept coming back to the same five.', [
          { name: 'Fred again..', value: '1,204' }, { name: 'Bonobo', value: '981' }, { name: 'Jamie xx', value: '760' },
          { name: 'Caribou', value: '512' }, { name: 'Floating Points', value: '433' }]),
        s('percent', 'Songs you finished', '87', '%', 'You rarely skip. Your friends average 61%.'),
        s('number', 'New artists found', '312', '', 'Most of them on Friday mornings.'),
        s('word', 'Your listening mood', 'Nocturnal', '', 'Your peak hour was 1 AM.'),
      ],
    }),
  },
  {
    id: 'running', name: 'Training log', cover: 2,
    wrap: () => ({
      title: 'Twelve months on foot', subtitle: 'The miles behind the medal.', owner: 'Matthew', period: '2026',
      outro: 'See you at the start line', note: '', style: 'modern', theme: 'default', custom: { ...DEFAULT_CUSTOM }, format: 'story', pace: 4.5,
      stats: [
        s('number', 'Distance run', '1,642', 'km', 'Roughly San Francisco to Seattle, and most of the way back.'),
        s('number', 'Elevation climbed', '18,940', 'm', 'Two Everests and change.'),
        s('percent', 'Weeks with a long run', '92', '%', 'Only four Sundays off all year.'),
        s('list', 'Favourite routes', '', '', 'Ranked by how often you ran them.', [
          { name: 'Embarcadero loop', value: '64' }, { name: 'Twin Peaks', value: '31' }, { name: 'Golden Gate Park', value: '28' }, { name: 'Crissy Field', value: '17' }]),
        s('word', 'Race of the year', 'Big Sur', '', '3:21:48. A new personal best.'),
      ],
    }),
  },
  {
    id: 'estate', name: 'The family ledger', cover: 4,
    wrap: () => ({
      title: 'The year at Ashcombe', subtitle: 'An annual account of the estate.', owner: 'the Su family', period: '2026',
      outro: 'Until next season', note: '', style: 'classic', theme: 'default', custom: { ...DEFAULT_CUSTOM }, format: 'story', pace: 5,
      stats: [
        s('number', 'Bottles laid down', '1,280', '', 'The 2019 Bordeaux is finally ready to open.'),
        s('list', 'Books read in the library', '', '', 'The most borrowed volumes, by number of evenings.', [
          { name: 'Middlemarch', value: '14' }, { name: 'The Leopard', value: '11' }, { name: 'Brideshead Revisited', value: '9' }, { name: 'Persuasion', value: '6' }]),
        s('percent', 'Rooms restored', '64', '%', 'The east wing remains under dust sheets.'),
        s('number', 'Guests received', '212', '', 'Across forty-one dinners and one very long wedding.'),
        s('word', 'The season, in a word', 'Convivial', '', 'As recorded in the guest book.'),
      ],
    }),
  },
  {
    id: 'holidays', name: 'Our family Christmas', cover: 0,
    wrap: () => ({
      title: 'Christmas at the Sus', subtitle: 'Twelve days, fully accounted for.', owner: 'the whole family', period: '2026',
      outro: 'Merry Christmas', note: '', style: 'modern', theme: 'christmas', custom: { ...DEFAULT_CUSTOM }, format: 'story', pace: 4.5,
      stats: [
        s('number', 'Cookies baked', '412', '', 'Gingerbread outnumbered sugar cookies three to one.'),
        s('list', 'Most played carols', '', '', 'Counted from the kitchen speaker.', [
          { name: 'Last Christmas', value: '38' }, { name: 'Jingle Bell Rock', value: '27' }, { name: 'Feliz Navidad', value: '21' }, { name: 'Silent Night', value: '12' }]),
        s('percent', 'Gifts wrapped before the 24th', '64', '%', 'The rest happened after midnight.'),
        s('number', 'Miles driven to see family', '1,180', 'mi', 'Three states, one very patient dog.'),
        s('word', 'The season, in a word', 'Cozy', '', 'Voted unanimously over cocoa.'),
      ],
    }),
  },
  {
    id: 'company', name: 'Team year in review', cover: 4,
    wrap: () => ({
      title: 'Shipped in 2026', subtitle: 'What the team built this year.', owner: 'Platform team', period: '2026',
      outro: 'Onward to 2027', note: '', style: 'modern', theme: 'default', custom: { ...DEFAULT_CUSTOM }, format: 'wide', pace: 4.5,
      stats: [
        s('number', 'Pull requests merged', '3,418', '', 'About 13 every working day.'),
        s('percent', 'Uptime', '99.98', '%', 'Under two hours of downtime in twelve months.'),
        s('number', 'Median deploy time', '6.2', 'min', 'Down from 41 minutes in January.'),
        s('list', 'Busiest services', '', '', 'By requests served.', [
          { name: 'Gateway', value: '9.1B' }, { name: 'Search', value: '4.4B' }, { name: 'Auth', value: '2.9B' }]),
      ],
    }),
  },
];

export const defaultWrap = (): Wrap => EXAMPLES[0].wrap();

/** A fresh wrap that keeps the look of the one being replaced. */
export const blankWrap = (look: Wrap): Wrap => {
  const year = String(new Date().getFullYear());
  return {
    title: 'My ' + year, subtitle: '', owner: '', period: year, outro: 'That was my ' + year, note: '',
    style: look.style, theme: look.theme, custom: look.custom, format: look.format, pace: 4.5, stats: [blankStat()],
  };
};

export interface ParsedValue { prefix: string; number: number | null; decimals: number; grouped: boolean; suffix: string; raw: string }

const MULT: Record<string, number> = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, b: 1e9, B: 1e9 };

export function parseValue(raw: string): ParsedValue {
  const t = raw.trim();
  const m = t.match(/^([^\d.-]*?)(-?[\d,]*\.?\d+)(.*)$/);
  if (!m) return { prefix: '', number: null, decimals: 0, grouped: false, suffix: '', raw: t };
  const num = m[2].replace(/,/g, '');
  const dot = num.indexOf('.');
  return {
    prefix: m[1], number: Number(num), decimals: dot < 0 ? 0 : num.length - dot - 1,
    grouped: m[2].includes(',') || Math.abs(Number(num)) >= 10000, suffix: m[3], raw: t,
  };
}

/** Numeric magnitude for sizing visuals, understanding 9.1B style suffixes. */
export function magnitude(raw: string): number {
  const p = parseValue(raw);
  if (p.number === null) return 0;
  const mult = MULT[p.suffix.trim().charAt(0)] ?? 1;
  return Math.abs(p.number * mult);
}

export function formatProgress(p: ParsedValue, k: number): string {
  if (p.number === null) return p.raw;
  if (k >= 1) return p.raw;
  const v = p.number * k;
  const str = p.grouped
    ? v.toLocaleString('en-US', { minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals })
    : v.toFixed(p.decimals);
  return p.prefix + str + p.suffix;
}

export function percentOf(stat: Stat): number {
  const p = parseValue(stat.value);
  if (p.number === null) return 0;
  return Math.max(0, Math.min(1, p.number / 100));
}

export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n <= 0 || n >= 4000) return String(n);
  const table: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, r] of table) while (n >= v) { out += r; n -= v; }
  return out;
}

const clampStr = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : fallback);

export function sanitizeStat(raw: unknown): Stat | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kinds: StatKind[] = ['number', 'percent', 'list', 'word'];
  let kind = (kinds.includes(r.kind as StatKind) ? r.kind : 'number') as StatKind;
  const items = Array.isArray(r.items)
    ? r.items.slice(0, MAX_ITEMS).map(i => {
      const o = (i ?? {}) as Record<string, unknown>;
      return { name: clampStr(o.name ?? o.label, 48), value: clampStr(o.value, 24) };
    }).filter(i => i.name)
    : [];
  if (items.length && !r.kind) kind = 'list';
  const object = sanitizePicks(r.object);
  return {
    id: uid(), kind,
    label: clampStr(r.label ?? r.title, 60, 'Untitled'),
    value: clampStr(r.value, 40),
    unit: clampStr(r.unit, 16),
    caption: clampStr(r.caption ?? r.note, 160),
    items,
    ...(object && { object }),
  };
}

export function sanitizeWrap(raw: unknown, base: Wrap = defaultWrap()): Wrap {
  if (Array.isArray(raw)) raw = { stats: raw };
  if (!raw || typeof raw !== 'object') throw new Error('Expected a JSON object or a list of stats.');
  const r = raw as Record<string, unknown>;
  const stats = Array.isArray(r.stats) ? r.stats.map(sanitizeStat).filter((x): x is Stat => !!x).slice(0, MAX_STATS) : base.stats;
  if (!stats.length) throw new Error('No stats found. Each stat needs at least a label and a value.');
  const pace = Number(r.pace);
  return {
    title: clampStr(r.title, 80, base.title),
    subtitle: clampStr(r.subtitle, 120, base.subtitle),
    owner: clampStr(r.owner, 48, base.owner),
    period: clampStr(r.period, 24, base.period),
    outro: clampStr(r.outro, 60, base.outro),
    note: tidyNote(clampStr(r.note, 1000)).trim(),
    style: r.style === 'classic' || r.style === 'modern' ? r.style : base.style,
    ...sanitizeTheme(r, base),
    format: r.format === 'story' || r.format === 'square' || r.format === 'wide' ? r.format : base.format,
    pace: Number.isFinite(pace) && pace >= 3 && pace <= 8 ? pace : base.pace,
    stats,
  };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map(x => x.trim());
}

/** CSV with a header row: label,value,unit,caption,kind,items. items look like "Name=12|Other=9". */
export function parseCsv(text: string): unknown[] {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (lines.length < 2) throw new Error('The CSV needs a header row and at least one stat.');
  const head = splitCsvLine(lines[0]).map(h => h.toLowerCase());
  if (!head.includes('label') || !(head.includes('value') || head.includes('items')))
    throw new Error('The CSV header needs label and value columns.');
  return lines.slice(1).map(line => {
    const cells = splitCsvLine(line);
    const row: Record<string, unknown> = {};
    head.forEach((h, i) => { row[h] = cells[i] ?? ''; });
    if (typeof row.items === 'string' && row.items) {
      row.items = (row.items as string).split('|').map(pair => {
        const [name, value = ''] = pair.split('=');
        return { name: name.trim(), value: value.trim() };
      });
    } else delete row.items;
    if (!row.kind) delete row.kind;
    return row;
  });
}

/** A stat without its id or anything that reads back the same when left out. */
function compactStat({ id: _id, kind, label, value, unit, caption, items, object }: Stat) {
  return {
    kind, label, ...(value && { value }), ...(unit && { unit }), ...(caption && { caption }),
    ...(items.length && { items }), ...(object && { object: compactPicks(object) }),
  };
}

export function encodeShare(w: Wrap): string {
  const { theme, custom, note, ...rest } = w;
  const look = theme === 'custom' ? { theme, custom } : theme === 'default' ? {} : { theme };
  const json = JSON.stringify({ ...rest, ...(note && { note }), ...look, stats: w.stats.map(compactStat) });
  const bytes = deflateSync(strToU8(json), { level: 9 });
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeShare(code: string): Wrap {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return sanitizeWrap(JSON.parse(strFromU8(inflateSync(bytes))));
}

/** The wrap as plain data, without the ids that only the editor uses. */
export function plainWrap(w: Wrap) {
  return { ...w, stats: w.stats.map(({ id: _id, object, ...rest }) => ({ ...rest, ...(object && { object: compactPicks(object) }) })) };
}

/** Whether two wraps have the same contents. */
export const sameWrap = (a: Wrap, b: Wrap) => a === b || print(a) === print(b);
const print = (w: Wrap) => JSON.stringify(plainWrap(sanitizeWrap(plainWrap(w))));

export const exportJson = (w: Wrap) => JSON.stringify(plainWrap(w), null, 2);

export function slugify(t: string) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'wrap';
}
