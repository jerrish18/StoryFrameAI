import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Library,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { StudioLayout } from '../../components/StudioLayout';
import { useProjects } from '../../context/ProjectContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { downloadBlob, sanitizeFilename } from '../../lib/exporters';
import { getMediaAsset, saveMediaAsset } from '../../lib/mediaDb';
import {
  blobToDataUrl,
  decodeAudioDataUrl,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimeSec,
  KEY_ROOTS,
  MUSIC_PRESETS,
  renderEditedAudioBuffer,
  synthesizeMusicBuffer,
} from '../../lib/musicSynth';
import {
  DEFAULT_MUSIC_CONFIG,
  parseMusicConfig,
  serializeMusicConfig,
} from '../../lib/workspaceDomains';
import type { MusicScaleId, MusicTrackConfig } from '../../types/storyframe';

type MusicStep = 'create' | 'edit' | 'export';

export function MusicWorkspacePage() {
  const {
    musicProjects,
    activeMusicProject,
    setActiveProjectForDomain,
    createEmptyWorkspaceProject,
    updateProjectById,
    removeProject,
  } = useProjects();
  const { theme } = useTheme();
  const { notify, confirm } = useToast();

  const [step, setStep] = useState<MusicStep>('create');
  const [config, setConfig] = useState<MusicTrackConfig>(DEFAULT_MUSIC_CONFIG);
  const [seedOffset, setSeedOffset] = useState(0);
  const [rendering, setRendering] = useState(false);

  const [rawBuffer, setRawBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [editedDataUrl, setEditedDataUrl] = useState<string | null>(null);
  const [editedBlob, setEditedBlob] = useState<Blob | null>(null);
  const [editedDuration, setEditedDuration] = useState(0);

  // Playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [playTime, setPlayTime] = useState(0);

  const project = activeMusicProject;

  // Hydrate music config & cached audio whenever active Music track switches
  useEffect(() => {
    setIsPlaying(false);
    setPlayTime(0);
    if (!project) {
      setConfig({ ...DEFAULT_MUSIC_CONFIG });
      setRawBuffer(null);
      setPeaks([]);
      setEditedDataUrl(null);
      setEditedBlob(null);
      setEditedDuration(0);
      return;
    }
    const parsed = parseMusicConfig(project.storyBody);
    setConfig(parsed);
    if (parsed.audioAssetId) {
      let cancelled = false;
      void getMediaAsset(parsed.audioAssetId)
        .then(async (asset) => {
          if (cancelled || !asset) return;
          const decoded = await decodeAudioDataUrl(asset.dataUrl);
          if (cancelled) return;
          setRawBuffer(decoded);
          setPeaks(extractWaveformPeaks(decoded, 120));
          setEditedDataUrl(asset.dataUrl);
          setEditedDuration(decoded.duration);
          const resp = await fetch(asset.dataUrl);
          setEditedBlob(await resp.blob());
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    } else {
      setRawBuffer(null);
      setPeaks([]);
      setEditedDataUrl(null);
      setEditedBlob(null);
      setEditedDuration(0);
    }
  }, [project?.id]);

  // Draw theme-aware waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const isDark = theme === 'dark';
    ctx.fillStyle = isDark ? '#0B0F19' : '#F8FAFC';
    ctx.fillRect(0, 0, w, h);

    const dur = Math.max(0.1, rawBuffer?.duration || config.durationSec);
    const trimStartX = (config.trimStartSec / dur) * w;
    const trimEndX = (Math.min(dur, config.trimEndSec) / dur) * w;

    // Highlight active trim window
    ctx.fillStyle = isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(79, 70, 229, 0.09)';
    ctx.fillRect(trimStartX, 0, Math.max(2, trimEndX - trimStartX), h);

    const barCount = peaks.length || 80;
    const gap = w / barCount;
    for (let i = 0; i < barCount; i++) {
      const amp = peaks[i] ?? 0.08;
      const barH = Math.max(4, amp * (h - 24));
      const x = i * gap + gap * 0.2;
      const y = (h - barH) / 2;
      const inside = x >= trimStartX && x <= trimEndX;
      ctx.fillStyle = inside
        ? isDark ? '#818CF8' : '#4F46E5'
        : isDark ? '#334155' : '#CBD5E1';
      ctx.fillRect(x, y, Math.max(2, gap * 0.58), barH);
    }

    // Playhead
    const playheadX = Math.max(0, Math.min(w, (playTime / Math.max(0.1, editedDuration || dur)) * w));
    ctx.strokeStyle = isDark ? '#F8FAFC' : '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, h);
    ctx.stroke();
  }, [peaks, theme, config.trimStartSec, config.trimEndSec, config.durationSec, rawBuffer, playTime, editedDuration]);

  const persistConfigToProject = async (nextConfig: MusicTrackConfig, targetId?: string) => {
    const id = targetId || project?.id;
    if (!id) return;
    updateProjectById(id, (prev) => ({
      ...prev,
      storyBody: serializeMusicConfig(nextConfig),
      summary: `${nextConfig.source === 'upload' ? 'Uploaded audio' : `${nextConfig.preset} synth`} · ${nextConfig.bpm} BPM · ${nextConfig.keyRoot} ${nextConfig.scale}`,
    }));
  };

  const ensureActiveTrack = async () => {
    if (project) return project;
    return createEmptyWorkspaceProject('music', 'Untitled Track');
  };

  const handleComposeSynth = async (nextSeedOffset = seedOffset) => {
    setRendering(true);
    setIsPlaying(false);
    try {
      const target = await ensureActiveTrack();
      const synthBuf = await synthesizeMusicBuffer(config, nextSeedOffset);
      const editedBuf = await renderEditedAudioBuffer(synthBuf, {
        ...config,
        trimStartSec: 0,
        trimEndSec: synthBuf.duration,
      });
      const wavBlob = encodeAudioBufferToWav(editedBuf);
      const dataUrl = await blobToDataUrl(wavBlob);
      const assetId = `music_synth_${target.id}_${Date.now()}`;

      await saveMediaAsset({
        id: assetId,
        projectId: target.id,
        kind: 'music',
        mimeType: 'audio/wav',
        dataUrl,
        name: `${target.title}.wav`,
        createdAt: new Date().toISOString(),
      });

      const nextCfg: MusicTrackConfig = {
        ...config,
        source: 'synth',
        audioAssetId: assetId,
        rawDurationSec: synthBuf.duration,
        trimStartSec: 0,
        trimEndSec: synthBuf.duration,
      };
      setConfig(nextCfg);
      setRawBuffer(synthBuf);
      setPeaks(extractWaveformPeaks(synthBuf, 120));
      setEditedBlob(wavBlob);
      setEditedDataUrl(dataUrl);
      setEditedDuration(editedBuf.duration);
      await persistConfigToProject(nextCfg, target.id);
      setStep('edit');
      notify('Track synthesized and ready to preview.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Music synthesis failed.', 'error');
    } finally {
      setRendering(false);
    }
  };

  const handleUploadAudio = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      notify('Audio file exceeds 25 MB limit.', 'error');
      return;
    }
    setRendering(true);
    setIsPlaying(false);
    try {
      const target = await ensureActiveTrack();
      const dataUrl = await blobToDataUrl(file);
      const decoded = await decodeAudioDataUrl(dataUrl);
      const assetId = `music_upload_${target.id}_${Date.now()}`;
      await saveMediaAsset({
        id: assetId,
        projectId: target.id,
        kind: 'music',
        mimeType: file.type || 'audio/mpeg',
        dataUrl,
        name: file.name,
        createdAt: new Date().toISOString(),
      });

      const nextCfg: MusicTrackConfig = {
        ...config,
        source: 'upload',
        audioAssetId: assetId,
        originalFilename: file.name,
        rawDurationSec: decoded.duration,
        trimStartSec: 0,
        trimEndSec: decoded.duration,
        fadeInSec: 0.3,
        fadeOutSec: 0.6,
        playbackRate: 1,
        gain: 1,
        filterCutoffHz: 18000,
      };
      setConfig(nextCfg);
      setRawBuffer(decoded);
      setPeaks(extractWaveformPeaks(decoded, 120));
      setEditedDataUrl(dataUrl);
      setEditedBlob(file);
      setEditedDuration(decoded.duration);
      await persistConfigToProject(nextCfg, target.id);
      setStep('edit');
      notify(`Loaded "${file.name}" into editor.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not decode audio file.', 'error');
    } finally {
      setRendering(false);
    }
  };

  const handleApplyEdits = async () => {
    if (!rawBuffer || !project) {
      notify('Compose or upload a track first.', 'info');
      return;
    }
    setRendering(true);
    setIsPlaying(false);
    try {
      const rendered = await renderEditedAudioBuffer(rawBuffer, config);
      const wavBlob = encodeAudioBufferToWav(rendered);
      const dataUrl = await blobToDataUrl(wavBlob);
      const assetId = `music_edit_${project.id}_${Date.now()}`;
      await saveMediaAsset({
        id: assetId,
        projectId: project.id,
        kind: 'music',
        mimeType: 'audio/wav',
        dataUrl,
        name: `${project.title} (Edited).wav`,
        createdAt: new Date().toISOString(),
      });
      const nextCfg = { ...config, audioAssetId: assetId };
      setConfig(nextCfg);
      setEditedBlob(wavBlob);
      setEditedDataUrl(dataUrl);
      setEditedDuration(rendered.duration);
      await persistConfigToProject(nextCfg);
      notify('Edits applied and rendered cleanly.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not render edited audio.', 'error');
    } finally {
      setRendering(false);
    }
  };

  const handleSaveToMediaLibrary = async () => {
    if (!editedDataUrl || !project) return;
    await saveMediaAsset({
      id: `music_lib_${Date.now()}`,
      projectId: project.id,
      kind: 'music',
      mimeType: editedBlob?.type || 'audio/wav',
      dataUrl: editedDataUrl,
      name: `${project.title}.wav`,
      createdAt: new Date().toISOString(),
    });
    notify('Saved to Media Library for easy import in Video Studio.', 'success');
  };

  const handleDownloadWav = () => {
    if (!editedBlob || !project) return;
    downloadBlob(editedBlob, sanitizeFilename(project.title, 'wav'));
  };

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el || !editedDataUrl) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = audioRef.current;
    if (!el || !editedDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = pct * editedDuration;
    setPlayTime(el.currentTime);
  };

  const handleDeleteCurrentTrack = async () => {
    if (!project) return;
    const ok = await confirm({
      title: 'Delete this music track?',
      message: `"${project.title}" will be removed from your Music workspace. Video and Book projects are untouched.`,
      confirmLabel: 'Delete Track',
      destructive: true,
    });
    if (ok) await removeProject(project.id);
  };

  const maxRawDuration = Math.max(1, rawBuffer?.duration || config.rawDurationSec || config.durationSec);

  return (
    <StudioLayout title="Music" domain="music" hideWorkflowBar>
      <div className="space-y-6">
        {/* Independent Music Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#242B3D]">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Music Studio
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Built-in browser synth & audio editor (free, no API key required). Completely independent from Video and Book.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {musicProjects.length > 0 && (
              <select
                value={project?.id || ''}
                onChange={(e) => {
                  const found = musicProjects.find((m) => m.id === e.target.value);
                  if (found) setActiveProjectForDomain('music', found);
                }}
                aria-label="Select music track"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] max-w-[200px]"
              >
                {musicProjects.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void createEmptyWorkspaceProject('music', 'New Music Track')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> New Track
            </button>
            {project && (
              <button
                type="button"
                onClick={() => void handleDeleteCurrentTrack()}
                aria-label="Delete track"
                className="p-2 rounded-lg border border-slate-200 dark:border-[#242B3D] text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 3-Step Music Tabs */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#10141F] border border-slate-200 dark:border-[#242B3D]">
          {(
            [
              { id: 'create', label: '1. Create or Upload' },
              { id: 'edit', label: '2. Preview & Edit' },
              { id: 'export', label: '3. Download' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStep(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                step === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Hidden audio player bound to current edited preview */}
        {editedDataUrl && (
          <audio
            ref={audioRef}
            src={editedDataUrl}
            loop={loop}
            onTimeUpdate={(e) => setPlayTime(e.currentTarget.currentTime)}
            onEnded={() => setIsPlaying(false)}
          />
        )}

        {/* STEP 1: Create Synth or Upload */}
        {step === 'create' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-indigo-500" />
                  Built-In Music Synthesizer
                </h2>
                {project && (
                  <input
                    value={project.title}
                    onChange={(e) =>
                      updateProjectById(project.id, (prev) => ({ ...prev, title: e.target.value }))
                    }
                    aria-label="Track title"
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                  />
                )}
              </div>

              {/* Preset Grid */}
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {MUSIC_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, preset: preset.id, ...preset.defaults }))
                    }
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      config.preset === preset.id
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15'
                        : 'border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] hover:border-indigo-400/50'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {preset.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {preset.desc}
                    </div>
                  </button>
                ))}
              </div>

              {/* Core Parameters */}
              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Tempo ({config.bpm} BPM)
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={180}
                    value={config.bpm}
                    onChange={(e) => setConfig((prev) => ({ ...prev, bpm: Number(e.target.value) }))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Duration ({config.durationSec}s)
                  </label>
                  <input
                    type="range"
                    min={8}
                    max={90}
                    step={2}
                    value={config.durationSec}
                    onChange={(e) => setConfig((prev) => ({ ...prev, durationSec: Number(e.target.value) }))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Key
                  </label>
                  <select
                    value={config.keyRoot}
                    onChange={(e) => setConfig((prev) => ({ ...prev, keyRoot: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                  >
                    {KEY_ROOTS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Scale
                  </label>
                  <select
                    value={config.scale}
                    onChange={(e) => setConfig((prev) => ({ ...prev, scale: e.target.value as MusicScaleId }))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                  >
                    <option value="major">Major</option>
                    <option value="minor">Minor</option>
                    <option value="pentatonic">Pentatonic</option>
                    <option value="dorian">Dorian</option>
                    <option value="lydian">Lydian</option>
                  </select>
                </div>
              </div>

              {/* Instrument Layers */}
              <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-[#242B3D]">
                {(
                  [
                    { key: 'padLevel', label: 'Pad Chords' },
                    { key: 'melodyLevel', label: 'Melody' },
                    { key: 'bassLevel', label: 'Bass' },
                    { key: 'rhythmLevel', label: 'Rhythm Pulse' },
                  ] as const
                ).map((layer) => (
                  <div key={layer.key}>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      {layer.label} ({Math.round(config[layer.key] * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config[layer.key]}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [layer.key]: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={rendering}
                  onClick={() => void handleComposeSynth(seedOffset)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
                >
                  {rendering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Music className="w-4 h-4" />}
                  {rendering ? 'Synthesizing...' : 'Compose Track'}
                </button>
                <button
                  type="button"
                  disabled={rendering}
                  onClick={() => {
                    const next = seedOffset + 17;
                    setSeedOffset(next);
                    void handleComposeSynth(next);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] hover:bg-slate-100 dark:hover:bg-[#1C2232]"
                >
                  <Shuffle className="w-3.5 h-3.5" /> New Variation
                </button>
              </div>
            </div>

            {/* Upload Existing Audio Card */}
            <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-500" />
                Upload Your Audio
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Bring your own MP3, WAV, OGG, or M4A track to trim, adjust speed, apply fades, filter tone, and export as WAV.
              </p>
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] p-10 cursor-pointer hover:border-indigo-500/60 transition-colors">
                {rendering ? (
                  <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6 text-slate-400" />
                )}
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Choose audio file (max 25 MB)
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadAudio(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 2: Preview & Non-Destructive Edit */}
        {step === 'edit' && (
          <div className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 space-y-5">
            {!rawBuffer ? (
              <div className="py-12 text-center space-y-3">
                <Music className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Compose a synth track or upload an audio file first.
                </p>
                <button
                  type="button"
                  onClick={() => setStep('create')}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
                >
                  Go to Create
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {isPlaying ? 'Pause' : 'Play Preview'}
                    </button>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={loop}
                        onChange={(e) => setLoop(e.target.checked)}
                        className="accent-indigo-600"
                      />
                      Loop
                    </label>
                  </div>
                  <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                    {formatTimeSec(playTime)} / {formatTimeSec(editedDuration || maxRawDuration)}
                  </span>
                </div>

                {/* Interactive Waveform Canvas */}
                <canvas
                  ref={canvasRef}
                  width={920}
                  height={128}
                  onClick={handleCanvasClick}
                  className="w-full h-32 rounded-lg border border-slate-200 dark:border-[#242B3D] cursor-pointer"
                />

                {/* Non-Destructive Audio Edit Controls */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Trim Start ({config.trimStartSec.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, config.trimEndSec - 0.5)}
                      step={0.1}
                      value={config.trimStartSec}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, trimStartSec: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Trim End ({config.trimEndSec.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={Math.min(maxRawDuration, config.trimStartSec + 0.5)}
                      max={maxRawDuration}
                      step={0.1}
                      value={Math.min(maxRawDuration, config.trimEndSec)}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, trimEndSec: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Fade In ({config.fadeInSec.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      step={0.1}
                      value={config.fadeInSec}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, fadeInSec: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Fade Out ({config.fadeOutSec.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      step={0.1}
                      value={config.fadeOutSec}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, fadeOutSec: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Volume Gain ({Math.round(config.gain * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.2}
                      max={1.8}
                      step={0.05}
                      value={config.gain}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, gain: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Speed ({config.playbackRate.toFixed(2)}×)
                    </label>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.05}
                      value={config.playbackRate}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, playbackRate: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Warmth Low-Pass Filter ({Math.round(config.filterCutoffHz)} Hz)
                    </label>
                    <input
                      type="range"
                      min={500}
                      max={18000}
                      step={100}
                      value={config.filterCutoffHz}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, filterCutoffHz: Number(e.target.value) }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#242B3D]">
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        trimStartSec: 0,
                        trimEndSec: maxRawDuration,
                        fadeInSec: 0.5,
                        fadeOutSec: 1.0,
                        gain: 1,
                        playbackRate: 1,
                        filterCutoffHz: 14000,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] hover:bg-slate-100 dark:hover:bg-[#1C2232]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Edits
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={rendering}
                      onClick={() => void handleApplyEdits()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      {rendering && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Apply Edits
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('export')}
                      className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] hover:bg-slate-100 dark:hover:bg-[#1C2232]"
                    >
                      Go to Download
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 3: Export & Save to Library */}
        {step === 'export' && (
          <div className="max-w-xl mx-auto rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 space-y-5 text-center">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {project?.title || 'Ready to Export'}
            </h2>
            {!editedDataUrl ? (
              <p className="text-xs text-slate-500">
                Compose or upload a track first to enable download.
              </p>
            ) : (
              <>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                  {config.source === 'upload' ? 'Uploaded Audio' : `${config.preset} synth`} ·{' '}
                  {formatTimeSec(editedDuration || maxRawDuration)} · 44.1 kHz Stereo WAV
                </p>
                <audio controls src={editedDataUrl} className="w-full" />
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleDownloadWav}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
                  >
                    <Download className="w-4 h-4" /> Download WAV
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveToMediaLibrary()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] hover:bg-slate-100 dark:hover:bg-[#1C2232]"
                  >
                    <Library className="w-4 h-4" /> Save to Media Library
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </StudioLayout>
  );
}
