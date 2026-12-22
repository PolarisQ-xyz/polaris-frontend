import { describe, expect, it } from 'vitest';
import { requireTransactionHash } from './transaction-result';

describe('requireTransactionHash', () => {
  it('returns the hash from the send response', () => {
    expect(requireTransactionHash({ sendTransactionResponse: { hash: 'sent-hash' } })).toBe('sent-hash');
  });

  it('falls back to the get response hash', () => {
    expect(requireTransactionHash({ getTransactionResponse: { txHash: 'get-hash' } })).toBe('get-hash');
  });

  it('rejects an empty or missing hash rather than reporting success', () => {
    expect(() => requireTransactionHash({})).toThrow(/no hash was returned/);
    expect(() => requireTransactionHash({ sendTransactionResponse: { hash: '' } })).toThrow(/no hash was returned/);
  });
});
