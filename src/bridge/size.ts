// @ottili/foundation-extensions — size handshake (internal)
//
// The frame reports its natural size; the host validates it and may ask the frame to measure
// again. Bounds are data, not magic numbers: a frame that needs more space asks and the host
// decides. Nothing here touches the DOM.

import type { ResizePayload, ResizePushMessage, MeasurePushMessage } from './types.js';

export const RESIZE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:resize' as const;
export const MEASURE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:measure' as const;

export const DEFAULT_MAX_DIMENSION = 4096;
export const DEFAULT_MIN_DIMENSION = 0;

export interface SizeConstraints {
  readonly maxDimension?: number;
  readonly minDimension?: number;
}

export interface SizeResult {
  readonly ok: boolean;
  readonly payload?: ResizePayload;
  readonly error?: string;
}

/** Validate a resize payload against the host's constraints. */
export function validateResize(
  input: unknown,
  constraints: SizeConstraints = {},
): SizeResult {
  if (input === null || typeof input !== 'object') {
    return { ok: false, error: 'resize payload must be an object' };
  }
  const o = input as Record<string, unknown>;
  const width = Number(o.width);
  const height = Number(o.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return { ok: false, error: 'width and height must be finite numbers' };
  }
  const max = constraints.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const min = constraints.minDimension ?? DEFAULT_MIN_DIMENSION;
  if (width < min || height < min) {
    return { ok: false, error: `dimensions below minimum ${min}` };
  }
  if (width > max || height > max) {
    return { ok: false, error: `dimensions above maximum ${max}` };
  }
  return { ok: true, payload: Object.freeze({ width, height }) };
}

export function resizeMessage(payload: ResizePayload): ResizePushMessage {
  return Object.freeze({ type: RESIZE_MESSAGE_TYPE, payload });
}

export function measureMessage(): MeasurePushMessage {
  return Object.freeze({ type: MEASURE_MESSAGE_TYPE });
}
