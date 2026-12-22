export interface TransactionResultShape {
  sendTransactionResponse?: { hash?: string };
  getTransactionResponse?: { txHash?: string };
}

/** Return a usable transaction hash or fail instead of reporting a false success. */
export function requireTransactionHash(result: TransactionResultShape): string {
  const hash = result.sendTransactionResponse?.hash || result.getTransactionResponse?.txHash;
  if (!hash) {
    throw new Error('Transaction was sent but no hash was returned — check your wallet history.');
  }
  return hash;
}
