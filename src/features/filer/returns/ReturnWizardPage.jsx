import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  HelpCircle,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import Can from '../../../components/common/Can';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PAN from '../../../components/ui/PAN';
import Select from '../../../components/ui/Select';
import StatusBadge from '../../../components/ui/StatusBadge';
import { ROLES } from '../../../constants/permissions';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as filingService from '../../../services/filingService';
import { runPreFilingChecks } from '../../../services/filingChecks';
import { buildItrJson, validateItrJsonSchema } from '../../../services/itrJson';
import { recordImportMetadata } from '../../../services/import/importService';
import { computeReconciliation } from '../../../services/import/reconciliation';
import * as notificationService from '../../../services/notificationService';
import * as returnService from '../../../services/returnService';
import { validateReturn } from '../../../services/validation/validateReturn';
import { compareRegimes } from '../../../taxEngine/compute';
import { downloadComputationPdf } from '../tax/computationPdf';
import EVerifyModal from './EVerifyModal';
import ImportStepPanel from './ImportStepPanel';
import Intimation143Modal from './Intimation143Modal';
import { downloadItrVPdf } from './itrVPdf';
import ReconciliationStep from './ReconciliationStep';
import SendToClientModal from './SendToClientModal';
import TaskModal from '../tasks/TaskModal';

function getStepsForForm(itrForm) {
  if (['ITR-5', 'ITR-6', 'ITR-7'].includes(itrForm)) {
    return [
      { id: 'import', label: 'Import Data' },
      { id: 'personal', label: 'Entity Info' },
      { id: 'business', label: 'P&L Summary (Demo)' },
      { id: 'taxes', label: 'Taxes Paid' },
      { id: 'bank', label: 'Bank & Refund' },
      { id: 'reconciliation', label: 'Reconciliation' },
      { id: 'summary', label: 'Summary' },
    ];
  }

  const all = [
    { id: 'import', label: 'Import Data' },
    { id: 'personal', label: 'Personal Info' },
    { id: 'salary', label: 'Salary' },
    { id: 'hp', label: 'House Property' },
    { id: 'business', label: 'Business / Profession' },
    { id: 'cg', label: 'Capital Gains' },
    { id: 'other', label: 'Other Sources' },
    { id: 'deductions', label: 'Deductions' },
    { id: 'taxes', label: 'Taxes Paid' },
    { id: 'bank', label: 'Bank & Refund' },
    { id: 'reconciliation', label: 'Reconciliation' },
    { id: 'summary', label: 'Summary' },
  ];

  if (itrForm === 'ITR-1') {
    return all.filter((s) => !['business', 'cg'].includes(s.id));
  }
  if (itrForm === 'ITR-2') {
    return all.filter((s) => s.id !== 'business');
  }
  if (itrForm === 'ITR-4') {
    return all.filter((s) => s.id !== 'cg');
  }
  return all;
}

function HelpTip({ text }) {
  return (
    <span className="inline-flex items-center text-muted" title={text}>
      <HelpCircle className="h-3.5 w-3.5" />
    </span>
  );
}

function NumInput({ label, help, value, onChange, disabled }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-medium text-text">{label}</span>
        {help && <HelpTip text={help} />}
      </div>
      <Input
        type="number"
        min={0}
        disabled={disabled}
        value={value === 0 ? '' : value}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        placeholder="0"
        className="font-mono"
      />
    </div>
  );
}

