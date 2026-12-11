import { useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { Download, Upload } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';

const TEMPLATE_CSV =
  'name,pan,status,mobile,email,group,state,pin\n' +
  'Ananya Gupta,ABCPG1122K,Individual,9820012345,ananya@example.in,Gupta Family,Maharashtra,400001\n' +
  'Verma Traders LLP,AABFV3344M,LLP,9820054321,verma@example.in,Retail Traders,Delhi,110001\n';

function downloadCsv(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BulkUploadModal({ isOpen, onClose, onImported }) {
  const { addToast } = useToast();
  const [preview, setPreview] = useState(null);
  const [importing, setImporting] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      let rows = [];
      if (file.name.toLowerCase().endsWith('.csv')) {
        rows = await new Promise((resolve, reject) => {
          Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (res) => resolve(res.data),
            error: reject,
          });
        });
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(sheet);
      }

      const result = clientService.validateBulkRows(rows);
      setPreview(result);
    } catch (err) {
      addToast({ type: 'danger', title: 'Parse Failed', message: err.message });
    }
  };

  const handleImportValid = async () => {
    if (!preview?.validRows?.length) return;
    setImporting(true);
    try {
      const created = await clientService.importBulkClients(preview.validRows);
      addToast({
        type: 'success',
        title: `Imported ${created.length} clients`,
      });
      onImported?.();
      setPreview(null);
      onClose();
    } catch (err) {
      addToast({ type: 'danger', title: 'Import Blocked', message: err.message });
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadErrors = () => {
    if (!preview?.invalidRows?.length) return;
    const csv = Papa.unparse(
      preview.invalidRows.map((r) => ({
        row: r.rowNumber,
        name: r.name,
        pan: r.pan,
        status: r.status,
        reason: r.reason,
      }))
    );
    downloadCsv('finxora-client-import-errors.csv', csv);
  };

  const combinedRows = preview
    ? [
        ...preview.validRows.map((r) => ({ ...r, isValid: true })),
        ...preview.invalidRows.map((r) => ({ ...r, isValid: false })),
      ].sort((a, b) => a.rowNumber - b.rowNumber)
    : [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setPreview(null);
        onClose();
      }}
      title="Bulk Upload Clients (CSV / Excel)"
      subtitle="Validate PAN format, entity status, and duplicates before importing"
      size="lg"
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              setPreview(null);
              onClose();
            }}
          >
            Close
          </Button>
          {preview?.invalidRows?.length > 0 && (
            <Button variant="outline" onClick={handleDownloadErrors}>
              <Download className="h-3.5 w-3.5" />
              Download Error CSV ({preview.invalidRows.length})
            </Button>
          )}
          <Button
            disabled={!preview?.validRows?.length}
            loading={importing}
            onClick={handleImportValid}
          >
            Import Valid Rows ({preview?.validRows?.length || 0})
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-bg p-3">
          <label className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text hover:bg-primary-soft cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-primary" />
            <span>Choose CSV or XLSX file</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadCsv('finxora-clients-template.csv', TEMPLATE_CSV)}
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV Template
          </Button>
        </div>

        {preview && (
          <div className="space-y-2">
            <div className="flex items-center gap-4 text-xs">
              <span className="text-success font-medium">
                Valid: {preview.validRows.length}
              </span>
              <span className="text-danger font-medium">
                Invalid: {preview.invalidRows.length}
              </span>
            </div>

            <div className="max-h-72 overflow-auto rounded-md border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-border bg-bg text-muted">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">PAN</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {combinedRows.map((row) => (
                    <tr
                      key={`${row.rowNumber}-${row.pan}`}
                      className={row.isValid ? 'bg-surface' : 'bg-danger/10 text-danger'}
                    >
                      <td className="px-3 py-2 font-mono">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium">{row.name || '—'}</td>
                      <td className="px-3 py-2 font-mono">{row.pan || '—'}</td>
                      <td className="px-3 py-2">{row.status}</td>
                      <td className="px-3 py-2">{row.isValid ? 'Ready' : row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
