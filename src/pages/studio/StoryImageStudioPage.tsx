import React, { useEffect, useRef, useState } from 'react';
import {
  Crop,
  Download,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  Loader2,
  RotateCw,
  Sparkles,
  Upload,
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
import { downloadBlob, sanitizeFilename } from '../../lib/exporters';
import { saveMediaAsset } from '../../lib/mediaDb';
import type { QuotaSnapshot } from '../../types/storyframe';

export function StoryImageStudioPage() {
  const { activeProject } = useProjects();
  const { notify } = useToast();
  const {
    providers,
    models: allModels,
    vaultStatuses,
    usageSnapshots,
    updateVaultStatus,
    updateQuotaSnapshot,
  } = useProviderData();

  const [selectedModelKey, setSelectedModelKey] = useState(
    makeModelKey('huggingface', 'black-forest-labs/FLUX.1-schnell'),
  );
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [style, setStyle] = useState('Editorial Illustration');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [resolution, setResolution] = useState('1K');
  const [outputCount, setOutputCount] = useState<1 | 2>(1);
  const [generating, setGenerating] = useState(false);

  const [gallery, setGallery] = useState<Array<{ url: string; meta: string }>>([]);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);

  // Canvas editing state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [cropPreset, setCropPreset] = useState<'original' | '1:1' | '16:9' | '4:3'>('original');
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp'>('png');

  const models = allModels.filter((m) => m.task === 'image');
  const parsedSel = parseModelKey(selectedModelKey);
  const activeModel =
    models.find((m) => m.provider === parsedSel.provider && m.id === parsedSel.modelId) || models[0];
  const providerVault = activeModel
    ? vaultStatuses.find((v) => v.provider === activeModel.provider)
    : undefined;
  const providerReady = Boolean(providerVault?.verified);

  // Redraw canvas whenever edits change
  useEffect(() => {
    if (!activeImageUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;

      if (cropPreset !== 'original') {
        const targetRatio = cropPreset === '1:1' ? 1 : cropPreset === '16:9' ? 16 / 9 : 4 / 3;
        const srcRatio = img.width / img.height;
        if (srcRatio > targetRatio) {
          sw = img.height * targetRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / targetRatio;
          sy = (img.height - sh) / 2;
        }
      }

      const rotated90 = rotation % 180 !== 0;
      canvas.width = rotated90 ? sh : sw;
      canvas.height = rotated90 ? sw : sh;

      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();
    };
    img.src = activeImageUrl;
  }, [activeImageUrl, rotation, flipH, flipV, brightness, contrast, saturation, cropPreset]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !activeModel) return;
    setGenerating(true);
    try {
      const outputs: Array<{ url: string; meta: string }> = [];
      for (let i = 0; i < outputCount; i++) {
        const res = await apiRequest<{
          dataUrl: string;
          provider: string;
          model: string;
          quota?: QuotaSnapshot;
        }>('/api/ai/image', {
          method: 'POST',
          body: {
            prompt: i === 1 ? `${prompt} (alternative framing variation)` : prompt,
            negativePrompt,
            style,
            aspectRatio,
            resolution,
            provider: activeModel.provider,
            model: activeModel.id,
          },
        });
        updateQuotaSnapshot(res.quota);
        outputs.push({ url: res.dataUrl, meta: `${res.provider} · ${res.model}` });
      }
      setGallery((prev) => [...outputs, ...prev]);
      setActiveImageUrl(outputs[0].url);
      resetEdits();
      notify(`Generated ${outputs.length} illustration(s) via ${activeModel.providerName}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const resetEdits = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setCropPreset('original');
  };

  const handleUploadLocal = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageUploadFile(file);
    if (err) {
      notify(err, 'error');
      return;
    }
    setPendingUploadFile(file);
  };

  const handleApplyUploadedImage = (result: CroppedImageResult) => {
    setActiveImageUrl(result.dataUrl);
    setGallery((prev) => [
      { url: result.dataUrl, meta: `Uploaded · ${result.name} (${result.width}×${result.height})` },
      ...prev,
    ]);
    setPendingUploadFile(null);
    resetEdits();
    notify(`Image inserted (${result.width}×${result.height}px).`, 'success');
  };

  const handleImportUrl = () => {
    try {
      const parsed = new URL(importUrl.trim());
      if (parsed.protocol !== 'https:') {
        notify('Only HTTPS image URLs are allowed.', 'error');
        return;
      }
      setActiveImageUrl(parsed.toString());
      setGallery((prev) => [{ url: parsed.toString(), meta: 'Imported URL' }, ...prev]);
      setImportUrl('');
      resetEdits();
    } catch {
      notify('Enter a valid HTTPS image URL.', 'error');
    }
  };

  const handleDownloadEdited = () => {
    if (!canvasRef.current) return;
    const mime =
      exportFormat === 'jpeg' ? 'image/jpeg' : exportFormat === 'webp' ? 'image/webp' : 'image/png';
    canvasRef.current.toBlob(
      (blob) => {
        if (blob) {
          downloadBlob(blob, sanitizeFilename(activeProject?.title || 'storyframe-art', exportFormat));
          notify(`Downloaded ${exportFormat.toUpperCase()} image.`, 'success');
        }
      },
      mime,
      0.92,
    );
  };

  const handleSaveToProjectLibrary = async () => {
    if (!canvasRef.current || !activeProject) {
      notify('Select or create a project first to attach this image.', 'info');
      return;
    }
    const dataUrl = canvasRef.current.toDataURL('image/png');
    await saveMediaAsset({
      id: `studio_${activeProject.id}_${Date.now()}`,
      projectId: activeProject.id,
      kind: 'image',
      mimeType: 'image/png',
      name: `studio-art-${Date.now()}.png`,
      dataUrl,
      createdAt: new Date().toISOString(),
    });
    notify('Saved edited artwork to active project media.', 'success');
  };

  return (
    <StudioLayout title="Story Image Studio">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Story Image Studio</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Generate illustrations with verified BYOK models or upload and edit images directly with crop, rotate, flip, and color adjustments.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Generation & Import Controls */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handleGenerate}
              className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-4"
            >
              <ModelSelectWithQuota
                label="Image Provider & Model"
                task="image"
                models={allModels}
                providers={providers}
                vaultStatuses={vaultStatuses}
                usageSnapshots={usageSnapshots}
                value={selectedModelKey}
                onChange={setSelectedModelKey}
                onConnected={(status, quota) => {
                  updateVaultStatus(status);
                  updateQuotaSnapshot(quota);
                }}
              />

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Image Prompt
                </label>
                <textarea
                  rows={3}
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe character appearance, lighting, environment, and framing..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Negative Prompt (optional)
                </label>
                <input
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="blurry, watermark, distorted hands..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Style</label>
                  <select
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                  >
                    <option>Editorial Illustration</option>
                    <option>Watercolor Storybook</option>
                    <option>Graphic Novel Ink</option>
                    <option>Cinematic Concept Art</option>
                    <option>Isometric Vector Print</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Aspect Ratio</label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                  >
                    {(activeModel?.supportedAspectRatios || ['1:1', '16:9', '4:3', '9:16']).map((ar) => (
                      <option key={ar}>{ar}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Resolution</label>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                  >
                    {(activeModel?.supportedResolutions || ['1K']).map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Outputs</label>
                  <select
                    value={outputCount}
                    onChange={(e) => setOutputCount(Number(e.target.value) as 1 | 2)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                  >
                    <option value={1}>1 Image</option>
                    <option value={2}>2 Variations</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={generating || !providerReady}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{generating ? 'Generating...' : 'Generate Image'}</span>
              </button>
            </form>

            {/* Upload or Import URL */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Upload or Import Image</div>
              <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#1F2A44] hover:bg-slate-100 dark:hover:bg-[#151E33] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Local PNG / JPEG / WebP
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadLocal} className="hidden" />
              </label>
              <div className="flex gap-2">
                <input
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://... image URL"
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                />
                <button
                  type="button"
                  onClick={handleImportUrl}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44]"
                >
                  Import
                </button>
              </div>
            </div>
          </div>

          {/* Right Canvas Editor & Gallery */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Canvas Editor</h2>
                {activeImageUrl && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-[#1F2A44]"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Rotate
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipH((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-[#1F2A44]"
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" />
                      Flip H
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipV((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-[#1F2A44]"
                    >
                      <FlipVertical className="w-3.5 h-3.5" />
                      Flip V
                    </button>
                    <select
                      value={cropPreset}
                      onChange={(e) => setCropPreset(e.target.value as typeof cropPreset)}
                      aria-label="Crop aspect"
                      className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                    >
                      <option value="original">Crop: Original</option>
                      <option value="1:1">Crop: 1:1</option>
                      <option value="16:9">Crop: 16:9</option>
                      <option value="4:3">Crop: 4:3</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="min-h-[300px] rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-slate-100 dark:bg-[#070B14] flex items-center justify-center p-4 overflow-hidden">
                {activeImageUrl ? (
                  <canvas ref={canvasRef} className="max-w-full max-h-[380px] object-contain rounded" />
                ) : (
                  <div className="text-center text-xs text-slate-500">
                    <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    Generate an illustration or upload a local image to crop, rotate, and adjust it here.
                  </div>
                )}
              </div>

              {activeImageUrl && (
                <>
                  <div className="grid sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block text-slate-500 mb-1">Brightness ({brightness}%)</label>
                      <input type="range" min={50} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-violet-600" />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Contrast ({contrast}%)</label>
                      <input type="range" min={50} max={150} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-violet-600" />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Saturation ({saturation}%)</label>
                      <input type="range" min={0} max={200} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="w-full accent-violet-600" />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1F2A44]">
                    <div className="flex items-center gap-2">
                      <select
                        value={exportFormat}
                        onChange={(e) => setExportFormat(e.target.value as 'png' | 'jpeg' | 'webp')}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                      >
                        <option value="png">PNG</option>
                        <option value="jpeg">JPEG</option>
                        <option value="webp">WebP</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleDownloadEdited}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-violet-600 text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={resetEdits}
                        className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44]"
                      >
                        Reset Edits
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveToProjectLibrary()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white"
                      >
                        <Crop className="w-3.5 h-3.5" />
                        Save to Project
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {gallery.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {gallery.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveImageUrl(item.url);
                      resetEdits();
                    }}
                    className="rounded-lg border border-slate-200 dark:border-[#1F2A44] overflow-hidden text-left bg-white dark:bg-[#0F1629]"
                  >
                    <img src={item.url} alt={item.meta} className="aspect-square w-full object-cover" />
                    <div className="p-1.5 text-[10px] text-slate-500 truncate">{item.meta}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {pendingUploadFile && (
        <ImageCropAdjustModal
          file={pendingUploadFile}
          title="Crop, Resize & Adjust Uploaded Image"
          defaultAspect="original"
          onCancel={() => setPendingUploadFile(null)}
          onApply={handleApplyUploadedImage}
        />
      )}
    </StudioLayout>
  );
}
