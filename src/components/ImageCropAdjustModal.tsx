import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal,
  FlipVertical,
  Loader2,
  Move,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
} from 'lucide-react';

export type AspectPreset = 'original' | '16:9' | '9:16' | '4:3' | '1:1' | '3:4';

export interface CroppedImageResult {
  dataUrl: string;
  mimeType: string;
  name: string;
  width: number;
  height: number;
}

export interface ImageCropAdjustModalProps {
  file: File;
  title?: string;
  queueLabel?: string;
  defaultAspect?: AspectPreset;
  onCancel: () => void;
  onSkip?: () => void;
  onApply: (result: CroppedImageResult) => void | Promise<void>;
}

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function validateImageUploadFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Please upload a PNG, JPEG, or WebP image.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Image exceeds the 10 MB upload limit.';
  }
  return null;
}

const ASPECT_OPTIONS: Array<{ id: AspectPreset; label: string; ratio: number | null }> = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
];

const RESIZE_PRESETS: Array<{ label: string; maxWidth: number | null }> = [
  { label: 'Original', maxWidth: null },
  { label: '1280px', maxWidth: 1280 },
  { label: '1024px', maxWidth: 1024 },
  { label: '720px', maxWidth: 720 },
  { label: '512px', maxWidth: 512 },
];

function computeCropGeometry(
  natW: number,
  natH: number,
  rotation: number,
  aspectPreset: AspectPreset,
  zoom: number,
  panX: number,
  panY: number,
) {
  const rot90 = rotation % 180 !== 0;
  const tW = rot90 ? natH : natW;
  const tH = rot90 ? natW : natH;

  const targetRatioObj = ASPECT_OPTIONS.find((o) => o.id === aspectPreset);
  const targetRatio = targetRatioObj?.ratio ?? tW / tH;
  const srcRatio = tW / tH;

  let baseCropW = tW;
  let baseCropH = tH;
  if (srcRatio > targetRatio) {
    baseCropW = tH * targetRatio;
  } else {
    baseCropH = tW / targetRatio;
  }

  const safeZoom = Math.max(1, Math.min(3, zoom));
  const cropW = baseCropW / safeZoom;
  const cropH = baseCropH / safeZoom;

  const slackX = Math.max(0, tW - cropW);
  const slackY = Math.max(0, tH - cropH);

  // Normalized pan in [-1, 1] maps directly across available slack so zero blank margins appear
  const cropLeft = slackX / 2 + panX * (slackX / 2);
  const cropTop = slackY / 2 + panY * (slackY / 2);

  return {
    tW,
    tH,
    cropW,
    cropH,
    cropLeft,
    cropTop,
    slackX,
    slackY,
    targetRatio,
  };
}

function drawTransformedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  rotation: number,
  flipH: boolean,
  flipV: boolean,
  brightness: number,
  contrast: number,
  saturation: number,
  cropLeft: number,
  cropTop: number,
  cropW: number,
  cropH: number,
  outW: number,
  outH: number,
  fillBackground?: string,
) {
  ctx.clearRect(0, 0, outW, outH);
  if (fillBackground) {
    ctx.fillStyle = fillBackground;
    ctx.fillRect(0, 0, outW, outH);
  }

  const rot90 = rotation % 180 !== 0;
  const tW = rot90 ? img.naturalHeight : img.naturalWidth;
  const tH = rot90 ? img.naturalWidth : img.naturalHeight;

  const scaleX = outW / cropW;
  const scaleY = outH / cropH;

  ctx.save();
  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
  // Map transformed image coordinates [cropLeft, cropTop, cropW, cropH] -> [0, 0, outW, outH]
  ctx.scale(scaleX, scaleY);
  ctx.translate(-cropLeft + tW / 2, -cropTop + tH / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2, img.naturalWidth, img.naturalHeight);
  ctx.restore();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImageCropAdjustModal({
  file,
  title = 'Crop, Resize & Adjust Image',
  queueLabel,
  defaultAspect = '16:9',
  onCancel,
  onSkip,
  onApply,
}: ImageCropAdjustModalProps) {
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState('');
  const [applying, setApplying] = useState(false);

  // Transform & crop controls
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>(defaultAspect);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0); // [-1, 1]
  const [panY, setPanY] = useState(0); // [-1, 1]
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);

  // Color adjustments
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);

  // Resize & output format
  const [resizeMaxWidth, setResizeMaxWidth] = useState<number | null>(1280);
  const [customWidth, setCustomWidth] = useState<string>('');
  const [outputFormat, setOutputFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>(
    file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
  );
  const [quality, setQuality] = useState(90);

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  // Load selected file once into an HTMLImageElement
  useEffect(() => {
    setLoadError('');
    setSourceImg(null);
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setSourceImg(img);
    };
    img.onerror = () => {
      setLoadError('Could not read this image file. Try a different PNG, JPEG, or WebP.');
    };
    img.src = objUrl;
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [file]);

  // Reset controls whenever switching to a new queued file
  useEffect(() => {
    setAspectPreset(defaultAspect);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setResizeMaxWidth(1280);
    setCustomWidth('');
    setOutputFormat(
      file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
    );
  }, [file, defaultAspect]);

  const geometry = useMemo(() => {
    if (!sourceImg) return null;
    return computeCropGeometry(
      sourceImg.naturalWidth,
      sourceImg.naturalHeight,
      rotation,
      aspectPreset,
      zoom,
      panX,
      panY,
    );
  }, [sourceImg, rotation, aspectPreset, zoom, panX, panY]);

  const outputDims = useMemo(() => {
    if (!geometry) return { w: 0, h: 0 };
    const ratio = geometry.cropW / geometry.cropH;
    const parsedCustom = Number(customWidth);
    let targetW = Math.round(geometry.cropW);
    if (customWidth.trim() && Number.isFinite(parsedCustom) && parsedCustom >= 64) {
      targetW = Math.min(4096, Math.round(parsedCustom));
    } else if (resizeMaxWidth !== null && targetW > resizeMaxWidth) {
      targetW = resizeMaxWidth;
    }
    const targetH = Math.max(32, Math.round(targetW / ratio));
    return { w: targetW, h: targetH };
  }, [geometry, customWidth, resizeMaxWidth]);

  // Draw interactive crop stage canvas (shows active crop frame + rule-of-thirds overlay)
  useEffect(() => {
    if (!sourceImg || !geometry || !stageCanvasRef.current) return;
    const canvas = stageCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxBoxW = 640;
    const maxBoxH = 400;
    const ratio = geometry.cropW / geometry.cropH;
    let dw = maxBoxW;
    let dh = Math.round(dw / ratio);
    if (dh > maxBoxH) {
      dh = maxBoxH;
      dw = Math.round(dh * ratio);
    }
    canvas.width = dw;
    canvas.height = dh;

    drawTransformedImage(
      ctx,
      sourceImg,
      rotation,
      flipH,
      flipV,
      brightness,
      contrast,
      saturation,
      geometry.cropLeft,
      geometry.cropTop,
      geometry.cropW,
      geometry.cropH,
      dw,
      dh,
    );

    // Subtle rule-of-thirds framing grid on the interactive crop viewport
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dw / 3, 0);
    ctx.lineTo(dw / 3, dh);
    ctx.moveTo((dw * 2) / 3, 0);
    ctx.lineTo((dw * 2) / 3, dh);
    ctx.moveTo(0, dh / 3);
    ctx.lineTo(dw, dh / 3);
    ctx.moveTo(0, (dh * 2) / 3);
    ctx.lineTo(dw, (dh * 2) / 3);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(139, 92, 246, 0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, dw - 2, dh - 2);
    ctx.restore();
  }, [sourceImg, geometry, rotation, flipH, flipV, brightness, contrast, saturation]);

  // Draw crisp final output preview thumbnail
  useEffect(() => {
    if (!sourceImg || !geometry || !previewCanvasRef.current) return;
    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = geometry.cropW / geometry.cropH;
    let pw = 240;
    let ph = Math.round(pw / ratio);
    if (ph > 150) {
      ph = 150;
      pw = Math.round(ph * ratio);
    }
    canvas.width = pw;
    canvas.height = ph;

    drawTransformedImage(
      ctx,
      sourceImg,
      rotation,
      flipH,
      flipV,
      brightness,
      contrast,
      saturation,
      geometry.cropLeft,
      geometry.cropTop,
      geometry.cropW,
      geometry.cropH,
      pw,
      ph,
      outputFormat === 'image/jpeg' ? '#ffffff' : undefined,
    );
  }, [sourceImg, geometry, rotation, flipH, flipV, brightness, contrast, saturation, outputFormat]);

  const handleReset = () => {
    setAspectPreset(defaultAspect);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setResizeMaxWidth(1280);
    setCustomWidth('');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!geometry || (geometry.slackX <= 1 && geometry.slackY <= 1)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panX,
      startPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragStateRef.current;
    if (!ds || !geometry || !stageCanvasRef.current) return;
    const rect = stageCanvasRef.current.getBoundingClientRect();
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    // Moving image right shifts crop window left (hence negative sign)
    const displayScaleX = geometry.cropW / Math.max(1, rect.width);
    const displayScaleY = geometry.cropH / Math.max(1, rect.height);
    if (geometry.slackX > 1) {
      const nextPanX = ds.startPanX - (dx * displayScaleX) / (geometry.slackX / 2);
      setPanX(Math.max(-1, Math.min(1, nextPanX)));
    }
    if (geometry.slackY > 1) {
      const nextPanY = ds.startPanY - (dy * displayScaleY) / (geometry.slackY / 2);
      setPanY(Math.max(-1, Math.min(1, nextPanY)));
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleConfirmApply = async () => {
    if (!sourceImg || !geometry) return;
    setApplying(true);
    try {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outputDims.w;
      outCanvas.height = outputDims.h;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize image canvas.');

      drawTransformedImage(
        ctx,
        sourceImg,
        rotation,
        flipH,
        flipV,
        brightness,
        contrast,
        saturation,
        geometry.cropLeft,
        geometry.cropTop,
        geometry.cropW,
        geometry.cropH,
        outputDims.w,
        outputDims.h,
        outputFormat === 'image/jpeg' ? '#ffffff' : undefined,
      );

      const q = outputFormat === 'image/png' ? undefined : Math.max(0.4, Math.min(1, quality / 100));
      const dataUrl = outCanvas.toDataURL(outputFormat, q);
      const ext = outputFormat === 'image/png' ? 'png' : outputFormat === 'image/webp' ? 'webp' : 'jpg';
      const stem = file.name.replace(/\.[^.]+$/, '') || 'image';

      await onApply({
        dataUrl,
        mimeType: outputFormat,
        name: `${stem}.${ext}`,
        width: outputDims.w,
        height: outputDims.h,
      });
    } finally {
      setApplying(false);
    }
  };

  const canPan = Boolean(geometry && (geometry.slackX > 1 || geometry.slackY > 1));
  const estSizeHint = useMemo(() => {
    if (!outputDims.w || !outputDims.h) return '';
    // Quick approximate estimate based on pixel count & format compression
    const pixels = outputDims.w * outputDims.h;
    const bpp = outputFormat === 'image/png' ? 1.4 : outputFormat === 'image/webp' ? 0.22 : 0.3;
    const qualityScale = outputFormat === 'image/png' ? 1 : quality / 90;
    return formatBytes(Math.max(4096, Math.round(pixels * bpp * qualityScale)));
  }, [outputDims, outputFormat, quality]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0B1120] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1F2A44] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {queueLabel ? `${queueLabel} · ` : ''}
              {file.name}
              {sourceImg ? ` · Original ${sourceImg.naturalWidth}×${sourceImg.naturalHeight}px` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close image editor"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#151E33]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#1F2A44]">
          {/* Left Interactive Crop Stage */}
          <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col gap-4 bg-slate-50 dark:bg-[#070B14]">
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-slate-900/95 p-3 relative overflow-hidden">
              {loadError ? (
                <div className="text-xs text-rose-300 text-center px-4">{loadError}</div>
              ) : !sourceImg ? (
                <div className="text-xs text-slate-300 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading image...
                </div>
              ) : (
                <canvas
                  ref={stageCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`max-w-full max-h-[380px] touch-none select-none rounded-sm ${
                    canPan ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                  }`}
                />
              )}
              {sourceImg && canPan && (
                <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                  <Move className="w-3 h-3 text-cyan-400" />
                  Drag image to reposition crop framing
                </div>
              )}
            </div>

            {/* Aspect Ratio & Transform Quick Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAspectPreset(opt.id);
                      setPanX(0);
                      setPanY(0);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                      aspectPreset === opt.id
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-700 dark:text-slate-300 hover:border-violet-500/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRotation((r) => (r + 90) % 360);
                    setPanX(0);
                    setPanY(0);
                  }}
                  title="Rotate 90° clockwise"
                  aria-label="Rotate 90 degrees"
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-700 dark:text-slate-200 hover:border-cyan-500/50"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  title="Flip horizontal"
                  aria-label="Flip horizontal"
                  className={`p-2 rounded-lg border transition-colors ${
                    flipH
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : 'border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV((v) => !v)}
                  title="Flip vertical"
                  aria-label="Flip vertical"
                  className={`p-2 rounded-lg border transition-colors ${
                    flipV
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : 'border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Controls & Live Output Preview */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-5 bg-white dark:bg-[#0B1120]">
            {/* Final Output Preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">Final Output Preview</span>
                {outputDims.w > 0 && (
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {outputDims.w}×{outputDims.h}px · ~{estSizeHint}
                  </span>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-slate-100 dark:bg-[#070B14] p-3 flex items-center justify-center min-h-[120px]">
                {sourceImg ? (
                  <canvas
                    ref={previewCanvasRef}
                    className="max-w-full max-h-[150px] rounded shadow-sm border border-slate-200 dark:border-[#1F2A44]"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Preview ready after loading</span>
                )}
              </div>
            </div>

            {/* Zoom & Adjustments */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Crop & Adjustments</div>
              <div className="space-y-2.5 text-xs">
                <label className="block">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 mb-1 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Zoom
                    </span>
                    <span>{zoom.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-violet-600"
                  />
                </label>

                <label className="block">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 mb-1 tabular-nums">
                    <span>Brightness</span>
                    <span>{brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-violet-600"
                  />
                </label>

                <label className="block">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 mb-1 tabular-nums">
                    <span>Contrast</span>
                    <span>{contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-violet-600"
                  />
                </label>

                <label className="block">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 mb-1 tabular-nums">
                    <span>Saturation</span>
                    <span>{saturation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-cyan-500"
                  />
                </label>
              </div>
            </div>

            {/* Resize & Output Format */}
            <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#1F2A44]">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Resize & Format</div>
              <div className="flex flex-wrap gap-1.5">
                {RESIZE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setResizeMaxWidth(p.maxWidth);
                      setCustomWidth('');
                    }}
                    className={`px-2 py-1 text-[11px] font-medium rounded border tabular-nums ${
                      !customWidth && resizeMaxWidth === p.maxWidth
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-[#1F2A44] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="block">
                  <span className="block text-[11px] text-slate-500 mb-1">Custom Width (px)</span>
                  <input
                    type="number"
                    min={64}
                    max={4096}
                    placeholder={outputDims.w ? String(outputDims.w) : 'Width'}
                    value={customWidth}
                    onChange={(e) => setCustomWidth(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] text-slate-500 mb-1">Format</span>
                  <select
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as typeof outputFormat)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
                  >
                    <option value="image/jpeg">JPEG</option>
                    <option value="image/webp">WebP</option>
                    <option value="image/png">PNG</option>
                  </select>
                </label>
              </div>
              {outputFormat !== 'image/png' && (
                <label className="block text-xs">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1 tabular-nums">
                    <span>Quality</span>
                    <span>{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-violet-600"
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0B1120] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onSkip && (
              <button
                type="button"
                disabled={applying}
                onClick={onSkip}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]"
              >
                Skip Image
              </button>
            )}
            <button
              type="button"
              disabled={applying}
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applying || !sourceImg || Boolean(loadError)}
              onClick={() => void handleConfirmApply()}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{applying ? 'Applying...' : 'Apply & Insert Image'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
