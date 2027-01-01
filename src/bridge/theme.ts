// @ottili/foundation-extensions — theme / i18n propagation (internal)
//
// Serialises design tokens and locale into postMessage payloads the frame can consume. The
// functions here are pure: they take tokens and return a frozen control message. No DOM, no
// window, no global state — importable from SSR.

import type { JsonValue } from '@ottili/contracts-core/canonical';
import type { ThemeTokens, Locale, ThemePushMessage, LocalePushMessage } from './types.js';

export const THEME_MESSAGE_TYPE = 'ottili.ui-bridge/v1:theme' as const;
export const LOCALE_MESSAGE_TYPE = 'ottili.ui-bridge/v1:locale' as const;

/** Coerce arbitrary input into a ThemeTokens shape, rejecting non-objects. */
export function serializeTheme(input: unknown): ThemeTokens {
  if (input === null || typeof input !== 'object') {
    return emptyTokens();
  }
  const o = input as Record<string, unknown>;
  const pick = (key: string): Record<string, string> => {
    const v = o[key];
    if (v === null || typeof v !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === 'string') out[k] = val;
    }
    return out;
  };
  return Object.freeze({
    colour: pick('colour'),
    spacing: pick('spacing'),
    typography: pick('typography'),
    radius: pick('radius'),
    elevation: pick('elevation'),
    motion: pick('motion'),
    density: pick('density'),
  });
}

export function themeMessage(tokens: ThemeTokens): ThemePushMessage {
  return Object.freeze({ type: THEME_MESSAGE_TYPE, tokens });
}

export function localeMessage(locale: Locale): LocalePushMessage {
  return Object.freeze({ type: LOCALE_MESSAGE_TYPE, locale });
}

/** Format a currency amount (integer minor units) for the active locale. */
export function formatCurrency(
  minorUnits: number,
  currency: string,
  locale: Locale,
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'symbol',
    }).format(minorUnits / 100);
  } catch {
    return `${minorUnits / 100} ${currency}`;
  }
}

/** Format a number for the active locale. */
export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

/** Format a date for the active locale (dd.mm.yyyy in de-DE). */
export function formatDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

function emptyTokens(): ThemeTokens {
  return Object.freeze({
    colour: {},
    spacing: {},
    typography: {},
    radius: {},
    elevation: {},
    motion: {},
    density: {},
  });
}

// Re-export JsonValue for consumers that want the type without another import.
export type { JsonValue };
