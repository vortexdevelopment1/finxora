import { hasPermission } from '../constants/permissions';
import { getPlatformSettings } from './admin/platformSettingsService';
import * as auditService from './auditService';
import { getSession } from './authService';
import { assertWritable } from './billingService';
import * as blobStore from './blobStore';
import * as db from './db';
import { getPlanLimits } from './plans';

export const DOCUMENT_CATEGORIES = [
  'Form 16',
  'Bank statements',
  'Capital gains statements',
  'Investment proofs',
  'Acknowledgement',
  'Computation',
  'Intimation',
  'Notice',
  'Other',
];

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'xlsx', 'csv'];

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
]);

function requireSession() {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  return session;
}

function getTenant(tenantId) {
  return db.get('tenants', []).find((t) => t.id === tenantId) || null;
}

export function getStorageUsage() {
  const session = requireSession();
  const tenant = getTenant(session.tenantId);
  const docs = db.get('documents', []).filter((d) => d.tenantId === session.tenantId);
  const usedBytes = docs.reduce((sum, d) => sum + (Number(d.size) || 0), 0);
  const limitBytes = getPlanLimits(tenant?.plan, tenant).storageLimitBytes;

  return {
    usedBytes,
    limitBytes,
    plan: tenant?.plan || 'Trial',
    isFull: usedBytes >= limitBytes,
  };
}

export function getMaxFileSizeBytes() {
  const mb = getPlatformSettings().maxUploadSizeMb || 5;
  return mb * 1024 * 1024;
}

export function validateDocumentFile(file) {
  if (!file) return 'No file provided.';
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  const mimeOk = !file.type || ALLOWED_MIME_TYPES.has(file.type);
  if (!ALLOWED_EXTENSIONS.includes(ext) && !mimeOk) {
    return `Unsupported file type (.${ext}). Allowed: PDF, JPG, PNG, XLSX, CSV.`;
  }
  const maxMb = getPlatformSettings().maxUploadSizeMb || 5;
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return `File exceeds max size of ${maxMb} MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`;
  }
  return '';
}

export function getDocuments(filters = {}) {
  const session = requireSession();
  const docs = db.get('documents', []).filter((d) => d.tenantId === session.tenantId);
  return docs.filter((d) => {
    if (filters.clientId && d.clientId !== filters.clientId) return false;
    if (filters.ay && d.ay !== filters.ay) return false;
    if (filters.category && d.category !== filters.category) return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      if (!d.name.toLowerCase().includes(q) && !d.category.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

export async function uploadDocument({
  file,
  clientId,
  ay = 'AY 2025-26',
  category = 'Other',
  source = 'Uploaded',
}) {
  assertWritable();
  const session = requireSession();
  const err = validateDocumentFile(file);
  if (err) throw new Error(err);

  const usage = getStorageUsage();
  if (usage.usedBytes + (file.size || 0) > usage.limitBytes) {
    throw new Error('Plan storage limit reached. Upgrade your plan or delete old files.');
  }

  const id = db.generateId('doc');
  const blobKey = `blob_${id}`;
  await blobStore.putBlob(blobKey, file);

  const record = {
    id,
    blobKey,
    tenantId: session.tenantId,
    clientId: clientId || null,
    ay,
    category,
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size || 0,
    uploadedBy: session.userId,
    uploadedByName: session.name,
    date: new Date().toISOString(),
    source,
  };

  const all = db.get('documents', []);
  db.set('documents', [record, ...all]);
  auditService.log('document_upload', `${source} document ${record.name} (${category})`);
  return record;
}

export async function saveGeneratedPdf({ blob, filename, clientId, ay, category }) {
  const session = getSession();
  if (!session?.tenantId || !blob) return null;
  const file = new File([blob], filename, { type: 'application/pdf' });
  try {
    return await uploadDocument({
      file,
      clientId,
      ay,
      category,
      source: 'Generated',
    });
  } catch {
    return null;
  }
}

export async function getDocumentBlob(docId) {
  const session = requireSession();
  const doc = db
    .get('documents', [])
    .find((d) => d.id === docId && d.tenantId === session.tenantId);
  if (!doc) throw new Error('Document not found.');
  return blobStore.getBlob(doc.blobKey);
}

export async function deleteDocument(docId) {
  const session = requireSession();
  const tenant = getTenant(session.tenantId);
  if (!hasPermission(session, 'clients.delete', tenant?.settings)) {
    throw new Error('Only Owners and Reviewers can delete documents.');
  }

  const doc = db
    .get('documents', [])
    .find((d) => d.id === docId && d.tenantId === session.tenantId);
  if (!doc) throw new Error('Document not found.');

  await blobStore.deleteBlob(doc.blobKey);
  db.remove('documents', docId);
  auditService.log('document_delete', `Deleted document ${doc.name} (${doc.category})`);
  return true;
}
