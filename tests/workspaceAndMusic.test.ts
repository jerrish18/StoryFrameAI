import { describe, expect, it } from 'vitest';
import {
  BOOK_WORKSPACE_TAG,
  DEFAULT_MUSIC_CONFIG,
  MUSIC_WORKSPACE_TAG,
  classifyProjectDomain,
  createBlankBookPage,
  getWorkspaceRouteForDomain,
  parseMusicConfig,
  renumberBookPages,
  serializeMusicConfig,
} from '../src/lib/workspaceDomains';
import {
  computeSeedFromConfig,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimeSec,
  getScaleFrequencies,
  midiToFreq,
} from '../src/lib/musicSynth';
import { resolveInitialTheme } from '../src/context/ThemeContext';

describe('workspaceDomains', () => {
  it('classifies projects into isolated video, book, and music domains', () => {
    expect(classifyProjectDomain({ type: 'story', narrationStyle: '' })).toBe('video');
    expect(classifyProjectDomain({ type: 'document', narrationStyle: '' })).toBe('video');
    expect(classifyProjectDomain({ type: 'storyboard', narrationStyle: '' })).toBe('video');
    expect(classifyProjectDomain({ type: 'video', narrationStyle: '' })).toBe('video');
    expect(classifyProjectDomain({ type: 'image', narrationStyle: '' })).toBe('video');
    expect(classifyProjectDomain({ type: 'audio', narrationStyle: 'Narrator' })).toBe('music');

    expect(classifyProjectDomain({ type: 'comic', narrationStyle: BOOK_WORKSPACE_TAG })).toBe('book');
    expect(classifyProjectDomain({ type: 'comic', narrationStyle: '' })).toBe('book');

    expect(classifyProjectDomain({ type: 'audio', narrationStyle: MUSIC_WORKSPACE_TAG })).toBe('music');
  });

  it('returns canonical routes for each domain', () => {
    expect(getWorkspaceRouteForDomain('video')).toBe('/app/video');
    expect(getWorkspaceRouteForDomain('book')).toBe('/app/book');
    expect(getWorkspaceRouteForDomain('music')).toBe('/app/music');
  });

  it('creates and renumbers book pages cleanly', () => {
    const p1 = createBlankBookPage(1, { title: 'Opening' });
    const p2 = createBlankBookPage(5, { title: 'Middle' });
    const renumbered = renumberBookPages([p2, p1]);
    expect(renumbered[0].pageNumber).toBe(1);
    expect(renumbered[0].title).toBe('Middle');
    expect(renumbered[1].pageNumber).toBe(2);
    expect(renumbered[1].title).toBe('Opening');
  });

  it('serializes, parses, and safely falls back for music config JSON', () => {
    const serialized = serializeMusicConfig({
      ...DEFAULT_MUSIC_CONFIG,
      preset: 'synthwave',
      bpm: 132,
      gain: 1.25,
    });
    const parsed = parseMusicConfig(serialized);
    expect(parsed.preset).toBe('synthwave');
    expect(parsed.bpm).toBe(132);
    expect(parsed.gain).toBe(1.25);

    const corrupt = parseMusicConfig('{invalid-json');
    expect(corrupt.preset).toBe(DEFAULT_MUSIC_CONFIG.preset);
    expect(corrupt.bpm).toBe(DEFAULT_MUSIC_CONFIG.bpm);

    const outOfRange = parseMusicConfig(JSON.stringify({ bpm: 999, durationSec: 1 }));
    expect(outOfRange.bpm).toBe(180);
    expect(outOfRange.durationSec).toBe(4);
  });
});

describe('musicSynth helpers', () => {
  it('computes accurate MIDI pitch frequencies and scale arrays', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 4);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 2);
    const scale = getScaleFrequencies('C', 'pentatonic', 2);
    expect(scale.length).toBe(10);
    expect(scale[0]).toBeLessThan(scale[scale.length - 1]);
  });

  it('produces deterministic seeds and formats time accurately', () => {
    const a = computeSeedFromConfig(DEFAULT_MUSIC_CONFIG);
    const b = computeSeedFromConfig(DEFAULT_MUSIC_CONFIG);
    expect(a).toBe(b);
    expect(formatTimeSec(0)).toBe('0:00');
    expect(formatTimeSec(65.8)).toBe('1:05');
  });

  it('extracts normalized waveform peaks from a mock AudioBuffer', () => {
    const samples = new Float32Array(1000);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((i / 20) * Math.PI) * 0.5;
    }
    const mockBuffer = {
      numberOfChannels: 1,
      length: samples.length,
      sampleRate: 44100,
      duration: samples.length / 44100,
      getChannelData: () => samples,
    } as unknown as AudioBuffer;

    const peaks = extractWaveformPeaks(mockBuffer, 20);
    expect(peaks.length).toBe(20);
    expect(Math.max(...peaks)).toBeCloseTo(1, 2);
    expect(peaks.every((p) => p >= 0 && p <= 1)).toBe(true);
  });

  it('encodes valid RIFF/WAVE PCM headers for stereo WAV output', async () => {
    const left = new Float32Array([0, 0.5, -0.5, 0.25]);
    const right = new Float32Array([0, -0.5, 0.5, -0.25]);
    const mockBuffer = {
      numberOfChannels: 2,
      length: 4,
      sampleRate: 44100,
      duration: 4 / 44100,
      getChannelData: (ch: number) => (ch === 0 ? left : right),
    } as unknown as AudioBuffer;

    const wav = encodeAudioBufferToWav(mockBuffer);
    expect(wav.type).toBe('audio/wav');
    expect(wav.size).toBe(44 + 4 * 2 * 2);

    const bytes = new Uint8Array(await wav.arrayBuffer());
    const text = (start: number, len: number) =>
      String.fromCharCode(...bytes.slice(start, start + len));
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 4)).toBe('WAVE');
    expect(text(12, 4)).toBe('fmt ');
    expect(text(36, 4)).toBe('data');
  });
});

describe('theme resolution', () => {
  it('defaults to dark for new visitors and respects explicit choices', () => {
    expect(resolveInitialTheme(null)).toBe('dark');
    expect(resolveInitialTheme('light')).toBe('light');
    expect(resolveInitialTheme('dark')).toBe('dark');
  });
});
