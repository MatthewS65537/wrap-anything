import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { blankStat, KIND_LABEL, MAX_ITEMS, MAX_NOTE, MAX_STATS, parseValue, tidyNote, uid, type Stat, type StatKind, type Wrap } from '../model';
import { assignObjects, pickedObject, type ObjectId } from '../objects';
import { buildSlides, type Slide } from '../render/timeline';
import { useReorder } from './hooks';
import { IconBack, IconCopy, IconDown, IconGrip, IconPlus, IconTrash, IconUp, KindGlyph } from './icons';
import { ObjectPicker } from './ObjectPicker';

export type Edit = (change: (w: Wrap) => Wrap) => void;

interface Props {
  wrap: Wrap;
  edit: Edit;
  selected: string | null;
  phone: boolean;
  /** Opens a stat, or closes the open one, and shows a slide in the preview. */
  onSelect: (id: string | null, slide: number) => void;
  /** Shows a slide without touching the selection. */
  onShow: (slide: number, replay?: boolean) => void;
  onRemoved: (stat: Stat, index: number) => void;
}

const KINDS: StatKind[] = ['number', 'percent', 'list', 'word'];

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  );
}

export function PaceField({ pace, edit }: { pace: number; edit: Edit }) {
  return (
    <Field label={'Seconds per slide: ' + pace.toFixed(1)}>
      {id => <input id={id} type="range" min={3} max={8} step={0.5} value={pace} onChange={e => { const v = Number(e.target.value); edit(w => ({ ...w, pace: v })); }} />}
    </Field>
  );
}

const NoteField = memo(function NoteField({ note, edit }: { note: string; edit: Edit }) {
  const id = useId(), left = MAX_NOTE - note.length;
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>Note, if you like</label>
        <span className="count" id={id + 'n'} data-low={left <= 20 || undefined}>{note.length} of {MAX_NOTE}</span>
      </div>
      <textarea
        id={id} rows={3} value={note} maxLength={MAX_NOTE} aria-describedby={id + 'n'} placeholder="A sentence or two to end on"
        onChange={e => { const v = tidyNote(e.target.value); edit(w => ({ ...w, note: v })); }}
      />
    </div>
  );
});

type TextKey = 'title' | 'subtitle' | 'owner' | 'period' | 'outro';

const TextField = memo(function TextField({ name, label, value, max, placeholder, edit }: { name: TextKey; label: string; value: string; max: number; placeholder?: string; edit: Edit }) {
  return (
    <Field label={label}>
      {id => <input id={id} value={value} maxLength={max} placeholder={placeholder} onChange={e => { const v = e.target.value; edit(w => ({ ...w, [name]: v })); }} />}
    </Field>
  );
});

