import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { blankWrap, decodeShare, encodeShare, EXAMPLES, exportJson, FORMAT_LABEL, hasSavedWrap, loadWrap, parseCsv, sanitizeWrap, saveWrap, slugify, type Format, type Stat, type Style, type Wrap } from './model';
import { ensureFonts } from './render/paint';
import { chromeVars } from './theme';
import { Editor, PaceField, type Edit } from './ui/Editor';
import { usePhone, useVisibleViewport } from './ui/hooks';
import { IconDownload, IconEdit, IconFilm, IconLink, IconPalette, IconPlay, IconPlus, IconShare } from './ui/icons';
import { Sheet } from './ui/Sheet';
import type { Focus } from './ui/Stage';
import { StartSheet } from './ui/StartSheet';
import { ThemePanel, ThemePicker } from './ui/ThemePicker';

const Stage = lazy(() => import('./ui/Stage'));
const Player = lazy(() => import('./ui/Player'));
const ExportDialog = lazy(() => import('./ui/ExportDialog'));

const FORMATS = Object.keys(FORMAT_LABEL) as Format[];
type Tab = 'edit' | 'look' | 'share';

function readShared(): Wrap | null {
  const m = location.hash.match(/[#&]w=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try { return decodeShare(m[1]); } catch { return null; }
}

function download(blob: Blob, name: string) { void import('./export').then(m => m.download(blob, name)); }

export function App() {
  const [first] = useState(() => !hasSavedWrap());
  const [wrap, setWrap] = useState<Wrap>(loadWrap);
  const [shared, setShared] = useState<Wrap | null>(readShared);
  const [fonts, setFonts] = useState<Partial<Record<Style, boolean>>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [player, setPlayer] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [starting, setStarting] = useState(first && !shared);
  const [tab, setTab] = useState<Tab>('edit');
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const toastTimer = useRef(0);
  const phone = usePhone();
  useVisibleViewport(phone);

  const shown = shared ?? wrap, ready = !!fonts[shown.style];
  const latest = useRef(wrap);
  latest.current = wrap;

  useEffect(() => { void ensureFonts(shown).then(() => setFonts(f => (f[shown.style] ? f : { ...f, [shown.style]: true }))); }, [shown]);
  useEffect(() => { const t = setTimeout(() => saveWrap(wrap), 250); return () => clearTimeout(t); }, [wrap]);
  useEffect(() => {
    const flush = () => saveWrap(latest.current);
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);
  useEffect(() => { document.documentElement.dataset.style = shown.style; }, [shown.style]);

  const say = useCallback((text: string, undo?: () => void) => {
    setToast({ text, undo });
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 8000 : 2800);
  }, []);

  const edit = setWrap as Edit;
  const show = useCallback((slide: number, replay = false) => setFocus({ slide, replay, nonce: Math.random() }), []);
  const select = useCallback((id: string | null, slide: number) => { setSelected(id); show(slide); }, [show]);
  const set = <K extends keyof Wrap>(k: K, v: Wrap[K]) => setWrap(w => ({ ...w, [k]: v }));
  const setLook = useCallback((patch: Partial<Wrap>) => setWrap(w => ({ ...w, ...patch })), []);

  const removed = useCallback((stat: Stat, index: number) => {
    say('Removed ' + (stat.label || 'the stat'), () => {
      setWrap(w => ({ ...w, stats: [...w.stats.slice(0, index), stat, ...w.stats.slice(index)] }));
      select(stat.id, index + 1);
    });
  }, [say, select]);

  /** Swaps in a whole wrap, keeping the old one a click away. */
  const replace = (next: Wrap, message: string) => {
    const old = latest.current;
    setWrap(next);
    setSelected(null);
    setStarting(false);
    setTab('edit');
    show(0, true);
    say(message, () => { setWrap(old); setSelected(null); show(0, true); });
  };

  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      const data = /\.csv$/i.test(file.name) || !/^\s*[{[]/.test(text) ? parseCsv(text) : JSON.parse(text);
      const next = sanitizeWrap(data, latest.current);
      replace(next, 'Opened ' + file.name + ', ' + next.stats.length + (next.stats.length === 1 ? ' stat' : ' stats'));
    } catch (e) {
      say('Could not open ' + file.name + ': ' + ((e as Error).message || 'unreadable file'));
    }
  };

  const link = () => (import.meta.env.VITE_SHARE_BASE || location.origin + location.pathname) + '#w=' + encodeShare(wrap);
  const copyLink = async () => {
    const url = link();
    try { await navigator.clipboard.writeText(url); say('Link copied. Anyone with it can watch this wrap.'); }
    catch { setShareUrl(url); }
  };
  const sendLink = async () => {
    try { await navigator.share({ title: wrap.title || 'A wrap for you', url: link() }); }
    catch (e) { if ((e as Error).name !== 'AbortError') void copyLink(); }
  };
  const saveFile = () => download(new Blob([exportJson(wrap)], { type: 'application/json' }), slugify(wrap.title) + '.json');

  const closeShared = useCallback(() => { setShared(null); history.replaceState(null, '', location.pathname); }, []);
  const sharedExtra = useMemo(() => shared && (
    <button className="pill-btn" onClick={() => { setWrap(shared); closeShared(); }}>Edit a copy</button>
  ), [shared, closeShared]);

  if (shared) {
    return ready
      ? <Suspense fallback={<div className="boot" />}><Player wrap={shared} start={0} extra={sharedExtra} onClose={closeShared} /></Suspense>
      : <div className="boot" />;
  }

  const styles = (
    <div className="style-switch" role="radiogroup" aria-label="Style">
      {(['modern', 'classic'] as Style[]).map(s => (
        <button key={s} role="radio" aria-checked={wrap.style === s} onClick={() => set('style', s)}>
          <span className={'swatch swatch-' + s} aria-hidden="true" />{s === 'modern' ? 'Modern' : 'Classic'}
        </button>
      ))}
    </div>
  );

  return (
    <div className="app" data-style={wrap.style} data-tab={tab} style={chromeVars(wrap) as React.CSSProperties}>
      <header className="topbar">
        <h1 className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true"><rect className="brand-box" x="3" y="11" width="26" height="18" rx="4" /><rect className="brand-box" x="1.5" y="5.5" width="29" height="7" rx="3" /><rect className="brand-ribbon" x="14" y="5.5" width="4" height="23.5" /></svg>
          <span>Wrap Anything</span>
        </h1>
        {phone && <span className="spacer" />}
        <button className="ghost-btn new-btn" onClick={() => setStarting(true)}><IconPlus />New</button>
        {!phone && (
          <>
            {styles}
            <ThemePicker wrap={wrap} onChange={setLook} />
            <label className="select">
              <span className="visually-hidden">Format</span>
              <select value={wrap.format} onChange={e => set('format', e.target.value as Format)}>
                {FORMATS.map(f => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
              </select>
            </label>
            <span className="spacer" />
            <button className="ghost-btn" onClick={copyLink}><IconLink />Copy link</button>
          </>
        )}
        <button className="ghost-btn" onClick={() => setPlayer(0)}><IconPlay />Play</button>
        {!phone && <button className="primary" onClick={() => setExporting(true)}><IconFilm />Export</button>}
      </header>

      <main className="workspace">
        <aside className="panel">
          {(!phone || tab === 'edit') && (
            <Editor wrap={wrap} edit={edit} selected={selected} phone={phone} onSelect={select} onShow={show} onRemoved={removed} />
          )}
          {phone && tab === 'look' && (
            <div className="pane">
              <section className="group">
                <h2>Style</h2>
                {styles}
              </section>
              <section className="group">
                <h2>Colours</h2>
                <ThemePanel wrap={wrap} onChange={setLook} />
              </section>
              <section className="group">
                <h2>Shape and pace</h2>
                <div className="segmented shapes" role="radiogroup" aria-label="Format">
                  {FORMATS.map(f => (
                    <button key={f} role="radio" aria-checked={wrap.format === f} onClick={() => set('format', f)}><i className={'shape shape-' + f} aria-hidden="true" />{FORMAT_LABEL[f]}</button>
                  ))}
                </div>
                <PaceField pace={wrap.pace} edit={edit} />
              </section>
            </div>
          )}
          {phone && tab === 'share' && (
            <div className="pane share-pane">
              <section className="group">
                <h2>Send a link</h2>
                <p className="muted">Anyone with the link can watch your wrap. They can’t change it.</p>
                {'share' in navigator && <button className="primary" onClick={sendLink}><IconShare />Share link</button>}
                <button className={'share' in navigator ? undefined : 'primary'} onClick={copyLink}><IconLink />Copy link</button>
              </section>
              <section className="group">
                <h2>Save it</h2>
                <button onClick={() => setExporting(true)}><IconFilm />Export video or slides</button>
                <button onClick={saveFile}><IconDownload />Save wrap file</button>
              </section>
            </div>
          )}
        </aside>
        <Suspense fallback={<section className="stage" aria-label="Preview" data-format={wrap.format} />}>
          <Stage wrap={wrap} ready={ready} focus={focus} paused={player !== null || exporting || (starting && !first)} quiet={first} onOpenPlayer={setPlayer} />
        </Suspense>
      </main>

      {phone && (
        <nav className="tabs" aria-label="Sections">
          {([['edit', 'Edit', IconEdit], ['look', 'Look', IconPalette], ['share', 'Share', IconShare]] as const).map(([id, name, Icon]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon />{name}</button>
          ))}
        </nav>
      )}

      <Suspense fallback={null}>
        {player !== null && <Player wrap={wrap} start={player} onClose={() => setPlayer(null)} />}
        {exporting && <ExportDialog wrap={wrap} onSaveFile={saveFile} onClose={() => setExporting(false)} />}
      </Suspense>
      {starting && (
        <StartSheet
          first={first} onClose={() => setStarting(false)} onFile={importFile}
          onBlank={() => { const next = blankWrap(wrap); replace(next, 'Started an empty wrap'); setSelected(null); }}
          onExample={id => { const ex = EXAMPLES.find(e => e.id === id)!; replace(ex.wrap(), 'Opened “' + ex.name + '”'); }}
        />
      )}
      {shareUrl && (
        <Sheet title="Share this wrap" onClose={() => setShareUrl(null)}>
          <p className="muted">This browser blocked copying here. Select the link and copy it.</p>
          <input readOnly value={shareUrl} autoFocus onFocus={e => e.currentTarget.select()} aria-label="Share link" />
        </Sheet>
      )}
      <div className="toast" role="status" aria-live="polite" data-show={!!toast || undefined}>
        <span>{toast?.text}</span>
        {toast?.undo && <button onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}
      </div>
    </div>
  );
}
