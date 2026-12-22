import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Film,
  GripVertical,
  Image as ImageIcon,
  Images,
  Loader2,
  Plus,
  RefreshCw,
  Shuffle,
  Trash2,
  Undo2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { StudioLayout } from '../../components/StudioLayout';
import { ModelSelectWithQuota } from '../../components/ModelSelectWithQuota';
import {
  ImageCropAdjustModal,
  validateImageUploadFile,
  type CroppedImageResult,
} from '../../components/ImageCropAdjustModal';
import { useProjects } from '../../context/ProjectContext';
import { useToast } from '../../context/ToastContext';
import { makeModelKey, parseModelKey, useProviderData } from '../../hooks/useProviderData';
import { apiRequest } from '../../lib/apiClient';
import { listMediaForProject, saveMediaAsset, type StoredMediaAsset } from '../../lib/mediaDb';
import { getIncludedScenes, isSceneIncluded, renumberScenes, shuffleScenes } from '../../lib/videoPipeline';
import type { CharacterItem, QuotaSnapshot, SceneItem } from '../../types/storyframe';

interface PendingCropItem {
  file: File;
  targetSceneId?: string;
}

export function StoryboardStudioPage() {
  const { activeProject, updateActiveProject, createEmptyProject } = useProjects();
  const { confirm, notify } = useToast();
  const {
    providers,
    models,
    vaultStatuses,
    usageSnapshots,
    updateVaultStatus,
    updateQuotaSnapshot,
  } = useProviderData();

  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const [selectedImageModelKey, setSelectedImageModelKey] = useState(
    makeModelKey('huggingface', 'black-forest-labs/FLUX.1-schnell'),
  );
  const [generatingSceneId, setGeneratingSceneId] = useState<string | null>(null);
  const [refiningSceneId, setRefiningSceneId] = useState<string | null>(null);
  const [dragSceneId, setDragSceneId] = useState<string | null>(null);
  const [dragOverSceneId, setDragOverSceneId] = useState<string | null>(null);
  const [preShuffleOrder, setPreShuffleOrder] = useState<string[] | null>(null);
  const [cropQueue, setCropQueue] = useState<PendingCropItem[]>([]);
  const [cropQueueTotal, setCropQueueTotal] = useState(0);

  const imageModels = models.filter((m) => m.task === 'image');

  useEffect(() => {
    if (!activeProject) return;
    void listMediaForProject(activeProject.id).then((assets) => {
      const map: Record<string, string> = {};
      for (const a of assets) {
        if (a.kind === 'image') map[a.id] = a.dataUrl;
      }
      setMediaMap(map);
    });
  }, [activeProject?.id]);

  if (!activeProject) {
    return (
      <StudioLayout title="Storyboard Studio">
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-8 text-center max-w-lg mx-auto">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">No Storyboard Active</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Generate a story first or create a blank storyboard project.
          </p>
          <button
            type="button"
            onClick={() => void createEmptyProject('storyboard', 'New Storyboard')}
            className="mt-5 px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white"
          >
            Create Blank Storyboard
          </button>
        </div>
      </StudioLayout>
    );
  }

  const scenes = activeProject.scenes || [];
  const includedScenes = getIncludedScenes(scenes);
  const characters = activeProject.characters || [];
  const totalDuration = includedScenes.reduce((acc, s) => acc + (s.durationSec || 6), 0);

  const updateScene = (sceneId: string, patch: Partial<SceneItem>) => {
    updateActiveProject((prev) => ({
      ...prev,
      scenes: (prev.scenes || []).map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
    }));
  };

  const addScene = () => {
    const nextNum = scenes.length + 1;
    const newScene: SceneItem = {
      id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      sceneNumber: nextNum,
      title: `Scene ${nextNum}`,
      description: 'Describe the action and visual beat.',
      characters: characters.slice(0, 2).map((c) => c.name),
      location: 'Main Setting',
      cameraAngle: 'Medium wide shot',
      visualComposition: 'Balanced rule-of-thirds framing',
      dialogue: '',
      narration: '',
      imagePrompt: 'Atmospheric scene illustration matching project style',
      durationSec: 6,
      includeInVideo: true,
    };
    updateActiveProject((prev) => ({ ...prev, scenes: [...(prev.scenes || []), newScene] }), true);
    notify(`Added Scene ${nextNum}.`, 'success');
  };

  const handleAddImageFrames = (files: FileList | null) => {
    if (!files || !files.length) return;
    const valid: PendingCropItem[] = [];
    for (const f of Array.from(files)) {
      const err = validateImageUploadFile(f);
      if (err) {
        notify(`${f.name}: ${err}`, 'error');
      } else {
        valid.push({ file: f });
      }
    }
    if (!valid.length) return;
    setCropQueue(valid);
    setCropQueueTotal(valid.length);
  };

  const moveScene = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= scenes.length) return;
    const copy = [...scenes];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateActiveProject((prev) => ({ ...prev, scenes: renumberScenes(copy) }), true);
  };

  const reorderByDrop = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    const fromIdx = scenes.findIndex((s) => s.id === fromId);
    const toIdx = scenes.findIndex((s) => s.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...scenes];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    updateActiveProject((prev) => ({ ...prev, scenes: renumberScenes(copy) }), true);
  };

  const handleShuffleScenes = () => {
    if (scenes.length < 2) return;
    setPreShuffleOrder(scenes.map((s) => s.id));
    updateActiveProject((prev) => ({ ...prev, scenes: shuffleScenes(prev.scenes || []) }), true);
    notify('Shuffled scene order. Click "Undo Shuffle" to restore.', 'info');
  };

  const handleUndoShuffle = () => {
    if (!preShuffleOrder) return;
    const byId = new Map(scenes.map((s) => [s.id, s]));
    const restored: SceneItem[] = [];
    for (const id of preShuffleOrder) {
      const match = byId.get(id);
      if (match) {
        restored.push(match);
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) restored.push(leftover);
    updateActiveProject((prev) => ({ ...prev, scenes: renumberScenes(restored) }), true);
    setPreShuffleOrder(null);
    notify('Restored scene order.', 'success');
  };

  const setAllIncluded = (include: boolean) => {
    updateActiveProject(
      (prev) => ({
        ...prev,
        scenes: (prev.scenes || []).map((s) => ({ ...s, includeInVideo: include })),
      }),
      true,
    );
  };

  const removeScene = async (sceneId: string) => {
    const ok = await confirm({
      title: 'Delete scene?',
      message: 'This scene card will be removed from the storyboard and video timeline.',
      confirmLabel: 'Delete Scene',
      destructive: true,
    });
    if (!ok) return;
    const filtered = scenes
      .filter((s) => s.id !== sceneId)
      .map((s, idx) => ({ ...s, sceneNumber: idx + 1 }));
    updateActiveProject((prev) => ({ ...prev, scenes: filtered }), true);
  };

  const handleUploadSceneImage = (sceneId: string, file: File) => {
    const err = validateImageUploadFile(file);
    if (err) {
      notify(err, 'error');
      return;
    }
    setCropQueue([{ file, targetSceneId: sceneId }]);
    setCropQueueTotal(1);
  };

  const advanceCropQueue = () => {
    setCropQueue((prev) => {
      const next = prev.slice(1);
      if (!next.length) setCropQueueTotal(0);
      return next;
    });
  };

  const handleApplyCroppedImage = async (result: CroppedImageResult) => {
    const current = cropQueue[0];
    if (!current) return;

    if (current.targetSceneId) {
      const sceneId = current.targetSceneId;
      const assetId = `img_${activeProject.id}_${sceneId}`;
      const asset: StoredMediaAsset = {
        id: assetId,
        projectId: activeProject.id,
        kind: 'image',
        mimeType: result.mimeType,
        name: result.name,
        dataUrl: result.dataUrl,
        createdAt: new Date().toISOString(),
      };
      await saveMediaAsset(asset);
      setMediaMap((prev) => ({ ...prev, [assetId]: result.dataUrl }));
      updateScene(sceneId, { mediaAssetId: assetId });
      notify(`Scene image applied (${result.width}×${result.height}px).`, 'success');
    } else {
      const sceneId = `sc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const assetId = `img_${activeProject.id}_${sceneId}`;
      await saveMediaAsset({
        id: assetId,
        projectId: activeProject.id,
        kind: 'image',
        mimeType: result.mimeType,
        name: result.name,
        dataUrl: result.dataUrl,
        createdAt: new Date().toISOString(),
      });
      const stem = result.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setMediaMap((prev) => ({ ...prev, [assetId]: result.dataUrl }));
      updateActiveProject(
        (prev) => {
          const prevScenes = prev.scenes || [];
          const newScene: SceneItem = {
            id: sceneId,
            sceneNumber: prevScenes.length + 1,
            title: stem || `Frame ${prevScenes.length + 1}`,
            description: '',
            characters: [],
            location: '',
            cameraAngle: '',
            visualComposition: '',
            dialogue: '',
            narration: '',
            imagePrompt: '',
            mediaAssetId: assetId,
            durationSec: 5,
            includeInVideo: true,
          };
          return { ...prev, scenes: renumberScenes([...prevScenes, newScene]) };
        },
        true,
      );
      notify(`Frame added (${result.width}×${result.height}px).`, 'success');
    }

    advanceCropQueue();
  };

  const handleGenerateSceneArt = async (scene: SceneItem) => {
    const { provider, modelId } = parseModelKey(selectedImageModelKey);
    const modelMeta = imageModels.find((m) => m.provider === provider && m.id === modelId);
    const charNotes = characters
      .filter((c) => scene.characters.includes(c.name))
      .map((c) => `${c.name}: ${c.visualDescription}`)
      .join('; ');
    const fullPrompt = [scene.imagePrompt || scene.description, charNotes ? `Characters: ${charNotes}` : '']
      .filter(Boolean)
      .join('. ');

    setGeneratingSceneId(scene.id);
    try {
      const res = await apiRequest<{
        dataUrl: string;
        provider: string;
        model: string;
        quota?: QuotaSnapshot;
      }>('/api/ai/image', {
        method: 'POST',
        body: {
          prompt: fullPrompt,
          style: activeProject.style || 'Editorial Illustration',
          aspectRatio: '16:9',
          provider: modelMeta?.provider || provider,
          model: modelMeta?.id || modelId,
        },
      });
      updateQuotaSnapshot(res.quota);
      const assetId = `img_${activeProject.id}_${scene.id}`;
      await saveMediaAsset({
        id: assetId,
        projectId: activeProject.id,
        kind: 'image',
        mimeType: 'image/png',
        name: `${scene.title}.png`,
        dataUrl: res.dataUrl,
        createdAt: new Date().toISOString(),
      });
      setMediaMap((prev) => ({ ...prev, [assetId]: res.dataUrl }));
      updateScene(scene.id, { mediaAssetId: assetId });
      notify(`Scene art generated via ${res.provider} (${res.model}).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image generation failed.', 'error');
    } finally {
      setGeneratingSceneId(null);
    }
  };

  const handleRegenerateSceneText = async (scene: SceneItem) => {
    setRefiningSceneId(scene.id);
    try {
      const res = await apiRequest<{ text: string }>('/api/ai/refine', {
        method: 'POST',
        body: {
          action: 'regenerate',
          sectionName: `Scene ${scene.sceneNumber}: ${scene.title}`,
          currentText: scene.narration || scene.description,
          contextSummary: activeProject.summary || activeProject.title,
          language: activeProject.language || 'English',
          tone: activeProject.tone || 'Balanced',
        },
      });
      updateScene(scene.id, { narration: res.text });
      notify('Scene narration regenerated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to regenerate scene.', 'error');
    } finally {
      setRefiningSceneId(null);
    }
  };

  const addCharacter = () => {
    const next: CharacterItem = {
      name: `Character ${characters.length + 1}`,
      role: 'Supporting',
      visualDescription: 'Clothing, hair, palette notes for consistency',
    };
    updateActiveProject((prev) => ({ ...prev, characters: [...(prev.characters || []), next] }));
  };

  const rightPanel = (
    <div className="space-y-6">
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Storyboard Overview</h2>
        <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <div>Total Scenes: {scenes.length}</div>
          <div>Included in Video: {includedScenes.length}</div>
          <div>Included Runtime: ~{totalDuration}s</div>
        </div>
        <Link
          to="/app/video"
          className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500"
        >
          <Film className="w-3.5 h-3.5" />
          Send to Video Studio
        </Link>
      </div>

      <div className="border-t border-slate-200 dark:border-[#1F2A44] pt-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Character Continuity</h2>
          <button
            type="button"
            onClick={addCharacter}
            className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-cyan-400 hover:underline"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
        {characters.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add character visual notes here so scene art prompts stay consistent.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {characters.map((c, idx) => (
              <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] space-y-1.5">
                <input
                  value={c.name}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      characters: (prev.characters || []).map((ch, i) =>
                        i === idx ? { ...ch, name: e.target.value } : ch,
                      ),
                    }))
                  }
                  className="w-full text-xs font-semibold bg-transparent border-b border-slate-200 dark:border-[#1F2A44] pb-1 text-slate-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  value={c.visualDescription}
                  onChange={(e) =>
                    updateActiveProject((prev) => ({
                      ...prev,
                      characters: (prev.characters || []).map((ch, i) =>
                        i === idx ? { ...ch, visualDescription: e.target.value } : ch,
                      ),
                    }))
                  }
                  className="w-full text-xs bg-transparent text-slate-600 dark:text-slate-300 resize-none"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <StudioLayout title="Storyboard Studio" rightPanel={rightPanel}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Storyboard Studio</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Edit shot framing, narration, character continuity, and scene artwork.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-700 dark:text-slate-200 hover:border-cyan-500/60 cursor-pointer whitespace-nowrap">
              <Images className="w-4 h-4 text-cyan-500" />
              <span>Add Image Frames</span>
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  void handleAddImageFrames(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={addScene}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Scene
            </button>
          </div>
        </div>

        {scenes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                <strong className="text-slate-900 dark:text-white">{includedScenes.length}</strong> of {scenes.length} selected for video
              </span>
              <span>· ~{totalDuration}s</span>
              <button type="button" onClick={() => setAllIncluded(true)} className="text-cyan-600 dark:text-cyan-400 hover:underline">
                Select All
              </button>
              <button type="button" onClick={() => setAllIncluded(false)} className="text-slate-500 hover:underline">
                Deselect All
              </button>
            </div>
            <div className="flex items-center gap-2">
              {preShuffleOrder && (
                <button
                  type="button"
                  onClick={handleUndoShuffle}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo Shuffle</span>
                </button>
              )}
              <button
                type="button"
                disabled={scenes.length < 2}
                onClick={handleShuffleScenes}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-700 dark:text-slate-200 hover:border-violet-500/60 disabled:opacity-40 whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Shuffle Order</span>
              </button>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4 max-w-2xl">
          <ModelSelectWithQuota
            label="Scene Art Image Model"
            task="image"
            compact
            models={models}
            providers={providers}
            vaultStatuses={vaultStatuses}
            usageSnapshots={usageSnapshots}
            value={selectedImageModelKey}
            onChange={setSelectedImageModelKey}
            onConnected={(status, quota) => {
              updateVaultStatus(status);
              updateQuotaSnapshot(quota);
            }}
          />
        </div>

        {scenes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No scenes in this project yet. Add a scene card to start building your storyboard.
            </p>
            <button
              type="button"
              onClick={addScene}
              className="mt-4 px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white"
            >
              Add First Scene
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {scenes.map((scene, idx) => {
              const imgUrl = scene.mediaAssetId ? mediaMap[scene.mediaAssetId] : undefined;
              const included = isSceneIncluded(scene);
              const isDropTarget = dragOverSceneId === scene.id && dragSceneId !== scene.id;
              return (
                <div
                  key={scene.id}
                  draggable
                  onDragStart={(e) => {
                    setDragSceneId(scene.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', scene.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverSceneId !== scene.id) setDragOverSceneId(scene.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverSceneId === scene.id) setDragOverSceneId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromId = dragSceneId || e.dataTransfer.getData('text/plain');
                    reorderByDrop(fromId, scene.id);
                    setDragSceneId(null);
                    setDragOverSceneId(null);
                  }}
                  onDragEnd={() => {
                    setDragSceneId(null);
                    setDragOverSceneId(null);
                  }}
                  className={`rounded-2xl border bg-white dark:bg-[#0F1629] p-5 grid lg:grid-cols-12 gap-5 transition-all ${
                    isDropTarget
                      ? 'border-cyan-500 ring-2 ring-cyan-500/30'
                      : 'border-slate-200 dark:border-[#1F2A44]'
                  } ${included ? '' : 'opacity-60'}`}
                >
                  {/* Visual Frame */}
                  <div className="lg:col-span-4 space-y-3">
                    <div className="aspect-video rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-slate-100 dark:bg-[#070B14] overflow-hidden flex items-center justify-center relative">
                      {imgUrl ? (
                        <img src={imgUrl} alt={scene.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="text-center px-4 text-xs text-slate-500 dark:text-slate-400">
                          <ImageIcon className="w-6 h-6 mx-auto mb-1.5 opacity-60" />
                          No scene illustration yet
                        </div>
                      )}
                      {!included && (
                        <div className="absolute inset-x-0 bottom-0 bg-slate-950/80 text-amber-300 text-[11px] font-medium px-2.5 py-1 text-center">
                          Excluded from video
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={generatingSceneId === scene.id}
                        onClick={() => void handleGenerateSceneArt(scene)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
                      >
                        {generatingSceneId === scene.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5" />
                        )}
                        Generate Art
                      </button>
                      <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] hover:bg-slate-100 dark:hover:bg-[#151E33] cursor-pointer whitespace-nowrap">
                        <Upload className="w-3.5 h-3.5" />
                        {imgUrl ? 'Replace' : 'Upload'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadSceneImage(scene.id, f);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                      {imgUrl && (
                        <button
                          type="button"
                          onClick={() => updateScene(scene.id, { mediaAssetId: undefined })}
                          title="Remove image"
                          aria-label="Remove scene image"
                          className="inline-flex items-center justify-center px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-500 hover:text-rose-500 hover:border-rose-500/40"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Scene Details */}
                  <div className="lg:col-span-8 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <span
                          title="Drag to reorder scene"
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <label
                          className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
                          title="Include this scene in final video"
                        >
                          <input
                            type="checkbox"
                            checked={included}
                            onChange={(e) => updateScene(scene.id, { includeInVideo: e.target.checked })}
                            className="accent-violet-600"
                          />
                          <span className="hidden sm:inline">In video</span>
                        </label>
                        <span className="font-mono-num text-xs font-semibold text-cyan-600 dark:text-cyan-400 shrink-0">
                          Scene {String(scene.sceneNumber).padStart(2, '0')}
                        </span>
                        <input
                          value={scene.title}
                          onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                          className="flex-1 min-w-0 font-semibold text-base bg-transparent border-b border-transparent focus:border-violet-500 focus:outline-none text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveScene(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move scene up"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#151E33] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveScene(idx, 1)}
                          disabled={idx === scenes.length - 1}
                          aria-label="Move scene down"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#151E33] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={refiningSceneId === scene.id}
                          onClick={() => void handleRegenerateSceneText(scene)}
                          title="Regenerate narration"
                          aria-label="Regenerate scene narration"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#151E33]"
                        >
                          {refiningSceneId === scene.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeScene(scene.id)}
                          aria-label="Delete scene"
                          className="p-1.5 rounded text-slate-500 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2.5">
                      <input
                        value={scene.location}
                        onChange={(e) => updateScene(scene.id, { location: e.target.value })}
                        placeholder="Location"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                      />
                      <input
                        value={scene.cameraAngle}
                        onChange={(e) => updateScene(scene.id, { cameraAngle: e.target.value })}
                        placeholder="Camera angle"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                      />
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-500 shrink-0">Duration (s):</label>
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={scene.durationSec}
                          onChange={(e) => updateScene(scene.id, { durationSec: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Narration Script
                        </label>
                        <textarea
                          rows={2}
                          value={scene.narration}
                          onChange={(e) => updateScene(scene.id, { narration: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Dialogue
                        </label>
                        <textarea
                          rows={2}
                          value={scene.dialogue}
                          onChange={(e) => updateScene(scene.id, { dialogue: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Visual Composition & Image Prompt
                      </label>
                      <input
                        value={scene.imagePrompt}
                        onChange={(e) => updateScene(scene.id, { imagePrompt: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {cropQueue[0] && (
        <ImageCropAdjustModal
          file={cropQueue[0].file}
          title={cropQueue[0].targetSceneId ? 'Crop & Adjust Scene Image' : 'Crop & Adjust New Frame'}
          queueLabel={
            cropQueueTotal > 1
              ? `Image ${cropQueueTotal - cropQueue.length + 1} of ${cropQueueTotal}`
              : undefined
          }
          defaultAspect="16:9"
          onCancel={() => {
            setCropQueue([]);
            setCropQueueTotal(0);
          }}
          onSkip={cropQueue.length > 1 ? advanceCropQueue : undefined}
          onApply={handleApplyCroppedImage}
        />
      )}
    </StudioLayout>
  );
}
