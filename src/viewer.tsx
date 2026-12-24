import { lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/cormorant-garamond';
import '@fontsource-variable/cormorant-garamond/wght-italic.css';
import '@fontsource-variable/eb-garamond';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import './styles.css';
import { decodeShare, type Wrap } from './model';
import { ensureFonts } from './render/paint';
import { chromeVars } from './theme';
import { Part } from './ui/Part';
import Player from './ui/Player';

const ExportDialog = lazy(() => import('./ui/ExportDialog'));

/** Public, view-only entry: plays the wrap packed into the link's #w= fragment and offers it as a video or images,
 * rendered right here. No editor, no library, no network. */
function read(): Wrap | null | 'missing' {
  const m = location.hash.match(/[#&]w=([A-Za-z0-9_-]+)/);
  if (!m) return 'missing';
  try { return decodeShare(m[1]); } catch { return null; }
}

function Viewer() {
  const [wrap, setWrap] = useState(read);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (wrap && wrap !== 'missing') ensureFonts(wrap).then(() => setReady(true)); }, [wrap]);
  useEffect(() => {
    const on = () => setWrap(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { if (wrap && wrap !== 'missing') { document.documentElement.dataset.style = wrap.style; document.title = wrap.title || 'A wrap for you'; } }, [wrap]);

  if (!wrap || wrap === 'missing') {
    return (
      <main className="viewer-empty">
        <h1>{wrap === 'missing' ? 'This link has no wrap in it' : 'This wrap link is incomplete'}</h1>
        <p>{wrap === 'missing'
          ? 'Wrap links carry the whole wrap after the # sign. Ask whoever sent it for the full link.'
          : 'Part of the link is missing or was changed, so the wrap can’t be read. Ask whoever sent it to copy the link again.'}</p>
      </main>
    );
  }
  if (!ready) return <div className="boot" />;
  return (
    <div style={chromeVars(wrap) as React.CSSProperties}>
      <Player wrap={wrap} start={0} onDownload={() => setSaving(true)} waiting={saving} />
      {saving && <Part onFail={() => setSaving(false)}><ExportDialog wrap={wrap} guest onClose={() => setSaving(false)} /></Part>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Viewer />);
