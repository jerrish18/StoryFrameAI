import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { apiRequest } from './apiClient';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB safety limit

export interface ExtractionResult {
  text: string;
  sourceKind: 'txt' | 'pdf' | 'docx' | 'image-ocr';
  pageCount?: number;
}

export async function extractDocumentContent(file: File): Promise<ExtractionResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File exceeds the 10 MB upload limit.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const type = file.type.toLowerCase();

  // Plain text / Markdown
  if (ext === 'txt' || ext === 'md' || type === 'text/plain') {
    const text = (await file.text()).trim();
    if (!text) throw new Error('The uploaded text file is empty.');
    return { text, sourceKind: 'txt' };
  }

  // PDF via PDF.js
  if (ext === 'pdf' || type === 'application/pdf') {
    const arrayBuffer = await file.arrayBuffer();
    // Validate %PDF magic bytes
    const magic = new TextDecoder().decode(new Uint8Array(arrayBuffer.slice(0, 4)));
    if (!magic.startsWith('%PDF')) {
      throw new Error('The file does not appear to be a valid PDF document.');
    }
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages: string[] = [];
    const maxPages = Math.min(pdf.numPages, 60);
    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const line = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) pages.push(line);
    }
    const text = pages.join('\n\n').trim();
    if (!text) {
      throw new Error('No selectable text was found in this PDF. Try uploading a page image for OCR.');
    }
    return { text, sourceKind: 'pdf', pageCount: pdf.numPages };
  }

  // DOCX via Mammoth
  if (
    ext === 'docx' ||
    type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const arrayBuffer = await file.arrayBuffer();
    // Validate ZIP magic bytes PK
    const bytes = new Uint8Array(arrayBuffer.slice(0, 2));
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      throw new Error('Invalid DOCX archive signature.');
    }
    const res = await mammoth.extractRawText({ arrayBuffer });
    const text = res.value.trim();
    if (!text) throw new Error('No text could be extracted from this Word document.');
    return { text, sourceKind: 'docx' };
  }

  // Image OCR via Server Gemini Vision
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext) || type.startsWith('image/')) {
    const mimeType =
      type === 'image/png' || ext === 'png'
        ? 'image/png'
        : type === 'image/webp' || ext === 'webp'
          ? 'image/webp'
          : 'image/jpeg';

    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

    const res = await apiRequest<{ text: string }>('/api/ai/ocr', {
      method: 'POST',
      body: { base64Data, mimeType },
    });
    return { text: res.text, sourceKind: 'image-ocr' };
  }

  throw new Error('Unsupported file type. Upload PDF, DOCX, TXT, PNG, JPEG, or WebP.');
}
