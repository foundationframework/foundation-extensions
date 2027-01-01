// @ottili/foundation-extensions — bridge protocol constants (public)
//
// This package owns the *browser-side* sandboxed-frame bridge protocol, `ottili.ui-bridge/v1`.
// It is deliberately distinct from the server-side extension bridge envelope
// (`ottili.extension.bridge/v2`, exported by `@ottili/contracts-core/extensions`), which carries
// `correlation_id` / `installation_id` / `method` between the extension runtime and a host
// service. The two protocols serve different hops: this one is postMessage between a host page
// and an iframe; the other is HTTP/WebSocket between the runtime and the platform. Keeping the
// constant here (rather than re-using the server one) is what stops a frame message from being
// validated against the wrong envelope.
//
// SSR-safe: no browser APIs, no side effects, tree-shakeable named exports.

/** Protocol string the host and the frame must agree on. */
export const BRIDGE_PROTOCOL = 'ottili.ui-bridge/v1' as const;

/** Default request/response timeout in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 15000;

/** Default maximum size of a single serialised message payload, in bytes. */
export const DEFAULT_MAX_MESSAGE_BYTES = 16384;

/** Default maximum number of request messages a frame may send per minute. */
export const DEFAULT_MAX_MESSAGES_PER_MINUTE = 60;

/** Default maximum dimension a frame may report, in CSS pixels. */
export const DEFAULT_MAX_DIMENSION = 4096;

/** Default minimum dimension a frame may report, in CSS pixels. */
export const DEFAULT_MIN_DIMENSION = 0;

/** Wire tag pushed into the frame for theme propagation. */
export const THEME_MESSAGE_TYPE = 'ottili.ui-bridge/v1:theme' as const;

/** Wire tag pushed into the frame for locale propagation. */
export const LOCALE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:locale' as const;

/** Wire tag a frame uses to report its size. */
export const RESIZE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:resize' as const;

/** Wire tag the host uses to ask the frame to re-measure. */
export const MEASURE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:measure' as const;

/** Wire tag a frame uses to signal it has loaded. */
export const READY_MESSAGE_TYPE = 'ottili.ui-bridge/v1:ready' as const;

/** Wire tag a frame uses to signal it is closing. */
export const CLOSE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:close' as const;

/** The server-side bridge protocol this one must not be confused with. */
export const SERVER_BRIDGE_PROTOCOL = 'ottili.extension.bridge/v2' as const;
