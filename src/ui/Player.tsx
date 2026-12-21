import { useEffect, useRef, useState } from 'react';
import type { Wrap } from '../model';
import { WrapRenderer } from '../render/Renderer';
import { DIMS } from '../render/timeline';
import { IconClose, IconPause, IconPlay, IconReplay } from './icons';

interface Props {
  wrap: Wrap;
  start: number;
  onClose?: () => void;
  extra?: React.ReactNode;
}

/** Full-screen Wrapped-style deck: tap the right side for next, left for back, hold to pause. */
export function Player({ wrap, start, onClose, extra }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rRef = useRef<WrapRenderer | null>(null);
  const state = useRef({ index: start, local: 0, held: false, paused: false, ended: false });
  const fills = useRef<(HTMLDivElement | null)[]>([]);
  const [count, setCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [W, H] = DIMS[wrap.format];
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = new WrapRenderer(canvasRef.current!);
    rRef.current = r;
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
    };
    fit();
    window.addEventListener('resize', fit);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const s = state.current;
      const slide = r.slides[s.index];
      if (!s.held && !s.paused && !s.ended) {
        s.local += dt;
        if (s.local >= slide.duration) {
          if (s.index < r.slides.length - 1) { s.index++; s.local = 0; }
          else { s.local = slide.duration; s.ended = true; setEnded(true); }
        }
      }
      r.renderSlide(s.index, s.local);
      r.slides.forEach((sl, i) => {
        const f = fills.current[i];
        if (f) f.style.transform = 'scaleX(' + (i < s.index ? 1 : i > s.index ? 0 : Math.min(1, s.local / sl.duration)) + ')';
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); r.dispose(); };
  }, [wrap, W, H]);

  const go = (delta: number) => {
    const r = rRef.current;
    if (!r) return;
    const s = state.current;
    if (delta < 0 && s.local > 1.2) s.local = 0;
    else s.index = Math.max(0, Math.min(r.slides.length - 1, s.index + delta));
    if (delta !== 0) s.local = 0;
    s.ended = false; setEnded(false);
  };
  const replay = () => { Object.assign(state.current, { index: 0, local: 0, ended: false, paused: false }); setEnded(false); setPaused(false); };
  const togglePause = () => { state.current.paused = !state.current.paused; setPaused(state.current.paused); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ') { e.preventDefault(); togglePause(); }
      else if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => { root.current?.focus(); }, []);

  const press = useRef({ at: 0, x: 0, y: 0, timer: 0 });
  const onDown = (e: React.PointerEvent) => {
    press.current = { at: performance.now(), x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { state.current.held = true; }, 220) };
  };
  const onUp = (e: React.PointerEvent) => {
    clearTimeout(press.current.timer);
    const held = state.current.held;
    state.current.held = false;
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
        <div className="deck-tap" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { clearTimeout(press.current.timer); state.current.held = false; }} onContextMenu={e => e.preventDefault()} />
        {ended && (
          <div className="deck-end">
            <button className="pill-btn" onClick={replay}><IconReplay /> Watch again</button>
            {extra}
          </div>
        )}
      </div>
      <div className="deck-bar">
        <button className="deck-btn" onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'}>{paused ? <IconPlay /> : <IconPause />}</button>
        <span className="deck-hint">Tap the right side for the next slide, the left to go back. Hold to pause.</span>
        {onClose && <button className="deck-btn" onClick={onClose} aria-label="Close full screen"><IconClose /></button>}
      </div>
    </div>
  );
}
