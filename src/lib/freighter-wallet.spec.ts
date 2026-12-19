import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockEmailTrade = vi.fn();
const mockClientCtor = vi.fn();
const mockGetContractSpec = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    emailTrade: (...args: unknown[]) => mockEmailTrade(...args),
  },
}));

vi.mock('@/lib/config', () => ({
  config: {
    stellarRpcUrl: 'https://rpc.example.test',
  },
}));

vi.mock('@stellar/stellar-sdk', () => {
  class Client {
    constructor(public contractId: string, public options: { rpcUrl: string }) {
      mockClientCtor(contractId, options);
    }
    async spec() {
      return mockGetContractSpec();
    }
  }
  return {
    contract: { Client },
    Address: { fromString: (v: string) => ({ toString: () => v }) },
    xdr: {},
    TransactionBuilder: {},
    Networks: {},
    rpc: {},
  };
});

vi.mock('@stellar/freighter-api', () => ({
  isConnected: vi.fn(async () => ({ isConnected: true })),
  getAddress: vi.fn(async () => ({ address: 'GADDRESS' })),
  signTransaction: vi.fn(async () => ({ signedTxXdr: 'signed' })),
}));

import { callAsWallet } from './freighter-wallet';

describe('callAsWallet', () => {
  beforeEach(() => {
    mockEmailTrade.mockReset();
    mockClientCtor.mockReset();
    mockGetContractSpec.mockReset();
    mockGetContractSpec.mockResolvedValue({
      funcs: [
        {
          name: () => 'buy',
          inputs: () => [],
          outputs: () => [],
        },
        {
          name: () => 'redeem',
          inputs: () => [],
          outputs: () => [],
        },
      ],
    });
  });

  it('calls api.emailTrade with backend field names for a market buy', async () => {
    mockEmailTrade.mockResolvedValue({ txHash: 'tx-buy' });

    const result = await callAsWallet({
      kind: 'email',
      contractId: 'CCONTRACT',
      functionName: 'buy',
      args: [{ amount: 100 }],
      contractKind: 'market',
    });

    expect(mockEmailTrade).toHaveBeenCalledTimes(1);
    expect(mockEmailTrade).toHaveBeenCalledWith({
      contractId: 'CCONTRACT',
      function: 'buy',
      args: [{ amount: 100 }],
      contractKind: 'market',
    });
    expect(result).toEqual({ txHash: 'tx-buy' });
  });

  it('calls api.emailTrade with backend field names for a perpetual redeem', async () => {
    mockEmailTrade.mockResolvedValue({ txHash: 'tx-redeem' });

    const result = await callAsWallet({
      kind: 'email',
      contractId: 'CPERP',
      functionName: 'redeem',
      args: [{ shares: 50 }],
      contractKind: 'perpetual',
    });

    expect(mockEmailTrade).toHaveBeenCalledTimes(1);
    expect(mockEmailTrade).toHaveBeenCalledWith({
      contractId: 'CPERP',
      function: 'redeem',
      args: [{ shares: 50 }],
      contractKind: 'perpetual',
    });
    expect(result).toEqual({ txHash: 'tx-redeem' });
  });

  it('builds the contract client with config.stellarRpcUrl for Freighter wallets', async () => {
    await callAsWallet({
      kind: 'freighter',
      contractId: 'CCONTRACT',
      functionName: 'buy',
      args: [{ amount: 100 }],
      contractKind: 'market',
    });

    expect(mockClientCtor).toHaveBeenCalled();
    const [, options] = mockClientCtor.mock.calls[0];
    expect(options).toEqual({ rpcUrl: 'https://rpc.example.test' });
  });
});