# Component Contract — Sandboxed-Frame Extensions (Bridge)

`@ottili/foundation-extensions` bridge surface, client side. Protocol `ottili.ui-bridge/v1`.
Normative source for every component, hook and utility in this job. Reviewers derive the test
list from this document; the TypeScript types in `./index.ts` and the modules under `./` must stay
consistent with it. Anything not listed here is internal and may change without a major bump.

## 0. SSR safety, tree-shaking, side effects

- No `window` / `document` / `navigator` reference at module import time. Browser APIs are reached
  only through callbacks (`config.postMessage`, `config.now`) or inside methods called from a
  browser context.
- Every module is a set of named exports with `sideEffects: false` in `package.json`, so unused
  imports are elided. No module registers global listeners on load.
- No module-level mutable state. A `Bridge` instance owns its state; two instances do not share.

## 1. Public API surface

Exported from `packages/foundation-extensions/src/bridge/index.ts`:

| Export | Kind | Purpose |
|---|---|---|
| `createBridge` | function | Build a bridge instance for one frame |
| `SandboxedFrame` | class | High-level frame wrapper (render attrs + bridge) |
| `useBridge` | hook (React) | React binding |
| `BRIDGE_PROTOCOL` | const | `'ottili.ui-bridge/v1'` |
| `DEFAULT_TIMEOUT_MS` | const | 15000 |
| `DEFAULT_MAX_MESSAGE_BYTES` | const | 16384 |
| `DEFAULT_MAX_MESSAGES_PER_MINUTE` | const | 60 |
| `DEFAULT_MAX_DIMENSION` / `DEFAULT_MIN_DIMENSION` | const | 4096 / 0 |
| `THEME_MESSAGE_TYPE` / `LOCALE_MESSAGE_TYPE` | const | wire tags |
| `RESIZE_MESSAGE_TYPE` / `MEASURE_MESSAGE_TYPE` | const | wire tags |
| `READY_MESSAGE_TYPE` / `CLOSE_MESSAGE_TYPE` | const | wire tags |
| `SERVER_BRIDGE_PROTOCOL` | const | `'ottili.extension.bridge/v2'` (distinct, never mixed) |
| `DEFAULT_BRIDGE_LIMITS` | const | composite default config |
| `serializeTheme`, `themeMessage`, `localeMessage` | function | pure message builders |
| `formatCurrency`, `formatNumber`, `formatDate` | function | `Intl` formatting |
| `validateResize`, `resizeMessage`, `measureMessage` | function | size handshake |
| `verifyOrigin`, `validateMessage`, `verifyCapability` | function | verification |
| `buildResponse`, `checkRate`, `emptyRateState` | function | response + rate |
| Types | types | `BridgeConfig`, `BridgeEvent`, `BridgeRequest`, `BridgeResponse`, `BridgeMessage`, `BridgeState`, `BridgeError`, `BridgeSnapshot`, `ThemeTokens`, `Locale`, `ResizePayload`, `SizeConstraints`, `SizeResult`, `RateState`, `RateResult`, `RateCheckInput`, `ControlMessage`, `SandboxedFrameProps`, `UseBridgeResult`, `UseBridgeOptions` |

Internal (reachable only via the `./bridge/internal/*` subpath, never re-exported from `index.ts`):
`verifyOrigin`, `validateMessage`, `serializeTheme`, `applyTheme`, `buildResponse`, `checkRate`,
`emptyRateState`, `verifyCapability`. A breaking change to any of them is a private change.

## 2. createBridge(config): Bridge

`config.frameOrigin` — exact origin the frame is served from (must equal `event.origin`).
`config.allowedOrigins` — additional origins permitted to send (default `[]`).
`config.capabilities` — scoped capability strings the host grants.
`config.timeoutMs` — request/response timeout (default 15000).
`config.maxMessageBytes` / `config.maxMessagesPerMinute` — limits (defaults 16384 / 60).
`config.onEvent(event)` — callback for every validated event.
`config.onError(code, detail)` — callback for protocol violations.
`config.onStateChange(state)` — transitions `idle` -> `loading` -> `ready` / `error` / `terminated`.
`config.now` — clock source (default `Date.now`); makes the bridge deterministic in tests.
`config.postMessage` — `(target, message, targetOrigin)`; default uses `target.postMessage`.
`config.createId` — UUID source (default `crypto.randomUUID`).
`config.timer` — clock + scheduler abstraction; default wraps `Date.now` / `setTimeout`.
`config.handler` — answers frame requests; returns a `BridgeResponse` or throws.

Returns a `Bridge` (see section 5) bound to exactly one frame window. Two bridges never share
state; each owns its pending-correlation map, rate window and timer handles.

## 3. Message protocol (ottili.ui-bridge/v1)

Request:
```json
{"kind":"request","id":"<uuid>","capability":"<scope>","payload":{...}}
```
Response:
```json
{"kind":"response","id":"<uuid>","ok":true,"payload":{...}}
```
or `{"kind":"response","id":"<uuid>","ok":false,"error":{"code":"...","message":"..."}}`

Rules: id is UUID v4; capability must be in granted set; payload ≤ 16384 bytes serialised; ≤ 60 msg/min.

## 4. Theme / i18n propagation

`Bridge.setTheme(tokens)` and `Bridge.setLocale(locale)` push into the frame via `postMessage`. The frame listens for `ottili.ui-bridge/v1:theme` and `ottili.ui-bridge/v1:locale`. Tokens are design-token objects (colour, spacing, typography, radius, elevation, motion, density). Locale is a BCP 47 tag; number/date/currency format via `Intl`.

## 5. Size handshake

Frame calls `ottili.ui-bridge/v1:resize({width,height})`. Host validates 0 ≤ w,h ≤ 4096 and applies via the container. Host may also request `ottili.ui-bridge/v1:measure`.

## 6. Accessibility contract

- Frame root must expose `role="region"` with an accessible name (`aria-label` from the extension manifest).
- All interactive controls ≥ 24x24 px, keyboard-operable, visible focus ring.
- Live region `aria-live="polite"` for status announcements.
- `prefers-reduced-motion` honoured: no auto-animating transitions.
- RTL-safe: logical properties (`margin-inline-start`, `padding-inline-start`).
- One `h1` per frame view.

## 7. Internationalisation

No hard-coded UI strings. Every string through the i18n runtime or a prop. German first, English second, identical keys.

## 8. Versioning / breaking changes
