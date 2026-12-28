import { dark, light, shared, type ColorTokens, type SharedTokens } from '@manjunathhk/design-tokens';
import type { BundledTheme } from 'shiki';
import type { FontStylesheet, Theme } from './types.js';

export const DESIGN_TOKENS_CDN_BASE = 'https://design.manjunathhk.in/v2';
export const DESIGN_TOKENS_CDN_CSS_URL = `${DESIGN_TOKENS_CDN_BASE}/tokens.css`;
export const DESIGN_TOKENS_CDN_JSON_URL = `${DESIGN_TOKENS_CDN_BASE}/tokens.json`;

export type DesignTokenSet = {
  light: ColorTokens;
  dark: ColorTokens;
  shared: SharedTokens;
};

export type DesignTokenSource = 'cdn' | 'npm';

export type LoadedDesignTokenThemes = {
  source: DesignTokenSource;
  themes: { light: Theme; dark: Theme };
};

const REQUIRED_COLOR_KEYS: (keyof ColorTokens)[] = [
  'color.bg',
  'color.text',
  'color.text-muted',
  'color.border-strong',
  'color.accent',
  'color.border',
  'color.surface',
  'color.bg-subtle',
  'color.accent-subtle',
  'color.danger',
  'color.text-secondary',
  'color.success',
  'color.info',
  'color.on-accent',
  'color.grid-line',
];

const REQUIRED_SHARED_STRING_KEYS: (keyof SharedTokens)[] = [
  'font.family.display',
  'font.family.sans',
  'font.family.mono',
  'radius.md',
  'layout.grid-size',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Validates the subset of `tokens.json` that `light` and `dark` card themes read. */
export function isDesignTokenSet(value: unknown): value is DesignTokenSet {
  if (!isRecord(value)) return false;
  const { light: l, dark: d, shared: s } = value;
  if (!isRecord(l) || !isRecord(d) || !isRecord(s)) return false;
  const hasColors = (record: Record<string, unknown>) =>
    REQUIRED_COLOR_KEYS.every((key) => typeof record[key] === 'string' && record[key].length > 0);
  const hasSharedStrings = REQUIRED_SHARED_STRING_KEYS.every((key) => typeof s[key] === 'string' && s[key].length > 0);
  return hasColors(l) && hasColors(d) && hasSharedStrings && typeof s['font.weight.semibold'] === 'number';
}

/** Primary family of a CSS font stack token, e.g. `MK Sans, system-ui, sans-serif` gives `MK Sans`. */
const primaryFamily = (stack: string): string => (stack.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '');

/**
 * The faces of the families the tokens name, read from the package's own
 * `fonts.css`, so a typeface change in the design system needs no edit here.
 */
export const DESIGN_TOKEN_FONTS: FontStylesheet = {
  stylesheet: '@manjunathhk/design-tokens/fonts.css',
  families: [
    ...new Set([
      primaryFamily(shared['font.family.display']),
      primaryFamily(shared['font.family.sans']),
      primaryFamily(shared['font.family.mono']),
    ]),
  ],
};

/**
 * The `light` and `dark` themes: the shared personal design system
 * (@manjunathhk/design-tokens) applied to a card.
 * Every value comes from the resolved tokens (fetched from the `/v2/` CDN at
 * runtime or read from the npm package as fallback). A card is a fixed image,
 * so light and dark are two themes rather than one following the viewer's OS.
 *
 * The card contract has roles the design system doesn't name; each maps to
 * the nearest token: --muted-2 to border-strong (decorative separators),
 * --panel-header-bg to bg-subtle, --notes-fg to text-secondary, --underline
 * to danger, --badge-fg to on-accent. The drafting grid is the tokens'
 * .mk-grid-bg pattern, drawn on the card. Heading tracking is -0.01em rather
 * than the tokens' display value (-0.028em), which is too tight for MK Display at card sizes.
 */
function fromTokens(
  name: string,
  description: string,
  color: ColorTokens,
  sharedTokens: SharedTokens,
  shikiTheme: BundledTheme,
): Theme {
  return {
    name,
    description,
    shikiTheme,
    fonts: [DESIGN_TOKEN_FONTS],
    css: /* css */ `
.theme-${name} {
  --bg: ${color['color.bg']}; --fg: ${color['color.text']}; --muted: ${color['color.text-muted']}; --muted-2: ${color['color.border-strong']};
  --accent: ${color['color.accent']}; --accent-title: ${color['color.accent']}; --rule: ${color['color.border']};
  --panel: ${color['color.surface']}; --panel-border: ${color['color.border']}; --panel-shadow: none;
  --panel-header-bg: ${color['color.bg-subtle']}; --panel-header-fg: ${color['color.text-muted']}; --panel-rule: ${color['color.border']};
  --line-highlight: ${color['color.accent-subtle']}; --underline: ${color['color.danger']}; --notes-fg: ${color['color.text-secondary']};
  --info: ${color['color.info']}; --good: ${color['color.success']}; --bad: ${color['color.danger']}; --badge-fg: ${color['color.on-accent']};
  --font-display: ${sharedTokens['font.family.display']}; --font-sans: ${sharedTokens['font.family.sans']}; --font-mono: ${sharedTokens['font.family.mono']};
  --h1-weight: ${sharedTokens['font.weight.semibold']}; --h1-tracking: -0.01em; --panel-radius: ${sharedTokens['radius.md']};
  background-image:
    linear-gradient(${color['color.grid-line']} 1px, transparent 1px),
    linear-gradient(90deg, ${color['color.grid-line']} 1px, transparent 1px);
  background-size: ${sharedTokens['layout.grid-size']} ${sharedTokens['layout.grid-size']};
}
`,
  };
}

export function buildDesignTokenThemes(tokens: DesignTokenSet): { light: Theme; dark: Theme } {
  return {
    light: fromTokens(
      'light',
      'The shared design tokens, light, drafting grid.',
      tokens.light,
      tokens.shared,
      'github-light',
    ),
    dark: fromTokens(
      'dark',
      'The shared design tokens, dark, drafting grid.',
      tokens.dark,
      tokens.shared,
      'github-dark',
    ),
  };
}

export const npmDesignTokenThemes = buildDesignTokenThemes({ light, dark, shared });
export const lightTheme = npmDesignTokenThemes.light;
export const darkTheme = npmDesignTokenThemes.dark;

/**
 * Fetches the live `/v2/` tokens from the CDN and falls back silently to the
 * bundled npm package if the CDN is unreachable, slow, or malformed.
 */
export async function fetchDesignTokenThemes(options?: {
  fetchFn?: typeof fetch;
  url?: string;
  timeoutMs?: number;
}): Promise<LoadedDesignTokenThemes> {
  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  const url = options?.url ?? DESIGN_TOKENS_CDN_JSON_URL;
  const timeoutMs = options?.timeoutMs ?? 2000;
  try {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return { source: 'npm', themes: npmDesignTokenThemes };
    const data: unknown = await response.json();
    if (!isDesignTokenSet(data)) return { source: 'npm', themes: npmDesignTokenThemes };
    return { source: 'cdn', themes: buildDesignTokenThemes(data) };
  } catch {
    return { source: 'npm', themes: npmDesignTokenThemes };
  }
}
