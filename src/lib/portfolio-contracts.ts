/**
 * Which contracts a wallet has traded from this device. Complements the
 * backend's `GET /wallets/activity`, whose log is best-effort (a failed
 * write there is dropped) and which older backends don't have at all.
 */
export type ContractKind = 'market' | 'perpetual';

export interface ContractRef {
  contractId: string;
  contractKind: ContractKind;
}

const storageKey = (address: string) => `polaris.contracts.${address}`;

export function contractKey(ref: ContractRef): string {
  return `${ref.contractKind}:${ref.contractId}`;
}

export function mergeContracts(...lists: ContractRef[][]): ContractRef[] {
  const byKey = new Map<string, ContractRef>();
  for (const ref of lists.flat()) if (!byKey.has(contractKey(ref))) byKey.set(contractKey(ref), ref);
  return [...byKey.values()];
}

export function loadRememberedContracts(address: string): ContractRef[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(storageKey(address)) ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (r): r is ContractRef =>
        typeof r?.contractId === 'string' && (r.contractKind === 'market' || r.contractKind === 'perpetual'),
    );
  } catch {
    return [];
  }
}

export function rememberContract(address: string, ref: ContractRef): void {
  try {
    const next = mergeContracts([ref], loadRememberedContracts(address)).slice(0, 200);
    window.localStorage.setItem(storageKey(address), JSON.stringify(next));
  } catch {
    // The full check on the portfolio page still finds it.
  }
}

/** `Promise.allSettled(items.map(fn))`, but never more than `limit` at once. */
export async function settleWithLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
