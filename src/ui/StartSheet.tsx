import { lazy, Suspense, useMemo, useRef } from 'react';
import { EXAMPLES, type Example } from '../model';
import { buildSlides } from '../render/timeline';
import { classicTheme, mix, modernTheme } from '../theme';
import { IconPlus, IconUpload } from './icons';
import { Sheet } from './Sheet';

const Still = lazy(() => import('./Still'));

interface Props {
  first: boolean;
  onExample: (id: string) => void;
  onBlank: () => void;
  onFile: (file: File) => void;
  onClose: () => void;
}

function Card({ example, onPick }: { example: Example; onPick: () => void }) {
  const wrap = useMemo(example.wrap, [example]);
  const slide = buildSlides(wrap)[example.cover];
  const ground = wrap.style === 'modern' ? modernTheme(wrap).bg : slide.ground === 'paper' ? '#e7d8b8' : mix(classicTheme(wrap).wood[0], '#000000', 0.25);
  return (
    <button className="start-card" onClick={onPick}>
      <span className="start-art" style={{ '--ground': ground, '--glow': wrap.style === 'modern' ? slide.accent : '#c8642c' } as React.CSSProperties}>
        <Suspense fallback={null}><Still wrap={wrap} slide={slide} width={120} height={104} /></Suspense>
      </span>
      <span className="start-name">{example.name}</span>
    </button>
  );
}

/** Where a wrap begins: an example to edit, an empty one, or a file. */
export function StartSheet({ first, onExample, onBlank, onFile, onClose }: Props) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <Sheet title={first ? 'What are you wrapping?' : 'New wrap'} onClose={onClose} wide>
      <p className="muted">Start from an example and swap in your own numbers, or begin with an empty wrap.{!first && ' You can undo this to get your current wrap back.'}</p>
      <div className="start-grid">
        <button className="start-card" onClick={onBlank}>
          <span className="start-art start-blank"><IconPlus /></span>
          <span className="start-name">Empty wrap</span>
        </button>
        {EXAMPLES.map(e => <Card key={e.id} example={e} onPick={() => onExample(e.id)} />)}
      </div>
      <div className="start-file">
        <div>
          <h3>Open a file</h3>
          <p className="muted">A saved wrap (JSON), or a CSV with label and value columns.</p>
        </div>
        <button onClick={() => file.current?.click()}><IconUpload /> Choose a file</button>
        <input ref={file} type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      </div>
    </Sheet>
  );
}
