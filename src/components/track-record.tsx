'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { Card, CardBody } from '@/components/ui/card';
import { api } from '@/lib/api';
import { cameTrue, ENOUGH, loadForecasts, trackRecord, type Forecast, type TrackRecord } from '@/lib/forecasts';
import { RESOLUTION_POLL_MS } from '@/lib/format';
import { sideText } from '@/lib/market-line';
import type { MarketStatus } from '@/lib/portfolio';

const noUpdates = () => () => {};

/** Read after the trade that saved it has re-rendered the page, so there is nothing to subscribe to. */
function useForecasts(address: string | undefined): Forecast[] {
  const raw = useSyncExternalStore(
    noUpdates,
    () => (address ? JSON.stringify(loadForecasts(address)) : '[]'),
    () => '[]',
  );
  return JSON.parse(raw) as Forecast[];
}

export function useForecast(address: string | undefined, contractId: string): Forecast | undefined {
  return useForecasts(address).find((f) => f.contractId === contractId);
}

/** What one result says about one forecast, which is less than it feels like. */
export function ForecastReview({ forecast, status, strikePriceCents }: { forecast: Forecast; status: MarketStatus; strikePriceCents: string }) {
  const right = cameTrue(forecast.side, status);
  if (right === null) return null;
  const said = `You were ${forecast.sure}% sure XLM would be ${sideText(strikePriceCents, forecast.side)}`;
  return (
    <div className="border-l-4 border-[var(--star)] pl-4">
      <p className="text-lg font-semibold leading-snug">{said}, and it {right ? 'was' : 'wasn’t'}.</p>
      <p className="mt-1 text-[var(--muted)]">{lesson(forecast.sure)}</p>
      <Link href="/forecasts" className="mt-1 inline-flex min-h-11 items-center font-semibold text-[var(--accent-ink)] underline">
        See your track record
      </Link>
    </div>
  );
}

function lesson(sure: number): string {
  const often = sure === 99 ? '99 times in 100' : `about ${sure / 10} times in 10`;
  return `One result can’t show whether ${sure}% was right. If it was, forecasts you make at ${sure}% come true ${often}.`;
}

const VERDICT: Record<TrackRecord['verdict'], (r: TrackRecord) => string> = {
  early: (r) =>
    r.finished === 0
      ? 'Your first result will show up here when its round closes.'
      : `Too early to judge. Finish ${ENOUGH - r.finished} more to see how your confidence compares with your results.`,
  'too-sure': () => 'So far you sound surer than your results. Try saying a lower number.',
  'not-sure-enough': () => 'So far you are right more often than you expect. Try saying a higher number.',
  close: () => 'So far your confidence roughly matches your results. That is good judgement.',
};

/** How often someone is right at each level of confidence: the thing a class is here to practise. */
export function TrackRecordCard({ address }: { address: string }) {
  const forecasts = useForecasts(address).slice(0, 50);
  const states = useQueries({
    queries: forecasts.map((f) => ({
      queryKey: ['state', f.contractId],
      queryFn: () => api.getMarketState(f.contractId),
      refetchInterval: (query: { state: { data?: { status: MarketStatus } } }) =>
        query.state.data?.status === 'Open' ? RESOLUTION_POLL_MS * 4 : (false as const),
    })),
  });
  if (forecasts.length === 0) return null;

  const results = forecasts.flatMap((f, i) => {
    const status = states[i].data?.status;
    const right = status ? cameTrue(f.side, status) : null;
    return right === null ? [] : [{ sure: f.sure, right }];
  });
  const loading = states.some((s) => s.isPending);
  const failed = states.filter((s) => s.isError && !s.data).length;
  const record = trackRecord(results);

  return (
    <Card className="mb-8">
      <CardBody>
        <h2 className="text-lg font-semibold">Are you as right as you think?</h2>
        {loading ? (
          <p role="status" className="mt-1 text-[var(--muted)]">
            Checking your results…
          </p>
        ) : (
          <>
            {record.finished > 0 && (
              <p className="mt-3 text-2xl font-bold tabular-nums">
                {record.right} of {record.finished} came true
                <span className="block text-base font-normal text-[var(--muted)]">You were {record.said}% sure on average</span>
              </p>
            )}
            <p className="mt-2">{VERDICT[record.verdict](record)}</p>
            {record.levels.length > 0 && (
              <table className="mt-4 w-full text-left tabular-nums">
                <thead className="text-sm text-[var(--muted)]">
                  <tr>
                    <th scope="col" className="w-20 pb-1 font-medium">You said</th>
                    <th scope="col" className="pb-1 font-medium">It came true</th>
                  </tr>
                </thead>
                <tbody>
                  {record.levels.map((l) => (
                    <tr key={l.sure} className="border-t border-[var(--line)]">
                      <th scope="row" className="py-2.5 font-semibold">{l.sure}%</th>
                      <td className="py-2.5">
                        <div className="flex items-center gap-3">
                          <span aria-hidden className="relative h-2.5 flex-1 rounded-full bg-[var(--surface-2)]">
                            <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent-ink)]" style={{ width: `${(l.right / l.of) * 100}%` }} />
                            <span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-[var(--star)] ring-1 ring-[var(--ink)]" style={{ left: `${l.sure}%` }} />
                          </span>
                          <span className="w-16 text-right">{l.right} of {l.of}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {record.levels.length > 0 && (
              <p className="mt-2 text-sm text-[var(--muted)]">The yellow mark is what you said. Over many forecasts, good judgement brings the end of the blue bar close to it.</p>
            )}
            {failed > 0 && (
              <p className="mt-2 text-sm text-[var(--muted)]">
                {failed} {failed === 1 ? 'result' : 'results'} couldn’t be loaded and {failed === 1 ? 'isn’t' : 'aren’t'} counted.
              </p>
            )}
          </>
        )}
        <p className="mt-3 text-sm text-[var(--muted)]">Only saved in this browser. Cancelled rounds don’t count.</p>
      </CardBody>
    </Card>
  );
}
