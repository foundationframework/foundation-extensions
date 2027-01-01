// @ottili/foundation-extensions — subpath "./host"
//
// The host side of the sandboxed iframe. Chapter 21: third-party web UI runs only cross-origin,
// in a sandboxed frame, with exact origin, source-window, protocol and message-schema checks,
// size and rate limits, request correlation and termination of an unresponsive frame.
//
// Two things here are easy to get subtly wrong and are therefore written out rather than left to
// a caller:
//
//   `allow-same-origin` is never in the sandbox attribute. With `allow-scripts` it would give the
//   frame the host's origin — its storage, its cookies and its DOM — which is the whole boundary.
//   `frameAttributes` builds the value from a fixed list and has no parameter that could add it.
//
//   `event.origin` and `event.source` answer different questions. The origin says which site sent
//   the message; the source says which window. An app with two frames on one origin passes the
//   origin check from either of them, so the host compares the source window identity too.

import {
  BRIDGE_PROTOCOL,
  bridgeFindings,
  cspFor,
  DEFAULT_MAX_MESSAGE_BYTES,
  DEFAULT_MAX_MESSAGES_PER_MINUTE,
} from '@ottili/contracts-core/extensions';
import type {
  ExtensionsBridgeSession,
  ExtensionsFinding,
  ExtensionsInstallationState,
} from '@ottili/contracts-core/extensions';

export const MODULE_ID = 'ottili.foundation.extensions/host' as const;
export { BRIDGE_PROTOCOL, cspFor };

/** The sandbox tokens a third-party frame gets, and the only ones it gets. */
export const SANDBOX_TOKENS: readonly string[] = Object.freeze(['allow-scripts']);

/**
 * Tokens that would undo the boundary, named so a test can assert their absence.
 *
 * `allow-same-origin` collapses the origin, `allow-top-navigation` lets a frame navigate the
 * Console away, `allow-downloads` lets it hand the user a file the Console appears to vouch for,
 * `allow-popups` reopens both of the first two in a new window, and `allow-modals` lets it block
 * the host's own event loop behind a dialog nobody asked for.
 */
export const FORBIDDEN_SANDBOX_TOKENS: readonly string[] = Object.freeze([
  'allow-downloads',
  'allow-modals',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-same-origin',
  'allow-top-navigation',
  'allow-top-navigation-by-user-activation',
]);

export interface FrameAttributes {
  readonly src: string;
  readonly sandbox: string;
  readonly csp: string;
  readonly referrerpolicy: string;
  readonly allow: string;
  readonly loading: string;
  readonly title: string;
}

/**
 * The attributes a host renders for one extension frame.
 *
 * `allow` is empty rather than absent: an empty permissions policy denies every powerful feature,
 * and omitting the attribute inherits the host document's, which is not the same thing.
 */
export function frameAttributes(input: {
  readonly url: string;
  readonly allowedOrigins: readonly string[];
  readonly hostOrigin: string;
  readonly title: string;
}): FrameAttributes {
  return Object.freeze({
    src: input.url,
    sandbox: SANDBOX_TOKENS.join(' '),
    csp: cspFor({ allowedOrigins: input.allowedOrigins, hostOrigin: input.hostOrigin }),
    referrerpolicy: 'no-referrer',
    allow: '',
    loading: 'lazy',
    title: input.title,
  });
}

export interface HostMessageEvent {
  readonly origin: string;
  readonly source: unknown;
  readonly data: unknown;
}

export interface HostDecision {
  readonly accepted: boolean;
  readonly findings: readonly ExtensionsFinding[];
  readonly terminate: boolean;
  readonly termination_reason:
    | 'rate_exceeded'
    | 'size_exceeded'
    | 'protocol_violation'
    | 'unresponsive'
    | null;
}

export interface HostOptions {
  readonly session: ExtensionsBridgeSession;
  readonly frameWindow: unknown;
  readonly installationState: ExtensionsInstallationState;
  readonly now?: () => number;
  /** How long a request may go unanswered before the frame counts as unresponsive. */
  readonly responseTimeoutMs?: number;
}

/**
 * One frame's message discipline.
 *
 * Keeps the sliding window and the open correlations, so a caller that forgets to pass one of
 * them cannot accidentally disable a limit. Every refusal terminates the session: a frame that
 * violates the protocol is either broken or hostile, and the host cannot tell which.
 */