export const Editor = memo(function Editor({ wrap, edit, selected, phone, onSelect, onShow, onRemoved }: Props) {
  const [adding, setAdding] = useState(false);
  const [announce, setAnnounce] = useState('');
  const now = useRef(wrap);
  now.current = wrap;

  const move = useCallback((from: number, to: number) => {
    const { stats } = now.current, stat = stats[from];
    if (!stat || to < 0 || to >= stats.length) return;
    edit(w => {
      const next = [...w.stats];
      next.splice(to, 0, ...next.splice(from, 1));
      return { ...w, stats: next };
    });
    onShow(to + 1);
    setAnnounce((stat.label || 'Untitled stat') + ' moved to ' + (to + 1) + ' of ' + stats.length);
  }, [edit, onShow]);
  const { list, grab } = useReorder(move);
  const grabRef = useRef(grab);
  grabRef.current = grab;

  const actions = useMemo(() => ({
    patch: (id: string, patch: Partial<Stat>) => edit(w => ({ ...w, stats: w.stats.map(s => (s.id === id ? { ...s, ...patch } : s)) })),
    pick: (id: string, object: ObjectId | undefined) => {
      const { stats, style } = now.current, i = stats.findIndex(s => s.id === id);
      edit(w => ({ ...w, stats: w.stats.map(s => {
        if (s.id !== id) return s;
        const { [style]: _old, ...others } = s.object ?? {};
        const picks = object ? { ...others, [style]: object } : others;
        const { object: _drop, ...rest } = s;
        return Object.keys(picks).length ? { ...rest, object: picks } : rest;
      }) }));
      onShow(i + 1, true);
    },
    duplicate: (i: number) => {
      const { stats } = now.current;
      if (stats.length >= MAX_STATS) return;
      const copy = { ...stats[i], id: uid(), items: stats[i].items.map(x => ({ ...x })) };
      edit(w => ({ ...w, stats: [...w.stats.slice(0, i + 1), copy, ...w.stats.slice(i + 1)] }));
      onSelect(copy.id, i + 2);
    },
    remove: (i: number) => {
      const { stats } = now.current, stat = stats[i];
      if (stats.length <= 1) return;
      edit(w => ({ ...w, stats: w.stats.filter(s => s.id !== stat.id) }));
      onSelect(null, Math.min(i + 1, stats.length - 1));
      onRemoved(stat, i);
    },
    grab: (e: React.PointerEvent<HTMLElement>, i: number) => grabRef.current(e, i),
    move, open: onSelect, show: onShow,
  }), [edit, move, onSelect, onShow, onRemoved]);

  const add = (kind: StatKind) => {
    const stat = blankStat(kind);
    edit(w => ({ ...w, stats: [...w.stats, stat] }));
    setAdding(false);
    onSelect(stat.id, wrap.stats.length + 1);
  };

  const openIndex = wrap.stats.findIndex(s => s.id === selected), open = wrap.stats[openIndex];
  const look = useMemo(() => {
    if (!open) return null;
    const { object: _pick, ...plain } = open;
    return {
      slide: buildSlides(wrap)[openIndex + 1],
      auto: assignObjects(wrap.stats.map(s => (s === open ? plain : s)), wrap.style)[openIndex],
      picked: pickedObject(open, wrap.style),
    };
  }, [wrap, open, openIndex]);

  return (
    <div className="editor" data-open={open ? '' : undefined}>
      <section className="group" aria-labelledby="cover-h" onFocus={() => onShow(0)}>
        <h2 id="cover-h">Cover</h2>
        <TextField name="title" label="Title" value={wrap.title} max={80} edit={edit} />
        <TextField name="subtitle" label="Subtitle" value={wrap.subtitle} max={120} edit={edit} />
        <div className="row">
          <TextField name="owner" label="Made for" value={wrap.owner} max={48} edit={edit} />
          <TextField name="period" label="Period" value={wrap.period} max={24} placeholder="2026" edit={edit} />
        </div>
      </section>

      <section className="group stats-group" aria-labelledby="stats-h">
        <div className="group-head">
          <h2 id="stats-h">Stats</h2>
          <span className="count">{wrap.stats.length} of {MAX_STATS}</span>
        </div>
        <ol className="stats" ref={list}>
          {wrap.stats.map((s, i) => {
            const mine = s === open;
            return (
              <StatRow
                key={s.id} stat={s} index={i} total={wrap.stats.length} open={mine} phone={phone} actions={actions}
                wrap={mine ? wrap : null} slide={mine ? look!.slide : null} auto={mine ? look!.auto : null} picked={mine ? look!.picked : undefined}
              />
            );
          })}
        </ol>
        {adding ? (
          <div className="kind-pick" role="group" aria-label="Choose a stat type">
            {KINDS.map((k, i) => (
              <button key={k} autoFocus={i === 0} onClick={() => add(k)}>
                <KindGlyph kind={k} />
                <span>{KIND_LABEL[k]}</span>
              </button>
            ))}
          </div>
        ) : (
          <button className="add-btn" onClick={() => setAdding(true)} disabled={wrap.stats.length >= MAX_STATS}><IconPlus /> Add a stat</button>
        )}
        <span className="visually-hidden" role="status">{announce}</span>
      </section>

      <section className="group" aria-labelledby="end-h" onFocus={() => onShow(wrap.stats.length + 1)}>
        <h2 id="end-h">Closing</h2>
        <TextField name="outro" label="Closing line" value={wrap.outro} max={60} edit={edit} />
        <NoteField note={wrap.note} edit={edit} />
        {!phone && <PaceField pace={wrap.pace} edit={edit} />}
      </section>
    </div>
  );
});

