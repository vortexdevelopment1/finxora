import { Check } from 'lucide-react';

const STATUS_STYLES = {
  Draft: 'bg-bg text-muted border-border',
  'In Review': 'bg-warning/12 text-warning border-warning/30',
  Approved: 'bg-primary-soft text-primary border-primary/25',
  Filed: 'bg-info/12 text-info border-info/30',
  Verified: 'bg-success/12 text-success border-success/30',
  Processed: 'bg-processed/12 text-processed border-processed/30',
  Defective: 'bg-danger/12 text-danger border-danger/30',
};

/**
 * Displays ITR workflow status badges using Ledger theme status tokens.
 */
export default function StatusBadge({ status = 'Draft', className = '' }) {
  const styleClass = STATUS_STYLES[status] || STATUS_STYLES.Draft;
  const isVerified = status === 'Verified';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styleClass} ${className}`}
    >
      {isVerified && <Check className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />}
      <span>{status}</span>
    </span>
  );
}
