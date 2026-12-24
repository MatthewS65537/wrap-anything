import { useEffect, useRef, useState } from 'react';
import type { Wrap } from '../model';
import { prefersCalm, sharedRenderer } from '../render/shared';
import { DIMS } from '../render/timeline';
import { IconClose, IconDownload, IconPause, IconPlay, IconReplay } from './icons';

interface Props {
  wrap: Wrap;
  start: number;
  onClose?: () => void;
  extra?: React.ReactNode;
  /** Offers the wrap as a file. */
  onDownload?: () => void;
  /** Something is open on top, so the deck waits. */
  waiting?: boolean;
}

/** Full-screen Wrapped-style deck: tap the right side for next, left for back, hold to pause. */
export default function Player({ wrap, start, onClose, extra, onDownload, waiting = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef({ index: start, local: 0, held: false, waiting: false, paused: false, ended: false, dirty: true, prepared: -1 });
  const wake = useRef(() => {});
  const fills = useRef<(HTMLDivElement | null)[]>([]);
  const [count, setCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [W, H] = DIMS[wrap.format];
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = sharedRenderer();
    r.attach(canvasRef.current!);
    r.calm = prefersCalm();
    r.setWrap(wrap);
    setCount(r.slides.length);
    const fit = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const pad = vw < 640 ? 0 : 48;
      const scale = Math.min((vw - pad) / W, (vh - pad - (vw < 640 ? 0 : 40)) / H);
      const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
      const c = canvasRef.current!;
      c.style.width = cw + 'px'; c.style.height = ch + 'px';
      root.current?.style.setProperty('--deck-w', cw + 'px');
      root.current?.style.setProperty('--deck-h', ch + 'px');
      r.resize(cw * Math.min(2, devicePixelRatio || 1), ch * Math.min(2, devicePixelRatio || 1));
      state.current.dirty = true;
      wake.current();
    };
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      raf = 0;
      const s = state.current;
      const slide = r.slides[s.index], moving = !s.held && !s.waiting && !s.paused && !s.ended;
      if (moving) {
        s.local += dt;
        if (s.local >= slide.duration) {
          if (s.index < r.slides.length - 1) { s.index++; s.local = 0; s.dirty = true; }
          else { s.local = slide.duration; s.ended = true; setEnded(true); }
        }
      }
      // With reduced motion a slide is still once it has faded in, so only its progress bar needs drawing.
      if (s.dirty || (moving && (!r.calm || s.local < 0.6))) r.renderSlide(s.index, s.local);
      s.dirty = false;
      r.slides.forEach((sl, i) => {
        const f = fills.current[i], k = i < s.index ? '1' : i > s.index ? '0' : Math.min(1, s.local / sl.duration).toFixed(4);
        if (f && f.dataset.k !== k) { f.dataset.k = k; f.style.transform = 'scaleX(' + k + ')'; }
      });
      if (!moving) return;
      if (s.local > 1.6 && s.prepared !== s.index + 1) { s.prepared = s.index + 1; r.prepare(s.index + 1); }
      raf = requestAnimationFrame(loop);
    };
    wake.current = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    r.onStale = () => { state.current.dirty = true; wake.current(); };
    fit();
    window.addEventListener('resize', fit);
    return () => { cancelAnimationFrame(raf); wake.current = () => {}; r.onStale = null; window.removeEventListener('resize', fit); };
  }, [wrap, W, H]);

  useEffect(() => { state.current.waiting = waiting; wake.current(); }, [waiting]);

  const go = (delta: number) => {
    const s = state.current;
    if (delta > 0 || s.local <= 1.2) s.index = Math.max(0, Math.min(count - 1, s.index + delta));
    s.local = 0;
    s.dirty = true;
    s.ended = false; setEnded(false);
    wake.current();
  };
  const replay = () => { Object.assign(state.current, { index: 0, local: 0, ended: false, paused: false, dirty: true }); setEnded(false); setPaused(false); wake.current(); };
  const togglePause = () => { state.current.paused = !state.current.paused; setPaused(state.current.paused); wake.current(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (waiting) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ') { e.preventDefault(); togglePause(); }
      else if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => before?.focus();
  }, []);

  const press = useRef({ at: 0, x: 0, y: 0, timer: 0 });
  const onDown = (e: React.PointerEvent) => {
    press.current = { at: performance.now(), x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { state.current.held = true; }, 220) };
  };
  const onUp = (e: React.PointerEvent) => {
    clearTimeout(press.current.timer);
    const held = state.current.held;
    state.current.held = false;
    wake.current();
    const dx = e.clientX - press.current.x, dy = e.clientY - press.current.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    if (held || performance.now() - press.current.at > 220) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    go(e.clientX - box.left < box.width * 0.3 ? -1 : 1);
  };

  return (
    <div className="player" data-style={wrap.style} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={(wrap.title || 'Wrap') + ', full screen'}>
      <div className="deck">
        <canvas ref={canvasRef} />
        <div className="deck-progress" aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="deck-seg"><div className="deck-fill" ref={el => { fills.current[i] = el; }} /></div>
          ))}
        </div>
        <div className="deck-tap" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { clearTimeout(press.current.timer); state.current.held = false; wake.current(); }} onContextMenu={e => e.preventDefault()} />
      </div>
      <div className="deck-bar" data-ended={ended || undefined}>
        {ended ? <button className="pill-btn" onClick={replay}><IconReplay /> Watch again</button>
          : <button className="deck-btn" onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'}>{paused ? <IconPlay /> : <IconPause />}</button>}
        <span className="deck-hint">Tap the right side for the next slide, the left to go back. Hold to pause.</span>
        {ended && extra}
        {onDownload && <button className="deck-btn deck-download" aria-label="Download" onClick={onDownload}><IconDownload /><span>Download</span></button>}
        {onClose && <button className="deck-btn" onClick={onClose} aria-label="Close full screen"><IconClose /></button>}
      </div>
    </div>
  );
}
