import { ArrayBufferTarget as Mp4Target, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from 'webm-muxer';
import { zipSync } from 'fflate';
import type { Wrap } from './model';
import { slugify } from './model';
import { WrapRenderer } from './render/Renderer';
import { ensureFonts } from './render/paint';
import { restTime } from './render/timeline';

export interface VideoResult { blob: Blob; ext: 'mp4' | 'webm'; codec: string; seconds: number; frames: number }
export interface VideoOptions {
  fps: number;
  onProgress: (done: number, total: number, preview: HTMLCanvasElement) => void;
  signal: AbortSignal;
}

type Plan = { container: 'mp4' | 'webm'; codec: string };

async function pickCodec(width: number, height: number, fps: number, bitrate: number): Promise<Plan | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const tries: Plan[] = [
    ...['avc1.640034', 'avc1.640033', 'avc1.640028', 'avc1.4d0034', 'avc1.42e034', 'avc1.42001f'].map(codec => ({ container: 'mp4' as const, codec })),
    { container: 'webm', codec: 'vp09.00.41.08' }, { container: 'webm', codec: 'vp8' },
  ];
  for (const plan of tries) {
    try {
      const res = await VideoEncoder.isConfigSupported({ codec: plan.codec, width, height, bitrate, framerate: fps, ...(plan.container === 'mp4' ? { avc: { format: 'avc' } } : {}) });
      if (res.supported) return plan;
    } catch { /* try the next one */ }
  }
  return null;
}

const tick = () => new Promise<void>(r => setTimeout(r, 0));

export async function renderVideo(wrap: Wrap, opts: VideoOptions): Promise<VideoResult> {
  await ensureFonts(wrap);
  const r = new WrapRenderer();
  try {
    r.setWrap(wrap);
    const [W, H] = r.dims;
    r.resize(W, H);
    const fps = opts.fps;
    const total = Math.ceil(r.duration * fps);
    const bitrate = Math.round(W * H * fps * 0.2);
    const plan = await pickCodec(W, H, fps, bitrate);
    if (!plan) return await recordRealtime(r, wrap, opts, total);

    const mp4 = plan.container === 'mp4' ? new Mp4Muxer({ target: new Mp4Target(), video: { codec: 'avc', width: W, height: H, frameRate: fps }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' }) : null;
    const webm = plan.container === 'webm' ? new WebmMuxer({ target: new WebmTarget(), video: { codec: plan.codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8', width: W, height: H, frameRate: fps } }) : null;
    let failure: Error | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => (mp4 ? mp4.addVideoChunk(chunk, meta) : webm!.addVideoChunk(chunk, meta)),
      error: e => { failure = e instanceof Error ? e : new Error(String(e)); },
    });
    encoder.configure({ codec: plan.codec, width: W, height: H, bitrate, framerate: fps, latencyMode: 'quality', ...(mp4 ? { avc: { format: 'avc' } } : {}) });
    for (let i = 0; i < total; i++) {
      if (opts.signal.aborted) { encoder.close(); throw new DOMException('Export cancelled', 'AbortError'); }
      if (failure) throw failure;
      r.renderTime(i / fps);
      const frame = new VideoFrame(r.canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      while (encoder.encodeQueueSize > 6) await new Promise(res => setTimeout(res, 4));
      if (i % 3 === 0) { opts.onProgress(i + 1, total, r.canvas); await tick(); }
    }
    await encoder.flush();
    encoder.close();
    if (failure) throw failure;
    let blob: Blob;
    if (mp4) { mp4.finalize(); blob = new Blob([mp4.target.buffer], { type: 'video/mp4' }); }
    else { webm!.finalize(); blob = new Blob([webm!.target.buffer], { type: 'video/webm' }); }
    opts.onProgress(total, total, r.canvas);
    return { blob, ext: plan.container, codec: plan.codec, seconds: total / fps, frames: total };
  } finally {
    r.dispose();
  }
}

/** Fallback for browsers without WebCodecs: play the wrap in real time into MediaRecorder. */
async function recordRealtime(r: WrapRenderer, _wrap: Wrap, opts: VideoOptions, total: number): Promise<VideoResult> {
  if (typeof MediaRecorder === 'undefined' || !r.canvas.captureStream) throw new Error('This browser cannot record video. Try a recent Chrome, Edge, Safari or Firefox.');
  const fps = opts.fps;
  const stream = r.canvas.captureStream(fps);
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) ?? '';
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 12_000_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  const stopped = new Promise<void>(res => { rec.onstop = () => res(); });
  r.renderTime(0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve, reject) => {
    const loop = () => {
      if (opts.signal.aborted) { rec.stop(); reject(new DOMException('Export cancelled', 'AbortError')); return; }
      const t = (performance.now() - start) / 1000;
      r.renderTime(Math.min(t, r.duration));
      opts.onProgress(Math.min(total, Math.round(t * fps)), total, r.canvas);
      if (t >= r.duration + 0.2) { resolve(); return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  rec.stop();
  await stopped;
  const type = rec.mimeType || 'video/webm';
  return { blob: new Blob(parts, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', codec: type, seconds: r.duration, frames: total };
}

export interface Still { name: string; blob: Blob }

export async function renderStills(wrap: Wrap, onSlide: (index: number, total: number, canvas: HTMLCanvasElement) => void, signal: AbortSignal): Promise<Still[]> {
  await ensureFonts(wrap);
  const r = new WrapRenderer();
  try {
    r.setWrap(wrap);
    const [W, H] = r.dims;
    r.resize(W, H);
    const files: Still[] = [];
    const base = slugify(wrap.title);
    for (let i = 0; i < r.slides.length; i++) {
      signal.throwIfAborted();
      r.renderSlide(i, restTime(r.slides[i]));
      onSlide(i, r.slides.length, r.canvas);
      const blob = await new Promise<Blob>((res, rej) => r.canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not encode slide ' + (i + 1)))), 'image/png'));
      files.push({ name: base + '-' + String(i + 1).padStart(2, '0') + '.png', blob });
      await tick();
    }
    signal.throwIfAborted();
    return files;
  } finally {
    r.dispose();
  }
}

export async function zip(files: Still[]): Promise<Blob> {
  const parts: Record<string, Uint8Array> = {};
  for (const f of files) parts[f.name] = new Uint8Array(await f.blob.arrayBuffer());
  return new Blob([zipSync(parts, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

const touch = () => matchMedia('(pointer: coarse)').matches;

/** Whether this device's share sheet takes these files, which is how phones save to their photos. */
export function canShare(files: File[]) {
  try { return touch() && !!navigator.canShare?.({ files }); } catch { return false; }
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
