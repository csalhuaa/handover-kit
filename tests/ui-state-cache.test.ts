import { describe, expect, it, vi } from 'vitest';
import { createBundleCache, type CheckBundle } from '../src/ui/api/state-cache.js';

function bundle(label: string, content = label): CheckBundle {
  return {
    state: { seal: { checkedAt: label, state: 'ready' } } as unknown as CheckBundle['state'],
    inbox: { items: [] },
    finalIssues: [{ rule: content, document: null, message: content, hint: null }],
  };
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

describe('bundle cache (stale-while-revalidate)', () => {
  it('computes once and serves the cached value without recomputing', async () => {
    const compute = vi.fn(async () => bundle('a'));
    const cache = createBundleCache(compute);
    const [first, second] = await Promise.all([cache.get(), cache.get()]);
    expect(first).toBe(second);
    await cache.get();
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('after invalidate it serves the old value at once and recomputes in the background', async () => {
    let n = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const compute = vi.fn(async () => {
      n += 1;
      if (n > 1) await gate;
      return bundle(`v${n}`);
    });
    const onRefreshed = vi.fn();
    const cache = createBundleCache(compute, { onRefreshed });
    expect((await cache.get()).state.seal.checkedAt).toBe('v1');

    cache.invalidate();
    expect(compute).toHaveBeenCalledTimes(1); // lazy: nothing computed until somebody asks
    expect((await cache.get()).state.seal.checkedAt).toBe('v1'); // stale value, immediately
    expect(compute).toHaveBeenCalledTimes(2);
    expect(onRefreshed).not.toHaveBeenCalled();

    release();
    await tick();
    expect(onRefreshed).toHaveBeenCalledTimes(1);
    expect((await cache.get()).state.seal.checkedAt).toBe('v2');
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('a change while recomputing triggers one more computation and no refresh notice for an equal result', async () => {
    let n = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const compute = vi.fn(async () => {
      n += 1;
      if (n === 2) await gate;
      return bundle(`t${n}`, 'same');
    });
    const onRefreshed = vi.fn();
    const cache = createBundleCache(compute, { onRefreshed });
    await cache.get();
    cache.invalidate();
    await cache.get(); // starts computation #2
    cache.invalidate(); // changed again while it runs
    release();
    await tick();
    await tick();
    expect(compute).toHaveBeenCalledTimes(3);
    expect(onRefreshed).not.toHaveBeenCalled(); // only checkedAt differs, and that does not count
  });

  it('serves a value older than maxAgeMs and refreshes it in the background', async () => {
    let clock = 0;
    let n = 0;
    const compute = vi.fn(async () => bundle(`v${++n}`));
    const onRefreshed = vi.fn();
    const cache = createBundleCache(compute, { maxAgeMs: 1000, now: () => clock, onRefreshed });
    await cache.get();
    clock = 500;
    await cache.get();
    expect(compute).toHaveBeenCalledTimes(1);
    clock = 2000;
    expect((await cache.get()).state.seal.checkedAt).toBe('v1');
    await tick();
    expect(compute).toHaveBeenCalledTimes(2);
    expect((await cache.get()).state.seal.checkedAt).toBe('v2');
  });

  it('keeps the stale value when a recomputation fails, and rejects only the first computation', async () => {
    let n = 0;
    const compute = vi.fn(async () => {
      n += 1;
      if (n === 2) throw new Error('boom');
      return bundle(`v${n}`);
    });
    const cache = createBundleCache(compute);
    await cache.get();
    cache.invalidate();
    expect((await cache.get()).state.seal.checkedAt).toBe('v1');
    await tick();
    expect((await cache.get()).state.seal.checkedAt).toBe('v1');
    const failing = createBundleCache(async () => {
      throw new Error('first');
    });
    await expect(failing.get()).rejects.toThrow('first');
  });

  it('close() waits for the computation in flight', async () => {
    let release!: () => void;
    let finished = false;
    const cache = createBundleCache(
      () =>
        new Promise<CheckBundle>((resolve) => {
          release = () => {
            finished = true;
            resolve(bundle('v1'));
          };
        }),
    );
    void cache.get();
    const closing = cache.close().then(() => finished);
    release();
    expect(await closing).toBe(true);
  });
});
