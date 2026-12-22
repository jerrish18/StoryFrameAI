import type { MusicPresetId, MusicScaleId, MusicTrackConfig } from '../types/storyframe';

export interface MusicPresetSpec {
  id: MusicPresetId;
  label: string;
  desc: string;
  defaults: Partial<MusicTrackConfig>;
}

export const MUSIC_PRESETS: MusicPresetSpec[] = [
  {
    id: 'ambient',
    label: 'Ambient Drift',
    desc: 'Lush floating pads and sparse crystalline notes',
    defaults: { bpm: 72, keyRoot: 'C', scale: 'major', density: 0.45, padLevel: 0.85, melodyLevel: 0.45, bassLevel: 0.35, rhythmLevel: 0.05, filterCutoffHz: 5200 },
  },
  {
    id: 'lofi',
    label: 'Lo-Fi Chill',
    desc: 'Warm mellow chords with soft brushed pulse',
    defaults: { bpm: 86, keyRoot: 'F', scale: 'dorian', density: 0.65, padLevel: 0.65, melodyLevel: 0.55, bassLevel: 0.6, rhythmLevel: 0.45, filterCutoffHz: 3200 },
  },
  {
    id: 'cinematic',
    label: 'Cinematic Score',
    desc: 'Wide evolving harmonies and deep low foundation',
    defaults: { bpm: 92, keyRoot: 'D', scale: 'minor', density: 0.6, padLevel: 0.9, melodyLevel: 0.65, bassLevel: 0.75, rhythmLevel: 0.35, filterCutoffHz: 8500 },
  },
  {
    id: 'piano',
    label: 'Warm Piano',
    desc: 'Gentle bell-like arpeggios for storytelling',
    defaults: { bpm: 78, keyRoot: 'G', scale: 'pentatonic', density: 0.55, padLevel: 0.3, melodyLevel: 0.85, bassLevel: 0.4, rhythmLevel: 0, filterCutoffHz: 11000 },
  },
  {
    id: 'synthwave',
    label: 'Upbeat Synth',
    desc: 'Energetic retro arpeggio with steady pulse',
    defaults: { bpm: 118, keyRoot: 'A', scale: 'minor', density: 0.85, padLevel: 0.55, melodyLevel: 0.75, bassLevel: 0.75, rhythmLevel: 0.65, filterCutoffHz: 12000 },
  },
  {
    id: 'acoustic',
    label: 'Acoustic Pluck',
    desc: 'Bright organic plucks with light airiness',
    defaults: { bpm: 98, keyRoot: 'E', scale: 'lydian', density: 0.7, padLevel: 0.35, melodyLevel: 0.8, bassLevel: 0.45, rhythmLevel: 0.2, filterCutoffHz: 13500 },
  },
];

export const KEY_ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const ROOT_MIDI_MAP: Record<string, number> = {
  C: 48, 'C#': 49, D: 50, 'D#': 51, E: 52, F: 53,
  'F#': 54, G: 55, 'G#': 56, A: 57, 'A#': 58, B: 59,
};

