import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    border: 'border-success/40',
    iconClass: 'text-success',
    Icon: CheckCircle2,
  },
  warning: {
    border: 'border-warning/40',
    iconClass: 'text-warning',
    Icon: AlertTriangle,
  },
  danger: {
    border: 'border-danger/40',
    iconClass: 'text-danger',
    Icon: XCircle,
  },
  info: {
    border: 'border-info/40',
    iconClass: 'text-info',
    Icon: Info,
  },
};

/**
 * Individual toast notification item.
 */
export function ToastItem({ toast, onDismiss }) {
  const config = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
  const { Icon } = config;

  return (
    <div
      role="status"
      className={`pointer-events-auto flex w-80 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-lg border bg-surface p-3.5 shadow-[var(--shadow-md)] ${config.border}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconClass}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {toast.title && <p className="text-sm font-medium text-text">{toast.title}</p>}
        {toast.message && <p className="mt-0.5 text-xs text-muted">{toast.message}</p>}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="rounded p-0.5 text-muted hover:bg-primary-soft hover:text-text cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * Fixed viewport container for active toast notifications.
 */
export default function ToastContainer({ toasts = [], onDismiss }) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