interface RowActions {
  patch: (id: string, patch: Partial<Stat>) => void;
  pick: (id: string, object: ObjectId | undefined) => void;
  duplicate: (i: number) => void;
  remove: (i: number) => void;
  grab: (e: React.PointerEvent<HTMLElement>, i: number) => void;
  move: (from: number, to: number) => void;
  open: (id: string | null, slide: number) => void;
  show: (slide: number) => void;
}

interface RowProps {
  stat: Stat; index: number; total: number; open: boolean; phone: boolean; actions: RowActions;
  wrap: Wrap | null; slide: Slide | null; auto: ObjectId | null; picked: ObjectId | undefined;
}

const summary = (s: Stat) => (s.kind === 'list' ? s.items[0]?.name ?? '' : s.value + (s.unit && s.kind !== 'word' ? (s.unit === '%' ? '%' : ' ' + s.unit) : ''));

const StatRow = memo(function StatRow({ stat, index, total, open, phone, actions, wrap, slide, auto, picked }: RowProps) {
  const row = useRef<HTMLLIElement>(null), grip = useRef<HTMLButtonElement>(null);
  const name = stat.label || 'Untitled stat';
  const { id } = stat;
  const patch = useCallback((p: Partial<Stat>) => actions.patch(id, p), [actions, id]);
  const pick = useCallback((o: ObjectId | undefined) => actions.pick(id, o), [actions, id]);

  // Opening one row closes another, which can push this one out of view.
  useLayoutEffect(() => {
    const el = row.current!, view = el.closest('.editor')!;
    if (open) el.scrollIntoView({ block: phone || el.offsetHeight > view.clientHeight ? 'start' : 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Moving a row in the list drops focus from its handle, so put it back for the next key press.
  const moved = useRef(false);
  useEffect(() => { if (moved.current) { moved.current = false; grip.current?.focus(); } }, [index]);

  return (
    <li ref={row} className="stat" data-open={open || undefined} onFocus={e => { if (open && (e.target as HTMLElement).closest('.stat-body')) actions.show(index + 1); }}>
      <div className="stat-row">
        <button
          ref={grip} className="grip" aria-label={'Move ' + name + ', ' + (index + 1) + ' of ' + total + '. Drag, or press up and down.'}
          onPointerDown={e => actions.grab(e, index)}
          onKeyDown={e => {
            const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
            if (!d) return;
            e.preventDefault();
            moved.current = index + d >= 0 && index + d < total;
            actions.move(index, index + d);
          }}
        ><IconGrip /></button>
        <button className="stat-head" aria-expanded={open} onClick={() => actions.open(open ? null : id, index + 1)}>
          {phone && open && <IconBack />}
          <span className="glyph"><KindGlyph kind={stat.kind} /></span>
          <span className="stat-title">{phone && open ? 'All stats' : name}</span>
          <span className="stat-value">{summary(stat)}</span>
        </button>
      </div>
      {open && (
        <>
          <div className="stat-body">
            <StatFields stat={stat} onPatch={patch} />
            <ObjectPicker wrap={wrap!} slide={slide!} auto={auto!} picked={picked} onPick={pick} />
          </div>
          <div className="stat-actions">
            <button className="icon-btn" onClick={() => actions.move(index, index - 1)} disabled={index === 0} aria-label="Move up" title="Move up"><IconUp /></button>
            <button className="icon-btn" onClick={() => actions.move(index, index + 1)} disabled={index === total - 1} aria-label="Move down" title="Move down"><IconDown /></button>
            <button className="text-btn quiet" onClick={() => actions.duplicate(index)} disabled={total >= MAX_STATS}><IconCopy /> Duplicate</button>
            <span className="spacer" />
            <button className="text-btn danger" onClick={() => actions.remove(index)} disabled={total <= 1}><IconTrash /> Remove</button>
          </div>
        </>
      )}
    </li>
  );
});

function hint(stat: Stat) {
  const { number } = parseValue(stat.value);
  if (stat.kind === 'number') return number === null && stat.value.trim() ? 'There is no number here to count up. The Word type suits text better.' : 'Counts up from zero. Signs like $, k and commas are kept.';
  if (stat.kind === 'percent' && (number === null || number < 0 || number > 100)) return 'Use a number from 0 to 100.';
  return null;
}

function StatFields({ stat, onPatch }: { stat: Stat; onPatch: (p: Partial<Stat>) => void }) {
  const changeKind = (kind: StatKind) => {
    const patch: Partial<Stat> = { kind };
    if (kind === 'list' && !stat.items.length) patch.items = blankStat('list').items;
    if (kind === 'percent' && !stat.unit) patch.unit = '%';
    if (kind !== 'percent' && stat.unit === '%') patch.unit = '';
    onPatch(patch);
  };
  const setItem = (i: number, p: Partial<{ name: string; value: string }>) => onPatch({ items: stat.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const note = hint(stat);
  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="Stat type">
        {KINDS.map(k => (
          <button key={k} role="radio" aria-checked={stat.kind === k} onClick={() => changeKind(k)}>{KIND_LABEL[k]}</button>
        ))}
      </div>
      <Field label="Label">{id => <input id={id} value={stat.label} maxLength={60} onChange={e => onPatch({ label: e.target.value })} />}</Field>
      {stat.kind !== 'list' && (
        <div className="row">
          <Field label={stat.kind === 'word' ? 'Word or phrase' : stat.kind === 'percent' ? 'Percent' : 'Value'}>
            {id => <input id={id} value={stat.value} maxLength={40} inputMode={stat.kind === 'percent' ? 'decimal' : 'text'} aria-describedby={note ? id + 'n' : undefined} onChange={e => onPatch({ value: e.target.value })} />}
          </Field>
          {stat.kind === 'number' && (
            <Field label="Unit">{id => <input id={id} value={stat.unit} maxLength={16} placeholder="km, hrs" onChange={e => onPatch({ unit: e.target.value })} />}</Field>
          )}
          {note && <small>{note}</small>}
        </div>
      )}
      {stat.kind === 'list' && (
        <fieldset className="items">
          <legend>Ranked items</legend>
          {stat.items.map((it, i) => (
            <div className="item-row" key={i}>
              <span className="rank" aria-hidden="true">{i + 1}</span>
              <input aria-label={'Item ' + (i + 1) + ' name'} placeholder="Name" value={it.name} maxLength={48} onChange={e => setItem(i, { name: e.target.value })} />
              <input aria-label={'Item ' + (i + 1) + ' value'} placeholder="Value" className="short" value={it.value} maxLength={24} onChange={e => setItem(i, { value: e.target.value })} />
              <button className="icon-btn" aria-label={'Remove item ' + (i + 1)} disabled={stat.items.length <= 1} onClick={() => onPatch({ items: stat.items.filter((_, j) => j !== i) })}><IconTrash /></button>
            </div>
          ))}
          {stat.items.length < MAX_ITEMS && (
            <button className="text-btn" onClick={() => onPatch({ items: [...stat.items, { name: '', value: '' }] })}><IconPlus /> Add item</button>
          )}
        </fieldset>
      )}
      <Field label="Caption">{id => <textarea id={id} rows={2} value={stat.caption} maxLength={160} onChange={e => onPatch({ caption: e.target.value })} />}</Field>
    </>
  );
}
