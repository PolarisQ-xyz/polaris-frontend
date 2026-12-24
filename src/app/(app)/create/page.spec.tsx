import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: m.redirect }));

import CreateRedirectPage from './page';

describe('/create (#323)', () => {
  it('redirects to /admin/create', () => {
    CreateRedirectPage();
    expect(m.redirect).toHaveBeenCalledWith('/admin/create');
  });
});
afterEach(cleanup);

describe('CreateMarketPage', () => {
  it('builds the exact createMarket payload and redirects on success', async () => {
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
    expect(Object.keys(payload).sort()).toEqual(
      ['baseFeeBps', 'expiry', 'gracePeriodSecs', 'initialLiquidityStroops', 'minFeeBps', 'strikePriceCents'],
    );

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
    ['fee above 1000 bps', { baseFee: '1001' }, /1000 bps/],
  ])('blocks submit on %s with a field-specific message (#99/#100)', async (_name, overrides, message) => {
    await fillAndSubmit(overrides);
    expect(m.createMarket).not.toHaveBeenCalled();
    expect(text()).toMatch(message);
    expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull();
  });

  it('marks the grace and fee inputs numeric and required (#99)', async () => {
    await render(<CreateMarketPage />);
    const [, , , grace, baseFee, minFee] = inputs();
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

