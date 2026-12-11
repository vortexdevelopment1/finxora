/**
 * Reusable accessible form label component using Ledger theme tokens.
 */
export default function FormLabel({
  children,
  htmlFor,
  required = false,
  disabled = false,
  className = '',
}) {
  if (!children) return null;

  return (
    <label
      htmlFor={htmlFor}
      className={`block text-sm font-medium leading-snug ${
        disabled ? 'text-muted opacity-70' : 'text-text'
      } ${className}`}
    >
      {children}
      {required && (
        <span className="ml-1 text-danger" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}
