import { memo, useEffect, useId, useRef, useState } from 'react';
import type { Wrap } from '../model';
import { CUSTOM_SWATCHES, customFrom, DEFAULT_CUSTOM, isHex, modernTheme, presetsFor, PRESETS, type CustomColors, type Preset } from '../theme';

interface Props {
  wrap: Wrap;
  onChange: (patch: Partial<Pick<Wrap, 'theme' | 'custom'>>) => void;
}

interface Chip { bg: string; a: string; b: string; c: string }

function chipFor(p: Preset, style: Wrap['style']): Chip {
  if (style === 'classic' && p.classic) {
    const k = p.classic;
    return { bg: k.wood[1], a: k.metal === 'silver' ? '#dfe2e8' : '#e2c27c', b: k.wax, c: k.leather[1] };
  }
  const m = p.modern!;
  return { bg: m.bg, a: m.palette[0], b: m.palette[1], c: m.trim };
}

const customChip = (c: CustomColors): Chip => ({ bg: c.background, a: c.accent, b: c.second, c: '#f5f5f7' });

function ThemeChip({ chip }: { chip: Chip }) {
  return (
    <span className="theme-chip" aria-hidden="true" style={{ '--bg': chip.bg, '--a': chip.a, '--b': chip.b, '--c': chip.c } as React.CSSProperties}>
      <i className="orb orb-a" /><i className="orb orb-b" /><i className="orb orb-c" />
    </span>
  );
}

function ColorRow({ label, value, swatches, onPick }: { label: string; value: string; swatches: string[]; onPick: (hex: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = (v: string) => {
    const hex = (v.startsWith('#') ? v : '#' + v).toLowerCase();
    if (isHex(hex)) onPick(hex); else setDraft(value);
  };
  const custom = !swatches.includes(value.toLowerCase());
  return (
    <div className="color-row" role="group" aria-labelledby={id}>
      <div className="color-row-head">
        <span id={id}>{label}</span>
        <input
          className="hex" value={draft} maxLength={7} spellCheck={false} aria-label={label + ' hex value'}
          onChange={e => { setDraft(e.target.value); const h = e.target.value.toLowerCase(); if (isHex(h)) onPick(h); }}
          onBlur={e => commit(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') commit(e.currentTarget.value); }}
        />
      </div>
      <div className="swatches">
        {swatches.map(s => (
          <button key={s} className="sw" style={{ '--sw': s } as React.CSSProperties} aria-label={s} aria-pressed={value.toLowerCase() === s} onClick={() => onPick(s)} />
        ))}
        <label className="sw sw-any" data-on={custom || undefined} style={custom ? { '--sw': value } as React.CSSProperties : undefined} title="Any colour">
          <input type="color" value={value} onChange={e => onPick(e.target.value.toLowerCase())} aria-label={label + ': any colour'} />
        </label>
      </div>
    </div>
  );
}

function current(wrap: Wrap) {
  if (wrap.theme === 'custom' && wrap.style === 'modern') return { id: 'custom', name: 'Custom', chip: customChip(wrap.custom) };
  const p = presetsFor(wrap.style).find(x => x.id === wrap.theme) ?? PRESETS[0];
  return { id: p.id, name: p.name, chip: chipFor(p, wrap.style) };
}

/** The user's own colours if they have made any, else the preset they are looking at. */
function customStart(w: Wrap) {
  const made = (Object.keys(DEFAULT_CUSTOM) as (keyof CustomColors)[]).some(k => w.custom[k] !== DEFAULT_CUSTOM[k]);
  return made ? w.custom : customFrom(w);
}

export function ThemePanel({ wrap, onChange }: Props) {
  const modern = wrap.style === 'modern';
  const presets = presetsFor(wrap.style);
  const active = current(wrap).id;

  const setCustom = (patch: Partial<CustomColors>) => onChange({ theme: 'custom', custom: { ...(wrap.theme === 'custom' ? wrap.custom : customFrom(wrap)), ...patch } });
  const th = modern ? modernTheme(wrap) : null;
  const adjusted = th && active === 'custom' && th.ink[0].toLowerCase() !== wrap.custom.accent.toLowerCase();

  return (
    <div className="theme-panel">
      <div className="theme-grid" role="radiogroup" aria-label="Colour theme">
        {presets.map(p => (
          <button key={p.id} role="radio" aria-checked={active === p.id} className="theme-tile" onClick={() => onChange({ theme: p.id })}>
            <ThemeChip chip={chipFor(p, wrap.style)} />
            <span>{p.name}</span>
          </button>
        ))}
        {modern && (
          <button role="radio" aria-checked={active === 'custom'} className="theme-tile" onClick={() => onChange({ theme: 'custom', custom: customStart(wrap) })}>
            <ThemeChip chip={customChip(customStart(wrap))} />
            <span>Custom</span>
          </button>
        )}
      </div>
      {modern ? (
        active === 'custom' ? (
          <div className="custom-colors">
            <ColorRow label="Main colour" value={wrap.custom.accent} swatches={CUSTOM_SWATCHES.accent} onPick={accent => setCustom({ accent })} />
            <ColorRow label="Second colour" value={wrap.custom.second} swatches={CUSTOM_SWATCHES.second} onPick={second => setCustom({ second })} />
            <ColorRow label="Background" value={wrap.custom.background} swatches={CUSTOM_SWATCHES.background} onPick={background => setCustom({ background })} />
            {(th?.light || adjusted) && (
              <p className="theme-note">
                {th?.light ? 'Text switches to dark on light backgrounds. ' : ''}
                {adjusted ? 'Numbers and labels in your main colour are tinted slightly so they stay readable.' : ''}
              </p>
            )}
          </div>
        ) : (
          <button className="text-btn theme-customise" onClick={() => setCustom({})}>Customise these colours</button>
        )
      ) : (
        <p className="theme-note">Custom colours are available in the Modern style.</p>
      )}
    </div>
  );
}

export const ThemePicker = memo(function ThemePicker({ wrap, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { name, chip } = current(wrap);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div className="theme-picker" ref={root}>
      <button className="theme-btn" aria-expanded={open} aria-haspopup="dialog" aria-label={'Colours: ' + name} onClick={() => setOpen(o => !o)}>
        <ThemeChip chip={chip} />
        <span>{name}</span>
        <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M6 8l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
      {open && <div className="theme-pop" role="dialog" aria-label="Colours"><ThemePanel wrap={wrap} onChange={onChange} /></div>}
    </div>
  );
}, (a, b) => a.onChange === b.onChange && a.wrap.style === b.wrap.style && a.wrap.theme === b.wrap.theme && a.wrap.custom === b.wrap.custom);
