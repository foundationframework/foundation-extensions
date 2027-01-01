// @ottili/foundation-extensions — rate limiting (internal)
//
// A sliding-window counter over request messages, so a chatty frame cannot exhaust the host.
// The window is data, not a timer: everything is a pure function over a timestamp source,
// which is what makes the same check reproducible in the browser, in tests and in a server
// preview. No in-process state, no background jobs — the window advances only when the host
// calls `tick`, which is how the bridge stays honest about elapsed wall-clock time.
//
// SSR-safe: no browser APIs.

import type { BridgeConfig } from './types.js';

export interface RateState {
  readonly windowStart: number;
  readonly count: number;
}

export interface RateResult {
  readonly allowed: boolean;
  readonly state: RateState;
  readonly remaining: number;
  readonly resetInMs: number;
}

export interface RateCheckInput {
  readonly now: number;
  readonly state: RateState;
  readonly config: Pick<BridgeConfig, 'maxMessagesPerMinute'>;
}

/**
 * Advance a sliding window and decide whether one more request is permitted.
 *
 * The window is one minute, sliding: any timestamp older than `now - 60_000` is dropped before
 * the count is incremented. `now` comes from the bridge's clock source (`config.now` or
 * `Date.now`), so tests can drive the limiter deterministically.
 */
export function checkRate(input: RateCheckInput): RateResult {
  const { now, state, config } = input;
  const windowMs = 60_000;
  const max = config.maxMessagesPerMinute ?? 60;
  const windowStart = state.windowStart;
  const elapsed = now - windowStart;
  let count = state.count;
  if (elapsed >= windowMs) {
    // Window fully elapsed: start a fresh window anchored at `now`.
    count = 0;
  }
  const allowed = count < max;
  const nextCount = allowed ? count + 1 : count;
  const resetInMs = windowMs - (now - windowStart);
  return {
    allowed,
    state: Object.freeze({ windowStart, count: nextCount }),
    remaining: Math.max(0, max - nextCount),
    resetInMs: Math.max(0, resetInMs),
  };
}

/** Seed an empty rate state at the given timestamp. */
export function emptyRateState(now: number): RateState {
  return Object.freeze({ windowStart: now, count: 0 });
}

/** Default per-minute limit, mirroring `DEFAULT_MAX_MESSAGES_PER_MINUTE`. */
export const DEFAULT_MAX_MESSAGES_PER_MINUTE = 60;
