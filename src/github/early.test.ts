import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

const URL_ = 'https://api.github.com/graphql';
const body = JSON.stringify({ query: 'query Pr { x }', variables: { number: 1 } });
const init = (token: string): RequestInit => ({ method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body });

// The background and the page each load their own copy of the module; here one copy plays both, and the fake
// browser carries the page's question to the background's answer.
let early: typeof import('./early');
const network = vi.fn(async () => new Response('{"data":1}', { headers: { 'x-ratelimit-remaining': '42' } }));

beforeEach(async () => {
  fakeBrowser.reset();
  vi.resetModules();
  network.mockClear();
  vi.stubGlobal('fetch', network);
  early = await import('./early');
  // As background.ts answers.
  fakeBrowser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const answer = early.answerEarly(message);
    if (!answer) return;
    answer.then(sendResponse);
    return true;
  });
});

describe('keyOf', () => {
  it('is the same for the same request with another token, and differs by body', () => {
    expect(early.keyOf(URL_, init('a'))).toBe(early.keyOf(URL_, init('b')));
    expect(early.keyOf(URL_, { ...init('a'), body: '{}' })).not.toBe(early.keyOf(URL_, init('a')));
  });
});

describe('apiFetch', () => {
  it("gives a page the background's answer, status and headers included, once", async () => {
    early.keepEarlyAnswers();
    // The background's own query reads the body; the kept answer still has it.
    expect(await (await early.apiFetch(URL_, init('a'))).json()).toEqual({ data: 1 });

    early.takeEarlyAnswers();
    const taken = await early.apiFetch(URL_, init('a'));
    expect(network).toHaveBeenCalledOnce();
    expect([taken.status, taken.headers.get('x-ratelimit-remaining'), await taken.json()]).toEqual([200, '42', { data: 1 }]);

    // Taken: a second page asking finds nothing. (Asked here directly: this copy also keeps answers, as no page does.)
    expect(await early.answerEarly({ type: 'early', key: early.keyOf(URL_, init('a')) })).toBeNull();
  });

  it('makes the request itself when the background has no answer for it', async () => {
    early.takeEarlyAnswers();
    expect(await (await early.apiFetch(URL_, init('a'))).json()).toEqual({ data: 1 });
    expect(network).toHaveBeenCalledOnce();
  });

  // A request that waits on an earlier answer can start in the page before the background has started it.
  it('does not send in the background a request that a page asked for too soon, for KEEP_MS', async () => {
    vi.useFakeTimers();
    try {
      // The page asks first, finds nothing, and sends its own.
      expect(await early.answerEarly({ type: 'early', key: early.keyOf(URL_, init('a')) })).toBeNull();
      early.keepEarlyAnswers();
      await expect(early.apiFetch(URL_, init('a'))).rejects.toThrow('The page sent this request itself');
      expect(network).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(15_000);
      await early.apiFetch(URL_, init('a'));
      expect(network).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('prefetchRequest', () => {
  it('reads the URL and depth that prefetchInBackground sends, and nothing from other messages', async () => {
    const received = new Promise<unknown>((done) => fakeBrowser.runtime.onMessage.addListener((message) => void done(message)));
    early.prefetchInBackground(new URL('https://github.com/o/r/pull/1'), 'first');
    const request = early.prefetchRequest(await received);
    expect(request?.url.href).toBe('https://github.com/o/r/pull/1');
    expect(request?.depth).toBe('first');
    expect(early.prefetchRequest({ type: 'prefetch', url: 'https://github.com/o/r' })?.depth).toBe('all');
    expect(early.prefetchRequest({ type: 'early', key: 'k' })).toBeNull();
    expect(early.prefetchRequest({ type: 'prefetch', url: 'not a url' })).toBeNull();
    expect(early.prefetchRequest('reload')).toBeNull();
  });
});
