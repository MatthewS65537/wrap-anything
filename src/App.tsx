import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeShare, encodeShare, EXAMPLES, exportJson, FORMAT_LABEL, loadWrap, parseCsv, sanitizeWrap, saveWrap, slugify, type Format, type Style, type Wrap } from './model';
import { download } from './export';
import { ensureFonts } from './render/paint';
import { Editor } from './ui/Editor';
import { ExportDialog } from './ui/ExportDialog';
import { ThemePicker } from './ui/ThemePicker';
import { chromeVars } from './theme';
import { Player } from './ui/Player';
import { Stage } from './ui/Stage';
import { IconDownload, IconFilm, IconLink, IconPlay, IconUpload } from './ui/icons';

function readShared(): Wrap | null {
  const m = location.hash.match(/[#&]w=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try { return decodeShare(m[1]); } catch { return null; }
}

export function App() {
  const [wrap, setWrap] = useState<Wrap>(loadWrap);
  const [shared, setShared] = useState<Wrap | null>(readShared);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ index: number; nonce: number } | null>(null);
  const [player, setPlayer] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef(0);

  useEffect(() => { ensureFonts().then(() => setReady(true)); }, []);
  useEffect(() => { const t = setTimeout(() => saveWrap(wrap), 250); return () => clearTimeout(t); }, [wrap]);
  useEffect(() => { document.documentElement.dataset.style = (shared ?? wrap).style; }, [wrap.style, shared]);

  const say = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const select = (id: string | null, slide: number) => { setSelected(id); setFocus({ index: slide, nonce: Math.random() }); };
  const set = <K extends keyof Wrap>(k: K, v: Wrap[K]) => setWrap(w => ({ ...w, [k]: v }));

  const copyLink = async () => {
    const url = (import.meta.env.VITE_SHARE_BASE || location.origin + location.pathname) + '#w=' + encodeShare(wrap);
    try { await navigator.clipboard.writeText(url); say('Link copied. Anyone with it can watch this wrap.'); }
    catch { setShareUrl(url); }
  };

  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      const data = /\.csv$/i.test(file.name) || (!text.trim().startsWith('{') && !text.trim().startsWith('[')) ? parseCsv(text) : JSON.parse(text);
      const next = sanitizeWrap(data, wrap);
      setWrap(next);
      setSelected(null);
      say('Imported ' + next.stats.length + ' stats from ' + file.name);
    } catch (e) {
      say('Could not import ' + file.name + ': ' + ((e as Error).message || 'unreadable file'));
    }
  };

  const loadExample = (id: string) => {
    const ex = EXAMPLES.find(e => e.id === id);
    if (!ex) return;
    setWrap(ex.wrap());
    setSelected(null);
    setFocus({ index: 0, nonce: Math.random() });
    say('Loaded the ' + ex.name.toLowerCase() + ' example');
  };

  const sharedExtra = useMemo(() => shared && (
    <button className="pill-btn" onClick={() => { setWrap(shared); setShared(null); history.replaceState(null, '', location.pathname); }}>Edit a copy</button>
  ), [shared]);

  if (shared) {
    return ready
      ? <Player wrap={shared} start={0} extra={sharedExtra} onClose={() => { setShared(null); history.replaceState(null, '', location.pathname); }} />
      : <div className="boot" />;
  }

  return (
    <div className="app" data-style={wrap.style} style={chromeVars(wrap) as React.CSSProperties}>
      <header className="topbar">
        <h1 className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true"><rect className="brand-box" x="3" y="11" width="26" height="18" rx="4" /><rect className="brand-box" x="1.5" y="5.5" width="29" height="7" rx="3" /><rect className="brand-ribbon" x="14" y="5.5" width="4" height="23.5" /></svg>
          <span>Wrap Anything</span>
        </h1>
        <div className="style-switch" role="radiogroup" aria-label="Style">
          {(['modern', 'classic'] as Style[]).map(s => (
            <button key={s} role="radio" aria-checked={wrap.style === s} onClick={() => set('style', s)}>
              <span className={'swatch swatch-' + s} aria-hidden="true" />{s === 'modern' ? 'Modern' : 'Classic'}
            </button>
          ))}
        </div>
        <ThemePicker wrap={wrap} onChange={patch => setWrap(w => ({ ...w, ...patch }))} />
        <label className="select">
          <span className="visually-hidden">Format</span>
          <select value={wrap.format} onChange={e => set('format', e.target.value as Format)}>
            {(Object.keys(FORMAT_LABEL) as Format[]).map(f => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
          </select>
        </label>
        <span className="spacer" />
        <button className="ghost-btn" onClick={copyLink}><IconLink /><span className="hide-sm">Copy link</span></button>
        <button className="ghost-btn" onClick={() => setPlayer(0)}><IconPlay /><span className="hide-sm">Play</span></button>
        <button className="primary" onClick={() => setExporting(true)}><IconFilm />Export</button>
      </header>

      <main className="workspace">
        <aside className="panel">
          <Editor wrap={wrap} onChange={setWrap} selected={selected} onSelect={select} />
          <footer className="panel-foot">
            <label className="select small">
              <span className="visually-hidden">Start from an example</span>
              <select value="" onChange={e => loadExample(e.target.value)}>
                <option value="" disabled>Start from an example</option>
                {EXAMPLES.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
            <button className="text-btn" onClick={() => fileRef.current?.click()}><IconUpload /> Import</button>
            <button className="text-btn" onClick={() => download(new Blob([exportJson(wrap)], { type: 'application/json' }), slugify(wrap.title) + '.json')}><IconDownload /> JSON</button>
            <input ref={fileRef} type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          </footer>
        </aside>
        <Stage wrap={wrap} ready={ready} focus={focus} paused={player !== null || busy} onOpenPlayer={i => setPlayer(i)} />
      </main>

      {player !== null && <Player wrap={wrap} start={player} onClose={() => setPlayer(null)} />}
      {exporting && <ExportDialog wrap={wrap} onClose={() => setExporting(false)} onBusy={setBusy} />}
      {shareUrl && (
        <dialog className="sheet share" open aria-labelledby="share-h">
          <header className="sheet-head"><h2 id="share-h">Share this wrap</h2></header>
          <div className="sheet-body">
            <p className="muted">This browser blocked the clipboard here. Select the link and copy it.</p>
            <input readOnly value={shareUrl} autoFocus onFocus={e => e.currentTarget.select()} aria-label="Share link" />
            <button className="primary" onClick={() => setShareUrl(null)}>Done</button>
          </div>
        </dialog>
      )}
      <div className="toast" role="status" aria-live="polite" data-show={!!toast || undefined}>{toast}</div>
    </div>
  );
}
