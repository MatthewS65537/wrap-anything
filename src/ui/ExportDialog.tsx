import { useEffect, useRef, useState } from 'react';
import { canShare, download, renderStills, renderVideo, zip, type Still, type VideoResult } from '../export';
import { FORMAT_LABEL, slugify, type Wrap } from '../model';
import { sharedRenderer } from '../render/shared';
import { buildSlides, DIMS, totalDuration } from '../render/timeline';
import { IconDownload, IconFilm, IconImage, IconShare } from './icons';
import { Sheet } from './Sheet';

interface Props {
  wrap: Wrap;
  /** Opened from a share link: just the files, for someone who only wants to keep them. */
  guest?: boolean;
  onSaveFile?: () => void;
  onClose: () => void;
}

type Kind = 'video' | 'images';
type Phase<T> = { at: 'idle' } | { at: 'rendering'; done: number; total: number } | { at: 'done'; result: T } | { at: 'error'; message: string };

const mb = (n: number) => (n / 1024 / 1024).toFixed(1) + ' MB';
const asFile = (blob: Blob, name: string) => new File([blob], name, { type: blob.type });

function paint(target: HTMLCanvasElement, from: HTMLCanvasElement) {
  const g = target.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, 0, 0, target.width, target.height);
}

async function share(files: File[], title: string): Promise<string | null> {
  try { await navigator.share({ files, title }); return null; }
  catch (e) { return (e as Error).name === 'AbortError' ? null : 'Sharing didn’t work here. Use the download button instead.'; }
}

/** Every frame is drawn in this browser, for the maker and for anyone they sent a link to. */
export default function ExportDialog({ wrap, guest, onSaveFile, onClose }: Props) {
  const [kind, setKind] = useState<Kind>('video');
  const [busy, setBusy] = useState(false);
  const [W, H] = DIMS[wrap.format];
  const slides = buildSlides(wrap), seconds = Math.round(totalDuration(slides));
  const choices = [
    ['video', 'Video', seconds + ' seconds', IconFilm],
    ['images', 'PNG images', slides.length + ' slides', IconImage],
  ] as const;
  return (
    <Sheet title={guest ? 'Download this wrap' : 'Export'} onClose={onClose} busy={busy}>
      <div className="export-kinds" role="radiogroup" aria-label="What to download">
        {choices.map(([id, name, about, Icon]) => (
          <button key={id} role="radio" aria-checked={kind === id} disabled={busy && kind !== id} onClick={() => setKind(id)}>
            <Icon /><span><b>{name}</b><small>{about}</small></span>
          </button>
        ))}
      </div>
      {kind === 'video'
        ? <VideoPane wrap={wrap} W={W} H={H} guest={guest} onBusy={setBusy} />
        : <ImagesPane wrap={wrap} W={W} H={H} total={slides.length} onBusy={setBusy} />}
      {onSaveFile && (
        <section className="export-file">
          <div>
            <h3>Wrap file</h3>
            <p>A small JSON file you can open here again to keep editing.</p>
          </div>
          <button onClick={onSaveFile}><IconDownload /> Save file</button>
        </section>
      )}
    </Sheet>
  );
}

