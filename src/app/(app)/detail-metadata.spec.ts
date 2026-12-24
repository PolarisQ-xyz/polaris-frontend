import { expect, it, vi } from 'vitest';
import { generateMetadata as market } from './market/[id]/layout';
import { generateMetadata as perpetual } from './perpetual/[id]/layout';

const { getMarket, getPerpetual } = vi.hoisted(() => ({ getMarket: vi.fn(), getPerpetual: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { getMarket, getPerpetual } }));

const params = Promise.resolve({ id: 'CPOLARIS' });

it('includes the strike and UTC expiry in tab and sharing titles', async () => {
  getMarket.mockResolvedValueOnce({ strikePriceCents: '25', expiry: Date.UTC(2026, 11, 18) / 1000 });
  const result = await market({ params });
  expect(result.title).toBe('XLM ≥ $0.25 by Dec 18 · Polaris');
  expect(result.openGraph?.title).toBe(result.title);
});

it('distinguishes perpetual contracts without inventing an expiry', async () => {
  getPerpetual.mockResolvedValueOnce({ contractId: 'CPOLARIS' });
  const result = await perpetual({ params });
  expect(result.title).toContain('XLM/USD perpetual · OLARIS');
  expect(result.openGraph?.title).toBe(result.title);
});

it('keeps both routes renderable if the oracle fails', async () => {
  getMarket.mockRejectedValueOnce(new Error('offline'));
  getPerpetual.mockRejectedValueOnce(new Error('offline'));
  expect(await market({ params })).toEqual({ title: 'Polaris' });
  expect(await perpetual({ params })).toEqual({ title: 'Polaris' });
});
