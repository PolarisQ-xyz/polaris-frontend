import { useId, type ComponentProps } from 'react';
import { xlmToStroops } from '@/lib/format';

function validationError(value: string) {
  if (!value.trim()) return;
  try {
    xlmToStroops(value);
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw error;
  }
}

export function AmountInput(props: ComponentProps<'input'> & { value: string }) {
  const errorId = useId();
  const error = validationError(props.value);
  return (
    <>
      <input
        {...props}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <span id={errorId} role="alert" className="block text-xs text-[var(--no)]">
          {error}
        </span>
      )}
    </>
  );
}
