export class TapLockout {
  private blockedUntil = 0;

  start(durationMs: number, now = Date.now()) {
    this.blockedUntil = now + Math.max(0, durationMs);
  }

  isLocked(now = Date.now()): boolean {
    return now < this.blockedUntil;
  }
}
