import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
} from 'docx';
import { downloadBlob, sanitizeFilename } from './exporters';
import type { ComicPage, StoryProject } from '../types/storyframe';

function detectImageType(dataUrl: string): 'PNG' | 'JPEG' {
  if (/^data:image\/jpe?g/i.test(dataUrl)) return 'JPEG';
  return 'PNG';
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function normalizeImageForEmbed(
  dataUrl: string,
  maxWidth = 1000,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const pngData = canvas.toDataURL('image/png');
        resolve({ dataUrl: pngData, width, height });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function buildBookPagesFallback(project: StoryProject): ComicPage[] {
  if (project.comicPages && project.comicPages.length > 0) {
    return project.comicPages;
  }
  return [
    {
      id: 'cover_fallback',
      pageNumber: 1,
      layout: '2-panel',
      bookLayout: 'cover',
      title: project.title,
      bodyText: project.summary || '',
      caption: [project.style, project.tone, project.audience].filter(Boolean).join(' · '),
      panels: [],
    },
  ];
}

export async function exportIllustratedBookPdf(
  project: StoryProject,
  mediaMap: Map<string, string>,
): Promise<void> {
  const pages = buildBookPagesFallback(project);
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentW = pageW - margin * 2;

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (i > 0) doc.addPage();

    const layout = page.bookLayout || (i === 0 ? 'cover' : 'image_top');
    const title = (page.title || (i === 0 ? project.title : `Page ${page.pageNumber}`)).trim();
    const body = (page.bodyText || '').trim();
    const caption = (page.caption || '').trim();
    const rawImg = page.mediaAssetId ? mediaMap.get(page.mediaAssetId) : undefined;
    const imgInfo = rawImg ? await normalizeImageForEmbed(rawImg, 1200) : null;

    let y = margin + 12;

    if (layout === 'cover') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      const titleLines = doc.splitTextToSize(title, contentW) as string[];
      doc.text(titleLines, pageW / 2, imgInfo ? 84 : 210, { align: 'center' });
      y = (imgInfo ? 84 : 210) + titleLines.length * 32 + 12;

      if (caption) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(100, 116, 139);
        doc.text(caption, pageW / 2, y, { align: 'center' });
        doc.setTextColor(15, 23, 42);
        y += 28;
      }

      if (imgInfo) {
        const maxImgH = 340;
        const aspect = imgInfo.width / imgInfo.height;
        let drawW = contentW;
        let drawH = drawW / aspect;
        if (drawH > maxImgH) {
          drawH = maxImgH;
          drawW = drawH * aspect;
        }
        doc.addImage(imgInfo.dataUrl, detectImageType(imgInfo.dataUrl), (pageW - drawW) / 2, y, drawW, drawH);
        y += drawH + 28;
      }

      if (body) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(12);
        const bodyLines = doc.splitTextToSize(body, contentW - 40) as string[];
        doc.text(bodyLines, pageW / 2, Math.min(y, pageH - 110), { align: 'center' });
      }
    } else if (layout === 'full_image') {
      if (imgInfo) {
        const maxH = pageH - margin * 2 - (body || caption ? 90 : 20);
        const aspect = imgInfo.width / imgInfo.height;
        let drawW = contentW;
        let drawH = drawW / aspect;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = drawH * aspect;
        }
        doc.addImage(imgInfo.dataUrl, detectImageType(imgInfo.dataUrl), (pageW - drawW) / 2, y, drawW, drawH);
        y += drawH + 22;
      }
      if (title) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text(title, pageW / 2, y, { align: 'center' });
        y += 18;
      }
      if (caption || body) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(11);
        const lines = doc.splitTextToSize(caption || body, contentW) as string[];
        doc.text(lines, pageW / 2, y, { align: 'center' });
      }
    } else if (layout === 'split') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(title, margin, y);
      y += 28;
      const colW = (contentW - 24) / 2;
      if (imgInfo) {
        const maxH = 420;
        const aspect = imgInfo.width / imgInfo.height;
        let drawW = colW;
        let drawH = drawW / aspect;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = drawH * aspect;
        }
        doc.addImage(imgInfo.dataUrl, detectImageType(imgInfo.dataUrl), margin, y, drawW, drawH);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(12);
      const textX = margin + colW + 24;
      const bodyLines = doc.splitTextToSize(body || caption || '', colW) as string[];
      let ty = y + 12;
      for (const line of bodyLines) {
        if (ty > pageH - margin - 24) break;
        doc.text(line, textX, ty);
        ty += 18;
      }
    } else {
      // image_top / full_text / comic
      if (title) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.text(title, margin, y);
        y += 26;
      }
      if (layout !== 'full_text' && imgInfo) {
        const maxH = 300;
        const aspect = imgInfo.width / imgInfo.height;
        let drawW = contentW;
        let drawH = drawW / aspect;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = drawH * aspect;
        }
        doc.addImage(imgInfo.dataUrl, detectImageType(imgInfo.dataUrl), (pageW - drawW) / 2, y, drawW, drawH);
        y += drawH + 18;
      }
      if (caption) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        const capLines = doc.splitTextToSize(caption, contentW) as string[];
        doc.text(capLines, margin, y);
        doc.setTextColor(15, 23, 42);
        y += capLines.length * 14 + 12;
      }
      if (body) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(12);
        const bodyLines = doc.splitTextToSize(body, contentW) as string[];
        for (const line of bodyLines) {
          if (y > pageH - margin - 24) break;
          doc.text(line, margin, y);
          y += 18;
        }
      }
      if (layout === 'comic' && page.panels?.length) {
        for (const panel of page.panels) {
          if (y > pageH - margin - 32) break;
          const line = `${panel.speaker ? `${panel.speaker}: ` : ''}${panel.dialogue || panel.caption || ''}`;
          if (!line.trim()) continue;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(11);
          const pLines = doc.splitTextToSize(line, contentW) as string[];
          doc.text(pLines, margin, y);
          y += pLines.length * 16 + 8;
        }
      }
    }

    // Subtle footer page number
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text(`${page.pageNumber} / ${pages.length}`, pageW / 2, pageH - 26, { align: 'center' });
    doc.setTextColor(15, 23, 42);
  }

  doc.save(sanitizeFilename(project.title, 'pdf'));
}

