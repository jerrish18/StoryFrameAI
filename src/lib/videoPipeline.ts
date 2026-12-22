import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import type { SceneItem, VideoSettings } from '../types/storyframe';

export interface NeuralLocaleGroup {
  code: string;
  label: string;
  voiceCount: number;
}

export interface NeuralVoiceInfo {
  id: string;
  label: string;
  locale: string;
  localeLabel: string;
  gender: 'Male' | 'Female' | 'Neutral';
  categories: string[];
  personalities: string[];
}

export interface TtsTonePreset {
  id: string;
  label: string;
  description: string;
  stylePrompt: string;
  rateOffsetPct: number;
  pitchOffsetPct: number;
  volumeOffsetPct: number;
}

export interface TimelineEntry {
  scene: SceneItem;
  index: number;
  startSec: number;
  durationSec: number;
  endSec: number;
  narrationDurationSec: number;
}

export interface AudioAssetRef {
  id: string;
  dataUrl: string;
  name: string;
}

export interface RenderProgress {
  stage: 'preparing' | 'mixing_audio' | 'loading_ffmpeg' | 'rendering_frames' | 'encoding_mp4' | 'finalizing';
  message: string;
  percent: number;
}

export function getVideoDimensions(aspectRatio: VideoSettings['aspectRatio']): { w: number; h: number } {
  if (aspectRatio === '9:16') return { w: 720, h: 1280 };
  if (aspectRatio === '1:1') return { w: 720, h: 720 };
  return { w: 1280, h: 720 };
}

export function sanitizeDurationSec(value: unknown, fallback = 6): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(2, Math.min(180, num));
}

export function isSceneIncluded(scene: SceneItem): boolean {
  return scene.includeInVideo !== false;
}

export function getIncludedScenes(scenes: SceneItem[]): SceneItem[] {
  return scenes.filter(isSceneIncluded);
}

export function renumberScenes(scenes: SceneItem[]): SceneItem[] {
  return scenes.map((s, idx) => ({ ...s, sceneNumber: idx + 1 }));
}

export function shuffleScenes(scenes: SceneItem[]): SceneItem[] {
  if (scenes.length <= 1) return renumberScenes([...scenes]);
  const copy = [...scenes];
  // Fisher-Yates shuffle
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  // Guarantee a visible change when there are at least 2 scenes
  const unchanged = copy.every((s, idx) => s.id === scenes[idx].id);
  if (unchanged) {
    const first = copy.shift()!;
    copy.push(first);
  }
  return renumberScenes(copy);
}

export function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    } else {
      line = test;
    }
  }
  const usedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(usedWords).join(' ');
  if (remaining) {
    let finalLine = remaining;
    while (finalLine.length > 3 && ctx.measureText(finalLine).width > maxWidth) {
      finalLine = finalLine.slice(0, -4).trimEnd() + '…';
    }
    lines.push(finalLine);
  }
  return lines.slice(0, maxLines);
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

