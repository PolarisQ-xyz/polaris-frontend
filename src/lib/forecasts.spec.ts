// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { breakEvenPercent, cameTrue, loadForecasts, rememberForecast, trackRecord } from './forecasts';

const times = (n: number, sure: number, right: boolean) => Array.from({ length: n }, () => ({ sure, right }));

describe('remembered forecasts', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps one per market, the latest, and separates wallets', () => {
    rememberForecast('W1', { contractId: 'A', side: 'Yes', sure: 60 });
    rememberForecast('W1', { contractId: 'B', side: 'No', sure: 70 });
    rememberForecast('W1', { contractId: 'A', side: 'No', sure: 90 });
    expect(loadForecasts('W1')).toEqual([
      { contractId: 'A', side: 'No', sure: 90 },
      { contractId: 'B', side: 'No', sure: 70 },
    ]);
    expect(loadForecasts('W2')).toEqual([]);
  });

  it('drops stored junk', () => {
    window.localStorage.setItem('polaris.forecasts.W', '[null,3,{"contractId":"A","side":"Yes","sure":500},{"contractId":"B","side":"Yes","sure":80}]');
    expect(loadForecasts('W')).toEqual([{ contractId: 'B', side: 'Yes', sure: 80 }]);
    window.localStorage.setItem('polaris.forecasts.W', '{oops');
    expect(loadForecasts('W')).toEqual([]);
  });

  it('never lets blocked storage break a trade that already went through', () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => rememberForecast('W', { contractId: 'A', side: 'Yes', sure: 60 })).not.toThrow();
    blocked.mockRestore();
  });
});

describe('breakEvenPercent', () => {
  it('is the stake over what comes back, rounded up', () => {
    expect(breakEvenPercent(10n, 20n)).toBe(50);
    expect(breakEvenPercent(100n, 189n)).toBe(53);
    expect(breakEvenPercent(10n, 0n)).toBe(100);
  });
});

describe('cameTrue', () => {
  it('judges only markets that have a result', () => {
    expect(cameTrue('Yes', 'ResolvedYes')).toBe(true);
    expect(cameTrue('Yes', 'ResolvedNo')).toBe(false);
    expect(cameTrue('No', 'ResolvedNo')).toBe(true);
    expect(cameTrue('No', 'Cancelled')).toBeNull();
    expect(cameTrue('No', 'Open')).toBeNull();
  });
});

describe('trackRecord', () => {
  it('says nothing about judgement until there is enough to go on', () => {
    expect(trackRecord([]).verdict).toBe('early');
    expect(trackRecord(times(9, 99, false)).verdict).toBe('early');
  });

  it('counts each level separately', () => {
    const r = trackRecord([...times(2, 70, true), ...times(1, 70, false), ...times(1, 50, false)]);
    expect(r.levels).toEqual([
      { sure: 50, right: 0, of: 1 },
      { sure: 70, right: 2, of: 3 },
    ]);
    expect(r).toMatchObject({ finished: 4, right: 2, said: 65 });
  });

  it('compares what was said with what happened', () => {
    expect(trackRecord([...times(5, 90, true), ...times(5, 90, false)]).verdict).toBe('too-sure');
    expect(trackRecord([...times(9, 60, true), ...times(1, 60, false)]).verdict).toBe('not-sure-enough');
    expect(trackRecord([...times(7, 70, true), ...times(3, 70, false)]).verdict).toBe('close');
  });
});