export async function exportIllustratedBookDocx(
  project: StoryProject,
  mediaMap: Map<string, string>,
): Promise<void> {
  const pages = buildBookPagesFallback(project);
  const children: Paragraph[] = [];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (i > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    const layout = page.bookLayout || (i === 0 ? 'cover' : 'image_top');
    const title = (page.title || (i === 0 ? project.title : `Page ${page.pageNumber}`)).trim();
    const rawImg = page.mediaAssetId ? mediaMap.get(page.mediaAssetId) : undefined;
    const imgInfo = rawImg ? await normalizeImageForEmbed(rawImg, 900) : null;

    children.push(
      new Paragraph({
        text: title,
        heading: layout === 'cover' ? HeadingLevel.TITLE : HeadingLevel.HEADING_1,
        alignment: layout === 'cover' ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { after: 200 },
      }),
    );

    if (page.caption?.trim()) {
      children.push(
        new Paragraph({
          alignment: layout === 'cover' ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { after: 180 },
          children: [
            new TextRun({
              text: page.caption.trim(),
              italics: true,
              color: '64748B',
            }),
          ],
        }),
      );
    }

    if (layout !== 'full_text' && imgInfo) {
      const bytes = dataUrlToUint8Array(imgInfo.dataUrl);
      if (bytes) {
        const maxW = 520;
        const aspect = imgInfo.width / imgInfo.height;
        const drawW = Math.min(maxW, imgInfo.width);
        const drawH = Math.round(drawW / aspect);
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 220 },
            children: [
              new ImageRun({
                data: bytes,
                type: 'png',
                transformation: { width: drawW, height: drawH },
              }),
            ],
          }),
        );
      }
    }

    if (page.bodyText?.trim()) {
      for (const para of page.bodyText.split(/\n{2,}/)) {
        if (!para.trim()) continue;
        children.push(
          new Paragraph({
            alignment: layout === 'cover' ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { after: 160 },
            children: [new TextRun({ text: para.trim(), size: 24 })],
          }),
        );
      }
    }

    if (layout === 'comic' && page.panels?.length) {
      for (const panel of page.panels) {
        const line = [panel.speaker ? `${panel.speaker}:` : '', panel.dialogue || panel.caption || '']
          .filter(Boolean)
          .join(' ');
        if (line.trim()) {
          children.push(new Paragraph({ text: line, spacing: { after: 120 } }));
        }
      }
    }

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 280 },
        children: [
          new TextRun({
            text: `Page ${page.pageNumber} of ${pages.length}`,
            size: 18,
            color: '94A3B8',
          }),
        ],
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, sanitizeFilename(project.title, 'docx'));
}
