import { useId } from 'react';
import { AlertCircle } from 'lucide-react';
import FormLabel from './FormLabel';

/**
 * Reusable accessible text input component using Ledger theme tokens.
 */
export default function Input({
  id,
  label,
  placeholder = '',
  value,
  onChange,
  type = 'text',
  name,
  error = '',
  helperText = '',
  disabled = false,
  required = false,
  leftIcon = null,
  rightIcon = null,
  className = '',
  ...rest
}) {
  const generatedId = useId();
  const inputId = id || name || generatedId;
  const messageId = `${inputId}-message`;
  const hasError = Boolean(error);
  const hasMessage = hasError || Boolean(helperText);

  const borderClasses = hasError
    ? 'border-danger focus:border-danger focus:shadow-[var(--focus-ring-danger)]'
    : 'border-border focus:border-primary focus:shadow-[var(--focus-ring-primary)]';

  const stateClasses = disabled
    ? 'bg-bg text-muted border-border opacity-70 cursor-not-allowed'
    : `bg-surface text-text ${borderClasses}`;

  return (
    <div className={`w-full space-y-1.5 ${className}`}>
      {label && (
        <FormLabel htmlFor={inputId} required={required} disabled={disabled}>
          {label}
        </FormLabel>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <span
            className="pointer-events-none absolute left-3 flex items-center text-muted"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}

        <input
          id={inputId}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-invalid={hasError}
          aria-describedby={hasMessage ? messageId : undefined}
          className={`h-9.5 w-full rounded-md border text-sm placeholder:text-muted transition-all duration-150 focus:outline-none ${
            leftIcon ? 'pl-9' : 'pl-3'
          } ${rightIcon || hasError ? 'pr-9' : 'pr-3'} ${stateClasses}`}
          {...rest}
        />

        {(rightIcon || hasError) && (
          <span
            className={`pointer-events-none absolute right-3 flex items-center ${
              hasError ? 'text-danger' : 'text-muted'
            }`}
            aria-hidden="true"
          >
            {hasError ? <AlertCircle className="h-4 w-4" /> : rightIcon}
          </span>
        )}
      </div>

      {hasMessage && (
        <p
          id={messageId}
          className={`text-xs leading-normal ${hasError ? 'text-danger' : 'text-muted'}`}
          role={hasError ? 'alert' : undefined}
        >
          {hasError ? error : helperText}
        </p>
      )}
    </div>
  );
}
