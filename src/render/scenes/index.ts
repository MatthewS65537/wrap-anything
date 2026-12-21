import type { Wrap } from '../../model';
import type { ObjectId } from '../../objects';
import { classicTheme, modernTheme } from '../../theme';
import type { Slide } from '../timeline';
import { CLASSIC, keepsakeBox, trophy } from './classic';
import type { Built } from './kit';
import { gift, MODERN, openGift } from './modern';

export { GROUND_Y, type Built } from './kit';

export function buildScene(wrap: Wrap, slide: Slide): Built {
  if (wrap.style === 'modern') {
    const th = modernTheme(wrap);
    if (slide.kind === 'intro') return gift(th);
    if (slide.kind === 'outro') return openGift(wrap.stats, th);
    return (MODERN as Partial<Record<ObjectId, (typeof MODERN)['blocks']>>)[slide.object!]!(slide, th);
  }
  const C = classicTheme(wrap);
  if (slide.kind === 'intro') return keepsakeBox(C);
  if (slide.kind === 'outro') return trophy(C);
  return (CLASSIC as Partial<Record<ObjectId, (typeof CLASSIC)['coins']>>)[slide.object!]!(slide, C);
}
