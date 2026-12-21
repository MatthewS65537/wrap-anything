import { lazy, memo, Suspense, useMemo } from 'react';
import type { StatKind, Wrap } from '../model';
import { objectsFor, type ObjectId } from '../objects';
import { withObject, type Slide } from '../render/timeline';

const Still = lazy(() => import('./Still'));

/** Thumbnails show the object, not the stat, so their contents never change while someone types. */
const SAMPLE: Record<StatKind, { value: string; items: { name: string; value: string }[] }> = {
  number: { value: '2480', items: [] },
  percent: { value: '68', items: [] },
  list: { value: '', items: ['10', '8', '6', '4'].map(value => ({ name: '', value })) },
  word: { value: 'Aa', items: [] },
};

interface Props { wrap: Wrap; slide: Slide; auto: ObjectId; picked: ObjectId | undefined; onPick: (id: ObjectId | undefined) => void }

export const ObjectPicker = memo(function ObjectPicker({ wrap, slide, auto, picked, onPick }: Props) {
  const kind = slide.stat!.kind;
  const sample = useMemo(() => ({ ...slide, stat: { ...slide.stat!, ...SAMPLE[kind] } }), [slide, kind]);
  const tile = (id: ObjectId, name: string, checked: boolean, pick: ObjectId | undefined) => (
    <button key={pick ?? 'auto'} role="radio" aria-checked={checked} className="object-tile" onClick={() => onPick(pick)}>
      <span className="object-art" data-ground={wrap.style === 'classic' ? slide.ground : undefined}>
        <Suspense fallback={null}><Still wrap={wrap} slide={withObject(wrap, sample, id)} width={52} height={52} /></Suspense>
      </span>
      <span>{name}</span>
    </button>
  );
  return (
    <div className="field" role="radiogroup" aria-label="3D object">
      <span className="field-label" aria-hidden="true">3D object</span>
      <div className="object-grid">
        {tile(auto, 'Auto', !picked, undefined)}
        {objectsFor(wrap.style, kind).map(([id, name]) => tile(id, name, picked === id, id))}
      </div>
    </div>
  );
}, (a, b) => a.picked === b.picked && a.auto === b.auto && a.onPick === b.onPick && a.wrap.style === b.wrap.style && a.wrap.theme === b.wrap.theme
  && a.wrap.custom === b.wrap.custom && a.slide.tone === b.slide.tone && a.slide.ground === b.slide.ground && a.slide.stat!.kind === b.slide.stat!.kind);
