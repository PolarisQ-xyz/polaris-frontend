import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('explorer URLs', () => {
  it('uses the configured public network for contract and account links', async () => {
    vi.stubEnv('NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE', 'Public Global Stellar Network ; September 2015');
    vi.resetModules();

    const { explorerAccountUrl, explorerContractUrl } = await import('./config');
    expect(explorerContractUrl('C123')).toBe('https://stellar.expert/explorer/public/contract/C123');
    expect(explorerAccountUrl('G123')).toBe('https://stellar.expert/explorer/public/account/G123');
  });
});
