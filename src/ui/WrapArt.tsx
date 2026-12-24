import { lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { Wrap } from '../model';
import { buildSlides } from '../render/timeline';
import { classicTheme, mix, modernTheme } from '../theme';
import { Part } from './Part';

const Still = lazy(() => import('./Still'));

/** A picture that stands for a wrap: one slide's object on that slide's ground. Drawn once it is scrolled into view. */
export function WrapArt({ wrap, cover = 1, width, height }: { wrap: Wrap; cover?: number; width: number; height: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const slide = useMemo(() => buildSlides(wrap)[cover], [wrap, cover]);
  const modern = wrap.style === 'modern';
  const ground = modern ? modernTheme(wrap).bg : slide.ground === 'paper' ? '#e7d8b8' : mix(classicTheme(wrap).wood[0], '#000000', 0.25);
  useEffect(() => {
    const seen = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { setNear(true); seen.disconnect(); } }, { rootMargin: '120px' });
    seen.observe(ref.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <span ref={ref} className="wrap-art" style={{ '--ground': ground, '--glow': modern ? slide.accent : '#c8642c' } as React.CSSProperties}>
      {near && <Part><Still wrap={wrap} slide={slide} width={width} height={height} /></Part>}
    </span>
  );
}
