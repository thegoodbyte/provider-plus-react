import React, { useEffect, useId, useRef, useState } from 'react';

/** Associate a rejected save with one editable field, even below the fold. */
export function useFieldError<Field extends string>() {
  const [issue, setIssue] = useState<{ field: Field; message: string }>();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => {
    if (!issue) return;
    input.current?.focus({ preventScroll: true });
    input.current?.scrollIntoView?.({ block: 'center' });
  }, [issue]);
  return {
    reject: (field: Field, message: string) => setIssue({ field, message }),
    clear: () => setIssue(undefined),
    props: (field: Field) => issue?.field === field ? {
      ref: input,
      'aria-invalid': true,
      'aria-describedby': id,
      onInput: () => setIssue(undefined),
    } : {},
    message: (field: Field) => issue?.field === field && (
      <span id={id} role="alert" className="block mt-1 text-sm font-medium text-red-800">{issue.message}</span>
    ),
  };
}
