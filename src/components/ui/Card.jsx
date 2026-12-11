/**
 * Reusable Ledger-themed surface card container.
 */
export default function Card({
  title,
  subtitle,
  actions,
  footer,
  noPadding = false,
  children,
  className = '',
}) {
  const hasHeader = title || subtitle || actions;

  return (
    <section
      className={`rounded-lg border border-border bg-surface shadow-[var(--shadow-xs)] ${className}`}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            {title && <h2 className="heading-card">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}

      <div className={noPadding ? '' : 'p-5'}>{children}</div>

      {footer && (
        <div className="border-t border-border bg-bg/50 px-5 py-3 text-xs text-muted rounded-b-lg">
          {footer}
        </div>
      )}
    </section>
  );
}
