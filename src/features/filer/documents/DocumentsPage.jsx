import { useMemo, useState } from 'react';
import { Download, Eye, FileText, FolderOpen, Search, Trash2, Upload } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import { useApp } from '../../../contexts/AppContext';
import { useToast } from '../../../contexts/ToastContext';
import { usePermission } from '../../../hooks/usePermission';
import * as clientService from '../../../services/clientService';
import * as documentService from '../../../services/documentService';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function DocumentsPage() {
  const { assessmentYear, assessmentYears } = useApp();
  const { addToast } = useToast();
  const canDelete = usePermission('clients.delete');

  const clients = useMemo(() => clientService.getClients(), []);
  const cMap = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c.name])), [clients]);

  const [selectedClient, setSelectedClient] = useState(clients[0]?.id || '');
  const [selectedAy, setSelectedAy] = useState(assessmentYear);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Form 16');
  const [search, setSearch] = useState('');
  const [uploadStatuses, setUploadStatuses] = useState([]);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [tick, setTick] = useState(0);

  const usage = useMemo(() => documentService.getStorageUsage(), [tick]);
  const docs = useMemo(
    () =>
      documentService.getDocuments({
        clientId: selectedClient || undefined,
        ay: selectedAy || undefined,
        category: selectedCategory || undefined,
        search,
      }),
    [selectedClient, selectedAy, selectedCategory, search, tick]
  );

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const results = [];
    for (const file of files) {
      try {
        await documentService.uploadDocument({
          file,
          clientId: selectedClient || null,
          ay: selectedAy || assessmentYear,
          category: uploadCategory,
        });
        results.push({ name: file.name, ok: true, message: 'Uploaded (100%)' });
      } catch (err) {
        results.push({ name: file.name, ok: false, message: err.message });
      }
    }
    setUploadStatuses(results);
    setTick((t) => t + 1);
  };

  const handlePreview = async (doc) => {
    try {
      const blob = await documentService.getDocumentBlob(doc.id);
      if (!blob) {
        addToast({ type: 'warning', title: 'Blob unavailable' });
        return;
      }
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewDoc(doc);
    } catch (err) {
      addToast({ type: 'danger', title: 'Preview Error', message: err.message });
    }
  };

  const handleDownload = async (doc) => {
    const blob = await documentService.getDocumentBlob(doc.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await documentService.deleteDocument(deleteTarget.id);
      setDeleteTarget(null);
      setTick((t) => t + 1);
      addToast({ type: 'info', title: 'Document deleted' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Delete Failed', message: err.message });
    }
  };

  const pct = Math.min(100, Math.round((usage.usedBytes / Math.max(1, usage.limitBytes)) * 100));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documents Vault"
        subtitle="IndexedDB-backed client documents and auto-saved generated PDFs"
      />

      {/* Storage Usage Bar */}
      <Card>
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="font-medium text-text">
              Storage Usage ({usage.plan} Plan)
            </span>
            <span className="font-mono text-muted">
              {formatBytes(usage.usedBytes)} / {formatBytes(usage.limitBytes)} ({pct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-border">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </Card>

      {/* Drag & Drop Multi-Upload */}
      <Card title="Upload Documents (PDF, JPG, PNG, XLSX, CSV • Max 5 MB)">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
          <Select
            label="Category"
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value)}
            options={documentService.DOCUMENT_CATEGORIES}
          />
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFiles(e.dataTransfer.files);
            }}
            className="sm:col-span-2 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-bg/60 p-4 text-center"
          >
            <Upload className="mb-1 h-5 w-5 text-primary" />
            <label className="text-xs font-medium text-primary hover:underline cursor-pointer">
              Drag &amp; drop files here or click to browse
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.xlsx,.csv"
                onChange={(e) => handleFiles(e.target.files)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {uploadStatuses.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs">
            {uploadStatuses.map((s, i) => (
              <li
                key={i}
                className={`rounded px-2.5 py-1 ${
                  s.ok ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
                }`}
              >
                {s.name}: {s.message}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Folder-like View: Client -> AY -> Category */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedAy}
            onChange={(e) => setSelectedAy(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All AYs</option>
            {assessmentYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All Categories</option>
            {documentService.DOCUMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename..."
              className="h-9 w-full rounded border border-border bg-bg pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </Card>

      <Card noPadding>
        {docs.length === 0 ? (
          <div className="flex flex-col items-center p-8 text-center text-xs text-muted">
            <FolderOpen className="mb-2 h-8 w-8 opacity-50" />
            No documents in this folder.
          </div>
        ) : (
          <ul className="divide-y divide-border text-xs">
            {docs.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  <FileText className="h-4 w-4 text-primary shrink-0" />
                  <div>
                    <p className="font-medium text-text">{doc.name}</p>
                    <p className="text-[11px] text-muted">
                      {cMap[doc.clientId] || 'Firm'} / {doc.ay} / {doc.category} •{' '}
                      <span className="font-mono">{formatBytes(doc.size)}</span> • {doc.source}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => handlePreview(doc)}>
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDownload(doc)}>
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  {canDelete && (
                    <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(doc)}>
                      <Trash2 className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Preview Modal */}
      <Modal
        isOpen={Boolean(previewDoc)}
        onClose={() => {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl('');
          setPreviewDoc(null);
        }}
        title={previewDoc?.name || 'Document Preview'}
        size="lg"
      >
        {previewUrl && previewDoc?.type?.startsWith('image/') ? (
          <img src={previewUrl} alt={previewDoc.name} className="max-h-[65vh] mx-auto rounded" />
        ) : previewUrl ? (
          <embed src={previewUrl} type="application/pdf" className="h-[65vh] w-full rounded" />
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Document"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">
          Permanently delete <strong>{deleteTarget?.name}</strong>? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
