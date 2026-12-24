// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@/test/render';
import { AmountInput } from './amount-input';

afterEach(cleanup);

it('describes malformed XLM amounts and clears the error when corrected', async () => {
  const field = (value: string) => <AmountInput readOnly value={value} />;
  const { container, rerender } = await render(field(''));
  const input = container.querySelector('input')!;
  expect(input.hasAttribute('aria-describedby')).toBe(false);
  for (const [value, message] of [['1,000', 'Enter a valid amount'], ['0.12345678', '7 decimal places']]) {
    await rerender(field(value));
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toContain(message);
  }
  await rerender(field('1.1234567'));
  expect(input.getAttribute('aria-invalid')).toBe('false');
  expect(input.hasAttribute('aria-describedby')).toBe(false);
  expect(container.querySelector('[role="alert"]')).toBeNull();
});
