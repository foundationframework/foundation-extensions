// @ottili/foundation-extensions — bridge verification (internal)
//
// Pure, SSR-safe functions over data. Origin verification, message validation and capability
// scoping live here so the same checks run in the browser bridge, in tests and in any future
// server-side preview. Nothing here touches window/document.

import { BRIDGE_PROTOCOL } from '@ottili/contracts-core/extensions';
import type { JsonValue } from '@ottili/contracts-core/canonical';
import type {
  BridgeError,
  BridgeMessage,
  BridgeResponse,
  BridgeConfig,
} from './types.js';

export const PROTOCOL = BRIDGE_PROTOCOL as string;

export interface VerifyResult {
  readonly ok: boolean;
  readonly error?: BridgeError;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function textLength(value: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(value ?? null)).length;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/** Validate the wire envelope before any capability check. */
export function validateMessage(
  message: unknown,
  config: Pick<BridgeConfig, 'maxMessageBytes'>,
): VerifyResult {
  if (message === null || typeof message !== 'object') {
    return { ok: false, error: err('message_not_object', '$', 'message must be an object') };
  }
  const m = message as Record<string, unknown>;
  if (m.protocol !== PROTOCOL) {
    return {
      ok: false,
      error: err('protocol_mismatch', '$.protocol', `expected ${PROTOCOL}`),
    };
  }
  if (m.kind !== 'request' && m.kind !== 'response') {
    return { ok: false, error: err('unknown_kind', '$.kind', "kind must be 'request' or 'response'") };
  }
  if (typeof m.id !== 'string' || !UUID_RE.test(m.id)) {
    return { ok: false, error: err('invalid_id', '$.id', 'id must be a UUID v4') };
  }
  if (m.kind === 'request') {
    if (typeof m.capability !== 'string' || m.capability.length === 0) {
      return { ok: false, error: err('invalid_capability', '$.capability', 'capability must be a non-empty string') };
    }
  } else {
    if (typeof m.ok !== 'boolean') {
      return { ok: false, error: err('invalid_ok', '$.ok', 'response ok must be boolean') };
    }
    if (!m.ok && (m.error === null || typeof m.error !== 'object')) {
      return { ok: false, error: err('invalid_error', '$.error', 'failed response requires an error object') };
    }
  }
  const bytes = textLength(m.payload ?? null);
  const max = config.maxMessageBytes ?? 16384;
  if (bytes > max) {
    return { ok: false, error: err('payload_too_large', '$.payload', `${bytes} > ${max}`) };
  }
  return { ok: true };
}

/** Check that an inbound origin is permitted for this session. */
export function verifyOrigin(
  observedOrigin: string,
  config: Pick<BridgeConfig, 'frameOrigin' | 'allowedOrigins'>,
): VerifyResult {
  const allowed = [config.frameOrigin, ...(config.allowedOrigins ?? [])];
  if (!allowed.includes(observedOrigin)) {
    return {
      ok: false,
      error: err('origin_denied', '$.origin', `${observedOrigin} is not declared`),
    };
  }
  return { ok: true };
}

/** Check that the requested capability is granted. */
export function verifyCapability(
  message: BridgeMessage,
  capabilities: readonly string[],
): VerifyResult {
  if (message.kind !== 'request') return { ok: true };
  const capability = message.capability;
  // A request without a capability names none, so it names none that is granted. The check says
  // so explicitly instead of asking the list about `undefined`.
  if (capability === undefined || !capabilities.includes(capability)) {
    return {
      ok: false,
      error: err('capability_denied', '$.capability', `${capability} is not granted`),
    };
  }
  return { ok: true };
}

/** Build a well-formed response envelope. */
export function buildResponse(input: {
  readonly id: string;
  readonly ok: boolean;
  readonly payload?: JsonValue;
  readonly error?: BridgeError;
}): BridgeResponse {
  return Object.freeze({
    id: input.id,
    ok: input.ok,
    payload: input.payload,
    error: input.error,
  });
}

function err(code: string, path: string, message: string): BridgeError {
  return Object.freeze({ code, message, detail: `${path}: ${message}` });
}
