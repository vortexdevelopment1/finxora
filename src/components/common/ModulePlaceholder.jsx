import { Construction } from 'lucide-react';

/**
 * Reusable placeholder view for modules scheduled for future development phases.
 */
export default function ModulePlaceholder({ title = 'Finxora Module', portal = '' }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-8 text-center shadow-[var(--shadow-xs)]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Construction className="h-6 w-6" />
        </div>
        {portal && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">
            {portal}
          </p>
        )}
        <h1 className="text-lg font-semibold text-text">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          Module not implemented yet – Coming in a future development phase.
        </p>
      </div>
    </div>
  );
}
