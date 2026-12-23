import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStore, writeStore, type StoredDocumentRecord } from './store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(__dirname, '..', 'data');
const DOCS_DIR = path.resolve(DATA_DIR, 'documents');

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
const SAFE_DOC_ID_RE = /^doc_[a-f0-9]{12}$/;

const ALLOWED_EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const ALLOWED_MIMES = new Set(Object.values(ALLOWED_EXT_TO_MIME));

function ensureDocsDir(): void {
  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }
}

function assertConfinedDocPath(target: string): void {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DOCS_DIR + path.sep)) {
    throw new Error('Refusing filesystem access outside document storage.');
  }
}

function sanitizeDisplayFilename(raw: string): { display: string; ext: string } {
  const base = path.basename(String(raw || 'document.pdf')).replace(/[^\w.\- ()]/g, '_').trim();
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_EXT_TO_MIME[ext]) {
    throw new Error('Unsupported file type. Upload a PDF, DOC, DOCX, TXT, PNG, or JPG file.');
  }
  const stem = base.slice(0, base.length - ext.length).slice(0, 80) || 'document';
  return { display: `${stem}${ext}`, ext };
}

export interface PublicDocumentMeta {
  id: string;
  key: string;
  label: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

function toPublicMeta(doc: StoredDocumentRecord): PublicDocumentMeta {
  return {
    id: doc.id,
    key: doc.key,
    label: doc.label,
    filename: doc.filename,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    uploadedAt: doc.uploadedAt,
  };
}

export function listStoredDocuments(): PublicDocumentMeta[] {
  const store = readStore();
  return (store.documents || []).filter((doc) => {
    const filePath = path.resolve(DOCS_DIR, path.basename(doc.storedName));
    return filePath.startsWith(DOCS_DIR + path.sep) && fs.existsSync(filePath);
  }).map(toPublicMeta);
}

export function saveStoredDocument(input: {
  key?: string;
  label?: string;
  filename?: string;
  mimeType?: string;
  contentBase64?: string;
}): PublicDocumentMeta {
  const { display, ext } = sanitizeDisplayFilename(String(input.filename || ''));
  const rawBase64 = String(input.contentBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!rawBase64) {
    throw new Error('File content is empty.');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('Could not read uploaded file bytes.');
  }
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error('File is too large. Keep uploads under 8 MB.');
  }

  const requestedMime = String(input.mimeType || '').toLowerCase().split(';')[0].trim();
  const mimeType = ALLOWED_MIMES.has(requestedMime)
    ? requestedMime
    : ALLOWED_EXT_TO_MIME[ext];

  const id = `doc_${crypto.randomBytes(6).toString('hex')}`;
  const storedName = `${id}${ext}`;
  ensureDocsDir();
  const targetPath = path.resolve(DOCS_DIR, storedName);
  const tmpPath = path.resolve(DOCS_DIR, `${storedName}.${process.pid}.tmp`);
  assertConfinedDocPath(targetPath);
  assertConfinedDocPath(tmpPath);

  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, targetPath);

  const label = String(input.label || 'Document').trim().slice(0, 100) || 'Document';
  const rawKey = String(input.key || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40);
  const key = rawKey || id;

  const record: StoredDocumentRecord = {
    id,
    key,
    label,
    filename: display,
    storedName,
    mimeType,
    sizeBytes: buffer.byteLength,
    uploadedAt: new Date().toISOString(),
  };

  const store = readStore();
  store.documents = [record, ...(store.documents || [])].slice(0, 40);
  writeStore(store);

  return toPublicMeta(record);
}

export function getStoredDocumentFile(
  id: string
): { meta: StoredDocumentRecord; filePath: string } | null {
  if (!SAFE_DOC_ID_RE.test(id)) return null;
  const store = readStore();
  const meta = (store.documents || []).find((d) => d.id === id);
  if (!meta) return null;
  const filePath = path.resolve(DOCS_DIR, path.basename(meta.storedName));
  if (!filePath.startsWith(DOCS_DIR + path.sep) || !fs.existsSync(filePath)) {
    return null;
  }
  return { meta, filePath };
}

export function deleteStoredDocument(id: string): boolean {
  if (!SAFE_DOC_ID_RE.test(id)) return false;
  const store = readStore();
  const idx = (store.documents || []).findIndex((d) => d.id === id);
  if (idx === -1) return false;
  const [removed] = store.documents.splice(idx, 1);
  writeStore(store);

  try {
    const filePath = path.resolve(DOCS_DIR, path.basename(removed.storedName));
    if (filePath.startsWith(DOCS_DIR + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore file cleanup failures
  }
  return true;
}
