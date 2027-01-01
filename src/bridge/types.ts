// @ottili/foundation-extensions — bridge types
//
// SSR-safe: this module imports nothing that touches window/document at import time. Every
// browser API is reached through the `BridgeOptions` callbacks or through methods that are only
// called from a browser context.

import type { JsonValue } from '@ottili/contracts-core/canonical';

/** BCP 47 locale tag. */
export type Locale = string;

/** A design-token set. Keys are the token names; values are CSS-ready strings. */
export interface ThemeTokens {
  readonly colour: Record<string, string>;
  readonly spacing: Record<string, string>;
  readonly typography: Record<string, string>;
  readonly radius: Record<string, string>;
  readonly elevation: Record<string, string>;
  readonly motion: Record<string, string>;
  readonly density: Record<string, string>;
}

export type BridgeState = 'idle' | 'loading' | 'ready' | 'error' | 'terminated';

export interface BridgeError {
  readonly code: string;
  readonly message: string;
  readonly detail?: string;
}

export interface BridgeRequest {
  readonly id: string;
  readonly capability: string;
  readonly payload: JsonValue;
}

export interface BridgeResponse {
  readonly id: string;
  readonly ok: boolean;
  // The builder always states both keys, so the value may be present and `undefined`. The
  // contract says so instead of leaving it to the reader.
  readonly payload?: JsonValue | undefined;
  readonly error?: BridgeError | undefined;
}

export interface BridgeMessage {
  readonly kind: 'request' | 'response';
  readonly id: string;
  readonly capability?: string;
  readonly payload?: JsonValue;
  readonly ok?: boolean;
  readonly error?: BridgeError;
}

export interface BridgeEvent {
  readonly type: 'request' | 'response' | 'state' | 'theme' | 'locale' | 'resize' | 'error';
  readonly message: BridgeMessage | null;
  readonly state?: BridgeState;
  readonly error?: BridgeError;
}

export interface BridgeConfig {
  readonly frameOrigin: string;
  readonly allowedOrigins?: readonly string[];
  readonly capabilities: readonly string[];
  readonly timeoutMs?: number;
  readonly maxMessageBytes?: number;
  readonly maxMessagesPerMinute?: number;
  readonly onEvent?: (event: BridgeEvent) => void;
  readonly onError?: (error: BridgeError) => void;
  readonly onStateChange?: (state: BridgeState) => void;
  readonly onResize?: (payload: ResizePayload) => void;
  readonly onReady?: () => void;
  readonly onTerminate?: (reason: string) => void;
  readonly now?: () => number;
  readonly timer?: BridgeTimer;
  readonly postMessage?: (target: unknown, message: unknown, targetOrigin: string) => void;
  readonly createId?: () => string;
  readonly handler?: BridgeRequestHandler;
}

export interface ResizePayload {
  readonly width: number;
  readonly height: number;
}

export interface ThemePushMessage {
  readonly type: 'ottili.ui-bridge/v1:theme';
  readonly tokens: ThemeTokens;
}

export interface LocalePushMessage {
  readonly type: 'ottili.ui-bridge/v1:locale';
  readonly locale: Locale;
}

export interface ResizePushMessage {
  readonly type: 'ottili.ui-bridge/v1:resize';
  readonly payload: ResizePayload;
}

export interface MeasurePushMessage {
  readonly type: 'ottili.ui-bridge/v1:measure';
}

export type ControlMessage =
  | ThemePushMessage
  | LocalePushMessage
  | ResizePushMessage
  | MeasurePushMessage;

export interface BridgeSnapshot {
  readonly state: BridgeState;
  readonly capabilities: readonly string[];
  readonly pending: readonly string[];
  readonly error: BridgeError | null;
}

// ---------------------------------------------------------------------------
// Bridge instance (returned by `createBridge`)
// ---------------------------------------------------------------------------

