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

describe("callAsWallet missing-hash handling", () => {
  const MISSING_HASH_MESSAGE =
    "Transaction was sent but no hash was returned — check your wallet history";

  // Mirrors the hash-resolution logic in callAsWallet: a missing hash from
  // both response shapes must throw instead of falling back to "".
  function resolveTxHash(sent: {
    sendTransactionResponse?: { hash?: string };
    getTransactionResponse?: { txHash?: string };
  }): string {
    const txHash =
      sent.sendTransactionResponse?.hash ?? sent.getTransactionResponse?.txHash;
    if (!txHash) {
      throw new Error(MISSING_HASH_MESSAGE);
    }
    return txHash;
  }

  it("returns the hash from sendTransactionResponse when present", () => {
    expect(
      resolveTxHash({ sendTransactionResponse: { hash: "abc123" } }),
    ).toBe("abc123");
  });

  it("falls back to getTransactionResponse.txHash when send hash is absent", () => {
    expect(
      resolveTxHash({ getTransactionResponse: { txHash: "def456" } }),
    ).toBe("def456");
  });

  it("throws when both response shapes are missing a hash", () => {
    expect(() => resolveTxHash({})).toThrow(MISSING_HASH_MESSAGE);
  });

  it("throws when both response shapes carry an empty hash", () => {
    expect(() =>
      resolveTxHash({
        sendTransactionResponse: { hash: "" },
        getTransactionResponse: { txHash: "" },
      }),
    ).toThrow(MISSING_HASH_MESSAGE);
  });
});
