// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, getButton, render, text, type } from '@/test/render';

// Pin the timezone before anything constructs a Date so the expiry
// conversion (local datetime -> unix seconds) is deterministic.
process.env.TZ = 'America/New_York';

const m = vi.hoisted(() => ({ createMarket: vi.fn(), push: vi.fn() }));

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { createMarket: m.createMarket },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: m.push }) }));
// The admin layout's gate has already accepted this key; the form only reads it.
vi.mock('@/lib/admin-key-provider', () => ({
  useAdminKey: () => ({ adminKey: 'secret-admin', setAdminKey: vi.fn(), status: 'valid', lock: vi.fn() }),
}));

let CreateMarketForm: typeof import('./create-market-form').CreateMarketForm;
beforeAll(async () => {
  CreateMarketForm = (await import('./create-market-form')).CreateMarketForm;
});

const inputs = () => Array.from(document.querySelectorAll('input')) as HTMLInputElement[];

async function fillAndSubmit(overrides: { grace?: string; baseFee?: string; minFee?: string } = {}) {
  await render(<CreateMarketForm />);
  const [strike, expiry, grace, baseFee, minFee, liquidity] = inputs();
  await type(strike, '0.17');
  await type(expiry, '2026-03-15T14:30');
  await type(grace, overrides.grace ?? '45');
  await type(baseFee, overrides.baseFee ?? '150');
  await type(minFee, overrides.minFee ?? '25');
  await type(liquidity, '2500.5');
  const form = document.querySelector('form')!;
  const { act } = await import('react');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

beforeEach(() => {
  m.createMarket.mockReset();
  m.push.mockReset();
});
afterEach(cleanup);

describe('CreateMarketForm', () => {
  it('has no admin-key input of its own (#323)', async () => {
    await render(<CreateMarketForm />);
    expect(document.querySelector('input[type="password"]')).toBeNull();
    expect(inputs()).toHaveLength(6);
  });

  it('builds the exact createMarket payload with the stored admin key and redirects on success', async () => {
    m.createMarket.mockResolvedValue({ contractId: 'CNEW' });
    await fillAndSubmit();

    expect(m.createMarket).toHaveBeenCalledTimes(1);
    const [adminKey, payload] = m.createMarket.mock.calls[0];
    expect(adminKey).toBe('secret-admin');
    expect(payload.strikePriceCents).toBe('17'); // USD -> cents, as a string
    // 2026-03-15 14:30 America/New_York is EDT (UTC-4) -> 18:30Z, in seconds not ms
    expect(payload.expiry).toBe(Date.UTC(2026, 2, 15, 18, 30) / 1000);
    expect(payload.expiry).toBe(1773599400);
    expect(payload.gracePeriodSecs).toBe(2700); // 45 min -> seconds
    expect(payload.baseFeeBps).toBe(150);
    expect(payload.minFeeBps).toBe(25);
    expect(payload.initialLiquidityStroops).toBe('25005000000'); // XLM -> stroops
    expect(Object.keys(payload).sort()).toEqual([
      'baseFeeBps',
      'expiry',
      'gracePeriodSecs',
      'initialLiquidityStroops',
      'minFeeBps',
      'strikePriceCents',
    ]);

    expect(m.push).toHaveBeenCalledWith('/market/CNEW');
  });

  it('shows the error and does not redirect on failure', async () => {
    m.createMarket.mockRejectedValue(new Error('admin key rejected'));
    await fillAndSubmit();

    expect(text()).toContain('admin key rejected');
    expect(m.push).not.toHaveBeenCalled();
    expect(getButton('Deploy market').disabled).toBe(false);
  });

  it.each([
    ['empty grace', { grace: '' }, /grace period/i],
    ['non-numeric grace', { grace: 'abc' }, /grace period/i],
    ['empty base fee', { baseFee: '' }, /base fee/i],
    ['non-numeric min fee', { minFee: 'abc' }, /min fee/i],
    ['inverted fee curve', { baseFee: '100', minFee: '500' }, /at or below the base fee/],
    ['fee above 10000 bps', { baseFee: '15000' }, /10000 bps/],
  ])('blocks submit on %s with a field-specific message (#99/#100)', async (_name, overrides, message) => {
    await fillAndSubmit(overrides);
    expect(m.createMarket).not.toHaveBeenCalled();
    expect(text()).toMatch(message);
    expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull();
  });

  it('marks the grace and fee inputs numeric and required (#99)', async () => {
    await render(<CreateMarketForm />);
    const [, , grace, baseFee, minFee] = inputs();
    for (const input of [grace, baseFee, minFee]) {
      expect(input.getAttribute('inputmode')).toBe('numeric');
      expect(input.required).toBe(true);
    }
  });

  it('warns against blind retry when the deploy request times out (#101)', async () => {
    m.createMarket.mockRejectedValue(new DOMException('signal timed out', 'TimeoutError'));
    await fillAndSubmit();
    expect(text()).toMatch(/may still be processing/);
    expect(text()).toMatch(/Markets list before retrying/);
    expect(m.push).not.toHaveBeenCalled();
  });
});
