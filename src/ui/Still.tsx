import { useEffect, useRef } from 'react';
import type { Wrap } from '../model';
import { requestStill } from '../render/shared';
import type { Slide } from '../render/timeline';

/** A small rendered picture of one slide's 3D object. Redraws only when the scene itself would differ. */
export default function Still({ wrap, slide, width, height }: { wrap: Wrap; slide: Slide; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  useEffect(() => {
    const c = ref.current!;
    return requestStill(c, wrap, slide, () => { c.dataset.ready = ''; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide.key]);
  return <canvas className="still" ref={ref} width={width * dpr} height={height * dpr} style={{ width, height }} aria-hidden="true" />;
}
