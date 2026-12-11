import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-inverse border border-transparent hover:bg-primary-hover focus-visible:shadow-[var(--focus-ring-primary)]',
  secondary:
    'bg-primary-soft text-primary border border-transparent hover:bg-primary/15 focus-visible:shadow-[var(--focus-ring-primary)]',
  outline:
    'bg-surface text-text border border-border hover:bg-primary-soft/50 focus-visible:shadow-[var(--focus-ring-primary)]',
  ghost:
    'bg-transparent text-text border border-transparent hover:bg-primary-soft/60 focus-visible:shadow-[var(--focus-ring-primary)]',
  danger:
    'bg-danger text-inverse border border-transparent hover:opacity-90 focus-visible:shadow-[var(--focus-ring-danger)]',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9.5 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-base gap-2.5',
};

/**
 * Reusable Ledger-themed button component.
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  type = 'button',
  onClick,
  className = '',
  ...rest
}) {
  const isDisabled = disabled || loading;
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading}
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-md font-medium transition-colors duration-150 focus-visible:outline-none select-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${variantClass} ${sizeClass} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