/** Runs one render at a time and stops it when the pane goes away. */
function useRender<T>(onBusy: (busy: boolean) => void) {
  const [phase, setPhase] = useState<Phase<T>>({ at: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => { abort.current?.abort(); onBusy(false); }, [onBusy]);
  const run = async (work: (signal: AbortSignal, progress: (done: number, total: number) => void) => Promise<T>) => {
    const mine = abort.current = new AbortController();
    setPhase({ at: 'rendering', done: 0, total: 1 });
    onBusy(true);
    try {
      const result = await work(mine.signal, (done, total) => setPhase({ at: 'rendering', done, total }));
      setPhase(mine.signal.aborted ? { at: 'idle' } : { at: 'done', result });
    } catch (e) {
      if (mine.signal.aborted) setPhase({ at: 'idle' });
      else setPhase({ at: 'error', message: (e as Error).message || 'That could not be rendered.' });
    } finally {
      onBusy(false);
    }
  };
  return { phase, run, cancel: () => abort.current?.abort() };
}

function Progress({ done, total, what, onCancel }: { done: number; total: number; what: string; onCancel: () => void }) {
  const pct = Math.round((done / total) * 100);
  return (
    <>
      <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={'Rendering ' + what}>
        <div style={{ transform: 'scaleX(' + pct / 100 + ')' }} />
      </div>
      <p>{total > 1 ? 'Rendering ' + what + ' ' + Math.min(total, done + 1) + ' of ' + total + '. ' : 'Getting ready. '}Keep this page open.</p>
      <button onClick={onCancel}>Cancel</button>
    </>
  );
}

interface PaneProps { wrap: Wrap; W: number; H: number; onBusy: (busy: boolean) => void }

function VideoPane({ wrap, W, H, guest, onBusy }: PaneProps & { guest?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fps, setFps] = useState(30);
  const [playing, setPlaying] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const { phase, run, cancel } = useRender<VideoResult>(onBusy);
  const tw = W > H ? 280 : W === H ? 200 : 150, th = Math.round((tw * H) / W);
  const name = (r: VideoResult) => slugify(wrap.title) + '.' + r.ext;
  const shareable = phase.at === 'done' && canShare([asFile(phase.result.blob, name(phase.result))]);

  // Until there is a frame of the video to show, show the slide that is on screen behind.
  useEffect(() => paint(canvas.current!, sharedRenderer().canvas), []);
  useEffect(() => () => { if (playing) URL.revokeObjectURL(playing); }, [playing]);

  const start = () => run(async (signal, progress) => {
    setTrouble(null);
    const result = await renderVideo(wrap, {
      fps, signal,
      onProgress: (done, total, frame) => {
        progress(done, total);
        if (canvas.current) paint(canvas.current, frame);
      },
    });
    if (signal.aborted) return result;
    // The public viewer's page rules don't allow playing it back there, so guests keep the last frame.
    if (!guest) setPlaying(URL.createObjectURL(result.blob));
    if (!canShare([asFile(result.blob, name(result))])) download(result.blob, name(result));
    return result;
  });

  return (
    <section className="export-pane">
      <div className="export-preview" style={{ width: tw, height: th }}>
        {phase.at === 'done' && playing
          ? <video src={playing} controls autoPlay muted loop playsInline style={{ width: tw, height: th }} />
          : <canvas ref={canvas} width={tw * 2} height={th * 2} style={{ width: tw, height: th }} />}
      </div>
      <div className="export-copy">
        {phase.at === 'rendering' ? <Progress done={phase.done} total={phase.total} what="frame" onCancel={cancel} />
          : phase.at === 'done' ? (
            <>
              <p role="status">{shareable ? 'Your video is ready' : 'Downloaded ' + name(phase.result)}. {phase.result.ext.toUpperCase()}, {mb(phase.result.blob.size)}.</p>
              {shareable && <button className="primary" onClick={async () => setTrouble(await share([asFile(phase.result.blob, name(phase.result))], wrap.title))}><IconShare /> Save or share</button>}
              <button onClick={() => download(phase.result.blob, name(phase.result))}><IconDownload /> {shareable ? 'Download file' : 'Download again'}</button>
              {trouble && <p className="error" role="alert">{trouble}</p>}
            </>
          ) : (
            <>
              <p>{FORMAT_LABEL[wrap.format]}, {W} × {H}. It’s made on this device, frame by frame, so nothing is uploaded.</p>
              {!guest && (
                <div className="segmented" role="radiogroup" aria-label="Frame rate">
                  {[30, 60].map(f => <button key={f} role="radio" aria-checked={fps === f} onClick={() => setFps(f)}>{f} fps</button>)}
                </div>
              )}
              {phase.at === 'error' && <p className="error" role="alert">{phase.message}</p>}
              <button className="primary" onClick={start}><IconDownload /> Download video</button>
            </>
          )}
      </div>
    </section>
  );
}

function ImagesPane({ wrap, W, H, total, onBusy }: PaneProps & { total: number }) {
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);
  const [drawn, setDrawn] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const { phase, run, cancel } = useRender<Still[]>(onBusy);
  const zipName = slugify(wrap.title) + '-slides.zip';
  const files = phase.at === 'done' ? phase.result : null;
  const shareable = !!files && canShare(files.map(f => asFile(f.blob, f.name)));

  const start = () => run(async (signal, progress) => {
    setTrouble(null);
    setDrawn(0);
    const stills = await renderStills(wrap, (i, n, canvas) => {
      const thumb = thumbs.current[i];
      if (thumb) paint(thumb, canvas);
      setDrawn(i + 1);
      progress(i, n);
    }, signal);
    if (!canShare(stills.map(f => asFile(f.blob, f.name)))) download(await zip(stills), zipName);
    return stills;
  });
  const saveZip = async () => { if (files) download(await zip(files), zipName); };

  const th = W > H ? 60 : 96, tw = Math.round((th * W) / H);
  return (
    <section className="export-pane export-images">
      <div className="export-copy">
        {phase.at === 'rendering' ? <Progress done={phase.done} total={phase.total} what="slide" onCancel={cancel} />
          : files ? (
            <>
              <p role="status">{shareable ? 'Your images are ready.' : 'Downloaded ' + zipName + '.'} Pick a slide below to save just that one.</p>
              {shareable && <button className="primary" onClick={async () => setTrouble(await share(files.map(f => asFile(f.blob, f.name)), wrap.title))}><IconShare /> Save or share all</button>}
              <button onClick={saveZip}><IconDownload /> {shareable ? 'Download as a zip' : 'Download again'}</button>
              {trouble && <p className="error" role="alert">{trouble}</p>}
            </>
          ) : (
            <>
              <p>Every slide as a {W} × {H} PNG, together in one zip or one at a time.</p>
              {phase.at === 'error' && <p className="error" role="alert">{phase.message}</p>}
              <button className="primary" onClick={start}><IconDownload /> Download PNGs</button>
            </>
          )}
      </div>
      {(phase.at === 'rendering' || files) && (
        <div className="export-thumbs">
          {Array.from({ length: total }, (_, i) => (
            <button key={i} disabled={!files} data-drawn={i < drawn || undefined} aria-label={'Download slide ' + (i + 1)} title={'Download slide ' + (i + 1)} onClick={() => files && download(files[i].blob, files[i].name)}>
              <canvas ref={el => { thumbs.current[i] = el; }} width={tw * 2} height={th * 2} style={{ width: tw, height: th }} />
              <span><IconDownload /></span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