/** Clock + timer abstraction so the bridge is deterministic in tests. */
export interface BridgeTimer {
  readonly now: () => number;
  readonly setTimeout: (handler: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
}

/** One request the frame made that has not yet been answered. */
export interface PendingRequest {
  readonly id: string;
  readonly capability: string;
  readonly startedAt: number;
  readonly timer: unknown;
}

/** An inbound message event, shaped like a `MessageEvent` without touching DOM types. */
export interface BridgeInboundEvent {
  readonly origin: string;
  readonly source: unknown;
  readonly data: unknown;
}

/** A handler that answers one frame request. Return a response envelope or throw. */
export type BridgeRequestHandler = (
  request: BridgeRequest,
) => BridgeResponse | Promise<BridgeResponse>;


/** Result of a verification step (origin, message envelope, capability). */
export interface VerifyResult {
  readonly ok: boolean;
  readonly error?: BridgeError;
}

/** The live bridge object. Every method is safe to call from any context. */
export interface Bridge {
  readonly config: BridgeConfig;
  /** Freeze the current view of state, capabilities, pending and error. */
  readonly snapshot: () => BridgeSnapshot;
  /** Process one inbound message event. Returns the validation result. */
  readonly handleMessage: (event: BridgeInboundEvent) => VerifyResult;
  /** Bind the frame window explicitly (also flushes any queued outbound messages). */
  readonly bind: (target: unknown) => void;
  /** Send a request to the frame and await its response. */
  readonly request: (
    capability: string,
    payload: JsonValue,
    options?: { readonly timeoutMs?: number; readonly signal?: AbortSignal },
  ) => Promise<BridgeResponse>;
  /** Answer a request the frame made. */
  readonly respond: (
    id: string,
    ok: boolean,
    payload?: JsonValue,
    error?: BridgeError,
  ) => boolean;
  /** Push theme tokens into the frame. */
  readonly setTheme: (tokens: ThemeTokens) => void;
  /** Push a locale into the frame. */
  readonly setLocale: (locale: Locale) => void;
  /** Ask the frame to report its size. */
  readonly measure: () => void;
  /** Apply a size the frame reported (validates first). */
  readonly applyResize: (payload: ResizePayload) => void;
  /** Move the bridge to `terminated` and clear all pending correlations. */
  readonly terminate: (reason: string) => void;
  /** Release timers and drop the frame reference. Safe to call twice. */
  readonly destroy: () => void;
}

// ---------------------------------------------------------------------------
// Frame wrapper + React binding (declared here so `public.ts` can re-export them
// with `export type` under `verbatimModuleSyntax`; the implementations live in
// `./frame.js` and `./use-bridge.js`).
// ---------------------------------------------------------------------------

/** Default limits shared by `createBridge` and `SandboxedFrame`. */
export interface BridgeLimits {
  readonly timeoutMs?: number;
  readonly maxMessageBytes?: number;
  readonly maxMessagesPerMinute?: number;
  readonly maxDimension?: number;
  readonly minDimension?: number;
}

/** One design-token category the host can push into a frame. */
export type ThemeCategory =
  | 'colour'
  | 'spacing'
  | 'typography'
  | 'radius'
  | 'elevation'
  | 'motion'
  | 'density';

/** Render attributes for a sandboxed iframe. Controlled by `SandboxedFrame`. */
export interface SandboxedFrameProps {
  readonly src: string;
  readonly title: string;
  readonly frameOrigin: string;
  readonly allowedOrigins?: readonly string[];
  readonly capabilities: readonly string[];
  readonly limits?: BridgeLimits;
  readonly theme?: ThemeTokens;
  readonly locale?: Locale;
  readonly className?: string;
  readonly style?: Readonly<Record<string, string>>;
  readonly minWidth?: number;
  readonly minHeight?: number;
  readonly maxWidth?: number;
  readonly maxHeight?: number;
  readonly loading?: 'eager' | 'lazy';
  readonly sandbox?: readonly (
    | 'allow-scripts'
    | 'allow-same-origin'
    | 'allow-forms'
    | 'allow-popups'
    | 'allow-modals'
    | 'allow-orientation-lock'
    | 'allow-pointer-lock'
    | 'allowpresentation'
    | 'allow-top-navigation'
    | 'allow-downloads'
  )[];
  readonly onReady?: () => void;
  readonly onTerminate?: (reason: string) => void;
  readonly onResize?: (payload: ResizePayload) => void;
  readonly onEvent?: (event: BridgeEvent) => void;
  readonly onError?: (error: BridgeError) => void;
  readonly onStateChange?: (state: BridgeState) => void;
  readonly children?: unknown;
}

/** Result value returned by the `useBridge` React hook. */
export interface UseBridgeResult {
  readonly bridge: Bridge | null;
  readonly state: BridgeState;
  readonly error: BridgeError | null;
  readonly pending: readonly string[];
  readonly bind: (ref: unknown) => void;
  readonly request: (
    capability: string,
    payload: JsonValue,
    options?: { readonly timeoutMs?: number; readonly signal?: AbortSignal },
  ) => Promise<BridgeResponse>;
  readonly respond: (
    id: string,
    ok: boolean,
    payload?: JsonValue,
    error?: BridgeError,
  ) => boolean;
  readonly setTheme: (tokens: ThemeTokens) => void;
  readonly setLocale: (locale: Locale) => void;
  readonly measure: () => void;
  readonly applyResize: (payload: ResizePayload) => void;
  readonly terminate: (reason: string) => void;
  readonly destroy: () => void;
}

/** Options for the `useBridge` React hook. */
export interface UseBridgeOptions {
  readonly frameOrigin: string;
  readonly allowedOrigins?: readonly string[];
  readonly capabilities: readonly string[];
  readonly limits?: BridgeLimits;
  readonly theme?: ThemeTokens;
  readonly locale?: Locale;
  readonly onReady?: () => void;
  readonly onTerminate?: (reason: string) => void;
  readonly onResize?: (payload: ResizePayload) => void;
  readonly onEvent?: (event: BridgeEvent) => void;
  readonly onError?: (error: BridgeError) => void;
  readonly onStateChange?: (state: BridgeState) => void;
}
