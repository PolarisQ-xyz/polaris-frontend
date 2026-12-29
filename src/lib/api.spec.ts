import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, isMissingEndpoint, mayHaveLanded } from './api';
import { messageFromApiError } from './user-messages';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const respond = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

async function failure(call: Promise<unknown>): Promise<ApiError> {
  const err = await call.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ApiError);
  return err as ApiError;
}

const submit = () =>
  api.submitAuth({
    entryXdr: 'x',
    validUntilLedgerSeq: 1,
    contractId: 'C',
    function: 'buy',
    args: {},
    assertion: { authenticatorDataHex: '', clientDataJsonBase64: '', signatureHex: '' },
  });

describe('request routing', () => {
  it('sends only the email session calls through this site, and cookies only there', async () => {
    respond(200, { email: 'a@b.c', address: 'C' });
    await api.getEmailSession();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/oracle/auth/email/me');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'same-origin' });

    respond(200, []);
    await api.listMarkets();
    expect(fetchMock.mock.calls[1][0]).toMatch(/^http.*\/markets$/);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ credentials: 'omit' });
    // No content-type on reads: it would cost a CORS preflight each.
    expect(fetchMock.mock.calls[1][1]!.headers).toEqual({});
  });

  it('asks for a login code directly, so the oracle can limit codes per client', async () => {
    respond(200, { sent: true });
    await api.requestEmailCode('a@b.c');
    expect(fetchMock.mock.calls[0][0]).toMatch(/^http.*\/auth\/email\/request$/);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'omit', headers: { 'content-type': 'application/json' } });
  });

  it('declares JSON on every email write, which the oracle requires', async () => {
    respond(200, { ok: true });
    await api.emailLogout();
    expect(fetchMock.mock.calls[0][1]!.headers).toMatchObject({ 'content-type': 'application/json' });
  });
});

