import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const PUBLIC = 'Public Global Stellar Network ; September 2015';
const TESTNET = 'Test SDF Network ; September 2015';
const FUTURENET = 'Test SDF Future Network ; October 2022';

const REQUIRED_VARS = [
  'NEXT_PUBLIC_ORACLE_URL',
  'NEXT_PUBLIC_STELLAR_RPC_URL',
  'NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE',
] as const;

function stubProductionEnv(overrides: Partial<Record<(typeof REQUIRED_VARS)[number], string>> = {}) {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_ORACLE_URL', 'https://oracle.example.com');
  vi.stubEnv('NEXT_PUBLIC_STELLAR_RPC_URL', 'https://rpc.example.com');
  vi.stubEnv('NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE', PUBLIC);
  for (const [key, value] of Object.entries(overrides)) {
    vi.stubEnv(key, value);
  }
}

describe('config', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('production env guard', () => {
    it.each(REQUIRED_VARS)('throws naming %s when it is missing', async (name) => {
      stubProductionEnv({ [name]: '' });
      await expect(import('./config')).rejects.toThrow(name);
    });

    it('lists every missing variable', async () => {
      stubProductionEnv({
        NEXT_PUBLIC_ORACLE_URL: '',
        NEXT_PUBLIC_STELLAR_RPC_URL: '',
        NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE: '',
      });
      await expect(import('./config')).rejects.toThrow(
        /NEXT_PUBLIC_ORACLE_URL, NEXT_PUBLIC_STELLAR_RPC_URL, NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE/,
      );
    });

    it('loads with the provided values when all are set', async () => {
      stubProductionEnv();
      const { config } = await import('./config');
      expect(config).toEqual({
        oracleUrl: 'https://oracle.example.com',
        stellarRpcUrl: 'https://rpc.example.com',
        stellarNetworkPassphrase: PUBLIC,
      });
    });
  });

  describe('development defaults', () => {
    it('uses localhost/testnet defaults when vars are unset', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      for (const name of REQUIRED_VARS) vi.stubEnv(name, undefined);
      const { config } = await import('./config');
      expect(config).toEqual({
        oracleUrl: 'http://localhost:3001',
        stellarRpcUrl: 'https://soroban-testnet.stellar.org',
        stellarNetworkPassphrase: TESTNET,
      });
    });
  });

  describe('networkNameFromPassphrase', () => {
    it('maps known passphrases', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      const { networkNameFromPassphrase } = await import('./config');
      expect(networkNameFromPassphrase(PUBLIC)).toBe('public');
      expect(networkNameFromPassphrase(TESTNET)).toBe('testnet');
      expect(networkNameFromPassphrase(FUTURENET)).toBe('futurenet');
    });

    it('falls back to testnet for unknown passphrases', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      const { networkNameFromPassphrase } = await import('./config');
      expect(networkNameFromPassphrase('something else')).toBe('testnet');
    });
  });

  describe('explorerTxUrl', () => {
    it.each([
      [PUBLIC, 'public'],
      [TESTNET, 'testnet'],
      [FUTURENET, 'futurenet'],
    ])('builds the explorer URL for %s', async (passphrase, network) => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE', passphrase);
      const { explorerTxUrl } = await import('./config');
      expect(explorerTxUrl('abc123')).toBe(`https://stellar.expert/explorer/${network}/tx/abc123`);
    });
  });
});
