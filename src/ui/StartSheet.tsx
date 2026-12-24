import { useMemo, useRef } from 'react';
import { nameOf, useSaved } from '../library';
import { EXAMPLES, type Example } from '../model';
import { IconLibrary, IconPlus, IconUpload } from './icons';
import { Sheet } from './Sheet';
import { WrapArt } from './WrapArt';

interface Props {
  first: boolean;
  onExample: (id: string) => void;
  onBlank: () => void;
  onFile: (file: File) => void;
  onOpen: (id: string) => void;
  onLibrary: () => void;
  onClose: () => void;
}

function Card({ example, onPick }: { example: Example; onPick: () => void }) {
  const wrap = useMemo(example.wrap, [example]);
  return (
    <button className="start-card" onClick={onPick}>
      <WrapArt wrap={wrap} cover={example.cover} width={120} height={104} />
      <span className="start-name">{example.name}</span>
    </button>
  );
}

/** Where a wrap begins: an example to edit, an empty one, a file, or one already saved. */
export function StartSheet({ first, onExample, onBlank, onFile, onOpen, onLibrary, onClose }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const saved = useSaved();
  return (
    <Sheet title={first ? 'What are you wrapping?' : 'New wrap'} onClose={onClose} wide>
      {first && saved.length > 0 && (
        <section className="start-saved">
          <div className="group-head">
            <h3>Carry on with a saved wrap</h3>
            {saved.length > 2 && <button className="text-btn" onClick={onLibrary}>See all {saved.length}</button>}
          </div>
          <div className="start-grid">
            {saved.slice(0, 3).map(s => (
              <button key={s.id} className="start-card" onClick={() => onOpen(s.id)}>
                <WrapArt wrap={s.wrap} width={120} height={104} />
                <span className="start-name">{nameOf(s)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <p className="muted">Start from an example and swap in your own numbers, or begin with an empty wrap.{!first && saved.length > 0 && ' What you’ve made so far stays in My wraps.'}</p>
      <div className="start-grid">
        <button className="start-card" onClick={onBlank}>
          <span className="wrap-art start-blank"><IconPlus /></span>
          <span className="start-name">Empty wrap</span>
        </button>
        {EXAMPLES.map(e => <Card key={e.id} example={e} onPick={() => onExample(e.id)} />)}
      </div>
      {!first && saved.length > 0 && (
        <div className="start-file">
          <div>
            <h3>Open a saved wrap</h3>
            <p className="muted">{saved.length === 1 ? 'There is one' : 'There are ' + saved.length} in My wraps.</p>
          </div>
          <button onClick={onLibrary}><IconLibrary /> My wraps</button>
        </div>
      )}
      <div className="start-file">
        <div>
          <h3>Open a file</h3>
          <p className="muted">A wrap file (JSON), or a CSV with label and value columns.</p>
        </div>
        <button onClick={() => file.current?.click()}><IconUpload /> Choose a file</button>
        <input ref={file} type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      </div>
    </Sheet>
  );
}
