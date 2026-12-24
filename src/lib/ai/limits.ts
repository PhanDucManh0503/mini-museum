/**
 * Caps how often one person can call the AI, so a stuck upload form or a misuse cannot run up the bill.
 *
 * Counts live in this server instance's memory: on Vercel each instance counts on its own and forgets on restart.
 * That is enough to stop a loop from one browser; the hard monthly cap is the spend limit set in the Claude Console
 * (docs/PLAN.md, P4.1).
 */
export class CallLimiter {
  private calls = new Map<string, number[]>();
  private swept = 0;

  constructor(
    private readonly maxCalls: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records a call for `key` and returns true, or returns false when `key` has used up its calls in the window. */
  take(key: string): boolean {
    const now = this.now();
    // Keys whose calls have all left the window go, once a window, so a long-lived server does not keep every one.
    if (now - this.swept >= this.windowMs) {
      this.swept = now;
      for (const [k, times] of this.calls) if (now - times[times.length - 1] >= this.windowMs) this.calls.delete(k);
    }
    const recent = (this.calls.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.maxCalls) {
      this.calls.set(key, recent);
      return false;
    }
    recent.push(now);
    this.calls.set(key, recent);
    return true;
  }
}
