import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Sparkles } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import { useApp } from '../../../contexts/AppContext';
import { useToast } from '../../../contexts/ToastContext';
import * as taxConfigService from '../../../services/admin/taxConfigService';
import * as clientService from '../../../services/clientService';
import * as returnService from '../../../services/returnService';

const QUESTIONS = [
  { key: 'hasBusinessIncome', label: 'Has business or professional income?' },
  { key: 'presumptiveOnly', label: 'Only presumptive income (44AD / 44ADA / 44AE)?' },
  { key: 'hasCapitalGains', label: 'Has capital gains (shares, mutual funds, property)?' },
  { key: 'hasMoreThanOneHP', label: 'Owns more than one house property?' },
  { key: 'hasForeignAssets', label: 'Has foreign assets or foreign income?' },
  { key: 'isDirectorOrUnlisted', label: 'Director in a company or holds unlisted equity shares?' },
  { key: 'incomeAbove50L', label: 'Total income exceeds ₹50 lakh?' },
  { key: 'agriAbove5000', label: 'Agricultural income exceeds ₹5,000?' },
];

export default function StartReturnModal({
  isOpen,
  onClose,
  preselectedClient = null,
}) {
  const navigate = useNavigate();
  const { assessmentYear, assessmentYears } = useApp();
  const { addToast } = useToast();

  const enabledYears = useMemo(() => taxConfigService.getEnabledAssessmentYears(), []);
  const enabledForms = useMemo(() => taxConfigService.getEnabledItrForms(), []);
  const clients = useMemo(() => clientService.getClients(), []);
  const [clientId, setClientId] = useState(preselectedClient?.id || clients[0]?.id || '');
  const [ay, setAy] = useState(() =>
    enabledYears.includes(assessmentYear) ? assessmentYear : enabledYears[0] || assessmentYear
  );
  const [returnType, setReturnType] = useState('Original');
  const [answers, setAnswers] = useState({
    hasBusinessIncome: false,
    presumptiveOnly: false,
    hasCapitalGains: false,
    hasMoreThanOneHP: false,
    hasForeignAssets: false,
    isDirectorOrUnlisted: false,
    incomeAbove50L: false,
    agriAbove5000: false,
  });
  const [overrideForm, setOverrideForm] = useState('');
  const [error, setError] = useState('');

  const selectedClient = useMemo(
    () => preselectedClient || clients.find((c) => c.id === clientId) || null,
    [preselectedClient, clients, clientId]
  );

  const suggestion = useMemo(
    () => returnService.suggestItrForm(selectedClient?.status || 'Individual', answers),
    [selectedClient?.status, answers]
  );

  const chosenForm = overrideForm || suggestion.itrForm;
  const isOverridden = Boolean(overrideForm && overrideForm !== suggestion.itrForm);
  const isIndOrHuf = !selectedClient || ['Individual', 'HUF'].includes(selectedClient.status);

  const handleStart = (e) => {
    e.preventDefault();
    setError('');
    try {
      const created = returnService.createReturn({
        clientId: selectedClient?.id,
        ay,
        returnType,
        itrForm: chosenForm,
      });
      addToast({
        type: 'success',
        title: `${chosenForm} Created`,
        message: `${selectedClient?.name} (${ay})`,
      });
      onClose();
      navigate(`/filer/returns/${created.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Start New ITR Return"
      subtitle="Answer a quick questionnaire to pick the right ITR form"
      size="lg"
    >
      <form onSubmit={handleStart} className="space-y-4">
        {error && (
          <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {!preselectedClient ? (
            <Select
              label="Client"
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              options={clients.map((c) => ({ value: c.id, label: `${c.name} (${c.pan})` }))}
            />
          ) : (
            <div>
              <p className="text-xs text-muted">Client</p>
              <p className="mt-1 text-sm font-semibold text-text">
                {preselectedClient.name} ({preselectedClient.pan})
              </p>
            </div>
          )}

          <Select
            label="Assessment Year"
            value={ay}
            onChange={(e) => setAy(e.target.value)}
            options={enabledYears.length ? enabledYears : assessmentYears}
          />

          <Select
            label="Return Type"
            value={returnType}
            onChange={(e) => setReturnType(e.target.value)}
            options={returnService.RETURN_TYPES}
          />
        </div>

        {isIndOrHuf && (
          <div className="space-y-2 rounded-md border border-border bg-bg/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              ITR Form Suggestion Questionnaire
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {QUESTIONS.map((q) => (
                <label
                  key={q.key}
                  className="flex items-start gap-2 rounded border border-border/60 bg-surface px-2.5 py-2 text-xs text-text cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(answers[q.key])}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.key]: e.target.checked }))
                    }
                    className="mt-0.5 accent-primary"
                  />
                  <span>{q.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Suggestion Banner */}
        <div className="rounded-md border border-primary/35 bg-primary-soft p-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Sparkles className="h-4 w-4" />
            <span>Suggested Form: {suggestion.itrForm}</span>
          </div>
          <p className="mt-1 text-text">{suggestion.reason}</p>
        </div>

        {/* Manual Override */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <Select
            label="Override ITR Form (Optional)"
            value={overrideForm}
            onChange={(e) => setOverrideForm(e.target.value)}
            options={[
              { value: '', label: `Use Suggested (${suggestion.itrForm})` },
              ...enabledForms.map((f) => ({ value: f, label: f })),
            ]}
          />
          {isOverridden && (
            <p className="flex items-center gap-1.5 text-xs text-warning pb-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Manual override active ({overrideForm} instead of {suggestion.itrForm}).</span>
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Create &amp; Open Wizard</Button>
        </div>
      </form>
    </Modal>
  );
}
