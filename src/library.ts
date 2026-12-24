import { useSyncExternalStore } from 'react';
import { blankWrap, defaultWrap, EXAMPLES, plainWrap, sameWrap, sanitizeWrap, uid, type Wrap } from './model';

/**
 * The saved wraps. Every wrap is written to this browser first and then to the server's library (deploy/serve.py)
 * when there is one, so an edit is safe before it is shared.
 *
 * Two devices, one wrap: each change says which revision it was made to. If the wrap has moved on since, the
 * version that was saved first keeps its place and this one is kept beside it as a new wrap. Edits beat deletes.
 */
export interface Saved {
  id: string;
  wrap: Wrap;
  /** A name for the library. Empty means the wrap goes by its title. */
  name: string;
  created: number;
  edited: number;
  /** The server revision this copy is based on; 0 if the server has never had it. */
  rev: number;
  /** The stamp of that revision. Revision numbers start over if the server's data is lost, and this tells them apart. */
  base?: string;
  /** Has changes the server hasn't confirmed. */
  dirty: boolean;
  /** New with every edit, here and on the server, so two copies with the same stamp are the same version. */
  stamp: string;
  /** Stamps of the versions this one builds on, itself included, as far as they left this tab. Meeting one of them again is no conflict. */
  past?: string[];
  gone?: boolean;
}

interface Remote { id: string; rev: number; saves?: string[]; name?: string; created?: number; edited?: number; wrap?: unknown; deleted?: number }

export type Status = 'idle' | 'saving' | 'saved' | 'local' | 'offline' | 'refused' | 'failed';
/** `none`: this site has no server library. `unknown`: not asked yet. */
type Server = 'unknown' | 'none' | 'up' | 'down';

export interface Watcher {
  /** The open wrap changed on another device, or in another tab. */
  onUpdated: (wrap: Wrap) => void;
  /** Someone else saved the open wrap first, so what is on screen is now a wrap of its own. */
  onForked: (id: string, name: string) => void;
  onDeleted: () => void;
}

const PREFIX = 'wrap-anything:wrap:', OPEN = 'wrap-anything:open', OLD = 'wrap-anything:v1', MOVED = 'wrap-anything:v1-moved';
const API = 'api/wraps';
const LOCAL_WAIT = 250, SEND_WAIT = 700, POLL = 20_000, ORPHAN = 30_000;

export const newId = () => (uid() + uid()).padEnd(12, '0');
export const nameOf = (s: Pick<Saved, 'name' | 'wrap'>) => s.name || s.wrap.title.trim() || 'Untitled wrap';
const newestFirst = (a: Saved, b: Saved) => b.edited - a.edited;

const wraps = new Map<string, Saved>();
/** The stamp of each wrap as this tab last saw it in the browser's storage. */
const seen = new Map<string, string>();
const unwritten = new Set<string>();
/** Wraps edited in this tab. Other tabs leave them alone unless this one goes quiet. */
const mine = new Set<string>();
const unstored = new Set<string>();
/** The revision each deletion got, for undoing it. */
const deletedAt = new Map<string, number>();

let watcher: Watcher | null = null;
let openId = '';
let server: Server = 'unknown';
let refusal = '';
let etag = '';
let writeTimer = 0, sendTimer = 0;
let busy = false, again = false;

// ---------- subscriptions ----------

const listeners = new Set<() => void>();
let list: Saved[] | null = null;
let state: { status: Status; reason: string } = { status: 'idle', reason: '' };