export function drawSceneBackground(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  w: number,
  h: number,
  sceneIndex: number,
  offsetX = 0,
) {
  ctx.save();
  ctx.translate(offsetX, 0);
  if (img) {
    drawImageCover(ctx, img, 0, 0, w, h);
  } else {
    const palettes: Array<[string, string]> = [
      ['#0f172a', '#312e81'],
      ['#0b1120', '#1e3a5f'],
      ['#111827', '#3b1d5e'],
      ['#0c1222', '#0f4c5c'],
    ];
    const [c1, c2] = palettes[sceneIndex % palettes.length];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

export function drawSceneOverlays(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  w: number,
  h: number,
  settings: VideoSettings,
) {
  if (settings.showTextOverlay) {
    const padX = Math.round(w * 0.032);
    const titleText = `Scene ${scene.sceneNumber}: ${scene.title || 'Untitled'}`;
    ctx.font = `700 ${Math.round(Math.min(w, h) * 0.034)}px sans-serif`;
    const maxTitleW = w - padX * 2 - 36;
    const titleLines = wrapCanvasLines(ctx, titleText, maxTitleW, 1);
    const boxW = Math.min(w - padX * 2, ctx.measureText(titleLines[0] || '').width + 40);
    const boxH = Math.round(Math.min(w, h) * 0.068);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
    ctx.fillRect(padX, padX, boxW, boxH);
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleLines[0] || '', padX + 20, padX + boxH / 2);
  }

  const captionRaw = (scene.narration || scene.dialogue || scene.description || '').trim();
  if (settings.showCaptions && captionRaw) {
    const padX = Math.round(w * 0.032);
    const fontSize = Math.round(Math.min(w, h) * 0.03);
    const lineH = Math.round(fontSize * 1.38);
    ctx.font = `500 ${fontSize}px sans-serif`;
    const lines = wrapCanvasLines(ctx, captionRaw, w - padX * 2 - 44, 3);
    const boxH = lines.length * lineH + 28;
    const boxY = h - boxH - Math.round(h * 0.045);

    // Measured contrast scrim so white captions remain WCAG-readable across bright imagery
    const scrim = ctx.createLinearGradient(0, boxY - 40, 0, h);
    scrim.addColorStop(0, 'rgba(7, 11, 20, 0)');
    scrim.addColorStop(1, 'rgba(7, 11, 20, 0.75)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, boxY - 40, w, h - (boxY - 40));

    ctx.fillStyle = 'rgba(7, 11, 20, 0.80)';
    ctx.fillRect(padX, boxY, w - padX * 2, boxH);
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'top';
    lines.forEach((line, idx) => {
      ctx.fillText(line, padX + 22, boxY + 14 + idx * lineH);
    });
  }
}

export function drawCompleteSceneFrame(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  img: HTMLImageElement | undefined,
  w: number,
  h: number,
  sceneIndex: number,
  settings: VideoSettings,
) {
  ctx.clearRect(0, 0, w, h);
  drawSceneBackground(ctx, img, w, h, sceneIndex, 0);
  drawSceneOverlays(ctx, scene, w, h, settings);
}

export function computeSceneTimeline(
  scenes: SceneItem[],
  sceneAudioDurations: Map<string, number>,
  fullStoryDurationSec: number,
  settings: VideoSettings,
): { entries: TimelineEntry[]; totalDurationSec: number } {
  const mixMode = settings.audioMixMode || 'both';
  const autoFit = settings.autoFitDurations !== false;
  const includePerScene = mixMode === 'per_scene' || mixMode === 'both';
  const includeFullStory = mixMode === 'full_story' || mixMode === 'both';

  let cursor = 0;
  const entries: TimelineEntry[] = scenes.map((scene, index) => {
    const baseDur = sanitizeDurationSec(scene.durationSec, 6);
    const audioDur = includePerScene ? sceneAudioDurations.get(scene.id) || scene.audioDurationSec || 0 : 0;
    const durationSec = autoFit && audioDur > 0 ? Math.max(baseDur, audioDur + 0.35) : baseDur;
    const entry: TimelineEntry = {
      scene,
      index,
      startSec: cursor,
      durationSec,
      endSec: cursor + durationSec,
      narrationDurationSec: audioDur,
    };
    cursor += durationSec;
    return entry;
  });

  // If full-story audio is longer than sum of scene durations and autoFit is enabled, extend the final scene
  if (includeFullStory && autoFit && fullStoryDurationSec > cursor + 0.25 && entries.length > 0) {
    const extra = fullStoryDurationSec + 0.35 - cursor;
    const last = entries[entries.length - 1];
    last.durationSec += extra;
    last.endSec += extra;
    cursor += extra;
  }

  return { entries, totalDurationSec: Math.max(1, cursor) };
}

export async function measureBlobAudioDuration(blob: Blob): Promise<number> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const ab = await blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        return Math.round(decoded.duration * 100) / 100;
      } finally {
        void ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fall through to HTMLAudioElement probe
  }

  return new Promise<number>((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (val: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0);
    };
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

async function decodeDataUrlToAudioBuffer(ctx: BaseAudioContext, dataUrl: string): Promise<AudioBuffer> {
  const resp = await fetch(dataUrl);
  const buf = await resp.arrayBuffer();
  return ctx.decodeAudioData(buf);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(arrayBuffer);
}

let cachedFfmpeg: FFmpeg | null = null;
let activeProgressHandler: ((p: number) => void) | null = null;

async function getLoadedFFmpeg(onProgress?: (p: number) => void): Promise<FFmpeg> {
  activeProgressHandler = onProgress || null;
  if (cachedFfmpeg && cachedFfmpeg.loaded) {
    return cachedFfmpeg;
  }
  const ff = new FFmpeg();
  ff.on('progress', ({ progress }) => {
    if (activeProgressHandler && Number.isFinite(progress)) {
      activeProgressHandler(Math.max(0, Math.min(1, progress)));
    }
  });

  // Prefer same-origin local core served by Express; fall back to jsDelivr CDN if unreachable
  const candidates = [
    `${window.location.origin}/ffmpeg`,
    'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm',
  ];

  let lastErr: unknown;
  for (const baseURL of candidates) {
    try {
      const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
      await ff.load({ coreURL, wasmURL });
      cachedFfmpeg = ff;
      return ff;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    `Could not load FFmpeg video encoder core: ${lastErr instanceof Error ? lastErr.message : 'WASM load failed'}`,
  );
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.88): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode video frame.'));
          return;
        }
        blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab))).catch(reject);
      },
      'image/jpeg',
      quality,
    );
  });
}