export default function ReturnWizardPage() {
  const { id } = useParams();
  const { session } = useAuth();
  const { addToast } = useToast();

  const [ret, setRet] = useState(() => returnService.getReturnById(id));
  const [client, setClient] = useState(() =>
    ret ? clientService.getClientById(ret.clientId) : null
  );
  const [data, setData] = useState(() => ret?.data || null);
  const [regime, setRegime] = useState(() => ret?.regime || 'auto');
  const [debouncedData, setDebouncedData] = useState(data);

  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(() => (ret ? Date.now() : null));
  const [savedAgoLabel, setSavedAgoLabel] = useState('Saved just now');

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [commentModal, setCommentModal] = useState({ open: false, mode: null });
  const [workflowComment, setWorkflowComment] = useState('');

  const [fileModalOpen, setFileModalOpen] = useState(false);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [filingBusy, setFilingBusy] = useState(false);
  const [filingAttemptMsg, setFilingAttemptMsg] = useState('');
  const [everifyOpen, setEverifyOpen] = useState(false);
  const [intimationOpen, setIntimationOpen] = useState(false);
  const [intimationData, setIntimationData] = useState(ret?.intimation143_1 || null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [sendClientOpen, setSendClientOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [warningsReviewed, setWarningsReviewed] = useState(false);

  const formAreaRef = useRef(null);

  const reloadReturn = useCallback(() => {
    const fresh = returnService.getReturnById(id);
    setRet(fresh);
    if (fresh) {
      setClient(clientService.getClientById(fresh.clientId));
    }
  }, [id]);

  // Acquire lock on mount and release on unmount
  useEffect(() => {
    if (!id) return;
    const locked = returnService.acquireLock(id);
    if (locked) setRet(locked);
    return () => {
      returnService.releaseLock(id);
    };
  }, [id]);

  // Cross-tab lock sync via browser storage event
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'finxora_returns') {
        reloadReturn();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [reloadReturn]);

  // Debounced live tax calculation
  useEffect(() => {
    if (!data) return;
    const t = setTimeout(() => setDebouncedData(data), 180);
    return () => clearTimeout(t);
  }, [data]);

  const lockedByOther = returnService.isLockActive(ret, session?.userId);
  const statusReadOnly = returnService.isReturnReadOnly(ret);
  const isReadOnly = statusReadOnly || lockedByOther;

  const handleSave = useCallback(
    (silent = false) => {
      if (!ret || isReadOnly || !data) return;
      try {
        const updated = returnService.saveReturnData(ret.id, { data, regime });
        setRet(updated);
        setDirty(false);
        setLastSavedAt(Date.now());
        if (!silent) {
          addToast({ type: 'success', title: 'Return Saved' });
        }
      } catch (err) {
        if (!silent) {
          addToast({ type: 'danger', title: 'Save Failed', message: err.message });
        }
      }
    },
    [ret, isReadOnly, data, regime, addToast]
  );

  // Autosave every 5s when dirty
  useEffect(() => {
    if (!dirty || isReadOnly) return;
    const timer = setInterval(() => {
      handleSave(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [dirty, isReadOnly, handleSave]);

  // Update "Saved Xs ago" indicator
  useEffect(() => {
    if (!lastSavedAt) return;
    const updateLabel = () => {
      if (dirty) {
        setSavedAgoLabel('Unsaved changes...');
        return;
      }
      const secs = Math.max(0, Math.floor((Date.now() - lastSavedAt) / 1000));
      setSavedAgoLabel(secs < 5 ? 'Saved just now' : `Saved ${secs}s ago`);
    };
    updateLabel();
    const timer = setInterval(updateLabel, 2000);
    return () => clearInterval(timer);
  }, [lastSavedAt, dirty]);

  const steps = useMemo(() => getStepsForForm(ret?.itrForm || 'ITR-1'), [ret?.itrForm]);
  const activeStep = steps[activeStepIdx] || steps[0];

  // Keyboard shortcuts: Ctrl+S saves, Alt+ArrowRight next step
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave(false);
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveStepIdx((i) => Math.min(steps.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, steps.length]);

  const comparison = useMemo(
    () => (debouncedData ? compareRegimes(debouncedData) : null),
    [debouncedData]
  );

  const effectiveRegime =
    regime === 'auto' ? comparison?.recommended || 'new' : regime;

  const warnings = useMemo(() => {
    if (!data || !comparison) return [];
    const list = [];
    if (effectiveRegime === 'new' && (data.deductions?.c80C > 0 || data.deductions?.d80D_self > 0)) {
      list.push('Chapter VI-A deductions (80C / 80D) entered, but New Regime is active — they will be ignored.');
    }
    if (!client?.bankAccounts?.some((b) => b.isRefundAccount)) {
      list.push('No bank account is marked as Primary Refund Account in Client Master.');
    }
    if (comparison[effectiveRegime].grossTotalIncome === 0) {
      list.push('Gross Total Income is ₹0. Verify income schedules before submitting.');
    }
    return list;
  }, [data, comparison, effectiveRegime, client]);

  const validationResult = useMemo(
    () => (ret && data ? validateReturn({ ...ret, data, regime }, client) : { isValid: true, errors: [], warnings: [], byStep: {} }),
    [ret, data, regime, client]
  );

  const recMismatchCount = useMemo(
    () =>
      ret?.portalData?.ais || ret?.portalData?.f26as
        ? computeReconciliation(data, ret.portalData, ret.reconciliationExplanations).unexplainedCount
        : 0,
    [data, ret?.portalData, ret?.reconciliationExplanations]
  );

  const schemaResult = useMemo(() => {
    if (!ret || !data || !client) return { valid: true, errors: [] };
    return validateItrJsonSchema(buildItrJson({ ...ret, data, regime }, client));
  }, [ret, data, regime, client]);

  const handleApplyImport = (nextData, sourceKey, sourceLabel, extraPatch = {}, portalCachePatch = {}) => {
    setData(nextData);
    setDirty(true);
    const updated = recordImportMetadata(ret.id, {
      sourceKey,
      sourceLabel,
      portalCachePatch,
      extraPatch,
    });
    if (updated) {
      setRet({ ...updated, data: nextData });
    }
  };

  const handleJumpToStep = (stepId) => {
    const idx = steps.findIndex((s) => s.id === stepId);
    if (idx >= 0) setActiveStepIdx(idx);
  };

  const preFilingChecks = useMemo(
    () => (fileModalOpen && ret ? runPreFilingChecks(ret, client) : { canFile: false, errors: [], warnings: [] }),
    [fileModalOpen, ret, client]
  );

  if (!ret || !data) {
    return (
      <EmptyState
        title="Return not found"
        description="This return does not exist or belongs to another firm."
        action={
          <Link to={ROUTES.FILER.RETURNS}>
            <Button size="sm" variant="outline">
              Back to Returns
            </Button>
          </Link>
        }
      />
    );
  }

  const updateField = (section, key, val) => {
    setData((prev) => ({ ...prev, [section]: { ...prev[section], [key]: val } }));
    setDirty(true);
  };

  const handleEnterNextField = (e) => {
    if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
    const focusables = Array.from(
      formAreaRef.current?.querySelectorAll('input:not([disabled]), select:not([disabled])') || []
    );
    const idx = focusables.indexOf(e.target);
    if (idx >= 0 && idx < focusables.length - 1) {
      e.preventDefault();
      focusables[idx + 1].focus();
    }
  };

  const handleSubmitReview = () => {
    try {
      if (dirty) handleSave(true);
      const updated = returnService.submitForReview(ret.id);
      setRet(updated);
      addToast({ type: 'success', title: 'Submitted for Review' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleApprove = () => {
    try {
      const updated = returnService.approveReturn(ret.id);
      setRet(updated);
      addToast({ type: 'success', title: 'Return Approved' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleWorkflowCommentSubmit = (e) => {
    e.preventDefault();
    try {
      const updated =
        commentModal.mode === 'sendBack'
          ? returnService.sendBackToDraft(ret.id, workflowComment)
          : returnService.reopenReturn(ret.id, workflowComment);
      setRet(updated);
      setCommentModal({ open: false, mode: null });
      setWorkflowComment('');
      addToast({ type: 'info', title: 'Return moved back to Draft' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Required', message: err.message });
    }
  };

  const handleAddComment = (e) => {
    e.preventDefault();
    try {
      const updated = returnService.addComment(ret.id, newComment);
      setRet(updated);
      setNewComment('');
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleTakeOver = () => {
    try {
      const updated = returnService.takeOverLock(ret.id);
      setRet(updated);
      addToast({ type: 'info', title: 'Lock taken over' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleConfirmFile = async () => {
    setFilingBusy(true);
    setFilingAttemptMsg('Submitting to ERI...');
    try {
      const updated = await filingService.fileSingleReturn(ret.id, {
        onAttempt: (attempt, max) => setFilingAttemptMsg(`Submitting to ERI (Attempt ${attempt}/${max})...`),
      });
      setRet(updated);
      setFileModalOpen(false);
      addToast({ type: 'success', title: 'Return Filed!', message: `Ack: ${updated.ackNumber}` });
    } catch (err) {
      reloadReturn();
      addToast({ type: 'danger', title: 'Filing Failed', message: err.message });
    } finally {
      setFilingBusy(false);
      setFilingAttemptMsg('');
    }
  };

  const handleRefreshStatus = async () => {
    setRefreshingStatus(true);
    try {
      const updated = await filingService.refreshReturnStatus(ret.id);
      setRet(updated);
      addToast({ type: 'info', title: 'Status Updated', message: updated.processingOutcome?.outcome || updated.status });
    } catch (err) {
      addToast({ type: 'danger', title: 'Refresh Failed', message: err.message });
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleOpenIntimation = async () => {
    try {
      const data143 = intimationData || (await filingService.fetchIntimation143_1(ret.id));
      setIntimationData(data143);
      setIntimationOpen(true);
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const returnNotifications = notificationService.list({ returnId: ret?.id });
  const daysLeftToVerify = filingService.getVerificationDaysLeft(ret);

  const isBasicEntity = ['ITR-5', 'ITR-6', 'ITR-7'].includes(ret.itrForm);

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-[var(--shadow-xs)]">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={ROUTES.FILER.RETURNS} className="text-muted hover:text-text">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="heading-card">{client?.name || 'Return Preparation'}</h1>
            {client && <PAN value={client.pan} />}
            <span className="rounded bg-primary-soft px-2 py-0.5 font-mono text-xs font-semibold text-primary">
              {ret.itrForm}
            </span>
            <span className="font-mono text-xs text-muted">{ret.ay}</span>
            <StatusBadge status={ret.status} />
          </div>
          <p className="text-[11px] text-muted">
            {savedAgoLabel} • Shortcuts: <kbd className="font-mono">Ctrl+S</kbd> save,{' '}
            <kbd className="font-mono">Alt+→</kbd> next step
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => handleJumpToStep('import')}>
            Import Data
          </Button>
          <Button size="sm" variant="outline" onClick={() => setTaskOpen(true)}>
            Create Task
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCommentsOpen(true)}>
            <MessageSquare className="h-3.5 w-3.5" />
            Comments ({ret.comments?.length || 0})
          </Button>

          {!isReadOnly && (
            <Button size="sm" variant="outline" onClick={() => handleSave(false)}>
              <Save className="h-3.5 w-3.5" />
              Save
            </Button>
          )}

          {ret.status === 'Draft' && !lockedByOther && (
            <Button size="sm" onClick={handleSubmitReview}>
              <Send className="h-3.5 w-3.5" />
              Submit for Review
            </Button>
          )}

          {ret.status === 'In Review' && (
            <Can permission="returns.approve">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCommentModal({ open: true, mode: 'sendBack' })}
              >
                Send Back
              </Button>
              <Button size="sm" onClick={handleApprove}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </Button>
            </Can>
          )}

          {ret.status === 'Approved' && session?.role === ROLES.OWNER && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCommentModal({ open: true, mode: 'reopen' })}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen
            </Button>
          )}

          {ret.status === 'Approved' && (
            <Can permission="returns.file">
              <Button size="sm" onClick={() => setFileModalOpen(true)}>
                <Send className="h-3.5 w-3.5" />
                {ret.filingError ? 'Retry Filing' : 'File Return'}
              </Button>
            </Can>
          )}

          {ret.status === 'Filed' && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadItrVPdf({
                    ret,
                    client,
                    taxSummary: comparison ? { comparison, activeRegime: effectiveRegime } : null,
                  })
                }
              >
                <Download className="h-3.5 w-3.5" />
                ITR-V
              </Button>
              <Button size="sm" onClick={() => setEverifyOpen(true)}>
                <ShieldCheck className="h-3.5 w-3.5" />
                E-Verify
              </Button>
            </>
          )}

          {ret.status === 'Verified' && (
            <Button size="sm" variant="outline" loading={refreshingStatus} onClick={handleRefreshStatus}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Status
            </Button>
          )}

          {['Filed', 'Verified', 'Processed'].includes(ret.status) && (
            <Button size="sm" variant="outline" onClick={() => setSendClientOpen(true)}>
              Send to Client
            </Button>
          )}

          {['Processed', 'Defective'].includes(ret.status) && (
            <Button size="sm" variant="outline" onClick={handleOpenIntimation}>
              View 143(1)
            </Button>
          )}
        </div>
      </div>

      {ret.filingError && ret.status === 'Approved' && (
        <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-xs text-danger">
          Last filing attempt failed: <strong>{ret.filingError}</strong>
        </div>
      )}

      {ret.status === 'Filed' && daysLeftToVerify !== null && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            daysLeftToVerify <= 5
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-warning/40 bg-warning/10 text-warning'
          }`}
        >
          Ack No: <span className="font-mono">{ret.ackNumber || '—'}</span> • Verify within{' '}
          <strong>{Math.max(0, daysLeftToVerify)} days</strong>
          {ret.physicalVerificationPending ? ' (Physical ITR-V by post pending)' : ''}.
        </div>
      )}

      {ret.processingOutcome && (
        <div className="rounded-lg border border-primary/35 bg-primary-soft px-4 py-2.5 text-xs text-primary">
          <strong>CPC Outcome:</strong> {ret.processingOutcome.outcome}
          {ret.processingOutcome.refundAmount > 0 && (
            <span> • Refund ₹{ret.processingOutcome.refundAmount.toLocaleString('en-IN')}</span>
          )}
          {ret.processingOutcome.demandAmount > 0 && (
            <span> • Demand ₹{ret.processingOutcome.demandAmount.toLocaleString('en-IN')} ({ret.processingOutcome.demandReason})</span>
          )}
        </div>
      )}

      {/* Lock / Read-Only Banners */}
      {lockedByOther && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs text-warning">
          <div className="flex items-center gap-2 font-medium">
            <Lock className="h-4 w-4" />
            <span>
              Being edited by {ret.lockedByName} ({ret.lockedByRole}) since{' '}
              {new Date(ret.lockedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              . Opened in read-only mode.
            </span>
          </div>
          {session?.role === ROLES.OWNER && (
            <Button size="sm" variant="outline" onClick={handleTakeOver}>
              Take over
            </Button>
          )}
        </div>
      )}

      {statusReadOnly && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-xs text-muted">
          <Lock className="h-4 w-4 text-primary" />
          <span>
            This return is <strong>{ret.status}</strong> and is read-only.
          </span>
        </div>
      )}

      {isBasicEntity && (
        <div className="rounded-lg border border-info/30 bg-info/10 px-4 py-2.5 text-xs text-info">
          Demo-level Basic Support for <strong>{ret.itrForm}</strong> (P&amp;L summary and flat-rate tax computation).
        </div>
      )}

      {/* 3-Column Wizard Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Vertical Step List */}
        <aside className="lg:col-span-3">
          <Card noPadding>
            <ul className="divide-y divide-border">
              {steps.map((step, idx) => {
                const isActive = idx === activeStepIdx;
                const stepVal = validationResult.byStep[step.id];
                const hasErr = Boolean(stepVal?.errors?.length);
                const hasWarn = Boolean(stepVal?.warnings?.length) || (step.id === 'summary' && warnings.length > 0);
                const isComplete = idx < activeStepIdx;
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => setActiveStepIdx(idx)}
                      className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-primary-soft text-primary'
                          : 'text-text hover:bg-bg/70'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span>
                          {idx + 1}. {step.label}
                        </span>
                        {step.id === 'reconciliation' && recMismatchCount > 0 && (
                          <span className="rounded-full bg-danger/15 px-1.5 py-0.5 font-mono text-[10px] text-danger">
                            {recMismatchCount}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1">
                        {hasErr && <span className="h-2 w-2 rounded-full bg-danger" title="Has errors" />}
                        {!hasErr && hasWarn && <span className="h-2 w-2 rounded-full bg-warning" title="Has warnings" />}
                        {isComplete && !hasErr && !hasWarn && <Check className="h-3.5 w-3.5 text-success" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </aside>

        {/* Centre: Active Step Form */}
        <div className="lg:col-span-5" ref={formAreaRef} onKeyDown={handleEnterNextField}>
          <Card title={activeStep.label}>
            {activeStep.id === 'import' && (
              <ImportStepPanel
                ret={ret}
                client={client}
                currentData={data}
                isReadOnly={isReadOnly}
                onApplyImport={handleApplyImport}
              />
            )}

            {activeStep.id === 'reconciliation' && (
              <ReconciliationStep
                ret={ret}
                currentData={data}
                isReadOnly={isReadOnly}
                onUseAisValue={(path, val) => {
                  const [sec, key] = path.split('.');
                  updateField(sec, key, val);
                }}
                onMarkExplained={(key, noteText) => {
                  const updated = recordImportMetadata(ret.id, {
                    sourceKey: 'reconciliation',
                    sourceLabel: `Reconciliation note (${key})`,
                    extraPatch: {
                      reconciliationExplanations: {
                        ...(ret.reconciliationExplanations || {}),
                        [key]: noteText,
                      },
                    },
                  });
                  if (updated) setRet(updated);
                }}
              />
            )}

            {activeStep.id === 'personal' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-muted block">Taxpayer Name</span>
                    <span className="font-medium text-text">{client?.name}</span>
                  </div>
                  <div>
                    <span className="text-muted block">PAN</span>
                    <PAN value={client?.pan} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <NumInput
                    label="Age (Years)"
                    disabled={isReadOnly}
                    value={data.taxpayer.age}
                    onChange={(v) => updateField('taxpayer', 'age', v)}
                  />
                  <Select
                    label="Residential Status"
                    disabled={isReadOnly}
                    value={data.taxpayer.residentialStatus}
                    onChange={(e) => updateField('taxpayer', 'residentialStatus', e.target.value)}
                    options={['Resident', 'RNOR', 'Non-resident']}
                  />
                </div>
              </div>
            )}

            {activeStep.id === 'salary' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumInput
                  label="Gross Salary (Sec 17(1))"
                  help="Total salary as per Form 16 Part B before standard deduction"
                  disabled={isReadOnly}
                  value={data.salary.gross}
                  onChange={(v) => updateField('salary', 'gross', v)}
                />
                <NumInput
                  label="Exempt Allowances (Sec 10)"
                  help="HRA, LTA, etc. (allowed in Old Regime)"
                  disabled={isReadOnly}
                  value={data.salary.exemptAllowances}
                  onChange={(v) => updateField('salary', 'exemptAllowances', v)}
                />
                <NumInput
                  label="Perquisites (Sec 17(2))"
                  disabled={isReadOnly}
                  value={data.salary.perquisites}
                  onChange={(v) => updateField('salary', 'perquisites', v)}
                />
                <NumInput
                  label="Professional Tax"
                  help="Up to ₹2,500/year allowed in Old Regime"
                  disabled={isReadOnly}
                  value={data.salary.professionalTax}
                  onChange={(v) => updateField('salary', 'professionalTax', v)}
                />
              </div>
            )}

            {activeStep.id === 'hp' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  {!isReadOnly && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setData((p) => ({
                          ...p,
                          houseProperty: [
                            ...p.houseProperty,
                            { type: 'letOut', rent: 0, municipalTax: 0, interestOnLoan: 0 },
                          ],
                        }));
                        setDirty(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Property
                    </Button>
                  )}
                </div>
                {data.houseProperty.map((hp, idx) => (
                  <div key={idx} className="space-y-3 rounded-md border border-border bg-bg/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Property #{idx + 1}</span>
                      {!isReadOnly && data.houseProperty.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setData((p) => ({
                              ...p,
                              houseProperty: p.houseProperty.filter((_, i) => i !== idx),
                            }));
                            setDirty(true);
                          }}
                          className="text-muted hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <Select
                      label="Property Type"
                      disabled={isReadOnly}
                      value={hp.type}
                      onChange={(e) => {
                        const val = e.target.value;
                        setData((p) => ({
                          ...p,
                          houseProperty: p.houseProperty.map((item, i) =>
                            i === idx ? { ...item, type: val } : item
                          ),
                        }));
                        setDirty(true);
                      }}
                      options={[
                        { value: 'self', label: 'Self-Occupied' },
                        { value: 'letOut', label: 'Let Out' },
                        { value: 'deemed', label: 'Deemed Let Out' },
                      ]}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      {hp.type !== 'self' && (
                        <NumInput
                          label="Annual Rent"
                          disabled={isReadOnly}
                          value={hp.rent}
                          onChange={(v) => {
                            setData((p) => ({
                              ...p,
                              houseProperty: p.houseProperty.map((item, i) =>
                                i === idx ? { ...item, rent: v } : item
                              ),
                            }));
                            setDirty(true);
                          }}
                        />
                      )}
                      <NumInput
                        label="Home Loan Interest"
                        help="Self-occupied capped at ₹2,00,000 in Old Regime"
                        disabled={isReadOnly}
                        value={hp.interestOnLoan}
                        onChange={(v) => {
                          setData((p) => ({
                            ...p,
                            houseProperty: p.houseProperty.map((item, i) =>
                              i === idx ? { ...item, interestOnLoan: v } : item
                            ),
                          }));
                          setDirty(true);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeStep.id === 'business' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumInput
                  label="Presumptive 44AD Profit"
                  help="6% (digital) or 8% (cash) of eligible turnover"
                  disabled={isReadOnly}
                  value={data.business.presumptive44AD}
                  onChange={(v) => updateField('business', 'presumptive44AD', v)}
                />
                <NumInput
                  label="Presumptive 44ADA Profit"
                  help="Min 50% of gross professional receipts"
                  disabled={isReadOnly}
                  value={data.business.presumptive44ADA}
                  onChange={(v) => updateField('business', 'presumptive44ADA', v)}
                />
                <NumInput
                  label={isBasicEntity ? 'Net Profit (P&L Summary)' : 'Other Business Income'}
                  disabled={isReadOnly}
                  value={data.business.otherBusinessIncome}
                  onChange={(v) => updateField('business', 'otherBusinessIncome', v)}
                />
              </div>
            )}

            {activeStep.id === 'cg' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumInput
                  label="STCG u/s 111A (20%)"
                  help="Listed equity / equity MF held ≤ 12 months"
                  disabled={isReadOnly}
                  value={data.capitalGains.stcg111A}
                  onChange={(v) => updateField('capitalGains', 'stcg111A', v)}
                />
                <NumInput
                  label="LTCG u/s 112A (12.5%)"
                  help="₹1,25,000 annual exemption applied automatically"
                  disabled={isReadOnly}
                  value={data.capitalGains.ltcg112A}
                  onChange={(v) => updateField('capitalGains', 'ltcg112A', v)}
                />
                <NumInput
                  label="Other STCG (Slab)"
                  disabled={isReadOnly}
                  value={data.capitalGains.stcgOther}
                  onChange={(v) => updateField('capitalGains', 'stcgOther', v)}
                />
                <NumInput
                  label="Other LTCG (12.5%)"
                  disabled={isReadOnly}
                  value={data.capitalGains.ltcg112Other}
                  onChange={(v) => updateField('capitalGains', 'ltcg112Other', v)}
                />
              </div>
            )}

            {activeStep.id === 'other' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumInput
                  label="Savings Bank Interest"
                  disabled={isReadOnly}
                  value={data.otherSources.savingsInterest}
                  onChange={(v) => updateField('otherSources', 'savingsInterest', v)}
                />
                <NumInput
                  label="FD / Recurring Interest"
                  disabled={isReadOnly}
                  value={data.otherSources.fdInterest}
                  onChange={(v) => updateField('otherSources', 'fdInterest', v)}
                />
                <NumInput
                  label="Dividend Income"
                  help="Surcharge capped at 15%"
                  disabled={isReadOnly}
                  value={data.otherSources.dividend}
                  onChange={(v) => updateField('otherSources', 'dividend', v)}
                />
                <NumInput
                  label="Other Income"
                  disabled={isReadOnly}
                  value={data.otherSources.other}
                  onChange={(v) => updateField('otherSources', 'other', v)}
                />
              </div>
            )}

            {activeStep.id === 'deductions' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumInput
                  label="80C (PPF, ELSS, LIC)"
                  help="Max ₹1,50,000 (Old Regime only)"
                  disabled={isReadOnly}
                  value={data.deductions.c80C}
                  onChange={(v) => updateField('deductions', 'c80C', v)}
                />
                <NumInput
                  label="80CCD(1B) NPS"
                  help="Max ₹50,000 (Old Regime only)"
                  disabled={isReadOnly}
                  value={data.deductions.ccd1B}
                  onChange={(v) => updateField('deductions', 'ccd1B', v)}
                />
                <NumInput
                  label="80CCD(2) Employer NPS"
                  help="Allowed in BOTH regimes"
                  disabled={isReadOnly}
                  value={data.deductions.ccd2}
                  onChange={(v) => updateField('deductions', 'ccd2', v)}
                />
                <NumInput
                  label="80D Health (Self)"
                  disabled={isReadOnly}
                  value={data.deductions.d80D_self}
                  onChange={(v) => updateField('deductions', 'd80D_self', v)}
                />
                <NumInput
                  label="80D Health (Parents)"
                  disabled={isReadOnly}
                  value={data.deductions.d80D_parents}
                  onChange={(v) => updateField('deductions', 'd80D_parents', v)}
                />
                <NumInput
                  label="80E Education Loan"
                  disabled={isReadOnly}
                  value={data.deductions.e80E}
                  onChange={(v) => updateField('deductions', 'e80E', v)}
                />
              </div>
            )}

            {activeStep.id === 'taxes' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumInput
                  label="TDS (Form 16 / 26AS)"
                  disabled={isReadOnly}
                  value={data.taxesPaid.tds}
                  onChange={(v) => updateField('taxesPaid', 'tds', v)}
                />
                <NumInput
                  label="TCS"
                  disabled={isReadOnly}
                  value={data.taxesPaid.tcs}
                  onChange={(v) => updateField('taxesPaid', 'tcs', v)}
                />
                <NumInput
                  label="Advance Tax"
                  disabled={isReadOnly}
                  value={data.taxesPaid.advanceTax}
                  onChange={(v) => updateField('taxesPaid', 'advanceTax', v)}
                />
                <NumInput
                  label="Self-Assessment Tax"
                  disabled={isReadOnly}
                  value={data.taxesPaid.selfAssessment}
                  onChange={(v) => updateField('taxesPaid', 'selfAssessment', v)}
                />
              </div>
            )}

            {activeStep.id === 'bank' && (
              <div className="space-y-3 text-xs">
                <p className="text-muted">Pre-filled from Client Master:</p>
                {(client?.bankAccounts || []).map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded border border-border bg-bg/50 px-3 py-2">
                    <div>
                      <p className="font-medium text-text">{b.bank}</p>
                      <p className="font-mono text-muted">
                        {b.accountNo} • {b.IFSC}
                      </p>
                    </div>
                    {b.isRefundAccount && (
                      <span className="rounded-full bg-success/12 px-2 py-0.5 font-medium text-success">
                        Refund Account
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeStep.id === 'summary' && comparison && (
              <div className="space-y-4 text-xs">
                {warnings.length > 0 && (
                  <div className="space-y-1.5 rounded-md border border-warning/40 bg-warning/10 p-3 text-warning">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-4 w-4" />
                      Review Warnings ({warnings.length})
                    </p>
                    {warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}

                <div className="space-y-2 rounded-md border border-border bg-bg/50 p-3">
                  <div className="flex justify-between">
                    <span className="text-muted">Active Regime</span>
                    <span className="font-semibold uppercase text-primary">{effectiveRegime}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Gross Total Income</span>
                    <Amount value={comparison[effectiveRegime].grossTotalIncome} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Taxable Income</span>
                    <Amount value={comparison[effectiveRegime].totalIncome} />
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 font-semibold">
                    <span>Total Tax Liability</span>
                    <Amount value={comparison[effectiveRegime].totalLiability} />
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>
                      {comparison[effectiveRegime].netPayableOrRefund >= 0 ? 'Net Payable' : 'Refund Due'}
                    </span>
                    <Amount
                      value={Math.abs(comparison[effectiveRegime].netPayableOrRefund)}
                      className={
                        comparison[effectiveRegime].netPayableOrRefund >= 0
                          ? 'text-danger'
                          : 'text-success'
                      }
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadComputationPdf({
                        firmName: session?.firmName || 'Finxora Practice',
                        clientId: client?.id,
                        clientName: client?.name,
                        clientPan: client?.pan,
                        ay: ret.ay,
                        comparison,
                        isDraft: true,
                      })
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Draft Summary PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const json = buildItrJson({ ...ret, data, regime }, client);
                      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${client?.pan || ret.id}-${ret.itrForm}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download JSON
                  </Button>
                </div>

                {ret.carryForwardLosses?.length > 0 && (
                  <div className="rounded-md border border-info/30 bg-info/10 p-3 text-info">
                    <p className="font-semibold">
                      Carry-Forward Losses (for information – set-off not computed in demo):
                    </p>
                    {ret.carryForwardLosses.map((l, i) => (
                      <p key={i}>
                        • {l.ay} – {l.head}: ₹{Number(l.amount).toLocaleString('en-IN')}
                      </p>
                    ))}
                  </div>
                )}

                {/* Validation Engine Panel */}
                {(validationResult.errors.length > 0 ||
                  validationResult.warnings.length > 0 ||
                  !schemaResult.valid) && (
                  <div className="space-y-2 rounded-md border border-border bg-bg/60 p-3">
                    <p className="font-semibold text-text">
                      Validation Check ({validationResult.errors.length + schemaResult.errors.length} errors,{' '}
                      {validationResult.warnings.length} warnings)
                    </p>
                    {validationResult.errors.map((err) => (
                      <button
                        key={err.id}
                        type="button"
                        onClick={() => handleJumpToStep(err.step)}
                        className="block w-full rounded border border-danger/30 bg-danger/10 px-2.5 py-1.5 text-left text-danger hover:bg-danger/15 cursor-pointer"
                      >
                        [Error • {err.step}] {err.message}
                      </button>
                    ))}
                    {schemaResult.errors.map((se, i) => (
                      <div
                        key={i}
                        className="rounded border border-danger/30 bg-danger/10 px-2.5 py-1.5 text-danger"
                      >
                        [JSON Schema] {se}
                      </div>
                    ))}
                    {validationResult.warnings.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handleJumpToStep(w.step)}
                        className="block w-full rounded border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-left text-warning hover:bg-warning/15 cursor-pointer"
                      >
                        [Warning • {w.step}] {w.message}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex justify-between border-t border-border pt-3">
              <Button
                size="sm"
                variant="outline"
                disabled={activeStepIdx === 0}
                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                disabled={activeStepIdx >= steps.length - 1}
                onClick={() => setActiveStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              >
                Next Step
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Sticky Live Tax Panel */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 space-y-4">
            {comparison && (
              <Card title="Live Tax Comparison">
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Regime Selection</span>
                    <select
                      disabled={isReadOnly}
                      value={regime}
                      onChange={(e) => {
                        setRegime(e.target.value);
                        setDirty(true);
                      }}
                      className="h-8 rounded border border-border bg-bg px-2 text-xs"
                    >
                      <option value="auto">Auto (Recommended)</option>
                      <option value="new">Force New Regime</option>
                      <option value="old">Force Old Regime</option>
                    </select>
                  </div>

                  <div className="rounded bg-primary-soft px-3 py-2 text-primary font-medium">
                    Recommended: {comparison.recommended.toUpperCase()} (saves{' '}
                    <Amount value={comparison.savings} className="text-primary" />)
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className={`rounded border p-2.5 ${effectiveRegime === 'new' ? 'border-primary bg-primary-soft/30' : 'border-border'}`}>
                      <p className="text-[11px] text-muted">New Regime</p>
                      <p className="mt-1 text-sm font-bold">
                        <Amount value={comparison.new.totalLiability} />
                      </p>
                      <p className="text-[11px] text-muted">
                        Taxable: <Amount value={comparison.new.totalIncome} />
                      </p>
                    </div>
                    <div className={`rounded border p-2.5 ${effectiveRegime === 'old' ? 'border-primary bg-primary-soft/30' : 'border-border'}`}>
                      <p className="text-[11px] text-muted">Old Regime</p>
                      <p className="mt-1 text-sm font-bold">
                        <Amount value={comparison.old.totalLiability} />
                      </p>
                      <p className="text-[11px] text-muted">
                        Taxable: <Amount value={comparison.old.totalIncome} />
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            )}

            {/* Vertical Filing Timeline */}
            <Card title="Filing Timeline">
              <ol className="relative ml-2 border-l border-border pl-4 space-y-3 text-xs">
                {(ret.statusHistory || []).map((h, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary" />
                    <p className="font-semibold text-text">{h.status}</p>
                    <p className="text-muted">{h.note}</p>
                    <p className="font-mono text-[10px] text-muted">
                      {h.by} • {new Date(h.at).toLocaleString('en-IN')}
                    </p>
                  </li>
                ))}
              </ol>
            </Card>

            {returnNotifications.length > 0 && (
              <Card title="Return Notifications">
                <ul className="space-y-2 text-xs">
                  {returnNotifications.slice(0, 5).map((n) => (
                    <li key={n.id} className="rounded border border-border bg-bg/60 p-2">
                      <p className="font-semibold text-text">{n.title}</p>
                      <p className="text-muted">{n.message}</p>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </aside>
      </div>

      {/* Comments Side Drawer */}
      {commentsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-[var(--shadow-md)]">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="heading-card">Review Comments &amp; History</h2>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                className="rounded p-1 text-muted hover:text-text cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {(ret.comments || []).length === 0 ? (
                <p className="text-xs text-muted">No comments yet.</p>
              ) : (
                ret.comments.map((c) => (
                  <div key={c.id} className="rounded-md border border-border bg-bg p-3 text-xs">
                    <div className="flex justify-between text-[11px] text-muted">
                      <span className="font-semibold text-text">
                        {c.author} ({c.role})
                      </span>
                      <span>{new Date(c.createdAt).toLocaleString('en-IN')}</span>
                    </div>
                    <p className="mt-1 text-text">{c.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleAddComment} className="border-t border-border p-3 flex gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add a review note..."
                className="flex-1 rounded-md border border-border bg-bg px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
              <Button size="sm" type="submit">
                Post
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Required Comment Modal for Send Back / Reopen */}
      <Modal
        isOpen={commentModal.open}
        onClose={() => setCommentModal({ open: false, mode: null })}
        title={commentModal.mode === 'sendBack' ? 'Send Return Back to Draft' : 'Reopen Approved Return'}
        size="sm"
      >
        <form onSubmit={handleWorkflowCommentSubmit} className="space-y-4">
          <textarea
            rows={3}
            required
            value={workflowComment}
            onChange={(e) => setWorkflowComment(e.target.value)}
            placeholder="Enter reason (required)..."
            className="w-full rounded-md border border-border bg-bg p-2.5 text-sm text-text focus:border-primary focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCommentModal({ open: false, mode: null })}>
              Cancel
            </Button>
            <Button type="submit">Confirm</Button>
          </div>
        </form>
      </Modal>

      {/* Pre-Filing & Confirmation Modal */}
      <Modal
        isOpen={fileModalOpen}
        onClose={() => !filingBusy && setFileModalOpen(false)}
        title="File Return via Mock ERI"
        subtitle={`${client?.name || ''} • ${ret.itrForm} (${ret.ay})`}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setJsonModalOpen(true)}>
              View JSON
            </Button>
            <Button variant="ghost" disabled={filingBusy} onClick={() => setFileModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !preFilingChecks.canFile ||
                (preFilingChecks.warnings.length > 0 && !warningsReviewed)
              }
              loading={filingBusy}
              onClick={handleConfirmFile}
            >
              {filingBusy ? filingAttemptMsg : 'Confirm & File Return'}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {preFilingChecks.errors.length > 0 && (
            <div className="space-y-1 rounded-md border border-danger/40 bg-danger/10 p-3 text-danger">
              <p className="font-semibold">Blocking Errors (Fix before filing):</p>
              {preFilingChecks.errors.map((e, i) => (
                <p key={i}>• {e}</p>
              ))}
            </div>
          )}
          {preFilingChecks.warnings.length > 0 && (
            <div className="space-y-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-warning">
              <p className="font-semibold">Warnings (Review required):</p>
              {preFilingChecks.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
              <label className="mt-2 flex items-center gap-2 pt-1 font-medium text-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={warningsReviewed}
                  onChange={(e) => setWarningsReviewed(e.target.checked)}
                  className="accent-primary"
                />
                <span>I have reviewed the warnings</span>
              </label>
            </div>
          )}
          {preFilingChecks.canFile && (
            <div className="rounded-md border border-success/30 bg-success/10 p-3 text-success">
              All pre-filing checks passed. Ready for ERI submission.
            </div>
          )}
        </div>
      </Modal>

      {/* View ITR JSON Modal */}
      <Modal
        isOpen={jsonModalOpen}
        onClose={() => setJsonModalOpen(false)}
        title="Generated ITR JSON"
        size="lg"
      >
        <pre className="max-h-96 overflow-auto rounded border border-border bg-bg p-3 font-mono text-[11px] text-text">
          {JSON.stringify(buildItrJson(ret, client), null, 2)}
        </pre>
      </Modal>

      <EVerifyModal
        isOpen={everifyOpen}
        onClose={() => setEverifyOpen(false)}
        ret={ret}
        client={client}
        taxSummary={comparison ? { comparison, activeRegime: effectiveRegime } : null}
        onVerified={(updated) => setRet(updated)}
      />

      <Intimation143Modal
        isOpen={intimationOpen}
        onClose={() => setIntimationOpen(false)}
        ret={ret}
        client={client}
        intimation={intimationData}
      />

      <SendToClientModal
        isOpen={sendClientOpen}
        onClose={() => setSendClientOpen(false)}
        ret={ret}
        client={client}
      />

      <TaskModal
        isOpen={taskOpen}
        onClose={() => setTaskOpen(false)}
        defaultClientId={ret.clientId}
        defaultReturnId={ret.id}
        defaultTitle={`Follow up on ${ret.itrForm} (${ret.ay})`}
      />
    </div>
  );
}
