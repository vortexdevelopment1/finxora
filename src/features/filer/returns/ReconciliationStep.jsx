import { useMemo, useState } from 'react';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { computeReconciliation } from '../../../services/import/reconciliation';

export default function ReconciliationStep({
  ret,
  currentData,
  isReadOnly,
  onUseAisValue,
  onMarkExplained,
}) {
  const [explainKey, setExplainKey] = useState(null);
  const [note, setNote] = useState('');

  const rec = useMemo(
    () => computeReconciliation(currentData, ret.portalData, ret.reconciliationExplanations),
    [currentData, ret.portalData, ret.reconciliationExplanations]
  );

  const hasPortalData = Boolean(ret.portalData?.ais || ret.portalData?.f26as);

  const handleSaveExplain = (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    onMarkExplained(explainKey, note.trim());
    setExplainKey(null);
    setNote('');
  };

  return (
    <div className="space-y-4 text-xs">
      {!hasPortalData && (
        <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-warning">
          Fetch <strong>AIS</strong> and <strong>Form 26AS</strong> from the Import step to reconcile
          income and TDS figures.
        </div>
      )}

      <div className="overflow-auto rounded-md border border-border">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-border bg-bg text-muted">
            <tr>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2 text-right">AIS</th>
              <th className="px-3 py-2 text-right">26AS</th>
              <th className="px-3 py-2 text-right">In Return</th>
              <th className="px-3 py-2 text-right">Diff</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rec.rows.map((r) => {
              const cls =
                r.status === 'Matched'
                  ? 'bg-success/12 text-success'
                  : r.explanation
                    ? 'bg-info/12 text-info'
                    : 'bg-danger/12 text-danger';
              return (
                <tr key={r.key}>
                  <td className="px-3 py-2 font-medium text-text">
                    {r.label}
                    {r.explanation && (
                      <p className="text-[10px] text-muted">Note: {r.explanation}</p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={r.aisValue} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={r.as26Value} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={r.returnValue} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={r.difference} showSign />
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${cls}`}>
                      {r.explanation && r.status !== 'Matched' ? 'Explained' : r.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {!isReadOnly && r.status !== 'Matched' && (
                      <div className="inline-flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onUseAisValue(r.path, r.referenceValue)}
                        >
                          Use AIS
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setExplainKey(r.key);
                            setNote(r.explanation || '');
                          }}
                        >
                          Explain
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rec.deductorTds.length > 0 && (
        <div className="space-y-1.5">
          <p className="font-semibold text-muted">Form 26AS Deductor-wise TDS</p>
          <div className="rounded border border-border divide-y divide-border">
            {rec.deductorTds.map((d, i) => (
              <div key={i} className="flex justify-between px-3 py-2">
                <span>
                  {d.name} (<span className="font-mono">{d.tan}</span> • Sec {d.section})
                </span>
                <Amount value={d.tdsDeducted} />
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(explainKey)}
        onClose={() => setExplainKey(null)}
        title="Mark Reconciliation Mismatch as Explained"
        size="sm"
      >
        <form onSubmit={handleSaveExplain} className="space-y-3">
          <textarea
            rows={3}
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. AIS feedback submitted – duplicate entry"
            className="w-full rounded border border-border bg-bg p-2.5 text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setExplainKey(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Note</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
