import type { Wrap } from '../model';
import { WrapRenderer } from './Renderer';
import type { Slide } from './timeline';

let renderer: WrapRenderer | null = null;

/** One GPU context for the whole page: the preview, the full-screen deck and the thumbnails take turns with it. */
export const sharedRenderer = () => (renderer ??= new WrapRenderer());

export const prefersCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const queue: (() => void)[] = [];
let running = false;
const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 300 }) : setTimeout(fn, 30));

function next() {
  const job = queue.shift();
  running = !!job;
  if (job) idle(() => { job(); next(); });
}

/** Draws a slide's object into a small canvas when the page has a moment. Returns a cancel function. */
export function requestStill(canvas: HTMLCanvasElement, wrap: Wrap, slide: Slide, done?: () => void) {
  const job = () => { sharedRenderer().still(canvas, wrap, slide); done?.(); };
  queue.push(job);
  if (!running) next();
  return () => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); };
}
