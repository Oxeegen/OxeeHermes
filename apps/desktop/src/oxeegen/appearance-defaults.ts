/**
 * Oxee Hermes: the baseline appearance as the stock defaults (Hermes-Desktop-Oxeegen-Customizations,
 * HANDOFF § "baseline appearance settings"). Only the values that differ from upstream live
 * here; the rest of the baseline already is upstream's default (advanced mode, 100% interface scale,
 * simple tool calls, solid bubbles, compact sidebar rows, comfortable reading width, thinking collapsed).
 */

/** A fresh profile opens light, on the Oxeegen skin (upstream follows the OS). */
export const OXEEGEN_DEFAULT_THEME_MODE = 'light'

/** Rows and spacing: compact (upstream: comfortable). */
export const OXEEGEN_DEFAULT_PORTAL_DENSITY = 'compact'

/** Chat text at 100% (upstream: 110%). */
export const OXEEGEN_DEFAULT_CHAT_TEXT_SCALE = 100

/** The file browser stands open beside the chat in Advanced mode (upstream: closed). */
export const OXEEGEN_FILE_BROWSER_OPEN = true

/** File edits show as a one-line summary of lines added and removed (upstream: full diffs in Advanced). */
export const OXEEGEN_HIDE_CODE_DIFFS = true
/** The left navigation starts every launch folded to its icons (store/global-nav.ts): never remembered open. */
export const OXEEGEN_GLOBAL_NAV_COLLAPSED = true
