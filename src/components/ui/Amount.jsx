/**
 * Formats an Indian Rupee amount using IBM Plex Mono and tabular numerals.
 */
export default function Amount({
  value = 0,
  decimals = 0,
  showSign = false,
  className = '',
}) {
  const num = Number(value) || 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(num));

  const prefix = num < 0 ? '-' : showSign && num > 0 ? '+' : '';

  return (
    <span className={`font-mono tabular-nums text-text ${className}`}>
      {prefix}
      {formatted}
    </span>
  );
}