const SCALE_INTERVALS: Record<MusicScaleId, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function getScaleFrequencies(keyRoot: string, scale: MusicScaleId, octaves = 2): number[] {
  const rootMidi = ROOT_MIDI_MAP[keyRoot] ?? 48;
  const intervals = SCALE_INTERVALS[scale] || SCALE_INTERVALS.major;
  const freqs: number[] = [];
  for (let oct = 0; oct < octaves; oct++) {
    for (const step of intervals) {
      freqs.push(midiToFreq(rootMidi + oct * 12 + step));
    }
  }
  return freqs;
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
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
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([ab], { type: 'audio/wav' });
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const ch = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.01;
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    let peak = 0;
    for (let j = 0; j < blockSize && start + j < ch.length; j++) {
      const v = Math.abs(ch[start + j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }
  return peaks.map((p) => Math.max(0.06, p / maxPeak));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeSeedFromConfig(config: Pick<MusicTrackConfig, 'preset' | 'keyRoot' | 'scale' | 'bpm' | 'density'>): number {
  const str = `${config.preset}|${config.keyRoot}|${config.scale}|${config.bpm}|${config.density}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export async function synthesizeMusicBuffer(
  config: MusicTrackConfig,
  seedOffset = 0,
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const duration = Math.max(4, Math.min(180, config.durationSec));
  const totalFrames = Math.ceil(duration * sampleRate);
  const ctx = new OfflineAudioContext(2, totalFrames, sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.65, 0);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(400, Math.min(18000, config.filterCutoffHz)), 0);
  filter.Q.setValueAtTime(0.7, 0);

  master.connect(filter);
  filter.connect(ctx.destination);

  const rng = mulberry32(computeSeedFromConfig(config) + seedOffset);
  const scaleFreqs = getScaleFrequencies(config.keyRoot, config.scale, 2);
  const beatSec = 60 / Math.max(50, Math.min(180, config.bpm));
  const barSec = beatSec * 4;
  const numBars = Math.ceil(duration / barSec);
  const chordRoots = [0, 3, 4, 2, 0, 5, 3, 4];

  for (let bar = 0; bar < numBars; bar++) {
    const start = bar * barSec;
    if (start >= duration) break;
    const end = Math.min(duration, start + barSec);
    const rootIdx = chordRoots[bar % chordRoots.length] % Math.max(1, scaleFreqs.length - 4);
    const chord = [scaleFreqs[rootIdx], scaleFreqs[rootIdx + 2] || scaleFreqs[0] * 1.25, scaleFreqs[rootIdx + 4] || scaleFreqs[0] * 1.5];

    // Pad layer
    if (config.padLevel > 0.02) {
      for (let n = 0; n < chord.length; n++) {
        const osc = ctx.createOscillator();
        osc.type = config.preset === 'synthwave' ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(chord[n], start);
        osc.detune.setValueAtTime((n - 1) * 4, start);

        const g = ctx.createGain();
        const peak = 0.075 * config.padLevel;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, Math.min(end, start + barSec * 0.25));
        g.gain.setValueAtTime(peak, Math.max(start, end - barSec * 0.22));
        g.gain.exponentialRampToValueAtTime(0.0001, Math.min(duration, end + 0.05));

        osc.connect(g);
        g.connect(master);
        osc.start(start);
        osc.stop(Math.min(duration, end + 0.1));
      }
    }

    // Bass layer
    if (config.bassLevel > 0.02) {
      const bassOsc = ctx.createOscillator();
      bassOsc.type = config.preset === 'cinematic' || config.preset === 'synthwave' ? 'triangle' : 'sine';
      bassOsc.frequency.setValueAtTime(chord[0] * 0.5, start);

      const bg = ctx.createGain();
      const bPeak = 0.22 * config.bassLevel;
      bg.gain.setValueAtTime(0.0001, start);
      bg.gain.linearRampToValueAtTime(bPeak, start + 0.06);
      bg.gain.exponentialRampToValueAtTime(0.0001, end);

      bassOsc.connect(bg);
      bg.connect(master);
      bassOsc.start(start);
      bassOsc.stop(Math.min(duration, end + 0.05));
    }

    // Melody / Arpeggio layer
    if (config.melodyLevel > 0.02) {
      const steps = config.preset === 'synthwave' ? 8 : 4;
      const stepDur = barSec / steps;
      for (let s = 0; s < steps; s++) {
        if (rng() > config.density) continue;
        const t = start + s * stepDur;
        if (t >= duration) break;
        const noteFreq = scaleFreqs[Math.floor(rng() * scaleFreqs.length)] * (rng() > 0.65 ? 2 : 1);
        const osc = ctx.createOscillator();
        osc.type =
          config.preset === 'piano' || config.preset === 'acoustic'
            ? 'triangle'
            : config.preset === 'synthwave'
              ? 'square'
              : 'sine';
        osc.frequency.setValueAtTime(Math.min(2000, noteFreq), t);

        const ng = ctx.createGain();
        const peak = 0.11 * config.melodyLevel;
        const decay = config.preset === 'piano' || config.preset === 'acoustic' ? stepDur * 1.1 : stepDur * 0.85;
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.linearRampToValueAtTime(peak, t + 0.015);
        ng.gain.exponentialRampToValueAtTime(0.0001, Math.min(duration, t + decay));

        osc.connect(ng);
        ng.connect(master);
        osc.start(t);
        osc.stop(Math.min(duration, t + decay + 0.05));
      }
    }

    // Soft percussive pulse
    if (config.rhythmLevel > 0.02) {
      for (let beat = 0; beat < 4; beat++) {
        const t = start + beat * beatSec;
        if (t >= duration) break;
        const kick = ctx.createOscillator();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(beat % 2 === 0 ? 115 : 165, t);
        kick.frequency.exponentialRampToValueAtTime(42, Math.min(duration, t + 0.14));

        const kg = ctx.createGain();
        const peak = (beat % 2 === 0 ? 0.24 : 0.08) * config.rhythmLevel;
        kg.gain.setValueAtTime(peak, t);
        kg.gain.exponentialRampToValueAtTime(0.0001, Math.min(duration, t + 0.18));

        kick.connect(kg);
        kg.connect(master);
        kick.start(t);
        kick.stop(Math.min(duration, t + 0.2));
      }
    }
  }

  return ctx.startRendering();
}

export async function renderEditedAudioBuffer(
  source: AudioBuffer,
  config: Pick<
    MusicTrackConfig,
    'trimStartSec' | 'trimEndSec' | 'fadeInSec' | 'fadeOutSec' | 'gain' | 'playbackRate' | 'filterCutoffHz'
  >,
): Promise<AudioBuffer> {
  const sampleRate = source.sampleRate || 44100;
  const trimStart = Math.max(0, Math.min(source.duration - 0.1, config.trimStartSec));
  const trimEnd = Math.max(trimStart + 0.1, Math.min(source.duration, config.trimEndSec || source.duration));
  const rate = Math.max(0.5, Math.min(2, config.playbackRate || 1));
  const trimmedSpan = trimEnd - trimStart;
  const outputDur = Math.max(0.2, trimmedSpan / rate);
  const totalFrames = Math.ceil(outputDur * sampleRate);

  const ctx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = source;
  src.playbackRate.setValueAtTime(rate, 0);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(400, Math.min(18000, config.filterCutoffHz || 14000)), 0);

  const gainNode = ctx.createGain();
  const targetGain = Math.max(0.1, Math.min(2, config.gain || 1));
  const fadeIn = Math.max(0, Math.min(outputDur * 0.45, config.fadeInSec || 0));
  const fadeOut = Math.max(0, Math.min(outputDur * 0.45, config.fadeOutSec || 0));

  if (fadeIn > 0.01) {
    gainNode.gain.setValueAtTime(0.0001, 0);
    gainNode.gain.linearRampToValueAtTime(targetGain, fadeIn);
  } else {
    gainNode.gain.setValueAtTime(targetGain, 0);
  }

  if (fadeOut > 0.01) {
    gainNode.gain.setValueAtTime(targetGain, Math.max(fadeIn, outputDur - fadeOut));
    gainNode.gain.linearRampToValueAtTime(0.0001, outputDur);
  }

  src.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  src.start(0, trimStart, trimmedSpan);

  return ctx.startRendering();
}

export async function decodeAudioDataUrl(dataUrl: string): Promise<AudioBuffer> {
  const resp = await fetch(dataUrl);
  const arr = await resp.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arr);
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read audio blob.'));
    reader.readAsDataURL(blob);
  });
}

export function formatTimeSec(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}
