import React, { useId } from 'react';
type Choice = { value: string; label: string; description?: string; disabled?: boolean };
export default function EditorChoices({
  label,
  value,
  options,
  onChange,
  required = false,
  disabled = false,
  collapseAfter,
}: {
  label: string;
  value: string;
  options: Choice[];
  onChange: (v: string) => void;
  required?: boolean;
  disabled?: boolean;
  collapseAfter?: number;
}) {
  const name = useId();
  const choice = (option: Choice) => (
    <label key={option.value} className={value === option.value ? 'is-selected' : ''}>
      <input
        type="radio"
        name={name}
        value={option.value}
        checked={value === option.value}
        disabled={disabled || option.disabled}
        required={required}
        onChange={() => onChange(option.value)}
      />
      <span>
        <strong>{option.label}</strong>
        {option.description && <small>{option.description}</small>}
      </span>
    </label>
  );
  const primary = collapseAfter ? options.slice(0, collapseAfter) : options,
    more = collapseAfter ? options.slice(collapseAfter) : [];
  return (
    <fieldset className="booking-editor-choices">
      <legend>
        {label}
        {required && <span className="booking-required"> *</span>}
      </legend>
      <div>
        {primary.map(choice)}
        {more.length > 0 && (
          <details
            className="booking-other-types"
            open={more.some((option) => option.value === value) || undefined}
          >
            <summary>Other booking types</summary>
            <div>{more.map(choice)}</div>
          </details>
        )}
      </div>
    </fieldset>
  );
}
