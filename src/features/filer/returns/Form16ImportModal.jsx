import { useMemo, useState } from 'react';
import { AlertTriangle, FileText, Upload } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToast } from '../../../contexts/ToastContext';
import * as documentService from '../../../services/documentService';
import { extractForm16FromPdf } from '../../../services/import/form16Parser';
import { applySelectedDiffs, buildDiffPreview } from '../../../services/import/importService';

export default function Form16ImportModal({
  isOpen,
  onClose,
  ret,
  client,
  currentData,
  onApply,
}) {
  const { addToast } = useToast();
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState(null);
  const [editableFields, setEditableFields] = useState([]);

  const savedForm16s = useMemo(
    () =>
      client
        ? documentService.getDocuments({ clientId: client.id, category: 'Form 16' })
        : [],
    [client, isOpen]
  );

  const loadFromBlob = async (blob) => {
    setParsing(true);
    try {
      const res = await extractForm16FromPdf(blob);
      setParsed(res);
      setEditableFields(
        res.fields.filter((f) => f.path).map((f) => ({ ...f, checked: f.confidence === 'Found' }))
      );
    } catch (err) {
      addToast({ type: 'danger', title: 'Form 16 Parse Failed', message: err.message });
    } finally {
      setParsing(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await documentService.uploadDocument({
        file,
        clientId: client?.id,
        ay: ret?.ay,
        category: 'Form 16',
      });
      await loadFromBlob(file);
      addToast({ type: 'success', title: 'Form 16 saved to Documents & parsed' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Upload Failed', message: err.message });
    }
  };

  const handlePickExisting = async (doc) => {
    const blob = await documentService.getDocumentBlob(doc.id);
    if (blob) await loadFromBlob(blob);
  };

  const handleApply = () => {
    const diffs = buildDiffPreview(
      currentData,
      editableFields.map((f) => ({ path: f.path, label: f.label, value: Number(f.value) || 0 }))
    ).map((d, idx) => ({ ...d, checked: editableFields[idx].checked }));

    const nextData = applySelectedDiffs(currentData, diffs);
    onApply(nextData, 'form16', 'Form 16 PDF');
    onClose();
  };

  const panMismatch =
    parsed?.employeePan && client?.pan && parsed.employeePan !== client.pan.toUpperCase();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Import Form 16 (Part B)" size="lg">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-bg p-3">
          <label className="inline-flex items-center gap-2 rounded border border-border bg-surface px-3 py-1.5 font-medium text-primary hover:bg-primary-soft cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>{parsing ? 'Extracting...' : 'Upload Form 16 PDF'}</span>
            <input type="file" accept=".pdf" onChange={handleUpload} className="hidden" />
          </label>

          {savedForm16s.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted">Or pick saved:</span>
              {savedForm16s.map((doc) => (
                <Button
                  key={doc.id}
                  size="sm"
                  variant="outline"
                  onClick={() => handlePickExisting(doc)}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {doc.name}
                </Button>
              ))}
            </div>
          )}
        </div>

        {panMismatch && (
          <div className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              PAN mismatch: Form 16 has <strong className="font-mono">{parsed.employeePan}</strong>,
              client PAN is <strong className="font-mono">{client.pan}</strong>.
            </span>
          </div>
        )}

        {parsed && (
          <>
            <div className="rounded border border-border bg-bg/50 px-3 py-2 flex flex-wrap gap-4">
              <span>Employer: <strong>{parsed.employerName || 'Not found'}</strong></span>
              <span>TAN: <strong className="font-mono">{parsed.employerTan || 'Not found'}</strong></span>
              <span>Employee PAN: <strong className="font-mono">{parsed.employeePan || 'Not found'}</strong></span>
            </div>

            <div className="max-h-72 overflow-auto rounded border border-border">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 border-b border-border bg-bg text-muted">
                  <tr>
                    <th className="px-3 py-2">Apply</th>
                    <th className="px-3 py-2">Field</th>
                    <th className="px-3 py-2">Confidence</th>
                    <th className="px-3 py-2 text-right">Extracted Value (Editable)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {editableFields.map((f, idx) => (
                    <tr key={f.key}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={f.checked}
                          onChange={(e) =>
                            setEditableFields((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, checked: e.target.checked } : x))
                            )
                          }
                          className="accent-primary"
                        />
                      </td>
                      <td className="px-3 py-2 font-medium text-text">{f.label}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            f.confidence === 'Found'
                              ? 'bg-success/12 text-success'
                              : 'bg-warning/12 text-warning'
                          }`}
                        >
                          {f.confidence}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          value={f.value}
                          onChange={(e) =>
                            setEditableFields((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, value: Number(e.target.value) || 0 } : x
                              )
                            )
                          }
                          className="h-7 w-28 rounded border border-border bg-bg px-2 text-right font-mono text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={handleApply}>Apply Selected to Return</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
