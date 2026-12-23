import { expect, it, vi } from 'vitest';
import { callAsWallet } from './freighter-wallet';

const { signAndSend, emailTrade } = vi.hoisted(() => ({ signAndSend: vi.fn(), emailTrade: vi.fn() }));
vi.mock('./api', () => ({ api: { emailTrade } }));
vi.mock('@stellar/freighter-api', () => ({ default: {} }));
vi.mock('./config', () => ({ config: { stellarRpcUrl: 'https://rpc.test', stellarNetworkPassphrase: 'test' } }));
vi.mock('@stellar/stellar-sdk', () => ({
  rpc: { Server: class { async getContractWasmByContractId() { return new Uint8Array([1]); } } },
  contract: {
    Client: class {
      static async from() { return { spec: {} }; }
      async buy() { return { signAndSend }; }
    },
  },
}));

const buy = () => callAsWallet({ kind: 'freighter', address: 'GTEST' }, 'CMARKET', 'buy', {});

it.each(['FAILED', 'NOT_FOUND', undefined])('rejects a submitted trade without success (%s)', async status => {
  signAndSend.mockResolvedValueOnce({ sendTransactionResponse: { hash: 'submitted' }, getTransactionResponse: { status } });
  await expect(buy()).rejects.toThrow('not confirmed');
});

it('returns the confirmed transaction hash', async () => {
  signAndSend.mockResolvedValueOnce({ getTransactionResponse: { status: 'SUCCESS', txHash: 'confirmed' } });
  await expect(buy()).resolves.toEqual({ txHash: 'confirmed' });
});

it('uses the email trade endpoint for email sessions', async () => {
  emailTrade.mockResolvedValueOnce({ txHash: 'email' });
  await expect(callAsWallet({ kind: 'email', address: 'GTEST' }, 'CMARKET', 'buy', {}))
    .resolves.toEqual({ txHash: 'email' });
  expect(emailTrade).toHaveBeenCalledWith(expect.objectContaining({ function: 'buy', contractId: 'CMARKET' }));
});