function changed() {
  list = null;
  const status = statusOf(openId);
  if (status !== state.status || refusal !== state.reason) state = { status, reason: refusal };
  listeners.forEach(f => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

function statusOf(id: string): Status {
  const s = wraps.get(id);
  if (!s) return 'idle';
  if (!s.dirty && s.rev) return 'saved';
  if (unwritten.has(id)) return 'saving';
  if (server === 'up' || server === 'unknown') {
    if (!refusal) return 'saving';
    return unstored.has(id) ? 'failed' : 'refused';
  }
  if (unstored.has(id)) return 'failed';
  return server === 'none' ? 'local' : 'offline';
}

export const useSaved = () => useSyncExternalStore(subscribe, all);
export const useStatus = () => useSyncExternalStore(subscribe, () => state);
export const useServer = () => useSyncExternalStore(subscribe, () => server);

export const all = () => (list ??= [...wraps.values()].filter(s => !s.gone).sort(newestFirst));
export const get = (id: string) => { const s = wraps.get(id); return s && !s.gone ? s : undefined; };

// ---------- this browser's copy ----------

function read(key: string) { try { return localStorage.getItem(key); } catch { return null; } }

function parse(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Saved;
    return { ...s, wrap: sanitizeWrap(s.wrap) };
  } catch { return null; }
}

const noted = (s: Saved): Saved => ({ ...s, past: [...(s.past ?? []).filter(x => x !== s.stamp), s.stamp].slice(-200) });

/** Writes one wrap to storage. If another tab got there first, both versions are kept. */
function store(id: string) {
  const now = wraps.get(id), s = now && noted(now), key = PREFIX + id;
  if (s) wraps.set(id, s);
  unwritten.delete(id);
  try {
    if (!s) { localStorage.removeItem(key); seen.delete(id); unstored.delete(id); return; }
    const there = parse(localStorage.getItem(key));
    if (there && !there.gone && ![seen.get(id), s.stamp, ...s.past!].includes(there.stamp)) {
      if (!s.dirty && there.dirty) return; // the storage event that brings it here is on its way
      if (s.dirty && !s.gone && !sameWrap(there.wrap, s.wrap)) return fork(s, there);
    }
    localStorage.setItem(key, JSON.stringify(s));
    seen.set(id, s.stamp);
    unstored.delete(id);
  } catch { unstored.add(id); }
}

/** Writes everything still waiting, and hands it to the server while the page can still speak. */
export function flush(leaving = false) {
  clearTimeout(writeTimer);
  writeTimer = 0;
  [...unwritten].forEach(store);
  if (leaving && server === 'up') for (const s of wraps.values()) if (s.dirty && mine.has(s.id)) void send(s, true).catch(() => {});
  changed();
}

function put(s: Saved, soon = false) {
  wraps.set(s.id, s);
  if (soon) {
    unwritten.add(s.id);
    writeTimer ||= window.setTimeout(() => { flush(); sync(SEND_WAIT); }, LOCAL_WAIT);
  } else {
    store(s.id);
    if (s.dirty) sync(0);
  }
}

// ---------- what the app does with wraps ----------

function make(wrap: Wrap, name = '', id = newId()): Saved {
  const now = Date.now(), s: Saved = { id, wrap, name, created: now, edited: now, rev: 0, dirty: true, stamp: newId() };
  mine.add(s.id);
  return s;
}

/** Saves a wrap of its own and returns its id. */
export function add(wrap: Wrap, name = '') {
  const s = make(wrap, name);
  put(s);
  changed();
  return s.id;
}

/** Takes the latest version of a wrap being edited, creating it on its first change. */
export function edit(id: string, wrap: Wrap) {
  const old = wraps.get(id);
  if (old?.wrap === wrap) return;
  const base = old ?? make(wrap, '', id);
  mine.add(id);
  put({ ...base, wrap, gone: false, edited: Date.now(), dirty: true, stamp: newId() }, true);
  if (!old && id === openId) setOpen(id);
  else changed();
}

export function rename(id: string, name: string) {
  flush();
  const s = get(id);
  if (!s) return;
  const next = name.trim().slice(0, 80);
  if (next === nameOf(s)) return;
  mine.add(id);
  put({ ...s, name: next === s.wrap.title.trim() ? '' : next, dirty: true, stamp: newId() });
  changed();
}

export function duplicate(id: string) {
  flush();
  const s = get(id);
  return s && add(s.wrap, suffixed(nameOf(s), ' copy'));
}

const suffixed = (name: string, end: string) => name.slice(0, 80 - end.length) + end;

/** Deletes a wrap and returns the way back. */
export function remove(id: string): () => void {
  flush();
  const s = get(id);
  if (!s) return () => {};
  mine.add(id);
  // A wrap whose first save is still on its way may already be on the server, so it needs a marker too.
  if (s.rev || server !== 'none') put({ ...s, gone: true, dirty: true, stamp: newId() });
  else { wraps.delete(id); store(id); }
  changed();
  return () => {
    const now = wraps.get(id);
    if (now && !now.gone) return;
    put({ ...s, rev: now?.rev ?? deletedAt.get(id) ?? s.rev, base: now?.base, past: now?.past ?? s.past, gone: false, dirty: true, stamp: newId() });
    changed();
  };
}

/** Remembers which wrap to come back to. An example nobody has touched isn't saved, so it isn't remembered either. */
export function setOpen(id: string) {
  openId = id;
  if (wraps.has(id)) try { localStorage.setItem(OPEN, id); } catch { /* it opens the newest one instead */ }
  changed();
}

export function watch(w: Watcher) { watcher = w; return () => { watcher = null; }; }

// ---------- the server's copy ----------

/** Keeps both versions: `theirs` stays where it is and ours moves to a wrap of its own. */
function fork(ours: Saved, theirs: Saved) {
  const name = suffixed(nameOf(ours), ' (second version)');
  const copy = { ...make(ours.wrap, name), created: ours.created, edited: ours.edited };
  wraps.set(theirs.id, theirs);
  mine.delete(theirs.id);
  store(theirs.id);
  wraps.set(copy.id, copy);
  store(copy.id);
  if (ours.id === openId) {
    openId = copy.id;
    try { localStorage.setItem(OPEN, copy.id); } catch { /* as in setOpen */ }
    watcher?.onForked(copy.id, name);
  }
  sync(0);
}

/** Lets the editor keep the open stat open when a newer version of the wrap arrives. */
function keepIds(next: Wrap, now?: Wrap): Wrap {
  return now ? { ...next, stats: next.stats.map((s, i) => (now.stats[i]?.kind === s.kind ? { ...s, id: now.stats[i].id } : s)) } : next;
}

function fromRemote(r: Remote, now?: Wrap): Saved | null {
  try {
    const time = Date.now();
    return { id: r.id, wrap: keepIds(sanitizeWrap(r.wrap), now), name: r.name ?? '', created: r.created ?? time, edited: r.edited ?? time, rev: r.rev, base: r.saves?.at(-1), dirty: false, stamp: r.saves?.at(-1) ?? newId() };
  } catch { return null; }
}

/** Brings one wrap in line with what the server has. Nothing unsaved is ever dropped. */
function reconcile(r: Remote) {
  let s = wraps.get(r.id);
  if (s && unwritten.has(r.id)) { store(r.id); s = wraps.get(r.id)!; }
  const last = r.saves?.at(-1);
  if (s && s.rev === r.rev && (!last || !s.base || s.base === last)) return;
  const theirs = r.deleted ? null : fromRemote(r, s?.wrap);
  if (!r.deleted && !theirs) return;
  if (!s) { if (theirs) { wraps.set(r.id, theirs); store(r.id); } return; }

  const landed = s.past?.findLast(x => r.saves?.includes(x));
  if (landed === s.stamp) s = { ...s, dirty: false };
  const alike = !!theirs && s.name === theirs.name && sameWrap(s.wrap, theirs.wrap);
  if (alike && !s.gone) s = { ...s, dirty: false };

  const older = r.rev < s.rev && !alike && landed !== s.stamp;
  if (s.dirty || older) {
    // Ours was built on this very version, or the server lost a newer one, or it was deleted there, or what we
    // deleted is still just as it was: ours goes next.
    if ((landed && landed === last) || older || r.deleted || (alike && s.gone)) { wraps.set(r.id, { ...s, rev: r.rev, base: last, dirty: !(s.gone && r.deleted) }); store(r.id); return settle(r.id); }
    if (!s.gone) return fork(s, theirs!);
  }
  if (!theirs) {
    wraps.delete(r.id);
    store(r.id);
    if (r.id === openId) watcher?.onDeleted();
    return;
  }
  const same = !s.gone && sameWrap(s.wrap, theirs.wrap);
  wraps.set(r.id, same ? { ...theirs, wrap: s.wrap } : theirs);
  store(r.id);
  if (r.id === openId && !same) watcher?.onUpdated(theirs.wrap);
}

/** Forgets a deletion once the server knows about it. */
function settle(id: string) {
  const s = wraps.get(id);
  if (s?.gone && !s.dirty) { deletedAt.set(id, s.rev); wraps.delete(id); store(id); }
}

class Unreachable extends Error {}

async function call(path: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> | null; res: Response }> {
  let res: Response;
  try { res = await fetch(path, { ...init, signal: init.keepalive ? undefined : AbortSignal.timeout(15_000) }); }
  catch { throw new Unreachable(); }
  if (res.status === 304) return { status: 304, body: null, res };
  const json = res.headers.get('Content-Type')?.includes('application/json');
  const body = json ? await res.json().catch(() => null) as Record<string, unknown> | null : null;
  if (body) return { status: res.status, body, res };
  // A plain static host answers with its own page or a 404. A proxy whose server is down answers 5xx.
  if (res.status < 500 && ![...wraps.values()].some(s => s.rev)) server = 'none';
  throw new Unreachable();
}

/** Sends one change. False when the server turned it down, which trying again at once won't fix. */
async function send(s: Saved, leaving = false): Promise<boolean> {
  const save = s.stamp;
  wraps.set(s.id, s);
  store(s.id);
  if (wraps.get(s.id)?.stamp !== s.stamp) return true; // another tab was first, and ours just moved to a wrap of its own
  const { status, body } = await call(API + '/' + s.id, {
    method: 'PUT', keepalive: leaving, headers: { 'Content-Type': 'application/json', 'X-Wrap-Anything': '1' },
    body: JSON.stringify(s.gone ? { rev: s.rev, save, deleted: true } : { rev: s.rev, save, name: s.name, created: s.created, edited: s.edited, wrap: plainWrap(sanitizeWrap(plainWrap(s.wrap))) }),
  });
  const now = wraps.get(s.id);
  if (!now) return true;
  if (status === 200) {
    const { rev } = body as unknown as Remote, newer = rev > now.rev;
    wraps.set(s.id, { ...now, ...(newer && { rev, base: save, past: now.past?.slice(Math.max(0, now.past.indexOf(save))) }), dirty: now.dirty && now.stamp !== s.stamp });
    refusal = '';
    if (!unwritten.has(s.id)) store(s.id);
    settle(s.id);
  } else if (status === 409) {
    const current = body!.current as Remote | null;
    if (current) reconcile(current);
    else { wraps.set(s.id, { ...now, rev: 0, base: undefined }); store(s.id); }
  } else if (status === 404 && s.gone) {
    wraps.delete(s.id);
    store(s.id);
  } else {
    refusal = typeof body!.error === 'string' ? body!.error : 'The server refused to save it';
    return false;
  }
  return true;
}

/** Asks for a sync soon. Calls made close together become one. */
function sync(wait = 0) {
  clearTimeout(sendTimer);
  sendTimer = window.setTimeout(() => void run(false), wait);
}

async function run(pull: boolean) {
  if (server === 'none') return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    if (pull || server !== 'up') await fetchAll();
    server = 'up';
    changed();
    let stopped = false;
    for (let round = 0; round < 3 && !stopped; round++) {
      const waiting = [...wraps.values()].filter(s => s.dirty && !unwritten.has(s.id) && (mine.has(s.id) || Date.now() - s.edited > ORPHAN));
      if (!waiting.length) break;
      for (const s of waiting) { const now = wraps.get(s.id); if (now?.dirty) stopped = !(await send(now)) || stopped; }
    }
  } catch (e) {
    if (!(e instanceof Unreachable)) throw e;
    if ((server as Server) !== 'none') server = 'down';
  } finally {
    busy = false;
    changed();
    if (again) { again = false; sync(100); }
  }
}

