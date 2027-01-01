// @ottili/foundation-extensions — bridge public surface
//
// Public API of the client-side sandboxed-frame bridge (`ottili.ui-bridge/v1`).
//
// Everything a consumer imports from this package comes through this file. Internal helpers
// live in their own modules under `src/bridge/` and are reachable only via the subpath
// exports declared in package.json — never re-exported from here, so a breaking change to an
// internal helper is a private change and needs no major bump.
//
// SSR-safe: this module imports no browser APIs at import time. The bridge only touches the
// DOM through the callbacks and methods a consumer passes in, so the module loads cleanly in
// a Node test runner and in a server-rendered context.

export {
  // protocol constants
  BRIDGE_PROTOCOL,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_MESSAGE_BYTES,
  DEFAULT_MAX_MESSAGES_PER_MINUTE,
  DEFAULT_MAX_DIMENSION,
  DEFAULT_MIN_DIMENSION,
  THEME_MESSAGE_TYPE,
  LOCALE_MESSAGE_TYPE,
  RESIZE_MESSAGE_TYPE,
  MEASURE_MESSAGE_TYPE,
  READY_MESSAGE_TYPE,
  CLOSE_MESSAGE_TYPE,
  SERVER_BRIDGE_PROTOCOL,
  // pure helpers (public, stable)
  serializeTheme,
  themeMessage,
  localeMessage,
  formatCurrency,
  formatNumber,
  formatDate,
  validateResize,
  resizeMessage,
  measureMessage,
  verifyOrigin,
  validateMessage,
  verifyCapability,
  buildResponse,
  checkRate,
  emptyRateState,
} from './public.js';

export type {
  Locale,
  ThemeTokens,
  BridgeState,
  BridgeError,
  BridgeRequest,
  BridgeResponse,
  BridgeMessage,
  BridgeEvent,
  BridgeConfig,
  BridgeSnapshot,
  ResizePayload,
  ThemePushMessage,
  LocalePushMessage,
  ResizePushMessage,
  MeasurePushMessage,
  ControlMessage,
  RateState,
  RateResult,
  RateCheckInput,
  SizeConstraints,
  SizeResult,
  // react binding types
  SandboxedFrameProps,
  UseBridgeResult,
  UseBridgeOptions,
} from './public.js';
