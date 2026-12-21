import { useEffect, useRef, useState } from 'react';
import { download, renderStills, renderVideo, type VideoResult } from '../export';
import { FORMAT_LABEL, slugify, type Wrap } from '../model';
import { buildSlides, DIMS, totalDuration } from '../render/timeline';
import { IconClose, IconDownload, IconFilm } from './icons';

interface Props { wrap: Wrap; onClose: () => void; onBusy: (busy: boolean) => void }

type Phase = { kind: 'idle' } | { kind: 'rendering'; done: number; total: number } | { kind: 'done'; result: VideoResult; url: string } | { kind: 'error'; message: string };

const mb = (n: number) => (n / 1024 / 1024).toFixed(1) + ' MB';

export function ExportDialog({ wrap, onClose, onBusy }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const thumb = useRef<HTMLCanvasElement>(null);
  const [fps, setFps] = useState(30);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [stills, setStills] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [W, H] = DIMS[wrap.format];
  const seconds = totalDuration(buildSlides(wrap));

  useEffect(() => { ref.current?.showModal(); return () => abort.current?.abort(); }, []);
  useEffect(() => () => { if (phase.kind === 'done') URL.revokeObjectURL(phase.url); }, [phase]);

  const start = async () => {
    abort.current = new AbortController();
    setPhase({ kind: 'rendering', done: 0, total: 1 });
    onBusy(true);
    try {
      const result = await renderVideo(wrap, {
        fps, signal: abort.current.signal,
        onProgress: (done, total, preview) => {
          setPhase({ kind: 'rendering', done, total });
          const c = thumb.current;
          if (c) {
            const g = c.getContext('2d')!;
            g.drawImage(preview, 0, 0, c.width, c.height);
          }
        },
      });
      setPhase({ kind: 'done', result, url: URL.createObjectURL(result.blob) });
    } catch (e) {
      if ((e as Error).name === 'AbortError') setPhase({ kind: 'idle' });
      else setPhase({ kind: 'error', message: (e as Error).message || 'The video could not be rendered.' });
    } finally {
      onBusy(false);
    }
  };

  const zip = async () => {
    setStills('Rendering slide 1');
    onBusy(true);
    try {
      const blob = await renderStills(wrap, (d, t) => setStills('Rendering slide ' + Math.min(t, d + 1) + ' of ' + t));
      download(blob, slugify(wrap.title) + '-slides.zip');
      setStills('Slides downloaded');
    } catch (e) {
      setStills((e as Error).message);
    } finally {
      onBusy(false);
    }
  };

  const close = () => { abort.current?.abort(); onClose(); };
  const pct = phase.kind === 'rendering' ? Math.round((phase.done / phase.total) * 100) : 0;
  const tw = W > H ? 320 : W === H ? 220 : 150;
  const th = Math.round((tw * H) / W);

  return (
    <dialog ref={ref} className="sheet" onCancel={e => { e.preventDefault(); close(); }} aria-labelledby="export-h">
      <header className="sheet-head">
        <h2 id="export-h">Export</h2>
        <button className="icon-btn" onClick={close} aria-label="Close export"><IconClose /></button>
      </header>
      <div className="sheet-body">
        <section className="export-video">
          <div className="export-preview" style={{ width: tw, height: th }}>
            {phase.kind === 'done'
              ? <video src={phase.url} controls autoPlay muted loop playsInline style={{ width: tw, height: th }} />
              : <canvas ref={thumb} width={tw * 2} height={th * 2} style={{ width: tw, height: th }} data-empty={phase.kind !== 'rendering' || undefined} />}
          </div>
          <div className="export-copy">
            <h3>Video</h3>
            <p>{FORMAT_LABEL[wrap.format]}, {W} × {H}, {Math.round(seconds)} seconds. Rendered frame by frame on this device, so nothing is uploaded.</p>
            {phase.kind === 'idle' || phase.kind === 'error' ? (
              <>
                <div className="segmented" role="radiogroup" aria-label="Frame rate">
                  {[30, 60].map(f => <button key={f} role="radio" aria-checked={fps === f} onClick={() => setFps(f)}>{f} fps</button>)}
                </div>
                {phase.kind === 'error' && <p className="error" role="alert">{phase.message}</p>}
                <button className="primary" onClick={start}><IconFilm /> Render video</button>
              </>
            ) : phase.kind === 'rendering' ? (
              <>
                <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Rendering video">
                  <div style={{ transform: 'scaleX(' + pct / 100 + ')' }} />
                </div>
                <p className="muted">Rendering frame {phase.done} of {phase.total}</p>
                <button onClick={() => abort.current?.abort()}>Cancel</button>
              </>
            ) : (
              <>
                <p className="muted">{phase.result.ext.toUpperCase()}, {mb(phase.result.blob.size)}, {phase.result.frames} frames.</p>
                <button className="primary" onClick={() => download(phase.result.blob, slugify(wrap.title) + '.' + phase.result.ext)}><IconDownload /> Download {phase.result.ext.toUpperCase()}</button>
                <button onClick={() => setPhase({ kind: 'idle' })}>Render again</button>
              </>
            )}
          </div>
        </section>
        <section className="export-stills">
          <div>
            <h3>Slides</h3>
            <p>Every slide as a full-resolution PNG, in one zip.</p>
          </div>
          <button onClick={zip} disabled={phase.kind === 'rendering' || (!!stills && stills.startsWith('Rendering'))}><IconDownload /> Download slides</button>
          {stills && <p className="muted" role="status">{stills}</p>}
        </section>
      </div>
    </dialog>
  );
}
