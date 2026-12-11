/**
 * Displays an Indian PAN in uppercase IBM Plex Mono, with optional masking.
 */
export default function PAN({ value = '', masked = false, className = '' }) {
  const normalized = String(value || '').trim().toUpperCase();
  const displayValue =
    masked && normalized.length === 10
      ? `${normalized.slice(0, 2)}XXXXX${normalized.slice(7)}`
      : normalized || '—';

  return (
    <span className={`font-mono text-xs font-medium uppercase tracking-wider text-text ${className}`}>
      {displayValue}
    </span>
  );
}
