// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadForecasts } from '@/lib/forecasts';
import { TradeForm } from './trade-form';

vi.mock('@/lib/wallet-provider', () => ({
  useWallet: () => ({ wallet: { kind: 'passkey', address: 'CWALLET', credentialId: 'x' }, connecting: false }),
}));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: { getBalance: async () => ({ balanceStroops: '100000000000' }) },
}));

const XLM = 10_000_000n;
type Props = Partial<React.ComponentProps<typeof TradeForm>>;

async function setup(first: Props) {
  const run = vi.fn(async () => 'success' as const);
  const el = document.body.appendChild(document.createElement('div'));
  const root = createRoot(el);
  const client = new QueryClient();
  const draw = (props: Props) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <TradeForm
            contractId="CMARKET"
            initialSide="Yes"
            poolYes={1000n * XLM}
            poolNo={1000n * XLM}
            feeBps={100}
            position={null}
            market={{ strikePriceCents: '11', expiry: 2_000_000_000 }}
            trade={{ run, phase: null, result: null, clearResult: () => {} }}
            {...first}
            {...props}
          />
        </QueryClientProvider>,
      ),
    );
  await draw({});
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  const button = (name: RegExp) => [...el.querySelectorAll('button')].find((b) => name.test(b.textContent ?? ''));
  return {
    el,
    run,
    draw,
    button,
    click: (name: RegExp) => act(async () => button(name)!.click()),
    type: (value: string) =>
      act(async () => {
        const input = el.querySelector('input')!;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }),
    sure: (level: number) => act(async () => button(new RegExp(`^${level}%$`))!.click()),
    review: async () => {
      await act(async () => button(/^70%$/)?.click());
      await act(async () => {
        el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
    },
  };
}
const winnings = { call: { contractId: 'COLD', fn: 'redeem' as const, args: {} }, payout: 300n * XLM };

/** What is confirmed on the review step must be exactly what is sent, whatever loads or moves behind it. */
describe('TradeForm review step', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '';
  });

  it('ignores winnings that load after a typed amount', async () => {
    const t = await setup({});
    await t.type('5');
    await t.review();
    await t.draw({ collectFirst: winnings });
    await t.click(/Confirm and pay 5 XLM/);
    expect(t.run).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ fn: 'buy', args: expect.objectContaining({ collateral_amount: String(5n * XLM) }) }),
      expect.anything(),
      undefined,
    );
  });

  it('says so when it will collect winnings first', async () => {
    const t = await setup({ collectFirst: winnings });
    await t.review();
    expect(t.el.textContent).toContain('We collect your 300.00 XLM from last round');
    await t.click(/Confirm and pay 300 XLM/);
    expect(t.run.mock.calls[0]).toContain(winnings.call);
  });

  it('never turns a sale into a purchase when the position is gone', async () => {
    const held = { initialMode: 'sell' as const, position: { yes: 50n * XLM, no: 0n } };
    const t = await setup(held);
    await t.review();
    await t.draw({ ...held, position: { yes: 0n, no: 0n } });
    expect(t.button(/Confirm and pay/)).toBeUndefined();
    expect(t.button(/Confirm sale/)!.disabled).toBe(true);
    await t.click(/Confirm sale/);
    expect(t.run).not.toHaveBeenCalled();
  });

  it('stops when the price moves past the agreed minimum, until the new numbers are accepted', async () => {
    const t = await setup({});
    await t.type('100');
    await t.review();
    const floor = () => /never less than ([\d.]+)/.exec(t.el.textContent!)![1];
    const agreed = floor();
    await t.draw({ poolYes: 300n * XLM, poolNo: 3333n * XLM });
    expect(floor()).toBe(agreed);
    expect(t.button(/Confirm and pay/)!.disabled).toBe(true);
    await t.click(/Use the new numbers/);
    expect(floor()).not.toBe(agreed);
    await t.click(/Confirm and pay 100 XLM/);
    expect(t.run).toHaveBeenCalledTimes(1);
  });

  it('chooses no side for someone who has not', async () => {
    const t = await setup({ initialSide: undefined });
    expect(t.button(/Pick a side/)!.disabled).toBe(true);
  });
});

describe('TradeForm confidence', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '';
    window.localStorage.clear();
  });

  it('asks how sure, and will not go on without an answer', async () => {
    const t = await setup({});
    expect(t.button(/Say how sure you are/)!.disabled).toBe(true);
    await t.sure(80);
    expect(t.button(/Forecast with 10 XLM/)!.disabled).toBe(false);
  });

  it('forgets the answer when the side changes', async () => {
    const t = await setup({});
    await t.sure(80);
    await t.click(/^below/);
    expect(t.button(/Say how sure you are/)!.disabled).toBe(true);
  });

  it('compares the price with what they said', async () => {
    const t = await setup({});
    await t.type('10');
    expect(t.el.textContent).toContain('right at least 51% of the time to break even.');
    await t.sure(50);
    expect(t.el.textContent).toContain('that’s a bad price');
    await t.sure(60);
    expect(t.el.textContent).toContain('that’s a good price');
  });

  it('remembers it only once the forecast is placed', async () => {
    const t = await setup({});
    await t.review();
    expect(t.el.textContent).toContain('70% sure');
    expect(loadForecasts('CWALLET')).toEqual([]);
    await t.click(/Confirm and pay/);
    expect(loadForecasts('CWALLET')).toEqual([{ contractId: 'CMARKET', side: 'Yes', sure: 70 }]);
  });

  it('remembers nothing when it was not placed', async () => {
    const t = await setup({ trade: { run: async () => 'error' as const, phase: null, result: null, clearResult: () => {} } });
    await t.review();
    await t.click(/Confirm and pay/);
    expect(loadForecasts('CWALLET')).toEqual([]);
  });

  it('remembers it when the trade may have gone through', async () => {
    const t = await setup({ trade: { run: async () => 'uncertain' as const, phase: null, result: null, clearResult: () => {} } });
    await t.review();
    await t.click(/Confirm and pay/);
    expect(loadForecasts('CWALLET')).toHaveLength(1);
  });

  it('does not carry an answer over to the other side through Sell', async () => {
    const t = await setup({ initialSide: 'No', position: { yes: 50n * XLM, no: 0n } });
    await t.sure(80);
    await t.click(/^Sell$/);
    await t.click(/^Buy$/);
    expect(t.button(/Say how sure you are/)!.disabled).toBe(true);
  });

  it('can be told not to ask, as in the embed', async () => {
    const t = await setup({ askSure: false });
    expect(t.button(/^70%$/)).toBeUndefined();
    expect(t.button(/Forecast with 10 XLM/)!.disabled).toBe(false);
  });

  it('does not ask when selling, or where there is no question', async () => {
    const selling = await setup({ initialMode: 'sell', position: { yes: 50n * XLM, no: 0n } });
    expect(selling.button(/^70%$/)).toBeUndefined();
    const perpetual = await setup({ market: undefined });
    expect(perpetual.button(/^70%$/)).toBeUndefined();
    expect(perpetual.button(/Buy YES/)!.disabled).toBe(false);
  });
});
