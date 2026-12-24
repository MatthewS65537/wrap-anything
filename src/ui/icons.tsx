import type { SVGProps } from 'react';

const base = (d: React.ReactNode) => (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{d}</svg>
);

export const IconPlay = base(<path d="M6.5 4.5v11l9-5.5z" fill="currentColor" stroke="none" />);
export const IconPause = base(<><rect x="5.5" y="4.5" width="3" height="11" rx="1" fill="currentColor" stroke="none" /><rect x="11.5" y="4.5" width="3" height="11" rx="1" fill="currentColor" stroke="none" /></>);
export const IconPlus = base(<path d="M10 4.5v11M4.5 10h11" />);
export const IconUp = base(<path d="M5.5 12l4.5-4.5 4.5 4.5" />);
export const IconDown = base(<path d="M5.5 8l4.5 4.5 4.5-4.5" />);
export const IconCopy = base(<><rect x="7" y="7" width="9" height="9" rx="2" /><path d="M13 4.5H6.5a2 2 0 0 0-2 2V13" /></>);
export const IconTrash = base(<path d="M4.5 6h11M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6" />);
export const IconClose = base(<path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />);
export const IconLink = base(<><path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.9.9" /><path d="M11.5 8.5a3 3 0 0 0-4.2 0L5 10.8A3 3 0 0 0 9.2 15l.9-.9" /></>);
export const IconFilm = base(<><rect x="3.5" y="4.5" width="13" height="11" rx="2" /><path d="M3.5 8h13M3.5 12h13M7 4.5v11M13 4.5v11" /></>);
export const IconUpload = base(<path d="M10 13V4.5M6.5 8L10 4.5 13.5 8M4.5 13.5v2h11v-2" />);
export const IconDownload = base(<path d="M10 4.5V13M6.5 9.5L10 13l3.5-3.5M4.5 13.5v2h11v-2" />);
export const IconReplay = base(<path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4.5 4.5v3h3" />);
export const IconExpand = base(<path d="M4.5 8V4.5H8M12 4.5h3.5V8M15.5 12v3.5H12M8 15.5H4.5V12" />);

export const IconBack = base(<path d="M12 5.5L7.5 10l4.5 4.5" />);
export const IconEdit = base(<path d="M4.5 15.5l.8-3.3 7.6-7.6a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2l-7.6 7.6zM11.5 6l2.5 2.5" />);
export const IconPalette = base(<><path d="M10 3.8a6.2 6.2 0 1 0 0 12.4c1 0 1.5-.7 1.5-1.4 0-1-.8-1.2-.8-2 0-.7.6-1.1 1.4-1.1h1.6a2.5 2.5 0 0 0 2.5-2.6A6 6 0 0 0 10 3.8z" /><path d="M7 8.2h.01M10 6.8h.01M12.9 8.2h.01M6.4 11.2h.01" strokeWidth="2" /></>);
export const IconShare = base(<path d="M10 12V3.8M7 6.5l3-2.7 3 2.7M6.5 9H5v7h10V9h-1.5" />);
export const IconGrip = base(<path d="M7.5 5.5h.01M12.5 5.5h.01M7.5 10h.01M12.5 10h.01M7.5 14.5h.01M12.5 14.5h.01" strokeWidth="2.2" />);

export const IconLibrary = base(<><rect x="4" y="9" width="12" height="7" rx="1.8" /><path d="M5.5 6.4h9M7 3.8h6" /></>);
export const IconMore = base(<path d="M5 10h.01M10 10h.01M15 10h.01" strokeWidth="2.4" />);
export const IconCheck = base(<path d="M5 10.5l3.4 3.3L15 6.8" />);
export const IconDevice = base(<><rect x="3.5" y="4.5" width="13" height="8.5" rx="1.6" /><path d="M7.5 16h5" /></>);
export const IconAlert = base(<><path d="M10 3.8l6.8 11.7H3.2z" /><path d="M10 8.4v3.2M10 13.6h.01" /></>);
export const IconImage = base(<><rect x="3.5" y="4.5" width="13" height="11" rx="2" /><circle cx="7.4" cy="8.2" r="1.1" /><path d="M4 14l3.8-3.6 2.4 2.2 2.6-2.8 3.4 3.6" /></>);

export const KindGlyph = ({ kind }: { kind: string }) => {
  if (kind === 'percent') return <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeOpacity=".3" strokeWidth="2.5" /><path d="M10 4a6 6 0 0 1 5.2 9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>;
  if (kind === 'list') return <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="currentColor"><rect x="3.5" y="9" width="3" height="7" rx="1" /><rect x="8.5" y="4" width="3" height="12" rx="1" /><rect x="13.5" y="11" width="3" height="5" rx="1" /></svg>;
  if (kind === 'word') return <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><rect x="3" y="7" width="14" height="6.5" rx="3.25" fill="currentColor" /></svg>;
  return <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="currentColor"><rect x="3.5" y="10" width="6" height="6" rx="1.4" /><rect x="10.5" y="10" width="6" height="6" rx="1.4" /><rect x="7" y="3.5" width="6" height="6" rx="1.4" /></svg>;
};
