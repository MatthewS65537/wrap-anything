import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Wrap } from '../model';
import { prefersCalm, sharedRenderer } from '../render/shared';
import { DIMS, locate, restTime, startOf, type Slide } from '../render/timeline';
import { IconExpand, IconPause, IconPlay } from './icons';

export interface Focus { slide: number; replay: boolean; nonce: number }

interface Props {
  wrap: Wrap;
  /** False while the fonts for this wrap's style are still loading. */
  ready: boolean;
  /** The slide being edited. The preview plays it in, then holds on it. */
  focus: Focus | null;
  paused: boolean;
  /** Opens at rest on the cover instead of playing. */
  quiet: boolean;
  onOpenPlayer: (slide: number) => void;
}

/** The last moment of a slide before it starts to leave. */
const holdAt = (r: { slides: Slide[] }, i: number) => r.slides[i].duration - (i < r.slides.length - 1 ? 0.5 : 0);

/** Live preview: the same renderer as the export. Frames are drawn only while something is moving. */
export default memo(function Stage({ wrap, ready, focus, paused, quiet, onOpenPlayer }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clock = useRef({ index: 0, local: 0, last: 0, raf: 0, playing: !quiet && !prefersCalm(), hold: quiet || prefersCalm(), prepared: -1, size: [0, 0] as [number, number], live: false });
  const [playing, setPlaying] = useState(clock.current.playing);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const fills = useRef<(HTMLDivElement | null)[]>([]);
  const timeLabel = useRef<HTMLSpanElement>(null);
  const [W, H] = DIMS[wrap.format];

  const run = useCallback((on: boolean) => { clock.current.playing = on; setPlaying(on); }, []);

  const frame = useCallback((now: number) => {
    const c = clock.current, r = sharedRenderer();
    c.raf = 0;
    if (!c.live) return;
    if (c.playing) {
      c.local += Math.max(0, Math.min(0.1, (now - c.last) / 1000));
      const end = c.hold ? holdAt(r, c.index) : r.slides[c.index].duration;
      if (c.local >= end) {
        if (!c.hold && c.index < r.slides.length - 1) { c.local -= end; c.index++; }
        else { c.local = end; run(false); }
      }
    }
    c.last = now;
    r.renderSlide(c.index, c.local);
    setSlideIndex(c.index);
    r.slides.forEach((s, i) => {
      const f = fills.current[i], k = i < c.index ? '1' : i > c.index ? '0' : (c.local / s.duration).toFixed(4);
      if (f && f.dataset.k !== k) { f.dataset.k = k; f.style.transform = 'scaleX(' + k + ')'; }
    });
    const label = fmt(startOf(r.slides, c.index) + c.local) + ' / ' + fmt(r.duration);
    if (timeLabel.current && timeLabel.current.textContent !== label) timeLabel.current.textContent = label;
    if (c.playing) {
      if (!c.hold && c.local > 1.6 && c.prepared !== c.index + 1) { c.prepared = c.index + 1; r.prepare(c.index + 1); }
      c.raf = requestAnimationFrame(frame);
    }
  }, [run]);

  const draw = useCallback(() => {
    const c = clock.current;
    if (c.raf || !c.live) return;
    c.last = performance.now();
    c.raf = requestAnimationFrame(frame);
  }, [frame]);

  // Take the renderer while nothing else is using it; the full-screen deck borrows it.
  useEffect(() => {
    const c = clock.current;
    if (!ready || paused) return;
    const r = sharedRenderer();
    r.attach(canvasRef.current!);
    r.calm = false;
    r.setWrap(wrap);
    r.resize(...c.size);
    r.onStale = draw;
    c.live = true;
    setSlides(r.slides);
    draw();
    return () => { c.live = false; r.onStale = null; cancelAnimationFrame(c.raf); c.raf = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, paused, draw]);

  useEffect(() => {
    const c = clock.current;
    if (!c.live || !ready) return;
    const r = sharedRenderer();
    r.setWrap(wrap);
    c.index = Math.min(c.index, r.slides.length - 1);
    c.local = !c.playing && c.hold ? holdAt(r, c.index) : Math.min(c.local, r.slides[c.index].duration);
    c.prepared = -1;
    setSlides(r.slides);
    draw();
  }, [wrap, ready, draw]);

  useEffect(() => {
    const c = clock.current;
    if (!c.live || !focus) return;
    const r = sharedRenderer(), slide = r.slides[focus.slide];
    if (!slide) return;
    if (!focus.replay && c.hold && c.index === focus.slide) return;
    c.index = focus.slide;
    c.hold = true;
    c.local = prefersCalm() ? holdAt(r, focus.slide) : 0;
    run(!prefersCalm());
    draw();
  }, [focus, run, draw]);

  useLayoutEffect(() => {
    const el = holder.current!;
    const fit = () => {
      const cs = getComputedStyle(el);
      const bw = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const bh = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      // With a keyboard up there is little height left, so a tall slide shows its lower half, where the words are.
      const crop = H > W && document.documentElement.hasAttribute('data-typing') ? 1.75 : 1;
      const scale = Math.max(0.01, Math.min(bw / W, (bh * crop) / H));
      const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
      const s = canvasRef.current!.style;
      s.width = cw + 'px'; s.height = ch + 'px';
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      clock.current.size = [cw * dpr, ch * dpr];
      if (!clock.current.live) return;
      sharedRenderer().resize(cw * dpr, ch * dpr);
      draw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, H, draw]);

  const goTo = (index: number, local: number) => { Object.assign(clock.current, { index, local, hold: false }); draw(); };
  const toggle = () => {
    const c = clock.current, r = sharedRenderer();
    if (!c.playing && c.index === r.slides.length - 1 && c.local >= holdAt(r, c.index) - 0.01) { c.index = 0; c.local = 0; }
    c.hold = false;
    run(!c.playing);
    draw();
  };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = sharedRenderer();
    const box = e.currentTarget.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const { index, local } = locate(r.slides, k * r.duration * 0.9999);
    goTo(index, local);
  };

  return (
    <section className="stage" aria-label="Preview" data-format={wrap.format}>
      <div className="stage-canvas" ref={holder}>
        <canvas ref={canvasRef} role="img" aria-label={'Slide ' + (slideIndex + 1) + ' of ' + slides.length + ' of ' + (wrap.title || 'your wrap')} />
      </div>
      <div className="transport">
        <button className="icon-btn" onClick={toggle} aria-label={playing ? 'Pause preview' : 'Play preview'}>
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <div
          className="scrub"
          role="slider"
          tabIndex={0}
          aria-label="Preview position"
          aria-valuemin={1}
          aria-valuemax={slides.length}
          aria-valuenow={slideIndex + 1}
          aria-valuetext={'Slide ' + (slideIndex + 1) + ' of ' + slides.length}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); run(false); seek(e); }}
          onPointerMove={e => { if (e.buttons) seek(e); }}
          onKeyDown={e => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            const c = clock.current, r = sharedRenderer();
            const to = Math.max(0, Math.min(r.slides.length - 1, c.index + (e.key === 'ArrowRight' ? 1 : -1)));
            goTo(to, c.playing ? 0 : restTime(r.slides[to]));
          }}
        >
          {slides.map((s, i) => (
            <div key={i} className="scrub-seg" style={{ flexGrow: s.duration }}>
              <div className="scrub-fill" ref={el => { fills.current[i] = el; }} />
            </div>
          ))}
        </div>
        <span className="time" ref={timeLabel} aria-hidden="true">0:00</span>
        <button className="icon-btn expand" onClick={() => onOpenPlayer(clock.current.index)} aria-label="Play full screen">
          <IconExpand />
        </button>
      </div>
    </section>
  );
});

function fmt(s: number) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + String(r).padStart(2, '0');
}
