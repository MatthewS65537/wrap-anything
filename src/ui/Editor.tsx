import { useId, useRef, useState } from 'react';
import { blankStat, KIND_LABEL, MAX_ITEMS, MAX_STATS, uid, type Stat, type StatKind, type Wrap } from '../model';
import { IconCopy, IconDown, IconPlus, IconTrash, IconUp, KindGlyph } from './icons';

interface Props {
  wrap: Wrap;
  onChange: (w: Wrap) => void;
  selected: string | null;
  onSelect: (id: string | null, slide: number) => void;
}

const KINDS: StatKind[] = ['number', 'percent', 'list', 'word'];

function Field({ label, children, hint }: { label: string; children: (id: string) => React.ReactNode; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Editor({ wrap, onChange, selected, onSelect }: Props) {
  const set = <K extends keyof Wrap>(k: K, v: Wrap[K]) => onChange({ ...wrap, [k]: v });
  const setStat = (id: string, patch: Partial<Stat>) => onChange({ ...wrap, stats: wrap.stats.map(s => (s.id === id ? { ...s, ...patch } : s)) });
  const [adding, setAdding] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  const add = (kind: StatKind) => {
    const stat = blankStat(kind);
    onChange({ ...wrap, stats: [...wrap.stats, stat] });
    setAdding(false);
    onSelect(stat.id, wrap.stats.length + 1);
    requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  const move = (i: number, d: number) => {
    const stats = [...wrap.stats];
    const [s] = stats.splice(i, 1);
    stats.splice(i + d, 0, s);
    onChange({ ...wrap, stats });
    onSelect(s.id, i + d + 1);
  };
  const duplicate = (i: number) => {
    if (wrap.stats.length >= MAX_STATS) return;
    const copy = { ...wrap.stats[i], id: uid(), items: wrap.stats[i].items.map(x => ({ ...x })) };
    const stats = [...wrap.stats];
    stats.splice(i + 1, 0, copy);
    onChange({ ...wrap, stats });
    onSelect(copy.id, i + 2);
  };
  const remove = (i: number) => {
    if (wrap.stats.length <= 1) return;
    onChange({ ...wrap, stats: wrap.stats.filter((_, j) => j !== i) });
    onSelect(null, Math.min(i + 1, wrap.stats.length - 1));
  };

  return (
    <div className="editor">
      <section className="group" aria-labelledby="cover-h">
        <h2 id="cover-h" onClick={() => onSelect(null, 0)}>Cover</h2>
        <Field label="Title">{id => <input id={id} value={wrap.title} maxLength={80} onChange={e => set('title', e.target.value)} onFocus={() => onSelect(null, 0)} />}</Field>
        <Field label="Subtitle">{id => <input id={id} value={wrap.subtitle} maxLength={120} onChange={e => set('subtitle', e.target.value)} onFocus={() => onSelect(null, 0)} />}</Field>
        <div className="row">
          <Field label="Made for">{id => <input id={id} value={wrap.owner} maxLength={48} onChange={e => set('owner', e.target.value)} onFocus={() => onSelect(null, 0)} />}</Field>
          <Field label="Period">{id => <input id={id} value={wrap.period} maxLength={24} placeholder="2026" onChange={e => set('period', e.target.value)} onFocus={() => onSelect(null, 0)} />}</Field>
        </div>
      </section>

      <section className="group" aria-labelledby="stats-h">
        <div className="group-head">
          <h2 id="stats-h">Stats</h2>
          <span className="count">{wrap.stats.length} of {MAX_STATS}</span>
        </div>
        <ol className="stats" ref={listRef}>
          {wrap.stats.map((s, i) => {
            const open = s.id === selected;
            return (
              <li key={s.id} className="stat" data-open={open || undefined}>
                <button className="stat-head" aria-expanded={open} onClick={() => onSelect(open ? null : s.id, i + 1)}>
                  <span className="glyph"><KindGlyph kind={s.kind} /></span>
                  <span className="stat-title">{s.label || 'Untitled stat'}</span>
                  <span className="stat-value">{s.kind === 'list' ? (s.items[0]?.name ?? '') : s.value + (s.unit && s.kind !== 'word' ? (s.unit === '%' ? '%' : ' ' + s.unit) : '')}</span>
                </button>
                {open && <StatFields stat={s} onPatch={p => setStat(s.id, p)} />}
                {open && (
                  <div className="stat-actions">
                    <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><IconUp /></button>
                    <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === wrap.stats.length - 1} aria-label="Move down"><IconDown /></button>
                    <button className="icon-btn" onClick={() => duplicate(i)} disabled={wrap.stats.length >= MAX_STATS} aria-label="Duplicate"><IconCopy /></button>
                    <span className="spacer" />
                    <button className="text-btn danger" onClick={() => remove(i)} disabled={wrap.stats.length <= 1}><IconTrash /> Remove</button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {adding ? (
          <div className="kind-pick" role="group" aria-label="Choose a stat type">
            {KINDS.map(k => (
              <button key={k} onClick={() => add(k)}>
                <KindGlyph kind={k} />
                <span>{KIND_LABEL[k]}</span>
              </button>
            ))}
          </div>
        ) : (
          <button className="add-btn" onClick={() => setAdding(true)} disabled={wrap.stats.length >= MAX_STATS}><IconPlus /> Add a stat</button>
        )}
      </section>

      <section className="group" aria-labelledby="end-h">
        <h2 id="end-h" onClick={() => onSelect(null, wrap.stats.length + 1)}>Closing</h2>
        <Field label="Closing line">{id => <input id={id} value={wrap.outro} maxLength={60} onChange={e => set('outro', e.target.value)} onFocus={() => onSelect(null, wrap.stats.length + 1)} />}</Field>
        <Field label={'Seconds per slide: ' + wrap.pace.toFixed(1)}>
          {id => <input id={id} type="range" min={3} max={8} step={0.5} value={wrap.pace} onChange={e => set('pace', Number(e.target.value))} />}
        </Field>
      </section>
    </div>
  );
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
  return (
    <div className="stat-body">
      <div className="segmented" role="radiogroup" aria-label="Stat type">
        {KINDS.map(k => (
          <button key={k} role="radio" aria-checked={stat.kind === k} onClick={() => changeKind(k)}>{KIND_LABEL[k]}</button>
        ))}
      </div>
      <Field label="Label">{id => <input id={id} value={stat.label} maxLength={60} onChange={e => onPatch({ label: e.target.value })} />}</Field>
      {stat.kind !== 'list' && (
        <div className="row">
          <Field label={stat.kind === 'word' ? 'Word or phrase' : stat.kind === 'percent' ? 'Percent' : 'Value'} hint={stat.kind === 'number' ? 'Counts up from zero. Prefixes like $ work.' : undefined}>
            {id => <input id={id} value={stat.value} maxLength={40} inputMode={stat.kind === 'word' ? 'text' : 'decimal'} onChange={e => onPatch({ value: e.target.value })} />}
          </Field>
          {stat.kind === 'number' && (
            <Field label="Unit">{id => <input id={id} value={stat.unit} maxLength={16} placeholder="km, hrs" onChange={e => onPatch({ unit: e.target.value })} />}</Field>
          )}
        </div>
      )}
      {stat.kind === 'list' && (
        <fieldset className="items">
          <legend>Ranked items</legend>
          {stat.items.map((it, i) => (
            <div className="item-row" key={i}>
              <span className="rank" aria-hidden="true">{i + 1}</span>
              <input aria-label={'Item ' + (i + 1) + ' name'} value={it.name} maxLength={48} onChange={e => setItem(i, { name: e.target.value })} />
              <input aria-label={'Item ' + (i + 1) + ' value'} className="short" value={it.value} maxLength={24} onChange={e => setItem(i, { value: e.target.value })} />
              <button className="icon-btn" aria-label={'Remove item ' + (i + 1)} disabled={stat.items.length <= 1} onClick={() => onPatch({ items: stat.items.filter((_, j) => j !== i) })}><IconTrash /></button>
            </div>
          ))}
          {stat.items.length < MAX_ITEMS && (
            <button className="text-btn" onClick={() => onPatch({ items: [...stat.items, { name: '', value: '' }] })}><IconPlus /> Add item</button>
          )}
        </fieldset>
      )}
      <Field label="Caption">{id => <textarea id={id} rows={2} value={stat.caption} maxLength={160} onChange={e => onPatch({ caption: e.target.value })} />}</Field>
    </div>
  );
}
