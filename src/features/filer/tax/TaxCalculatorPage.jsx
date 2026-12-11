import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Download, RotateCcw, Sparkles } from 'lucide-react';
import { isYearVerified } from '../../../services/admin/taxConfigService';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import { useApp } from '../../../contexts/AppContext';
import { useAuth } from '../../../contexts/AuthContext';
import { compareRegimes } from '../../../taxEngine/compute';
import { emptyReturn, SAMPLE_RETURNS } from '../../../taxEngine/returnModel';
import { getRules } from '../../../taxEngine/rules';
import { downloadComputationPdf } from './computationPdf';

const AGE_GROUPS = [
  { value: '35', label: 'Below 60 years' },
  { value: '65', label: '60 – 79 years (Senior)' },
  { value: '82', label: '80+ years (Super Senior)' },
];

const ENTITY_STATUSES = ['Individual', 'HUF', 'Firm', 'LLP', 'Company'];

function NumField({ label, value, onChange }) {
  return (
    <Input
      label={label}
      type="number"
      min={0}
      value={value === 0 ? '' : value}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      placeholder="0"
      className="font-mono"
    />
  );
}

function RegimeBreakdownCard({ title, result, isRecommended }) {
  return (
    <Card
      className={isRecommended ? 'border-primary ring-1 ring-primary/30' : ''}
      title={title}
      actions={
        isRecommended ? (
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
            Recommended
          </span>
        ) : null
      }
    >
      <div className="space-y-2 text-xs">
        <div className="flex justify-between">
          <span className="text-muted">Salary Income</span>
          <Amount value={result.heads.salary} />
        </div>
        <div className="flex justify-between">
          <span className="text-muted">House Property</span>
          <Amount value={result.heads.houseProperty} />
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Business / Profession</span>
          <Amount value={result.heads.business} />
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Capital Gains</span>
          <Amount value={result.heads.capitalGains} />
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Other Sources</span>
          <Amount value={result.heads.otherSources} />
        </div>

        <div className="flex justify-between border-t border-border pt-2 font-medium">
          <span>Gross Total Income</span>
          <Amount value={result.grossTotalIncome} />
        </div>
        <div className="flex justify-between text-success">
          <span>Deductions Allowed</span>
          <span>
            -<Amount value={result.deductions.totalAllowed} className="text-success" />
          </span>
        </div>
        <div className="flex justify-between border-t border-border pt-2 font-semibold">
          <span>Taxable Income (288A)</span>
          <Amount value={result.totalIncome} />
        </div>

        <div className="flex justify-between pt-1">
          <span className="text-muted">Slab + Special Tax</span>
          <Amount value={result.normalTax + result.specialTax} />
        </div>
        {(result.rebate87A > 0 || result.marginalRelief > 0) && (
          <div className="flex justify-between text-success">
            <span>Rebate 87A / Relief</span>
            <span>
              -<Amount value={result.rebate87A + result.marginalRelief} className="text-success" />
            </span>
          </div>
        )}
        {result.surcharge > 0 && (
          <div className="flex justify-between">
            <span className="text-muted">Surcharge</span>
            <Amount value={result.surcharge} />
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-muted">Health &amp; Ed. Cess (4%)</span>
          <Amount value={result.cess} />
        </div>
        {result.interest234A + result.interest234B + result.interest234C + result.lateFee234F > 0 && (
          <div className="flex justify-between text-warning">
            <span>Interest &amp; Late Fee (234A/B/C/F)</span>
            <Amount
              value={result.interest234A + result.interest234B + result.interest234C + result.lateFee234F}
              className="text-warning"
            />
          </div>
        )}

        <div className="flex justify-between border-t border-border pt-2 text-sm font-bold">
          <span>Total Tax Liability</span>
          <Amount value={result.totalLiability} />
        </div>
        <div className="flex justify-between text-muted">
          <span>Taxes Paid (TDS/TCS/Adv)</span>
          <Amount value={result.taxesPaid} />
        </div>
        <div className="flex justify-between border-t border-border pt-2 text-xs font-semibold">
          <span>{result.netPayableOrRefund >= 0 ? 'Net Tax Payable' : 'Refund Due'}</span>
          <Amount
            value={Math.abs(result.netPayableOrRefund)}
            className={result.netPayableOrRefund >= 0 ? 'text-danger' : 'text-success'}
          />
        </div>
      </div>
    </Card>
  );
}

export default function TaxCalculatorPage() {
  const { assessmentYear, setAssessmentYear, assessmentYears } = useApp();
  const { session } = useAuth();

  const [form, setForm] = useState(() => emptyReturn(assessmentYear));
  const [debouncedForm, setDebouncedForm] = useState(form);
  const [clientName, setClientName] = useState('');
  const [clientPan, setClientPan] = useState('');
  const [showWorkings, setShowWorkings] = useState(false);

  // Sync AY with header selector
  useEffect(() => {
    setForm((prev) => ({ ...prev, ay: assessmentYear }));
  }, [assessmentYear]);

  // Debounce live recalculation (180ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedForm(form), 180);
    return () => clearTimeout(timer);
  }, [form]);

  const comparison = useMemo(() => compareRegimes(debouncedForm), [debouncedForm]);

  const setNested = (section, key, value) => {
    setForm((prev) => ({
      ...prev,
      [section]: { ...prev[section], [key]: value },
    }));
  };

  const handleLoadSample = (sampleId) => {
    const found = SAMPLE_RETURNS.find((s) => s.id === sampleId);
    if (!found) return;
    setForm({ ...found.data, ay: assessmentYear });
  };

  const isBasicEntity = ['Firm', 'LLP', 'Company'].includes(form.taxpayer.status);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tax Computation & Regime Comparator"
        subtitle="Pure config-driven calculation across Old & New Regimes"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isYearVerified(debouncedForm.ay) && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/12 px-3 py-1 text-xs font-medium text-warning">
                <AlertTriangle className="h-3.5 w-3.5" />
                Rates pending verification
              </span>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setForm(emptyReturn(assessmentYear))}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={() =>
                downloadComputationPdf({
                  firmName: session?.firmName || 'Finxora Practice',
                  clientName,
                  clientPan,
                  ay: debouncedForm.ay,
                  comparison,
                })
              }
            >
              <Download className="h-3.5 w-3.5" />
              Download Computation PDF
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Compact Input Form */}
        <div className="space-y-4 xl:col-span-5">
          <Card title="Profile & Quick Fill">
            <div className="space-y-3">
              <Select
                label="Load Sample Return"
                value=""
                placeholder="Select a sample scenario..."
                onChange={(e) => handleLoadSample(e.target.value)}
                options={SAMPLE_RETURNS.map((s) => ({ value: s.id, label: s.label }))}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Assessment Year"
                  value={assessmentYear}
                  onChange={(e) => setAssessmentYear(e.target.value)}
                  options={assessmentYears}
                />
                <Select
                  label="Entity Status"
                  value={form.taxpayer.status}
                  onChange={(e) => setNested('taxpayer', 'status', e.target.value)}
                  options={ENTITY_STATUSES}
                />
              </div>

              {isBasicEntity ? (
                <p className="rounded border border-info/30 bg-info/10 px-3 py-2 text-xs text-info">
                  Basic support enabled for {form.taxpayer.status} (flat rate + surcharge + cess).
                </p>
              ) : (
                <Select
                  label="Age Group"
                  value={String(form.taxpayer.age)}
                  onChange={(e) => setNested('taxpayer', 'age', Number(e.target.value))}
                  options={AGE_GROUPS}
                />
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Client Name (PDF optional)"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ramesh Agarwal"
                />
                <Input
                  label="Client PAN (PDF optional)"
                  value={clientPan}
                  maxLength={10}
                  onChange={(e) => setClientPan(e.target.value.toUpperCase())}
                  placeholder="ABCPA1101A"
                  className="font-mono"
                />
              </div>
            </div>
          </Card>

          <Card title="Income Heads (₹)">
            <div className="space-y-3">
              {!isBasicEntity && (
                <div className="grid grid-cols-2 gap-3">
                  <NumField
                    label="Salary Gross"
                    value={form.salary.gross}
                    onChange={(v) => setNested('salary', 'gross', v)}
                  />
                  <NumField
                    label="Exempt Allowances"
                    value={form.salary.exemptAllowances}
                    onChange={(v) => setNested('salary', 'exemptAllowances', v)}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <NumField
                  label="Self-Occupied Loan Int."
                  value={form.houseProperty[0]?.interestOnLoan || 0}
                  onChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      houseProperty: [{ ...prev.houseProperty[0], interestOnLoan: v }],
                    }))
                  }
                />
                <NumField
                  label="Business / 44ADA"
                  value={form.business.presumptive44ADA + form.business.otherBusinessIncome}
                  onChange={(v) => setNested('business', 'otherBusinessIncome', v)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumField
                  label="STCG 111A (20%)"
                  value={form.capitalGains.stcg111A}
                  onChange={(v) => setNested('capitalGains', 'stcg111A', v)}
                />
                <NumField
                  label="LTCG 112A (12.5%)"
                  value={form.capitalGains.ltcg112A}
                  onChange={(v) => setNested('capitalGains', 'ltcg112A', v)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumField
                  label="Savings & FD Interest"
                  value={form.otherSources.fdInterest}
                  onChange={(v) => setNested('otherSources', 'fdInterest', v)}
                />
                <NumField
                  label="Dividend Income"
                  value={form.otherSources.dividend}
                  onChange={(v) => setNested('otherSources', 'dividend', v)}
                />
              </div>
            </div>
          </Card>

          {!isBasicEntity && (
            <Card title="Chapter VI-A Deductions & Taxes Paid">
              <div className="grid grid-cols-2 gap-3">
                <NumField
                  label="80C (Max ₹1.5L)"
                  value={form.deductions.c80C}
                  onChange={(v) => setNested('deductions', 'c80C', v)}
                />
                <NumField
                  label="80CCD(1B) NPS"
                  value={form.deductions.ccd1B}
                  onChange={(v) => setNested('deductions', 'ccd1B', v)}
                />
                <NumField
                  label="80CCD(2) Employer NPS"
                  value={form.deductions.ccd2}
                  onChange={(v) => setNested('deductions', 'ccd2', v)}
                />
                <NumField
                  label="80D Self"
                  value={form.deductions.d80D_self}
                  onChange={(v) => setNested('deductions', 'd80D_self', v)}
                />
                <NumField
                  label="80D Parents"
                  value={form.deductions.d80D_parents}
                  onChange={(v) => setNested('deductions', 'd80D_parents', v)}
                />
                <NumField
                  label="80TTA / 80TTB"
                  value={form.taxpayer.age >= 60 ? form.deductions.ttb80 : form.deductions.tta80}
                  onChange={(v) =>
                    setNested(
                      'deductions',
                      form.taxpayer.age >= 60 ? 'ttb80' : 'tta80',
                      v
                    )
                  }
                />
                <NumField
                  label="TDS Paid"
                  value={form.taxesPaid.tds}
                  onChange={(v) => setNested('taxesPaid', 'tds', v)}
                />
                <NumField
                  label="Advance Tax Paid"
                  value={form.taxesPaid.advanceTax}
                  onChange={(v) => setNested('taxesPaid', 'advanceTax', v)}
                />
              </div>
            </Card>
          )}
        </div>

        {/* Right: Regime Comparison & Workings */}
        <div className="space-y-4 xl:col-span-7">
          {!isBasicEntity && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/35 bg-primary-soft px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                <Sparkles className="h-4 w-4" />
                <span>
                  Recommended: {comparison.recommended === 'new' ? 'New Regime' : 'Old Regime'} –
                  saves <Amount value={comparison.savings} className="text-primary" />
                </span>
              </div>
              <span className="font-mono text-xs text-muted">{debouncedForm.ay}</span>
            </div>
          )}

          <div className={`grid grid-cols-1 gap-4 ${isBasicEntity ? '' : 'md:grid-cols-2'}`}>
            <RegimeBreakdownCard
              title={isBasicEntity ? `${form.taxpayer.status} Tax Computation` : 'New Regime (115BAC)'}
              result={comparison.new}
              isRecommended={!isBasicEntity && comparison.recommended === 'new'}
            />
            {!isBasicEntity && (
              <RegimeBreakdownCard
                title="Old Regime"
                result={comparison.old}
                isRecommended={comparison.recommended === 'old'}
              />
            )}
          </div>

          <Card>
            <button
              type="button"
              onClick={() => setShowWorkings((p) => !p)}
              className="flex w-full items-center justify-between text-left text-sm font-semibold text-text cursor-pointer"
            >
              <span>How this was calculated ({comparison[comparison.recommended].workings.length} steps)</span>
              {showWorkings ? (
                <ChevronDown className="h-4 w-4 text-muted" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted" />
              )}
            </button>

            {showWorkings && (
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border pt-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">
                    New Regime Workings
                  </p>
                  <ul className="space-y-1.5 text-xs text-text">
                    {comparison.new.workings.map((line, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-muted">•</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {!isBasicEntity && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent">
                      Old Regime Workings
                    </p>
                    <ul className="space-y-1.5 text-xs text-text">
                      {comparison.old.workings.map((line, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-muted">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
