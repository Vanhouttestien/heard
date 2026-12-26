import { afterEach, describe, expect, it, vi } from 'vitest';
import { TapLockout } from './input';
import { loadHoldToSelect, loadTapLockoutMs, saveHoldToSelect, saveTapLockoutMs } from './storage';

afterEach(() => vi.unstubAllGlobals());

describe('tap lockout', () => {
  it('blocks taps for the configured interval after a screen change', () => {
    const lockout = new TapLockout();
    lockout.start(1000, 5000);
    expect(lockout.isLocked(5000)).toBe(true);
    expect(lockout.isLocked(5999)).toBe(true);
    expect(lockout.isLocked(6000)).toBe(false);
  });

  it('allows immediate input when the delay is set to zero', () => {
    const lockout = new TapLockout();
    lockout.start(0, 5000);
    expect(lockout.isLocked(5000)).toBe(false);
  });

  it('persists configurable delay and hold selection with safe defaults', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    });
    expect(loadTapLockoutMs()).toBe(1000);
    expect(loadHoldToSelect()).toBe(false);
    saveTapLockoutMs(1750);
    saveHoldToSelect(true);
    expect(loadTapLockoutMs()).toBe(1750);
    expect(loadHoldToSelect()).toBe(true);
  });
});
