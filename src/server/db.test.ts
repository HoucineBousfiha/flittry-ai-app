import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchWithConnectRetry, isConnectError } from './db';

const refused = (address: string) => Object.assign(new Error(`connect ECONNREFUSED ${address}`), { code: 'ECONNREFUSED' });
/** What Node's fetch throws when every address of the host refused (IPv6 and IPv4). */
const cantConnect = () => new TypeError('fetch failed', { cause: new AggregateError([refused('::1:443'), refused('127.0.0.1:443')]) });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('database connection retries', () => {
  it('knows a connection that never opened from one that broke after sending', () => {
    expect(isConnectError(cantConnect())).toBe(true);
    expect(isConnectError(new TypeError('fetch failed', { cause: Object.assign(new Error('timeout'), { code: 'UND_ERR_CONNECT_TIMEOUT' }) }))).toBe(true);
    expect(isConnectError(new TypeError('fetch failed', { cause: Object.assign(new Error('reset'), { code: 'ECONNRESET' }) }))).toBe(false);
    expect(isConnectError(new Error('syntax error at or near'))).toBe(false);
  });

  it('tries again when the connection could not be opened', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(cantConnect()).mockResolvedValueOnce(new Response('ok'));
    vi.stubGlobal('fetch', fetch);
    expect(await (await fetchWithConnectRetry('https://db.example')).text()).toBe('ok');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('gives up after two more tries', async () => {
    const fetch = vi.fn().mockRejectedValue(cantConnect());
    vi.stubGlobal('fetch', fetch);
    await expect(fetchWithConnectRetry('https://db.example')).rejects.toThrow('fetch failed');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('never repeats a request that may have reached the database', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('fetch failed', { cause: Object.assign(new Error('reset'), { code: 'ECONNRESET' }) }));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchWithConnectRetry('https://db.example')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