async function fetchAll() {
  const { status, body, res } = await call(API, { headers: etag ? { 'If-None-Match': etag } : {}, cache: 'no-store' });
  if (status === 304) return;
  if (status !== 200 || !Array.isArray(body?.wraps)) {
    if (status === 404 && ![...wraps.values()].some(s => s.rev)) server = 'none';
    throw new Unreachable();
  }
  const remote = body.wraps as Remote[], ids = new Set(remote.map(r => r.id));
  remote.forEach(reconcile);
  // Deleted wraps are listed as deleted, so one that is simply missing was lost there. Give it back.
  for (const s of [...wraps.values()]) if (s.rev && !ids.has(s.id)) {
    if (s.gone) wraps.delete(s.id);
    else { wraps.set(s.id, { ...s, rev: 0, base: undefined, dirty: true }); mine.add(s.id); }
    store(s.id);
  }
  etag = res.headers.get('ETag') ?? '';
}

// ---------- starting up ----------

/** Carries over the single wrap that earlier versions kept, unless it is an example or a blank nobody touched. */
function moveOld() {
  const raw = read(OLD);
  if (!raw || raw === read(MOVED)) return;
  try {
    const wrap = sanitizeWrap(JSON.parse(raw));
    if (![blankWrap(wrap), ...EXAMPLES.map(e => e.wrap())].some(w => sameWrap(w, wrap))) {
      const id = add(wrap);
      if (unstored.has(id)) return;
      localStorage.setItem(OPEN, id);
    }
    localStorage.setItem(MOVED, raw);
  } catch { /* the old copy stays where it is */ }
}

