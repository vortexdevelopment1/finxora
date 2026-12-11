import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToast } from '../../../contexts/ToastContext';
import {
  CAPITAL_GAINS_TEMPLATE_CSV,
  parseCapitalGainsFile,
} from '../../../services/import/capitalGains';

export default function CapitalGainsImportModal({ isOpen, onClose, currentData, onApply }) {
  const { addToast } = useToast();
  const [parsed, setParsed] = useState(null);

  const downloadTemplate = () => {
    const blob = new Blob([CAPITAL_GAINS_TEMPLATE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'finxora-capital-gains-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await parseCapitalGainsFile(file);
      setParsed(res);
    } catch (err) {
      addToast({ type: 'danger', title: 'Parse Failed', message: err.message });
    }
  };

  const handleApply = () => {
    if (!parsed) return;
    const nextData = {
      ...currentData,
      capitalGains: parsed.summary,
    };
    onApply(nextData, 'capitalGains', 'Capital Gains Statement', {
      capitalGainsItems: parsed.items,
    });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Import Capital Gains Statement" size="lg">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-bg p-3">
          <label className="inline-flex items-center gap-2 rounded border border-border bg-surface px-3 py-1.5 font-medium text-primary hover:bg-primary-soft cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Broker / MF Statement (CSV / XLSX)</span>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} className="hidden" />
          </label>
          <Button size="sm" variant="outline" onClick={downloadTemplate}>
            <Download className="h-3.5 w-3.5" />
            Download Template
          </Button>
        </div>

        {parsed && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded border border-border bg-bg p-2">
                <span className="text-muted block">STCG 111A</span>
                <Amount value={parsed.summary.stcg111A} />
              </div>
              <div className="rounded border border-border bg-bg p-2">
                <span className="text-muted block">LTCG 112A</span>
                <Amount value={parsed.summary.ltcg112A} />
              </div>
              <div className="rounded border border-border bg-bg p-2">
                <span className="text-muted block">STCG Other (Slab)</span>
                <Amount value={parsed.summary.stcgOther} />
              </div>
              <div className="rounded border border-border bg-bg p-2">
                <span className="text-muted block">LTCG Other</span>
                <Amount value={parsed.summary.ltcg112Other} />
              </div>
            </div>

            <div className="max-h-64 overflow-auto rounded border border-border">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 border-b border-border bg-bg text-muted">
                  <tr>
                    <th className="px-3 py-2">Asset</th>
                    <th className="px-3 py-2">Buy → Sell</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">Gain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parsed.items.map((it, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-medium">
                        {it.name || it.isin}{' '}
                        {it.grandfathered && (
                          <span className="rounded bg-primary-soft px-1 py-0.5 text-[10px] text-primary">
                            Grandfathered
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-muted">
                        {it.buyDate} → {it.sellDate}
                      </td>
                      <td className="px-3 py-2 font-mono">{it.category}</td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={it.gain} />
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
              <Button onClick={handleApply}>Apply Totals to Return</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
