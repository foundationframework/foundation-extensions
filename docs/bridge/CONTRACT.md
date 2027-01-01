# Component Contract — Sandboxed-Frame Extensions (Bridge)

`@ottili/foundation-extensions` bridge surface, client side. Protocol `ottili.ui-bridge/v1`.

## 1. Public API surface

Exported from `packages/foundation-extensions/src/bridge/index.ts`:

| Export | Kind | Purpose |
|---|---|---|
| `createBridge` | function | Build a bridge instance for one frame |
| `SandboxedFrame` | class | High-level frame wrapper (render attrs + bridge) |
| `useBridge` | hook (React) | React binding |
| `BRIDGE_PROTOCOL` | const | `'ottili.ui-bridge/v1'` |
| `DEFAULT_BRIDGE_LIMITS` | const | defaults |
| Types | types | `BridgeConfig`, `BridgeEvent`, `BridgeRequest`, `BridgeResponse`, `BridgeState`, `ThemeTokens`, `Locale`, … |

Internal (not exported): `verifyOrigin`, `validateMessage`, `serializeTheme`, `applyTheme`.

## 2. createBridge(config): Bridge

- `config.frameOrigin` — exact origin the frame is served from (must match `event.origin`).
- `config.allowedOrigins` — additional origins allowed to send (empty by default).
- `config.capabilities` — scoped capability strings the host grants.
- `config.timeoutMs` — request/response timeout (default 15000).
- `config.onEvent(event)` — callback for every validated event.
- `config.onError(code, detail)` — callback for protocol violations.
- `config.onStateChange(state)` — loading / ready / error / terminated.

States: `idle`, `loading`, `ready`, `error`, `terminated`.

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

Public API is what is exported from `index.ts`. Breaking changes require a changeset entry and a major bump. Internal helpers live under `src/bridge/internal/`.
