import { lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as library from './library';
import { blankWrap, decodeShare, defaultWrap, encodeShare, EXAMPLES, exportJson, FORMAT_LABEL, parseCsv, sameWrap, sanitizeWrap, slugify, type Format, type Stat, type Style, type Wrap } from './model';
import { ensureFonts } from './render/paint';
import { chromeVars } from './theme';
import { Editor, PaceField, type Edit } from './ui/Editor';
import { usePhone, useVisibleViewport } from './ui/hooks';
import { IconDownload, IconEdit, IconFilm, IconLibrary, IconLink, IconPalette, IconPlay, IconPlus, IconShare } from './ui/icons';
import { LibrarySheet, type Deleted } from './ui/LibrarySheet';
import { SaveProblem, SaveStatus } from './ui/SaveStatus';
import { Part } from './ui/Part';
import { Sheet } from './ui/Sheet';
import type { Focus } from './ui/Stage';
import { StartSheet } from './ui/StartSheet';
import { ThemePanel, ThemePicker } from './ui/ThemePicker';

const loadPlayer = () => import('./ui/Player'), loadExport = () => import('./ui/ExportDialog');
const Stage = lazy(() => import('./ui/Stage'));
const Player = lazy(loadPlayer);
const ExportDialog = lazy(loadExport);

const FORMATS = Object.keys(FORMAT_LABEL) as Format[];
type Tab = 'edit' | 'look' | 'share';
interface Toast { text: string; label?: string; act?: () => void }

function readShared(): Wrap | null {
  const m = location.hash.match(/[#&]w=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try { return decodeShare(m[1]); } catch { return null; }
}

function download(blob: Blob, name: string) { void import('./export').then(m => m.download(blob, name)); }

export function App() {
  const [boot] = useState(library.first);
  const first = !boot.saved;
  const [wrap, setWrap] = useState<Wrap>(boot.wrap);
  const [openId, setOpenId] = useState(boot.id);
  /** The saved wrap being edited. Every change goes there. */
  const doc = useRef(boot.id);
  /** An example, a blank or the like as it was opened. It is saved once it differs from this. */
  const untouched = useRef<Wrap | null>(boot.saved ? null : boot.wrap);
  const [shared, setShared] = useState<Wrap | null>(readShared);
  const [fonts, setFonts] = useState<Partial<Record<Style, boolean>>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [player, setPlayer] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [starting, setStarting] = useState(first && !shared);
  const [browsing, setBrowsing] = useState(false);
  const [tab, setTab] = useState<Tab>('edit');
  const [toast, setToast] = useState<Toast | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const toastTimer = useRef(0);
  const phone = usePhone();
  useVisibleViewport(phone);

  const shown = shared ?? wrap, ready = !!fonts[shown.style];
  const latest = useRef(wrap);
  latest.current = wrap;

  useEffect(() => { void ensureFonts(shown).then(() => setFonts(f => (f[shown.style] ? f : { ...f, [shown.style]: true }))); }, [shown]);
  const keep = useCallback((w: Wrap) => {
    if (untouched.current && sameWrap(untouched.current, w)) return;
    untouched.current = null;
    library.edit(doc.current, w);
  }, []);
  useEffect(() => keep(wrap), [wrap, keep]);
  useEffect(() => { document.documentElement.dataset.style = shown.style; }, [shown.style]);

  const say = useCallback((text: string, act?: () => void, label = 'Undo') => {
    setToast({ text, act, label });
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), act ? 8000 : Math.max(2800, text.length * 60));
  }, []);

  const notLoaded = useCallback(() => {
    setPlayer(null);
    setExporting(false);
    say('That part of the app didn’t load. Check your connection, then reload the page.');
  }, [say]);
  // Everything is fetched while the server is known to be there, so an outage or an update doesn't take parts of the app away.
  useEffect(() => { const t = setTimeout(() => { void Promise.allSettled([loadPlayer(), loadExport(), import('./ui/Still')]); }, 3000); return () => clearTimeout(t); }, []);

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

  /** Puts another wrap on screen. The one before it is already saved. */
  const turnTo = useCallback((id: string, next: Wrap, saved: boolean) => {
    keep(latest.current);
    library.flush();
    doc.current = id;
    untouched.current = saved ? null : next;
    library.setOpen(id);
    setOpenId(id);
    setWrap(next);
    setSelected(null);
    setToast(null);
    show(0, true);
  }, [keep, show]);
  const begin = (id: string, next: Wrap, saved: boolean) => {
    turnTo(id, next, saved);
    setStarting(false);
    setBrowsing(false);
    setTab('edit');
  };
  const openSaved = (id: string) => {
    const s = library.get(id);
    if (!s) return;
    if (id === doc.current) { setStarting(false); setBrowsing(false); return; }
    begin(id, s.wrap, true);
    say('Opened “' + library.nameOf(s) + '”');
  };

  useEffect(() => {
    library.setOpen(doc.current);
    const unwatch = library.watch({
      onUpdated: next => { setWrap(next); say('Updated with changes made somewhere else'); },
      onForked: (id, name) => {
        doc.current = id;
        setOpenId(id);
        say('This wrap was also changed somewhere else, so both versions are in My wraps. You’re editing “' + name + '”.');
      },
      onDeleted: () => {
        const w = latest.current, id = library.newId();
        doc.current = id;
        untouched.current = w;
        library.setOpen(id);
        setOpenId(id);
        say('This wrap was deleted somewhere else', () => { untouched.current = null; library.edit(id, w); library.setOpen(id); }, 'Keep it');
      },
    });
    const stop = library.start();
    return () => { unwatch(); stop(); };
  }, [say]);

  const deleteWrap = (id: string) => {
    const open = id === doc.current;
    if (open) { keep(latest.current); untouched.current = latest.current; }
    const s = library.get(id), undo = library.remove(id);
    if (!open) return undo;
    const next = library.all()[0], stand = next?.id ?? library.newId();
    turnTo(stand, next?.wrap ?? defaultWrap(), !!next);
    return () => { undo(); if (doc.current === stand && s) turnTo(id, s.wrap, true); };
  };
  const closeLibrary = (deleted: Deleted[]) => {
    setBrowsing(false);
    if (!deleted.length) return;
    say(deleted.length === 1 ? 'Deleted “' + library.nameOf(deleted[0].saved) + '”' : 'Deleted ' + deleted.length + ' wraps', () => deleted.forEach(d => d.undo()));
  };

  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      const data = /\.csv$/i.test(file.name) || !/^\s*[{[]/.test(text) ? parseCsv(text) : JSON.parse(text);
      const next = sanitizeWrap(data, { ...blankWrap(latest.current), title: file.name.replace(/\.\w+$/, '').slice(0, 80) });
      begin(library.add(next), next, true);
      say('Opened ' + file.name + ' and saved it to My wraps');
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

  const closeShared = useCallback(() => { setShared(null); setExporting(false); history.replaceState(null, '', location.pathname); }, []);
  const sharedExtra = useMemo(() => shared && (
    <button className="pill-btn" onClick={() => { turnTo(library.add(shared), shared, true); closeShared(); say('Saved a copy to My wraps'); }}>Edit a copy</button>
  ), [shared, closeShared, turnTo, say]);

  if (shared) {
    return ready
      ? (
        <div style={chromeVars(shared) as React.CSSProperties}>
          <Part waiting={<div className="boot" />}><Player wrap={shared} start={0} extra={sharedExtra} onDownload={() => setExporting(true)} waiting={exporting} onClose={closeShared} /></Part>
          {exporting && <Part onFail={notLoaded}><ExportDialog wrap={shared} guest onClose={() => setExporting(false)} /></Part>}
        </div>
      )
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
        <button className="ghost-btn" onClick={() => setBrowsing(true)}><IconLibrary />My wraps</button>
        <button className="ghost-btn new-btn" aria-label="New wrap" onClick={() => setStarting(true)}><IconPlus /><span>New</span></button>
        {phone && <><span className="spacer" /><SaveStatus /></>}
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
            <SaveStatus />
            <button className="ghost-btn copy-btn" aria-label="Copy link" onClick={copyLink}><IconLink /><span>Copy link</span></button>
          </>
        )}
        <button className="ghost-btn" onClick={() => setPlayer(0)}><IconPlay />Play</button>
        {!phone && <button className="primary" onClick={() => setExporting(true)}><IconFilm />Export</button>}
      </header>
      <SaveProblem onSaveFile={saveFile} />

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
                <h2>Keep it as files</h2>
                <button onClick={() => setExporting(true)}><IconFilm />Download video or PNGs</button>
                <button onClick={saveFile}><IconDownload />Save wrap file</button>
              </section>
            </div>
          )}
        </aside>
        <Part waiting={<section className="stage" aria-label="Preview" data-format={wrap.format} />}>
          <Stage wrap={wrap} ready={ready} focus={focus} paused={player !== null || exporting || browsing || (starting && !first)} quiet={first} onOpenPlayer={setPlayer} />
        </Part>
      </main>

      {phone && (
        <nav className="tabs" aria-label="Sections">
          {([['edit', 'Edit', IconEdit], ['look', 'Look', IconPalette], ['share', 'Share', IconShare]] as const).map(([id, name, Icon]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon />{name}</button>
          ))}
        </nav>
      )}

      {player !== null && <Part onFail={notLoaded}><Player wrap={wrap} start={player} onClose={() => setPlayer(null)} /></Part>}
      {exporting && <Part onFail={notLoaded}><ExportDialog wrap={wrap} onSaveFile={saveFile} onClose={() => setExporting(false)} /></Part>}
      {starting && (
        <StartSheet
          first={first} onClose={() => setStarting(false)} onFile={importFile}
          onBlank={() => begin(library.newId(), blankWrap(wrap), false)}
          onExample={id => begin(library.newId(), EXAMPLES.find(e => e.id === id)!.wrap(), false)}
          onOpen={openSaved} onLibrary={() => { setStarting(false); setBrowsing(true); }}
        />
      )}
      {browsing && (
        <LibrarySheet openId={openId} onOpen={openSaved} onDelete={deleteWrap} onClose={closeLibrary} onNew={() => { setBrowsing(false); setStarting(true); }} />
      )}
      {shareUrl && (
        <Sheet title="Share this wrap" onClose={() => setShareUrl(null)}>
          <p className="muted">This browser blocked copying here. Select the link and copy it.</p>
          <input readOnly value={shareUrl} autoFocus onFocus={e => e.currentTarget.select()} aria-label="Share link" />
        </Sheet>
      )}
      <div className="toast" role="status" aria-live="polite" data-show={!!toast || undefined}>
        <span>{toast?.text}</span>
        {toast?.act && <button onClick={() => { const { act } = toast; setToast(null); act!(); }}>{toast.label}</button>}
      </div>
    </div>
  );
}
