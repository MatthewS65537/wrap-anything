import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Wrap } from '../model';
import { WrapRenderer } from '../render/Renderer';
import { DIMS, locate, restTime, startOf } from '../render/timeline';
import { IconExpand, IconPause, IconPlay } from './icons';

interface Props {
  wrap: Wrap;
  ready: boolean;
  focus: { index: number; nonce: number } | null;
  paused: boolean;
  onOpenPlayer: (slide: number) => void;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Live preview: the same renderer as the export, scrubbable, looping. */
export function Stage({ wrap, ready, focus, paused: externalPause, onOpenPlayer }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WrapRenderer | null>(null);
  const time = useRef(0);
  const [playing, setPlaying] = useState(() => !reduced());
  const [slideIndex, setSlideIndex] = useState(0);
  const fillRefs = useRef<(HTMLDivElement | null)[]>([]);
  const timeLabel = useRef<HTMLSpanElement>(null);
  const [W, H] = DIMS[wrap.format];
  const dirty = useRef(true);
  const [, bump] = useState(0);

  useEffect(() => {
    if (!ready) return;
    const r = new WrapRenderer(canvasRef.current!);
    rendererRef.current = r;
    r.setWrap(wrap);
    dirty.current = true;
    bump(n => n + 1);
    return () => { r.dispose(); rendererRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    r.setWrap(wrap);
    if (time.current > r.duration) time.current = 0;
    dirty.current = true;
  }, [wrap, ready]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !focus) return;
    const s = r.slides[focus.index];
    if (!s) return;
    time.current = startOf(r.slides, focus.index) + (playing ? 0 : restTime(s));
    dirty.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  useLayoutEffect(() => {
    const el = holder.current!;
    const fit = () => {
      const cs = getComputedStyle(el);
      const bw = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const bh = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const scale = Math.max(0.01, Math.min(bw / W, bh / H));
      const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
      const c = canvasRef.current!;
      c.style.width = cw + 'px';
      c.style.height = ch + 'px';
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      rendererRef.current?.resize(cw * dpr, ch * dpr);
      dirty.current = true;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, H, ready]);

  const active = playing && !externalPause;
  useEffect(() => {
    if (!ready) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const r = rendererRef.current;
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      if (r && (active || dirty.current)) {
        if (active) {
          time.current += dt;
          if (time.current >= r.duration) time.current = 0;
        }
        dirty.current = false;
        const idx = r.renderTime(time.current);
        setSlideIndex(i => (i === idx ? i : idx));
        const { index, local } = locate(r.slides, time.current);
        r.slides.forEach((s, i) => {
          const f = fillRefs.current[i];
          if (f) f.style.transform = 'scaleX(' + (i < index ? 1 : i > index ? 0 : local / s.duration) + ')';
        });
        if (timeLabel.current) timeLabel.current.textContent = fmt(time.current) + ' / ' + fmt(r.duration);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, ready]);

  const slides = rendererRef.current?.slides ?? [];
  const total = rendererRef.current?.duration ?? 1;

  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = rendererRef.current;
    if (!r) return;
    const box = e.currentTarget.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    time.current = k * r.duration * 0.9999;
    dirty.current = true;
  };

  return (
    <section className="stage" aria-label="Preview">
      <div className="stage-canvas" ref={holder}>
        <canvas ref={canvasRef} role="img" aria-label={'Slide ' + (slideIndex + 1) + ' of ' + slides.length + ' of ' + (wrap.title || 'your wrap')} />
        {!ready && <div className="stage-loading">Loading fonts</div>}
      </div>
      <div className="transport">
        <button className="icon-btn" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pause preview' : 'Play preview'}>
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <div
          className="scrub"
          role="slider"
          tabIndex={0}
          aria-label="Preview position"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(time.current)}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }}
          onPointerMove={e => { if (e.buttons) seek(e); }}
          onKeyDown={e => {
            const r = rendererRef.current;
            if (!r) return;
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              const target = Math.max(0, Math.min(r.slides.length - 1, slideIndex + (e.key === 'ArrowRight' ? 1 : -1)));
              time.current = startOf(r.slides, target) + (playing ? 0 : restTime(r.slides[target]));
              dirty.current = true;
            }
          }}
        >
          {slides.map((s, i) => (
            <div key={i} className="scrub-seg" style={{ flexGrow: s.duration }} data-current={i === slideIndex || undefined}>
              <div className="scrub-fill" ref={el => { fillRefs.current[i] = el; }} />
            </div>
          ))}
        </div>
        <span className="time" ref={timeLabel} aria-hidden="true">0:00</span>
        <button className="icon-btn" onClick={() => onOpenPlayer(slideIndex)} aria-label="Play full screen">
          <IconExpand />
        </button>
      </div>
    </section>
  );
}

function fmt(s: number) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + String(r).padStart(2, '0');
}