function readAll() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue;
      const s = parse(localStorage.getItem(key));
      if (s) { wraps.set(s.id, s); seen.set(s.id, s.stamp); }
    }
  } catch { /* storage is blocked, so there is nothing to read */ }
}

readAll();
moveOld();

/** The wrap to show on load: the last one open here, else the newest, else nothing saved yet. */
export function first(): { id: string; wrap: Wrap; saved: boolean } {
  const s = get(read(OPEN) ?? '') ?? all()[0];
  if (s) openId = s.id;
  changed();
  return s ? { id: s.id, wrap: s.wrap, saved: true } : { id: newId(), wrap: defaultWrap(), saved: false };
}

/** Tries again right away, for a button. */
export const retry = () => { flush(); void run(true); };

export function start() {
  const onStorage = (e: StorageEvent) => {
    if (!e.key?.startsWith(PREFIX)) return;
    const id = e.key.slice(PREFIX.length), now = wraps.get(id), found = parse(read(e.key)); // what is there by now, which may be newer than the event
    const next = found && { ...found, wrap: keepIds(found.wrap, now?.wrap) };
    if (unwritten.has(id)) return; // store() compares the two versions when it writes
    if (!next || next.gone) {
      if (!now) return;
      if (next) wraps.set(id, next); else wraps.delete(id);
      if (next) seen.set(id, next.stamp); else seen.delete(id);
      if (id === openId && !now.gone) watcher?.onDeleted();
    } else {
      const same = now && !now.gone && sameWrap(now.wrap, next.wrap);
      wraps.set(id, same ? { ...next, wrap: now.wrap } : next);
      seen.set(id, next.stamp);
      if (now && now.stamp !== next.stamp) mine.delete(id);
      if (id === openId && now && !same) watcher?.onUpdated(next.wrap);
    }
    changed();
  };
  const onVisible = () => { if (document.visibilityState === 'hidden') flush(true); else void run(true); };
  // The browser asks before closing the page while this wrap exists nowhere else.
  const onClose = (e: BeforeUnloadEvent) => { flush(); if (statusOf(openId) === 'failed') e.preventDefault(); };
  const onLeave = () => flush(true), pull = () => void run(true);
  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onClose);
  window.addEventListener('focus', pull);
  window.addEventListener('online', pull);
  const poll = setInterval(() => { if (document.visibilityState === 'visible') void run(true); }, POLL);
  const eager = setInterval(() => { if (server === 'down' && document.visibilityState === 'visible') void run(true); }, 5000);
  void run(true);
  return () => {
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('beforeunload', onClose);
    window.removeEventListener('focus', pull);
    window.removeEventListener('online', pull);
    clearInterval(poll);
    clearInterval(eager);
  };
}
