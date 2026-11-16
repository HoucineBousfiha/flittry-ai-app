import { describe, expect, it, vi } from 'vitest';

import { hedged } from './hedge';

/** The backup request for slow AI answers. */

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    });
  });

describe('hedged', () => {
  it('a fast answer: one call, no backup', async () => {
    const run = vi.fn(async (signal: AbortSignal) => {
      await wait(5, signal);
      return 'first';
    });
    await expect(hedged(run, 50)).resolves.toBe('first');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('a slow first answer: the backup starts and the first to answer wins, the other is cancelled', async () => {
    const aborted: number[] = [];
    const run = vi.fn(async (signal: AbortSignal, attempt: number) => {
      signal.addEventListener('abort', () => aborted.push(attempt));
      await wait(attempt === 0 ? 200 : 10, signal);
      return attempt === 0 ? 'slow' : 'backup';
    });
    await expect(hedged(run, 20)).resolves.toBe('backup');
    expect(run).toHaveBeenCalledTimes(2);
    expect(aborted).toContain(0);
  });

  it('a quick failure: that error at once, no backup', async () => {
    const run = vi.fn(async () => {
      throw new Error('down');
    });
    await expect(hedged(run, 50)).rejects.toThrow('down');
    await new Promise((r) => setTimeout(r, 70));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('once both run, one failure is not enough: the other can still answer', async () => {
    const run = vi.fn(async (signal: AbortSignal, attempt: number) => {
      if (attempt === 1) throw new Error('backup failed');
      await wait(60, signal);
      return 'first';
    });
    await expect(hedged(run, 20)).resolves.toBe('first');
  });
});
