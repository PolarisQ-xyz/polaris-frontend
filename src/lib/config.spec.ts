import { describe, expect, it } from 'vitest';
import { networkDisplayNameFromPassphrase } from './config';

describe('networkDisplayNameFromPassphrase', () => {
  it.each([
    ['Test SDF Network ; September 2015', 'Testnet'],
    ['Public Global Stellar Network ; September 2015', 'Mainnet'],
    ['Test SDF Future Network ; October 2022', 'Futurenet'],
  ])('labels %s as %s', (passphrase, label) => {
    expect(networkDisplayNameFromPassphrase(passphrase)).toBe(label);
  });

  it('preserves an unknown passphrase for useful guidance', () => {
    expect(networkDisplayNameFromPassphrase('Private Stellar Network')).toBe('Private Stellar Network');
  });
});
