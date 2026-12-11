import { useMemo, useState } from 'react';
import { Check, DownloadCloud, FileSpreadsheet, FileText, History } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToast } from '../../../contexts/ToastContext';
import {
  applySelectedDiffs,
  fetchPortalSourceDiffs,
  getPreviousYearDiffs,
} from '../../../services/import/importService';
import * as returnService from '../../../services/returnService';
import CapitalGainsImportModal from './CapitalGainsImportModal';
import Form16ImportModal from './Form16ImportModal';

export default function ImportStepPanel({
  ret,
  client,
  currentData,
  isReadOnly,
  onApplyImport,
}) {
  const { addToast } = useToast();
  const [loadingSource, setLoadingSource] = useState('');
  const [diffPreview, setDiffPreview] = useState(null); // { sourceKey, sourceLabel, portalCachePatch, diffs }
  const [form16Open, setForm16Open] = useState(false);
  const [cgOpen, setCgOpen] = useState(false);

  const prevReturns = useMemo(() => {
    if (!client) return [];
    return returnService
      .getReturns({ clientId: client.id })
      .filter((r) => r.id !== ret.id && r.ay !== ret.ay);
  }, [client, ret.id, ret.ay]);

  const handlePortalFetch = async (sourceKey, sourceLabel) => {
    setLoadingSource(sourceKey);
    try {
      const { raw, diffs } = await fetchPortalSourceDiffs(sourceKey, ret, client);
      const cacheKey = sourceKey === '26as' ? 'f26as' : sourceKey;
      setDiffPreview({
        sourceKey,
        sourceLabel,
        portalCachePatch: { [cacheKey]: raw },
        diffs,
      });
    } catch (err) {
      addToast({ type: 'danger', title: `${sourceLabel} Fetch Failed`, message: err.message });
    } finally {
      setLoadingSource('');
    }
  };

  const handlePrevReturnImport = (prevRet) => {
    const diffs = getPreviousYearDiffs(ret, prevRet.data);
    setDiffPreview({
      sourceKey: 'previousReturn',
      sourceLabel: `Previous Return (${prevRet.ay})`,
      portalCachePatch: {},
      extraPatch: {
        carryForwardLosses: prevRet.carryForwardLosses || [
          { ay: prevRet.ay, head: 'Short-Term Capital Loss', amount: 18500 },
        ],
      },
      diffs,
    });
  };

  const handleApplyDiffs = () => {
    if (!diffPreview) return;
    const nextData = applySelectedDiffs(currentData, diffPreview.diffs);
    onApplyImport(
      nextData,
      diffPreview.sourceKey,
      diffPreview.sourceLabel,
      diffPreview.extraPatch || {},
      diffPreview.portalCachePatch || {}
    );
    setDiffPreview(null);
    addToast({ type: 'success', title: `Applied ${diffPreview.sourceLabel}` });
  };

  const imports = ret.imports || {};
  const sources = [
    { key: 'prefill', label: 'Portal Prefill', action: () => handlePortalFetch('prefill', 'Portal Prefill') },
    { key: 'ais', label: 'AIS (Annual Information Statement)', action: () => handlePortalFetch('ais', 'AIS') },
    { key: 'tis', label: 'TIS (Taxpayer Information Summary)', action: () => handlePortalFetch('tis', 'TIS') },
    { key: '26as', label: 'Form 26AS (TDS & Tax Payments)', action: () => handlePortalFetch('26as', 'Form 26AS') },
    { key: 'form16', label: 'Form 16 (PDF Parser)', action: () => setForm16Open(true), icon: FileText },
    { key: 'capitalGains', label: 'Capital Gains Statement (CSV/XLSX)', action: () => setCgOpen(true), icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-4 text-xs">
      <div className="space-y-2">
        {sources.map((src) => {
          const Icon = src.icon || DownloadCloud;
          const lastAt = imports[src.key];
          return (
            <div
              key={src.key}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-bg/50 px-3 py-2.5"
            >
              <div>
                <p className="font-medium text-text">{src.label}</p>
                <p className="text-[11px] text-muted">
                  {lastAt ? `Last imported: ${new Date(lastAt).toLocaleString('en-IN')}` : 'Not imported yet'}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={isReadOnly}
                loading={loadingSource === src.key}
                onClick={src.action}
              >
                <Icon className="h-3.5 w-3.5" />
                {src.key === 'form16' || src.key === 'capitalGains' ? 'Upload / Pick' : 'Fetch'}
              </Button>
            </div>
          );
        })}

        {/* Previous Year Return */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-bg/50 px-3 py-2.5">
          <div>
            <p className="font-medium text-text">Previous Year Return</p>
            <p className="text-[11px] text-muted">
              {prevReturns.length > 0
                ? `${prevReturns.length} prior AY return(s) available`
                : 'No prior AY return in Finxora'}
            </p>
          </div>
          {prevReturns.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={isReadOnly}
              onClick={() => handlePrevReturnImport(prevReturns[0])}
            >
              <History className="h-3.5 w-3.5" />
              Import {prevReturns[0].ay}
            </Button>
          )}
        </div>
      </div>

      {/* Preview Diff Modal */}
      <Modal
        isOpen={Boolean(diffPreview)}
        onClose={() => setDiffPreview(null)}
        title={`Preview Import: ${diffPreview?.sourceLabel}`}
        subtitle="Only ticked rows will update the return; unticked values remain untouched"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDiffPreview(null)}>
              Cancel
            </Button>
            <Button onClick={handleApplyDiffs}>
              <Check className="h-3.5 w-3.5" />
              Apply Selected
            </Button>
          </>
        }
      >
        {diffPreview && (
          <div className="overflow-auto rounded border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-bg text-muted">
                <tr>
                  <th className="px-3 py-2">Apply</th>
                  <th className="px-3 py-2">Field</th>
                  <th className="px-3 py-2 text-right">Current Value</th>
                  <th className="px-3 py-2 text-right">Imported Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {diffPreview.diffs.map((row, idx) => (
                  <tr key={row.path}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={row.checked}
                        onChange={(e) =>
                          setDiffPreview((prev) => ({
                            ...prev,
                            diffs: prev.diffs.map((r, i) =>
                              i === idx ? { ...r, checked: e.target.checked } : r
                            ),
                          }))
                        }
                        className="accent-primary"
                      />
                    </td>
                    <td className="px-3 py-2 font-medium text-text">{row.label}</td>
                    <td className="px-3 py-2 text-right font-mono text-muted">
                      {typeof row.currentValue === 'object' ? 'Schedule' : String(row.currentValue)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-primary">
                      {typeof row.importedValue === 'object' ? 'Schedule' : String(row.importedValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <Form16ImportModal
        isOpen={form16Open}
        onClose={() => setForm16Open(false)}
        ret={ret}
        client={client}
        currentData={currentData}
        onApply={onApplyImport}
      />

      <CapitalGainsImportModal
        isOpen={cgOpen}
        onClose={() => setCgOpen(false)}
        currentData={currentData}
        onApply={onApplyImport}
      />
    </div>
  );
}
