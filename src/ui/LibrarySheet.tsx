import { useRef, useState } from 'react';
import { duplicate, nameOf, rename, retry, useSaved, useServer, type Saved } from '../library';
import { themeName } from '../theme';
import { IconCopy, IconEdit, IconMore, IconPlus, IconTrash } from './icons';
import { Sheet } from './Sheet';
import { WrapArt } from './WrapArt';

interface Props {
  openId: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  /** Deletes a wrap and returns the way back. */
  onDelete: (id: string) => () => void;
  /** Called with what was deleted while the sheet was up, so it can still be undone afterwards. */
  onClose: (deleted: Deleted[]) => void;
}

export interface Deleted { saved: Saved; undo: () => void }

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function when(time: number) {
  const min = Math.round((Date.now() - time) / 60_000), hours = Math.round(min / 60), days = Math.round(hours / 24);
  if (min < 1) return 'just now';
  if (min < 60) return relative.format(-min, 'minute');
  if (hours < 24) return relative.format(-hours, 'hour');
  if (days < 7) return relative.format(-days, 'day');
  return new Date(time).toLocaleDateString('en', { day: 'numeric', month: 'long', year: new Date(time).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

/** Every saved wrap, newest first. */
export function LibrarySheet({ openId, onOpen, onNew, onDelete, onClose }: Props) {
  const saved = useSaved(), server = useServer();
  const [deleted, setDeleted] = useState<Deleted[]>([]);
  const [fresh, setFresh] = useState('');
  const live = new Set(saved.map(s => s.id));
  const gone = deleted.filter(d => !live.has(d.saved.id));
  const rows = [...saved, ...gone.map(d => d.saved)].sort((a, b) => b.edited - a.edited);
  const close = () => onClose(gone);

  return (
    <Sheet title="My wraps" onClose={close} wide>
      <div className="library-head">
        <p className="muted">
          {server === 'none' ? 'Kept in this browser only. Clearing its data deletes them, so save a file of any you can’t lose.'
            : server === 'down' ? 'The library can’t be reached, so these are this browser’s copies. Changes are added to it when it’s back.'
              : 'Saved as you make them, and shared by every device that opens this studio.'}
          {server === 'down' && <button className="text-btn" onClick={retry}>Try again</button>}
        </p>
        <button className="primary" onClick={onNew}><IconPlus />New wrap</button>
      </div>
      {rows.length ? (
        <ul className="library">
          {rows.map(s => {
            const was = gone.find(d => d.saved.id === s.id);
            return was ? (
              <li key={s.id} className="wrap-row wrap-gone">
                <span role="status">Deleted “{nameOf(s)}”</span>
                <button autoFocus onClick={() => { was.undo(); setDeleted(d => d.filter(x => x !== was)); }}>Undo</button>
              </li>
            ) : (
              <Row
                key={s.id} saved={s} open={s.id === openId} fresh={s.id === fresh} onOpen={() => onOpen(s.id)}
                onDuplicate={() => setFresh(duplicate(s.id) ?? '')}
                onDelete={() => { const undo = onDelete(s.id); setDeleted(d => [...d.filter(x => x.saved.id !== s.id), { saved: s, undo }]); }}
              />
            );
          })}
        </ul>
      ) : <p className="library-empty">Nothing saved yet. A wrap appears here as soon as you change something in it.</p>}
    </Sheet>
  );
}

function Row({ saved, open, fresh, onOpen, onDuplicate, onDelete }: { saved: Saved; open: boolean; fresh: boolean; onOpen: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const [renaming, setRenaming] = useState(false);
  const [more, setMore] = useState(false);
  const cancelled = useRef(false);
  const name = nameOf(saved), { wrap } = saved, theme = themeName(wrap);
  const about = (wrap.style === 'modern' ? 'Modern' : 'Classic') + (theme ? ', ' + theme : '');
  const done = (value: string) => {
    if (!cancelled.current) rename(saved.id, value);
    setRenaming(false);
  };
  const art = <WrapArt wrap={wrap} width={76} height={62} />;
  const meta = <span className="wrap-meta">{open && <b>Open now. </b>}{about}. Edited {when(saved.edited)}</span>;
  return (
    <li className="wrap-row" data-open={open || undefined} data-more={more || undefined} data-fresh={fresh || undefined}>
      {renaming ? (
        <div className="wrap-main">
          {art}
          <span className="wrap-text">
            <input
              autoFocus defaultValue={name} maxLength={80} aria-label="Name in My wraps" onFocus={e => e.currentTarget.select()}
              onBlur={e => done(e.currentTarget.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelled.current = true; e.currentTarget.blur(); }
              }}
            />
            <span className="wrap-meta">The name in this list. The cover keeps its title.</span>
          </span>
        </div>
      ) : (
        <button className="wrap-main" onClick={onOpen} autoFocus={fresh}>
          {art}
          <span className="wrap-text"><span className="wrap-name">{name}</span>{meta}</span>
        </button>
      )}
      <button className="icon-btn more-btn" aria-label={'Actions for ' + name} aria-expanded={more} onClick={() => setMore(!more)}><IconMore /></button>
      <div className="wrap-actions">
        <button className="text-btn" title="Rename" aria-label={'Rename ' + name} onClick={() => { cancelled.current = false; setMore(false); setRenaming(true); }}><IconEdit /><span>Rename</span></button>
        <button className="text-btn" title="Duplicate" aria-label={'Duplicate ' + name} onClick={() => { setMore(false); onDuplicate(); }}><IconCopy /><span>Duplicate</span></button>
        <button className="text-btn danger" title="Delete" aria-label={'Delete ' + name} onClick={onDelete}><IconTrash /><span>Delete</span></button>
      </div>
    </li>
  );
}
