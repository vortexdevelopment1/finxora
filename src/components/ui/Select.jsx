import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import FormLabel from './FormLabel';

/**
 * Reusable accessible select dropdown using Ledger theme tokens.
 */
export default function Select({
  id,
  label,
  name,
  value,
  onChange,
  options = [],
  placeholder = '',
  error = '',
  helperText = '',
  disabled = false,
  required = false,
  className = '',
  ...rest
}) {
  const generatedId = useId();
  const selectId = id || name || generatedId;
  const messageId = `${selectId}-message`;
  const hasError = Boolean(error);
  const hasMessage = hasError || Boolean(helperText);

  const borderClasses = hasError
    ? 'border-danger focus:border-danger focus:shadow-[var(--focus-ring-danger)]'
    : 'border-border focus:border-primary focus:shadow-[var(--focus-ring-primary)]';

  return (
    <div className={`w-full space-y-1.5 ${className}`}>
      {label && (
        <FormLabel htmlFor={selectId} required={required} disabled={disabled}>
          {label}
        </FormLabel>
      )}

      <div className="relative">
        <select
          id={selectId}
          name={name}
          value={value}
          onChange={onChange}
          disabled={disabled}
          required={required}
          aria-invalid={hasError}
          aria-describedby={hasMessage ? messageId : undefined}
          className={`h-9.5 w-full appearance-none rounded-md border pl-3 pr-9 text-sm transition-all duration-150 focus:outline-none ${
            disabled
              ? 'bg-bg text-muted border-border opacity-70 cursor-not-allowed'
              : `bg-surface text-text cursor-pointer ${borderClasses}`
          }`}
          {...rest}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => {
            const optValue = typeof opt === 'object' ? opt.value : opt;
            const optLabel = typeof opt === 'object' ? opt.label : opt;
            return (
              <option key={optValue} value={optValue}>
                {optLabel}
              </option>
            );
          })}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>

      {hasMessage && (
        <p
          id={messageId}
          className={`text-xs ${hasError ? 'text-danger' : 'text-muted'}`}
          role={hasError ? 'alert' : undefined}
        >
          {hasError ? error : helperText}
        </p>
      )}
    </div>
  );
}
