import type { Stat, StatKind, Style } from './model';

/**
 * The 3D objects a stat can be drawn as. Ids are unique across styles, so a stat can hold one pick per
 * style and a bare id in a JSON or CSV file says which style it belongs to.
 */
export const OBJECTS = {
  modern: {
    number: { blocks: 'Blocks', marbles: 'Marbles', rings: 'Rings', spiral: 'Spiral' },
    percent: { ring: 'Ring', tube: 'Tube', tiles: 'Tiles' },
    list: { bars: 'Bars', podium: 'Podium', bubbles: 'Bubbles' },
    word: { pill: 'Pill', letter: 'Letter block', speech: 'Speech bubble' },
  },
  classic: {
    number: { coins: 'Coins', abacus: 'Abacus', hourglass: 'Hourglass', armillary: 'Armillary' },
    percent: { dial: 'Dial', decanter: 'Decanter', pegs: 'Peg board' },
    list: { books: 'Books', candles: 'Candles', chessmen: 'Chessmen' },
    word: { seal: 'Wax seal', quill: 'Quill', book: 'Open book' },
  },
} as const satisfies Record<Style, Record<StatKind, Record<string, string>>>;

type Leaf<T> = T extends Record<string, infer U> ? (U extends Record<string, unknown> ? keyof U : never) : never;
export type ObjectId = Leaf<(typeof OBJECTS)['modern']> | Leaf<(typeof OBJECTS)['classic']>;
export type ObjectPicks = Partial<Record<Style, ObjectId>>;

const STYLES: Style[] = ['modern', 'classic'];

export const objectsFor = (style: Style, kind: StatKind) => Object.entries(OBJECTS[style][kind]) as [ObjectId, string][];

/** Accepts a bare id or a per-style map and drops anything that is not an object. */
export function sanitizePicks(raw: unknown): ObjectPicks | undefined {
  const out: ObjectPicks = {};
  const ids = typeof raw === 'string' ? [raw] : raw && typeof raw === 'object' ? Object.values(raw) : [];
  for (const id of ids) {
    const style = STYLES.find(s => Object.values(OBJECTS[s]).some(set => typeof id === 'string' && Object.hasOwn(set, id)));
    if (style) out[style] = id as ObjectId;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The shortest form that reads back the same: nothing, one id, or both. */
export function compactPicks(p: ObjectPicks | undefined): string | ObjectPicks | undefined {
  const ids = Object.values(p ?? {});
  return ids.length > 1 ? p : ids[0];
}

/** The user's pick, if it belongs to this style and stat type. */
export function pickedObject(stat: Stat, style: Style): ObjectId | undefined {
  const id = stat.object?.[style];
  return id && Object.hasOwn(OBJECTS[style][stat.kind], id) ? id : undefined;
}

/** Objects that suit what a number measures, read from its unit or currency sign. */
function suits(stat: Stat, style: Style): ObjectId | undefined {
  if (stat.kind !== 'number') return undefined;
  const unit = stat.unit.trim().toLowerCase();
  if (style === 'classic') {
    if (/[$€£¥₹]/.test(stat.value + unit)) return 'coins';
    if (/^(s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?|days?|nights?|weeks?|months?|years?)$/.test(unit)) return 'hourglass';
    if (/^(km|mi|miles?|kilomet(er|re)s?|countries|cities)$/.test(unit)) return 'armillary';
  } else if (/^(m|ft|feet|met(er|re)s?|floors?|steps?|flights?)$/.test(unit)) return 'spiral';
  return undefined;
}

/**
 * One object per stat. Picks are kept; every other stat gets one that suits it, or else the least used
 * for its type, and never the same as the slide before it or a pick right after it.
 */
export function assignObjects(stats: Stat[], style: Style): ObjectId[] {
  const picks = stats.map(s => pickedObject(s, style));
  const used = new Map<ObjectId, number>();
  const out: ObjectId[] = [];
  stats.forEach((stat, i) => {
    let id = picks[i];
    if (!id) {
      const free = objectsFor(style, stat.kind).map(([o]) => o).filter(o => o !== out[i - 1] && o !== picks[i + 1]);
      const suited = suits(stat, style);
      const least = Math.min(...free.map(o => used.get(o) ?? 0));
      id = suited && !used.has(suited) && free.includes(suited) ? suited : free.find(o => (used.get(o) ?? 0) === least)!;
    }
    used.set(id, (used.get(id) ?? 0) + 1);
    out.push(id);
  });
  return out;
}