describe('deployWallet', () => {
  it('retries without credentialId on a backend that does not know the field', async () => {
    respond(400, { statusCode: 400, message: ['property credentialId should not exist'] });
    respond(201, { address: 'CADDR' });
    await expect(api.deployWallet('04ab', 'cred')).resolves.toEqual({ address: 'CADDR' });
    expect(JSON.parse(fetchMock.mock.calls[1][1]!.body as string)).toEqual({ publicKeyHex: '04ab' });
  });

  it('does not retry any other refusal', async () => {
    respond(409, { statusCode: 409, message: 'credentialId is already registered' });
    expect((await failure(api.deployWallet('04ab', 'cred'))).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('what the user is told', () => {
  it('network failure', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const text = messageFromApiError(await failure(api.listMarkets()));
    expect(text).toMatch(/connection/i);
    expect(text).not.toMatch(/fetch/i);
  });

  it('timeout', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_, reject) =>
          init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
        ),
    );
    const pending = failure(api.listMarkets());
    await vi.advanceTimersByTimeAsync(60_000);
    const err = await pending;
    expect(err.kind).toBe('timeout');
    expect(mayHaveLanded(err)).toBe(false);
  });

  it('a string array of messages', async () => {
    respond(400, { statusCode: 400, message: ['email must be an email', 'code is too short'] });
    expect(messageFromApiError(await failure(api.requestEmailCode('x')))).toBe('Email must be an email. code is too short.');
  });

  it('an HTML error page', async () => {
    respond(502, '<html><body>Bad gateway nginx</body></html>');
    expect(messageFromApiError(await failure(api.listMarkets()))).not.toMatch(/html|nginx|502/i);
  });

  it('a 200 that is not JSON', async () => {
    respond(200, '<!doctype html>');
    expect(messageFromApiError(await failure(api.listMarkets()))).not.toMatch(/doctype|JSON/i);
  });

  it.each([
    'simulation failed: HostError: Error(WasmVm, InvalidAction)\nEvent log (newest first): ...',
    'SMART_WALLET_FACTORY_CONTRACT must be configured to deploy wallets',
    'publicKeyHex must be a 65-byte uncompressed SEC1 point',
    'CCWAW3SKUVCT6N6GS6NB4S2S2PLVU6KLKIBSXMKJ32SVFVZP35OSWBR7 is not a market tracked by this server',
    'submit failed: {"_attributes":{}}',
    'property foo should not exist',
  ])('never repeats technical text: %s', async (message) => {
    respond(400, { statusCode: 400, message });
    expect(messageFromApiError(await failure(api.listMarkets()))).toBe('Something went wrong. Please try again.');
  });

  it('passes on a plain sentence', async () => {
    respond(400, { statusCode: 400, message: 'invalid or expired code' });
    expect(messageFromApiError(await failure(api.listMarkets()))).toBe('Invalid or expired code.');
  });

  it('reads contract errors by the right contract: 9 means different things', async () => {
    respond(400, { statusCode: 400, message: 'simulation failed: HostError: Error(Contract, #9)' });
    const err = await failure(api.listMarkets());
    expect(messageFromApiError(err, 'market')).toMatch(/closed/i);
    expect(messageFromApiError(err, 'perpetual')).toMatch(/price moved/i);
  });

  it("does not mistake the XLM contract's error 10 for a closed market", async () => {
    respond(400, { message: 'simulation failed: HostError: Error(Contract, #10) "balance is not sufficient to spend"' });
    expect(messageFromApiError(await failure(api.listMarkets()))).toMatch(/enough XLM/);
  });

  it('anything else thrown', () => {
    expect(messageFromApiError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('a submit with no clear answer', () => {
  it.each([
    ['dropped connection', () => fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))],
    ['gateway gave up', () => respond(504, 'gateway timeout')],
    ['backend stopped waiting', () => respond(400, { message: 'transaction abc not confirmed after 30 attempts' })],
  ])('%s: warns it may have gone through', async (_name, arrange) => {
    arrange();
    const err = await failure(submit());
    expect(mayHaveLanded(err)).toBe(true);
    expect(messageFromApiError(err)).toMatch(/may still have gone through/);
  });

  it('a definite refusal does not', async () => {
    respond(400, { message: 'simulation failed: HostError: Error(Contract, #13)' });
    const err = await failure(submit());
    expect(mayHaveLanded(err)).toBe(false);
    expect(messageFromApiError(err)).toMatch(/nothing was traded/i);
  });
});

describe("the backend's own 503 on a submit", () => {
  it('means it was never sent, and says so', async () => {
    respond(503, { statusCode: 503, message: 'The network is busy and your transaction was not sent. Please try again.' });
    const err = await failure(submit());
    expect(mayHaveLanded(err)).toBe(false);
    expect(messageFromApiError(err)).toBe('The network is busy and your transaction was not sent. Please try again.');
  });

  it('but a bare 503 from something in between does not', async () => {
    respond(503, 'Service Unavailable');
    expect(mayHaveLanded(await failure(submit()))).toBe(true);
  });
});

describe('email trades', () => {
  const trade = () => api.emailTrade({ contractId: 'C', function: 'buy', args: {} });

  it.each([
    ['the connection drops', () => Promise.reject(new TypeError('fetch failed'))],
    ['a proxy loses the backend', () => Promise.resolve(new Response('Internal Server Error', { status: 500 }))],
  ])('are sent once more, with the same id, if %s', async (_, lost) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(lost).mockResolvedValueOnce(new Response('{"txHash":"t"}'));
    await expect(trade()).resolves.toEqual({ txHash: 't' });
    const [first, second] = fetchMock.mock.calls.map((c) => c[1]?.body);
    expect(second).toBe(first);
  });

  it.each([400, 429, 504])('are not sent again after a %i', async (status) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{"message":"no"}', { status }));
    await expect(trade()).rejects.toMatchObject({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('are sent twice at most, and then may have landed', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    expect(mayHaveLanded(await failure(trade()))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('carry a new id each time, so the backend can spot a re-sent request', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      respond(200, { txHash: 't' });
      await api.emailTrade({ contractId: 'C', function: 'buy', args: {} });
      ids.push(JSON.parse(String(fetchMock.mock.calls[i][1]?.body)).requestId);
    }
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[0]).not.toBe(ids[1]);
  });
});

describe('isMissingEndpoint', () => {
  it('tells "no such route" from "no such wallet"', async () => {
    respond(404, { message: 'Cannot GET /wallets/by-credential?credentialId=x', statusCode: 404 });
    expect(isMissingEndpoint(await failure(api.getWalletByCredential('x')))).toBe(true);
    respond(404, { message: 'no wallet for that credential', statusCode: 404 });
    expect(isMissingEndpoint(await failure(api.getWalletByCredential('x')))).toBe(false);
  });
});
