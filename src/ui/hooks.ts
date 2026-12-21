import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

const PHONE = '(max-width: 820px)';

export function usePhone() {
  const [phone, setPhone] = useState(() => matchMedia(PHONE).matches);
  useEffect(() => {
    const m = matchMedia(PHONE), on = () => setPhone(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return phone;
}

/**
 * Keeps the phone layout inside what the on-screen keyboard leaves visible. iOS overlays the keyboard and
 * scrolls the page, so the app follows the visual viewport instead of trusting dvh.
 */
export function useVisibleViewport(phone: boolean) {
  useEffect(() => {
    const vv = window.visualViewport, root = document.documentElement;
    if (!phone || !vv) return;
    const fit = () => {
      if (vv.scale > 1.01) return;
      root.style.setProperty('--app-h', Math.round(vv.height) + 'px');
      root.style.setProperty('--app-y', Math.round(vv.offsetTop) + 'px');
      const field = document.activeElement?.matches('input:not([type=range], [type=color]), textarea');
      root.toggleAttribute('data-typing', !!field && vv.height < 600);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    document.addEventListener('focusin', fit);
    document.addEventListener('focusout', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
      document.removeEventListener('focusin', fit);
      document.removeEventListener('focusout', fit);
      root.style.removeProperty('--app-h');
      root.style.removeProperty('--app-y');
      root.removeAttribute('data-typing');
    };
  }, [phone]);
}

/**
 * Drag to reorder a list by a handle. Rows are moved with transforms while the pointer is down and the
 * order is committed once, on release, so dragging never re-renders the editor.
 */
export function useReorder(commit: (from: number, to: number) => void) {
  const list = useRef<HTMLOListElement>(null);
  const latest = useRef(commit);
  latest.current = commit;

  const grab = (e: ReactPointerEvent<HTMLElement>, from: number) => {
    if (e.button !== 0 || !list.current) return;
    e.preventDefault();
    const handle = e.currentTarget, rows = Array.from(list.current.children) as HTMLElement[], row = rows[from];
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(e.pointerId);
    let scroller: HTMLElement | null = list.current;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    const boxes = rows.map(r => r.getBoundingClientRect()), gap = rows.length > 1 ? boxes[1].top - boxes[0].bottom : 0;
    const startY = e.clientY, startScroll = scroller?.scrollTop ?? 0;
    let y = startY, to = from, raf = 0;
    row.dataset.dragging = '';
    list.current.dataset.sorting = '';

    const place = () => {
      const dy = y - startY + (scroller?.scrollTop ?? 0) - startScroll;
      const top = Math.max(boxes[0].top - boxes[from].top - 12, Math.min(boxes[boxes.length - 1].bottom - boxes[from].bottom + 12, dy));
      const middle = boxes[from].top + boxes[from].height / 2 + top;
      to = boxes.filter((b, i) => i !== from && b.top + b.height / 2 < middle).length;
      row.style.transform = 'translateY(' + top + 'px)';
      rows.forEach((r, i) => {
        if (i === from) return;
        const shift = i > from && i <= to ? -1 : i < from && i >= to ? 1 : 0;
        r.style.transform = shift ? 'translateY(' + shift * (boxes[from].height + gap) + 'px)' : '';
      });
    };
    const edge = () => {
      raf = requestAnimationFrame(edge);
      if (!scroller) return;
      const b = scroller.getBoundingClientRect(), pull = y < b.top + 44 ? y - b.top - 44 : y > b.bottom - 44 ? y - b.bottom + 44 : 0;
      if (pull) { scroller.scrollTop += pull * 0.25; place(); }
    };
    const move = (ev: PointerEvent) => { y = ev.clientY; place(); };
    const end = (keep: boolean) => {
      cancelAnimationFrame(raf);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      rows.forEach(r => { r.style.transform = ''; });
      delete row.dataset.dragging;
      delete list.current?.dataset.sorting;
      if (keep && to !== from) latest.current(from, to);
    };
    const up = () => end(true), cancel = () => end(false);
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); end(false); } };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    raf = requestAnimationFrame(edge);
  };

  return { list, grab };
}
