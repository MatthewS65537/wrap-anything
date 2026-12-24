import { useEffect, useState } from 'react';
import { retry, useStatus, type Status } from '../library';
import { IconAlert, IconCheck, IconDevice, IconDownload } from './icons';

const SAY: Record<Exclude<Status, 'idle'>, { text: string; short: string; more?: string; icon: React.ReactNode }> = {
  saving: { text: 'Saving…', short: 'Saving…', icon: <i className="save-dot" /> },
  saved: { text: 'Saved', short: 'Saved', more: 'Saved in My wraps, on every device that opens this studio', icon: <IconCheck /> },
  local: { text: 'Saved in this browser', short: 'Saved', more: 'Clearing this browser’s data deletes it', icon: <IconCheck /> },
  offline: { text: 'Saved in this browser only', short: 'Saved here only', more: 'The library can’t be reached. This is added to it when it’s back', icon: <IconDevice /> },
  refused: { text: 'Saved in this browser only', short: 'Saved here only', icon: <IconDevice /> },
  failed: { text: 'Not saved', short: 'Not saved', icon: <IconAlert /> },
};

/** Says where the open wrap is saved. A save that takes a blink isn't worth announcing. */
export function SaveStatus() {
  const { status } = useStatus();
  const [shown, setShown] = useState(status);
  useEffect(() => {
    const t = setTimeout(() => setShown(status), status === 'saving' ? 500 : 0);
    return () => clearTimeout(t);
  }, [status]);
  if (shown === 'idle') return null;
  const say = SAY[shown];
  return (
    <span className="save-status" data-status={shown} title={say.more} role="status">
      {say.icon}<span className="save-long">{say.text}</span><span className="save-short">{say.short}</span>
    </span>
  );
}

/** Shown only when something needs doing about a save. */
export function SaveProblem({ onSaveFile }: { onSaveFile: () => void }) {
  const { status, reason } = useStatus();
  if (status !== 'failed' && status !== 'refused') return null;
  return (
    <div className="save-problem" role="alert">
      <IconAlert />
      <p>{status === 'failed'
        ? <><b>This wrap isn’t saved.</b> This browser’s storage is full or blocked{reason ? ', and the library didn’t take it: ' + reason : ''}. Save it as a file so you don’t lose it.</>
        : <><b>This wrap is saved in this browser only.</b> The library didn’t take it: {reason}.</>}</p>
      <button onClick={onSaveFile}><IconDownload />Save file</button>
      <button className="ghost-btn" onClick={retry}>Try again</button>
    </div>
  );
}
