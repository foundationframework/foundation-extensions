// @ottili/foundation-extensions — bridge public surface (internal aggregator)
//
// `index.ts` re-exports from here. Keeping the re-exports in one file means the public surface
// is a single list a reviewer can scan, and the internal modules stay free to move around.
//
// NOTE: this file uses *explicit* named re-exports, never `export *`. Several internal modules
// re-state a protocol constant (rate.ts re-states DEFAULT_MAX_MESSAGES_PER_MINUTE, size.ts
// re-states the dimension/resize/measure constants, theme.ts re-states the theme/locale tags).
// `export *` would make those ambiguous at build time; explicit names keep one canonical home
// per symbol (protocol.ts) while letting each module use the constant locally.
//
// TS1205 guard: `tsconfig.base.json` sets `verbatimModuleSyntax`, so every type-only symbol
// must be re-exported with `export type`. A plain `export` of a type would emit a runtime
// binding that does not exist. Value re-exports stay plain `export`.

export {
  // protocol constants (canonical home: ./protocol.ts)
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
} from './protocol.js';

export {
  // rate limiter
  checkRate,
  emptyRateState,
  DEFAULT_MAX_MESSAGES_PER_MINUTE as _RATE_DEFAULT_MAX_MESSAGES_PER_MINUTE,
} from './rate.js';

export {
  // size handshake
  validateResize,
  resizeMessage,
  measureMessage,
  DEFAULT_MAX_DIMENSION as _SIZE_DEFAULT_MAX_DIMENSION,
  DEFAULT_MIN_DIMENSION as _SIZE_DEFAULT_MIN_DIMENSION,
} from './size.js';

export {
  // theme / i18n
  serializeTheme,
  themeMessage,
  localeMessage,
  formatCurrency,
  formatNumber,
  formatDate,
} from './theme.js';

export {
  // verification
  verifyOrigin,
  validateMessage,
  verifyCapability,
  buildResponse,
} from './verify.js';

// Type-only re-exports. `verbatimModuleSyntax` (tsconfig.base.json) requires `export type`
// for every symbol that is only a type — a plain `export` would emit a runtime binding that
// does not exist and, worse, would pull the whole module into the value graph.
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
  SandboxedFrameProps,
  UseBridgeResult,
  UseBridgeOptions,
} from './types.js';

export type { RateState, RateResult, RateCheckInput } from './rate.js';
export type { SizeConstraints, SizeResult } from './size.js';