async function loadImageSafe(src: string | undefined): Promise<HTMLImageElement | undefined> {
  if (!src) return undefined;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(undefined);
    img.src = src;
  });
}

export async function renderProjectMp4(params: {
  scenes: SceneItem[];
  settings: VideoSettings;
  imageMap: Map<string, string>;
  audioAssets: AudioAssetRef[];
  musicAssets: AudioAssetRef[];
  isCancelled: () => boolean;
  onProgress: (p: RenderProgress) => void;
}): Promise<{ blob: Blob; totalDurationSec: number; hasAudio: boolean; sceneCount: number }> {
  const { scenes: rawScenes, settings, imageMap, audioAssets, musicAssets, isCancelled, onProgress } = params;
  const scenes = getIncludedScenes(rawScenes);
  if (!scenes.length) {
    throw new Error('Select at least one scene to include before rendering a video.');
  }

  onProgress({ stage: 'preparing', message: 'Loading scene images and audio tracks...', percent: 5 });

  // 1. Load images upfront
  const loadedImages = new Map<string, HTMLImageElement>();
  for (const sc of scenes) {
    if (isCancelled()) throw new Error('CANCELLED');
    const src = sc.mediaAssetId ? imageMap.get(sc.mediaAssetId) : undefined;
    const img = await loadImageSafe(src);
    if (img) loadedImages.set(sc.id, img);
  }

  // 2. Decode all referenced audio clips using OfflineAudioContext for exact duration & mixing
  const sampleRate = 44100;
  const probeCtx = new OfflineAudioContext(2, sampleRate, sampleRate);

  const mixMode = settings.audioMixMode || 'both';
  const includePerScene = mixMode === 'per_scene' || mixMode === 'both';
  const includeFullStory = mixMode === 'full_story' || mixMode === 'both';

  const decodedSceneAudio = new Map<string, AudioBuffer>();
  const sceneAudioDurations = new Map<string, number>();

  if (includePerScene) {
    for (const sc of scenes) {
      if (isCancelled()) throw new Error('CANCELLED');
      if (!sc.audioAssetId) continue;
      const asset = audioAssets.find((a) => a.id === sc.audioAssetId);
      if (!asset) continue;
      try {
        const buf = await decodeDataUrlToAudioBuffer(probeCtx, asset.dataUrl);
        decodedSceneAudio.set(sc.id, buf);
        sceneAudioDurations.set(sc.id, buf.duration);
      } catch {
        // Skip unreadable clip cleanly
      }
    }
  }

  let decodedFullStory: AudioBuffer | null = null;
  if (includeFullStory && settings.fullStoryAudioAssetId) {
    const asset = audioAssets.find((a) => a.id === settings.fullStoryAudioAssetId);
    if (asset) {
      try {
        decodedFullStory = await decodeDataUrlToAudioBuffer(probeCtx, asset.dataUrl);
      } catch {
        decodedFullStory = null;
      }
    }
  }

  let decodedMusic: AudioBuffer | null = null;
  if (settings.bgMusicAssetId) {
    const asset = musicAssets.find((m) => m.id === settings.bgMusicAssetId);
    if (asset) {
      try {
        decodedMusic = await decodeDataUrlToAudioBuffer(probeCtx, asset.dataUrl);
      } catch {
        decodedMusic = null;
      }
    }
  }

  const { entries, totalDurationSec } = computeSceneTimeline(
    scenes,
    sceneAudioDurations,
    decodedFullStory?.duration || 0,
    settings,
  );

  const hasAudio = decodedSceneAudio.size > 0 || decodedFullStory !== null || decodedMusic !== null;

  // 3. Deterministic sample-exact OfflineAudioContext render -> 44.1 kHz stereo WAV
  let masterWavBytes: Uint8Array | null = null;
  if (hasAudio) {
    onProgress({ stage: 'mixing_audio', message: 'Mixing narration and background music (sample-exact)...', percent: 18 });
    const totalFrames = Math.max(sampleRate, Math.ceil(totalDurationSec * sampleRate));
    const mixCtx = new OfflineAudioContext(2, totalFrames, sampleRate);

    if (includePerScene) {
      for (const entry of entries) {
        const buf = decodedSceneAudio.get(entry.scene.id);
        if (!buf) continue;
        const src = mixCtx.createBufferSource();
        src.buffer = buf;
        const gain = mixCtx.createGain();
        gain.gain.value = 1.0;
        src.connect(gain);
        gain.connect(mixCtx.destination);
        src.start(entry.startSec);
      }
    }

    if (decodedFullStory) {
      const src = mixCtx.createBufferSource();
      src.buffer = decodedFullStory;
      const gain = mixCtx.createGain();
      // Slightly soften full-story track if simultaneously layered with per-scene clips
      gain.gain.value = includePerScene && decodedSceneAudio.size > 0 ? 0.65 : 1.0;
      src.connect(gain);
      gain.connect(mixCtx.destination);
      src.start(0);
    }

    if (decodedMusic) {
      const musicSrc = mixCtx.createBufferSource();
      musicSrc.buffer = decodedMusic;
      musicSrc.loop = true;
      const musicGain = mixCtx.createGain();
      const targetVol = Math.max(0, Math.min(1, settings.bgMusicVolume ?? 0.25));
      musicGain.gain.setValueAtTime(targetVol, 0);
      if (totalDurationSec > 2) {
        musicGain.gain.setValueAtTime(targetVol, Math.max(0, totalDurationSec - 1.5));
        musicGain.gain.linearRampToValueAtTime(0.001, totalDurationSec);
      }
      musicSrc.connect(musicGain);
      musicGain.connect(mixCtx.destination);
      musicSrc.start(0);
      musicSrc.stop(totalDurationSec);
    }

    const renderedBuffer = await mixCtx.startRendering();
    masterWavBytes = encodeAudioBufferToWav(renderedBuffer);
  }

  if (isCancelled()) throw new Error('CANCELLED');

  // 4. Load FFmpeg.wasm single-threaded core
  onProgress({ stage: 'loading_ffmpeg', message: 'Initializing MP4 encoder (FFmpeg.wasm)...', percent: 30 });
  const ffmpeg = await getLoadedFFmpeg((encRatio) => {
    const mapped = 62 + Math.round(encRatio * 34);
    onProgress({
      stage: 'encoding_mp4',
      message: `Encoding MP4 with all ${entries.length} scenes${hasAudio ? ' & audio' : ''}...`,
      percent: mapped,
    });
  });

  if (isCancelled()) throw new Error('CANCELLED');

  // 5. Render deterministic scene frames + smooth transition frames onto offscreen canvas
  onProgress({ stage: 'rendering_frames', message: 'Rendering scene frames and transitions...', percent: 40 });
  const { w, h } = getVideoDimensions(settings.aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const writtenFiles: string[] = [];
  const concatLines: string[] = [];
  let frameCounter = 0;

  const writeFrame = async (durationSec: number) => {
    frameCounter += 1;
    const fname = `f_${String(frameCounter).padStart(4, '0')}.jpg`;
    const bytes = await canvasToJpegBytes(canvas, 0.88);
    await ffmpeg.writeFile(fname, bytes);
    writtenFiles.push(fname);
    concatLines.push(`file '${fname}'`);
    concatLines.push(`duration ${Math.max(0.04, durationSec).toFixed(4)}`);
    return fname;
  };

  let lastHoldFile = '';
  const transSteps = 8;
  const transTotalSec = 0.48;

  for (let i = 0; i < entries.length; i++) {
    if (isCancelled()) throw new Error('CANCELLED');
    const entry = entries[i];
    const currImg = loadedImages.get(entry.scene.id);
    const prevEntry = i > 0 ? entries[i - 1] : null;
    const prevImg = prevEntry ? loadedImages.get(prevEntry.scene.id) : undefined;

    const showTransition = i > 0 && settings.transition !== 'cut' && entry.durationSec > transTotalSec + 0.5;
    if (showTransition && prevEntry) {
      const stepDur = transTotalSec / transSteps;
      for (let t = 1; t <= transSteps; t++) {
        const alpha = t / (transSteps + 1);
        ctx.clearRect(0, 0, w, h);
        if (settings.transition === 'fade') {
          drawSceneBackground(ctx, prevImg, w, h, prevEntry.index, 0);
          ctx.save();
          ctx.globalAlpha = alpha;
          drawSceneBackground(ctx, currImg, w, h, entry.index, 0);
          ctx.restore();
        } else {
          // slide transition
          const shift = Math.round(w * alpha);
          drawSceneBackground(ctx, prevImg, w, h, prevEntry.index, -shift);
          drawSceneBackground(ctx, currImg, w, h, entry.index, w - shift);
        }
        drawSceneOverlays(ctx, entry.scene, w, h, settings);
        await writeFrame(stepDur);
      }
    }

    const holdDur = showTransition ? Math.max(0.25, entry.durationSec - transTotalSec) : entry.durationSec;
    drawCompleteSceneFrame(ctx, entry.scene, currImg, w, h, entry.index, settings);
    lastHoldFile = await writeFrame(holdDur);

    const framePct = 40 + Math.round(((i + 1) / entries.length) * 18);
    onProgress({
      stage: 'rendering_frames',
      message: `Prepared scene ${i + 1} of ${entries.length}...`,
      percent: framePct,
    });
  }

  // FFmpeg concat demuxer requirement: repeat the last image entry without a trailing duration
  if (lastHoldFile) {
    concatLines.push(`file '${lastHoldFile}'`);
  }

  const concatBytes = new TextEncoder().encode(concatLines.join('\n'));
  await ffmpeg.writeFile('concat.txt', concatBytes);
  writtenFiles.push('concat.txt');

  if (masterWavBytes) {
    await ffmpeg.writeFile('master_audio.wav', masterWavBytes);
    writtenFiles.push('master_audio.wav');
  }

  if (isCancelled()) throw new Error('CANCELLED');

  // 6. Execute FFmpeg MP4 mux + encode
  onProgress({
    stage: 'encoding_mp4',
    message: `Encoding ${entries.length} scenes${hasAudio ? ' with merged audio' : ''} to MP4...`,
    percent: 62,
  });

  const args = ['-f', 'concat', '-safe', '0', '-i', 'concat.txt'];
  if (masterWavBytes) {
    args.push('-i', 'master_audio.wav');
  }
  args.push(
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-tune', 'stillimage',
    '-crf', '24',
    '-r', '24',
    '-pix_fmt', 'yuv420p',
    '-vf', `fps=24,scale=${w}:${h}`,
  );
  if (masterWavBytes) {
    args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-map', '0:v:0', '-map', '1:a:0');
  } else {
    args.push('-an');
  }
  args.push('-t', totalDurationSec.toFixed(2), '-movflags', '+faststart', '-y', 'output.mp4');

  const exitCode = await ffmpeg.exec(args);
  if (exitCode !== 0) {
    // Cleanup before throwing
    for (const f of writtenFiles) {
      await ffmpeg.deleteFile(f).catch(() => {});
    }
    throw new Error(`FFmpeg encoding failed with exit code ${exitCode}. Try fewer or shorter scenes.`);
  }

  onProgress({ stage: 'finalizing', message: 'Finalizing MP4 download...', percent: 97 });
  const rawOut = await ffmpeg.readFile('output.mp4');
  const outBytes = rawOut instanceof Uint8Array ? rawOut : new TextEncoder().encode(String(rawOut));
  const safeCopy = new Uint8Array(outBytes.byteLength);
  safeCopy.set(outBytes);
  const blob = new Blob([safeCopy], { type: 'video/mp4' });

  // Clean up virtual filesystem to keep memory flat across repeated exports
  for (const f of [...writtenFiles, 'output.mp4']) {
    await ffmpeg.deleteFile(f).catch(() => {});
  }

  if (blob.size < 1024) {
    throw new Error('Rendered MP4 file was unexpectedly empty.');
  }

  onProgress({ stage: 'finalizing', message: 'Complete', percent: 100 });
  return { blob, totalDurationSec, hasAudio, sceneCount: entries.length };
}
