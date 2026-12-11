/**
 * Standardized page header with title, optional subtitle, and action slot.
 */
export default function PageHeader({ title, subtitle, actions, className = '' }) {
  return (
    <div
      className={`flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div>
        <h1 className="heading-page">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
