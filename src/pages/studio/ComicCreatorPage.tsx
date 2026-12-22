import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Image as ImageIcon,
  Loader2,
  Plus,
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
import { listMediaForProject, saveMediaAsset } from '../../lib/mediaDb';
import type { ComicPage, ComicPanel, QuotaSnapshot } from '../../types/storyframe';

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines - 1) {
        current = word;
        break;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && words.join(' ').length > lines.join(' ').length + 3) {
    lines[lastIdx] = `${lines[lastIdx].slice(0, Math.max(1, lines[lastIdx].length - 1))}…`;
  }
  return lines;
}

const COMIC_STYLES = [
  'Manga',
  'Cartoon',
  'Anime-inspired',
  'Western comic',
  "Children's illustration",
  'Watercolor',
  'Minimalist',
  'Realistic illustration',
];

export function ComicCreatorPage() {
  const { activeProject, updateActiveProject, createEmptyProject } = useProjects();
  const { notify } = useToast();

  const {
    providers,
    models,
    vaultStatuses,
    usageSnapshots,
    updateVaultStatus,
    updateQuotaSnapshot,
  } = useProviderData();

  const [comicStyle, setComicStyle] = useState('Western comic');
  const [pageIdx, setPageIdx] = useState(0);
  const [converting, setConverting] = useState(false);
  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const [scriptModelKey, setScriptModelKey] = useState(makeModelKey('gemini', 'gemini-helium'));
  const [selectedImageModelKey, setSelectedImageModelKey] = useState(
    makeModelKey('huggingface', 'black-forest-labs/FLUX.1-schnell'),
  );
  const [generatingPanelId, setGeneratingPanelId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [pendingPanelUpload, setPendingPanelUpload] = useState<{ panelId: string; file: File } | null>(null);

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
      <StudioLayout title="Comic Creator">
        <div className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-8 text-center max-w-lg mx-auto">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">No Comic Project Active</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Open an existing story or create a blank comic book project to start designing panels.
          </p>
          <button
            type="button"
            onClick={() => void createEmptyProject('comic', 'New Comic Book')}
            className="mt-5 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white"
          >
            Create Blank Comic
          </button>
        </div>
      </StudioLayout>
    );
  }

  const pages: ComicPage[] = activeProject.comicPages || [];
  const currentPage = pages[pageIdx];

  const handleConvertStory = async () => {
    const source = activeProject.storyBody || activeProject.summary;
    if (!source || source.trim().length < 15) {
      notify('Add story content in the Story Editor before converting to comic panels.', 'info');
      return;
    }
    setConverting(true);
    try {
      const { provider, modelId } = parseModelKey(scriptModelKey);
      const res = await apiRequest<{
        pages: Array<{
          pageNumber: number;
          layout: string;
          panels: Array<{
            panelNumber: number;
            caption: string;
            dialogue: string;
            speaker: string;
            visualPrompt: string;
          }>;
        }>;
        quota?: QuotaSnapshot;
      }>('/api/ai/comic', {
        method: 'POST',
        body: {
          storyTitle: activeProject.title,
          storyBody: source,
          style: comicStyle,
          pageCount: 2,
          panelsPerPage: 4,
          provider,
          model: modelId,
        },
      });
      updateQuotaSnapshot(res.quota);
      const built: ComicPage[] = res.pages.map((p, idx) => ({
        id: `pg_${Date.now()}_${idx}`,
        pageNumber: p.pageNumber || idx + 1,
        layout: '4-panel',
        panels: p.panels.map((pan, pIdx) => ({
          id: `pan_${Date.now()}_${idx}_${pIdx}`,
          panelNumber: pan.panelNumber || pIdx + 1,
          caption: pan.caption || '',
          dialogue: pan.dialogue || '',
          speaker: pan.speaker || '',
          visualPrompt: pan.visualPrompt || '',
          colSpan: 1,
        })),
      }));
      updateActiveProject((prev) => ({ ...prev, comicPages: built }), true);
      setPageIdx(0);
      notify('Story converted into comic pages.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Comic conversion failed.', 'error');
    } finally {
      setConverting(false);
    }
  };

  const addBlankPage = () => {
    const nextNum = pages.length + 1;
    const newPage: ComicPage = {
      id: `pg_${Date.now()}`,
      pageNumber: nextNum,
      layout: '4-panel',
      panels: [1, 2, 3, 4].map((num) => ({
        id: `pan_${Date.now()}_${num}`,
        panelNumber: num,
        caption: '',
        dialogue: '',
        speaker: '',
        visualPrompt: `Panel ${num} visual description`,
        colSpan: 1,
      })),
    };
    updateActiveProject((prev) => ({ ...prev, comicPages: [...(prev.comicPages || []), newPage] }), true);
    setPageIdx(pages.length);
  };

  const updateCurrentPage = (updater: (page: ComicPage) => ComicPage) => {
    if (!currentPage) return;
    updateActiveProject((prev) => ({
      ...prev,
      comicPages: (prev.comicPages || []).map((pg, idx) => (idx === pageIdx ? updater(pg) : pg)),
    }));
  };

  const updatePanel = (panelId: string, patch: Partial<ComicPanel>) => {
    updateCurrentPage((pg) => ({
      ...pg,
      panels: pg.panels.map((p) => (p.id === panelId ? { ...p, ...patch } : p)),
    }));
  };

  const movePanel = (index: number, dir: -1 | 1) => {
    if (!currentPage) return;
    const target = index + dir;
    if (target < 0 || target >= currentPage.panels.length) return;
    const copy = [...currentPage.panels];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateCurrentPage((pg) => ({
      ...pg,
      panels: copy.map((p, idx) => ({ ...p, panelNumber: idx + 1 })),
    }));
  };

  const handlePanelUpload = (panelId: string, file: File) => {
    const err = validateImageUploadFile(file);
    if (err) {
      notify(err, 'error');
      return;
    }
    setPendingPanelUpload({ panelId, file });
  };

  const handleApplyPanelCrop = async (result: CroppedImageResult) => {
    if (!pendingPanelUpload) return;
    const { panelId } = pendingPanelUpload;
    const assetId = `comic_${activeProject.id}_${panelId}`;
    await saveMediaAsset({
      id: assetId,
      projectId: activeProject.id,
      kind: 'image',
      mimeType: result.mimeType,
      name: result.name,
      dataUrl: result.dataUrl,
      createdAt: new Date().toISOString(),
    });
    setMediaMap((prev) => ({ ...prev, [assetId]: result.dataUrl }));
    updatePanel(panelId, { mediaAssetId: assetId });
    setPendingPanelUpload(null);
    notify(`Panel artwork applied (${result.width}×${result.height}px).`, 'success');
  };

  const handleGeneratePanelArt = async (panel: ComicPanel) => {
    const { provider, modelId } = parseModelKey(selectedImageModelKey);
    const modelMeta = imageModels.find((m) => m.provider === provider && m.id === modelId);
    setGeneratingPanelId(panel.id);
    try {
      const res = await apiRequest<{ dataUrl: string; quota?: QuotaSnapshot }>('/api/ai/image', {
        method: 'POST',
        body: {
          prompt: panel.visualPrompt,
          style: `${comicStyle} comic panel art`,
          aspectRatio: '1:1',
          provider: modelMeta?.provider || provider,
          model: modelMeta?.id || modelId,
        },
      });
      updateQuotaSnapshot(res.quota);
      const assetId = `comic_${activeProject.id}_${panel.id}`;
      await saveMediaAsset({
        id: assetId,
        projectId: activeProject.id,
        kind: 'image',
        mimeType: 'image/png',
        name: `panel-${panel.panelNumber}.png`,
        dataUrl: res.dataUrl,
        createdAt: new Date().toISOString(),
      });
      setMediaMap((prev) => ({ ...prev, [assetId]: res.dataUrl }));
      updatePanel(panel.id, { mediaAssetId: assetId });
      notify('Panel illustration generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Panel generation failed.', 'error');
    } finally {
      setGeneratingPanelId(null);
    }
  };

  const renderPageToCanvas = async (page: ComicPage): Promise<HTMLCanvasElement> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1600;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${activeProject.title} — Page ${page.pageNumber}`, 48, 64);

    const cols = page.layout === '2-panel' ? 1 : 2;
    const rows = Math.ceil(page.panels.length / cols);
    const pad = 48;
    const gap = 24;
    const cellW = (canvas.width - pad * 2 - gap * (cols - 1)) / cols;
    const cellH = (canvas.height - 130 - pad - gap * (rows - 1)) / rows;

    for (let i = 0; i < page.panels.length; i++) {
      const panel = page.panels[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cellW + gap);
      const y = 96 + row * (cellH + gap);

      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x, y, cellW, cellH);

      const imgSrc = panel.mediaAssetId ? mediaMap[panel.mediaAssetId] : undefined;
      if (imgSrc) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, x, y, cellW, cellH);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = imgSrc;
        });
      }

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeRect(x, y, cellW, cellH);

      if (panel.caption) {
        ctx.font = 'bold 16px sans-serif';
        const capLines = wrapCanvasText(ctx, panel.caption, cellW - 44, 3);
        const capH = 18 + capLines.length * 20;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.96)';
        ctx.fillRect(x + 12, y + 12, cellW - 24, capH);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 12, y + 12, cellW - 24, capH);
        ctx.fillStyle = '#0f172a';
        capLines.forEach((ln, li) => {
          ctx.fillText(ln, x + 22, y + 32 + li * 20);
        });
      }

      if (panel.dialogue) {
        ctx.font = '15px sans-serif';
        const rawLine = panel.speaker ? `${panel.speaker}: ${panel.dialogue}` : panel.dialogue;
        const dlgLines = wrapCanvasText(ctx, rawLine, cellW - 52, 4);
        const bubbleH = 22 + dlgLines.length * 20;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.fillRect(x + 14, y + cellH - bubbleH - 12, cellW - 28, bubbleH);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 14, y + cellH - bubbleH - 12, cellW - 28, bubbleH);
        ctx.fillStyle = '#0f172a';
        dlgLines.forEach((ln, li) => {
          ctx.font = li === 0 && panel.speaker ? 'bold 15px sans-serif' : '15px sans-serif';
          ctx.fillText(ln, x + 24, y + cellH - bubbleH + 12 + li * 20);
        });
      }
    }
    return canvas;
  };

  const handleExportPagePng = async () => {
    if (!currentPage) return;
    const canvas = await renderPageToCanvas(currentPage);
    canvas.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, sanitizeFilename(`${activeProject.title}-page-${currentPage.pageNumber}`, 'png'));
        notify('Comic page exported as PNG.', 'success');
      }
    }, 'image/png');
  };

  const handleExportPrintablePdf = async () => {
    if (!pages.length) return;
    const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
    for (let i = 0; i < pages.length; i++) {
      if (i > 0) pdf.addPage();
      const canvas = await renderPageToCanvas(pages[i]);
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      pdf.addImage(imgData, 'JPEG', 18, 18, pw - 36, ph - 36);
    }
    pdf.save(sanitizeFilename(`${activeProject.title}-comic`, 'pdf'));
    notify('Printable comic PDF downloaded.', 'success');
  };

  return (
    <StudioLayout title="Comic Creator">
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Comic Creator</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Convert your story into multi-page comic layouts with speech bubbles, captions, and printable exports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={comicStyle}
              onChange={(e) => setComicStyle(e.target.value)}
              aria-label="Comic style"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925]"
            >
              {COMIC_STYLES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={converting}
              onClick={() => void handleConvertStory()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {converting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Convert Story to Comic
            </button>
            <button
              type="button"
              onClick={addBlankPage}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Page
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-4">
          <ModelSelectWithQuota
            label="Comic Script AI Model"
            task="text"
            compact
            models={models}
            providers={providers}
            vaultStatuses={vaultStatuses}
            usageSnapshots={usageSnapshots}
            value={scriptModelKey}
            onChange={setScriptModelKey}
            onConnected={(status, quota) => {
              updateVaultStatus(status);
              updateQuotaSnapshot(quota);
            }}
          />
        </div>

        {/* Page Tabs & Export Controls */}
        {pages.length > 0 && currentPage ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#242B3D] pb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {pages.map((pg, idx) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => setPageIdx(idx)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                      pageIdx === idx
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-[#141925] border border-slate-200 dark:border-[#242B3D]'
                    }`}
                  >
                    Page {pg.pageNumber}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={currentPage.layout}
                  onChange={(e) =>
                    updateCurrentPage((pg) => ({
                      ...pg,
                      layout: e.target.value as ComicPage['layout'],
                    }))
                  }
                  aria-label="Comic page layout"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925]"
                >
                  <option value="2-panel">2-Panel Vertical</option>
                  <option value="3-panel">3-Panel Strip</option>
                  <option value="4-panel">4-Panel Grid</option>
                  <option value="6-panel">6-Panel Manga Grid</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925]"
                >
                  {previewMode ? 'Edit Panels' : 'Full Page Preview'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPagePng()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925]"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPrintablePdf()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-500"
                >
                  <Download className="w-3.5 h-3.5" />
                  Printable PDF
                </button>
              </div>
            </div>

            {previewMode ? (
              <div className="max-w-3xl mx-auto rounded-2xl border-4 border-slate-900 dark:border-slate-200 bg-white text-slate-900 p-6 space-y-4">
                <div className="text-lg font-bold">
                  {activeProject.title} — Page {currentPage.pageNumber}
                </div>
                <div
                  className={`grid gap-4 ${
                    currentPage.layout === '2-panel'
                      ? 'grid-cols-1'
                      : currentPage.layout === '3-panel' || currentPage.layout === '6-panel'
                        ? 'grid-cols-1 sm:grid-cols-3'
                        : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {currentPage.panels.map((panel) => {
                    const imgSrc = panel.mediaAssetId ? mediaMap[panel.mediaAssetId] : undefined;
                    return (
                      <div
                        key={panel.id}
                        className={`relative border-2 border-slate-900 aspect-square bg-slate-100 overflow-hidden flex flex-col justify-between p-3 ${
                          panel.colSpan === 2 ? 'sm:col-span-2' : ''
                        }`}
                      >
                        {imgSrc && (
                          <img src={imgSrc} alt={`Panel ${panel.panelNumber}`} referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
                        )}
                        {panel.caption && (
                          <div className="relative z-10 bg-amber-100 border border-slate-900 px-2.5 py-1 text-xs font-semibold">
                            {panel.caption}
                          </div>
                        )}
                        {panel.dialogue && (
                          <div className="relative z-10 mt-auto bg-white border-2 border-slate-900 rounded-xl px-3 py-2 text-xs">
                            {panel.speaker && <span className="font-bold">{panel.speaker}: </span>}
                            <span>{panel.dialogue}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="max-w-xl">
                  <ModelSelectWithQuota
                    label="Panel Art Image Model"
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

                <div
                  className={`grid gap-5 ${
                    currentPage.layout === '2-panel' ? 'grid-cols-1' : 'md:grid-cols-2'
                  }`}
                >
                  {currentPage.panels.map((panel, idx) => {
                    const imgSrc = panel.mediaAssetId ? mediaMap[panel.mediaAssetId] : undefined;
                    return (
                      <div
                        key={panel.id}
                        className={`rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-4 space-y-3 ${
                          panel.colSpan === 2 ? 'md:col-span-2' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                            Panel {panel.panelNumber}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updatePanel(panel.id, { colSpan: panel.colSpan === 2 ? 1 : 2 })}
                              className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-[#242B3D]"
                            >
                              {panel.colSpan === 2 ? 'Wide (2 col)' : 'Standard (1 col)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => movePanel(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move panel earlier"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1C2232] disabled:opacity-30"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => movePanel(idx, 1)}
                              disabled={idx === currentPage.panels.length - 1}
                              aria-label="Move panel later"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1C2232] disabled:opacity-30"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="aspect-video rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-100 dark:bg-[#0B0F19] overflow-hidden flex items-center justify-center">
                          {imgSrc ? (
                            <img src={imgSrc} alt={`Panel ${panel.panelNumber}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-xs text-slate-400">No artwork attached</span>
                          )}
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={generatingPanelId === panel.id}
                            onClick={() => void handleGeneratePanelArt(panel)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
                          >
                            {generatingPanelId === panel.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5" />
                            )}
                            Generate Art
                          </button>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            Upload
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handlePanelUpload(panel.id, f);
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <input
                          value={panel.caption}
                          onChange={(e) => updatePanel(panel.id, { caption: e.target.value })}
                          placeholder="Narrative caption box..."
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                        />

                        <div className="grid grid-cols-3 gap-2">
                          <input
                            value={panel.speaker}
                            onChange={(e) => updatePanel(panel.id, { speaker: e.target.value })}
                            placeholder="Speaker"
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                          />
                          <input
                            value={panel.dialogue}
                            onChange={(e) => updatePanel(panel.id, { dialogue: e.target.value })}
                            placeholder="Speech bubble dialogue..."
                            className="col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                          />
                        </div>

                        <textarea
                          rows={2}
                          value={panel.visualPrompt}
                          onChange={(e) => updatePanel(panel.id, { visualPrompt: e.target.value })}
                          placeholder="Panel visual description..."
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Click <strong>Convert Story to Comic</strong> to automatically lay out panels from your story, or add a blank comic page.
            </p>
          </div>
        )}
      </div>

      {pendingPanelUpload && (
        <ImageCropAdjustModal
          file={pendingPanelUpload.file}
          title="Crop & Adjust Comic Panel Image"
          defaultAspect="16:9"
          onCancel={() => setPendingPanelUpload(null)}
          onApply={handleApplyPanelCrop}
        />
      )}
    </StudioLayout>
  );
}