export class ExtensionHost {
  readonly #session: ExtensionsBridgeSession;
  readonly #frameWindow: unknown;
  readonly #now: () => number;
  readonly #timeoutMs: number;
  #installationState: ExtensionsInstallationState;
  #terminated: HostDecision['termination_reason'] = null;
  readonly #window: number[] = [];
  readonly #open = new Map<string, number>();

  constructor(options: HostOptions) {
    this.#session = options.session;
    this.#frameWindow = options.frameWindow;
    this.#installationState = options.installationState;
    this.#now = options.now ?? (() => Date.now());
    this.#timeoutMs = options.responseTimeoutMs ?? 15000;
  }

  get session(): ExtensionsBridgeSession {
    return this.#session;
  }

  get terminated(): boolean {
    return this.#terminated !== null;
  }

  get terminationReason(): HostDecision['termination_reason'] {
    return this.#terminated;
  }

  get openCorrelations(): readonly string[] {
    return Object.freeze([...this.#open.keys()].sort());
  }

  /** The installation moved; a disabled installation's frame stops being served. */
  observeInstallationState(state: ExtensionsInstallationState): void {
    this.#installationState = state;
  }

  /** Requests that were never answered. Chapter 21's "terminates unresponsive frames". */
  overdue(): readonly string[] {
    const now = this.#now();
    return Object.freeze(
      [...this.#open.entries()]
        .filter(([, at]) => now - at > this.#timeoutMs)
        .map(([id]) => id)
        .sort(),
    );
  }

  /** Terminate for unresponsiveness if anything is overdue. Returns whether it did. */
  sweep(): boolean {
    if (this.#terminated !== null) return false;
    if (this.overdue().length === 0) return false;
    this.#terminated = 'unresponsive';
    return true;
  }

  /**
   * Decide one inbound `message` event.
   *
   * The byte length is measured from the serialised data rather than taken from the message: a
   * frame that declared its own size would declare whatever got it past the limit.
   */
  receive(event: HostMessageEvent): HostDecision {
    if (this.#terminated !== null) {
      return Object.freeze({
        accepted: false,
        findings: Object.freeze([
          { code: 'session_closed', path: '$.session', detail: this.#terminated },
        ]),
        terminate: false,
        termination_reason: this.#terminated,
      });
    }
    const now = this.#now();
    while (this.#window.length > 0 && now - (this.#window[0] as number) > 60000) {
      this.#window.shift();
    }
    let byteLength: number;
    try {
      byteLength = new TextEncoder().encode(JSON.stringify(event.data ?? null)).length;
    } catch {
      byteLength = Number.MAX_SAFE_INTEGER;
    }

    const findings = bridgeFindings({
      message: event.data,
      session: this.#session,
      observedOrigin: event.origin,
      sourceIsSessionFrame: event.source === this.#frameWindow,
      byteLength,
      messagesInWindow: this.#window.length + 1,
      openCorrelations: this.openCorrelations,
      installationState: this.#installationState,
    });
    this.#window.push(now);

    if (findings.length === 0) {
      const message = event.data as { kind: string; correlation_id: string };
      if (message.kind === 'request') this.#open.set(message.correlation_id, now);
      if (message.kind === 'response') this.#open.delete(message.correlation_id);
      return Object.freeze({
        accepted: true,
        findings: Object.freeze([]),
        terminate: false,
        termination_reason: null,
      });
    }

    const codes = new Set(findings.map((f) => f.code));
    const reason = codes.has('rate_exceeded')
      ? ('rate_exceeded' as const)
      : codes.has('message_too_large')
        ? ('size_exceeded' as const)
        : ('protocol_violation' as const);
    this.#terminated = reason;
    return Object.freeze({
      accepted: false,
      findings,
      terminate: true,
      termination_reason: reason,
    });
  }
}

export const DEFAULT_LIMITS = Object.freeze({
  max_message_bytes: DEFAULT_MAX_MESSAGE_BYTES,
  max_messages_per_minute: DEFAULT_MAX_MESSAGES_PER_MINUTE,
});

export interface ModuleDescriptor {
  readonly module_id: string;
  readonly package: string;
  readonly version: string;
  readonly stage: 'Q';
  readonly declared_dependencies: readonly string[];
}

export function describeModule(): ModuleDescriptor {
  return Object.freeze({
    module_id: MODULE_ID,
    package: '@ottili/foundation-extensions',
    version: '3.0.0-alpha.1',
    stage: 'Q' as const,
    declared_dependencies: Object.freeze(['@ottili/contracts-core']),
  });
}
