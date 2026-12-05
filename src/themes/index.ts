import { darkTheme, fetchDesignTokenThemes, lightTheme, type LoadedDesignTokenThemes } from './design-tokens.js';
import type { Theme } from './types.js';

export type { FontFile, Theme } from './types.js';
export { baseCss } from './base.js';
export {
  DESIGN_TOKENS_CDN_BASE,
  DESIGN_TOKENS_CDN_CSS_URL,
  DESIGN_TOKENS_CDN_JSON_URL,
  buildDesignTokenThemes,
  fetchDesignTokenThemes,
  isDesignTokenSet,
  type DesignTokenSet,
  type DesignTokenSource,
  type LoadedDesignTokenThemes,
} from './design-tokens.js';

export const THEMES: Record<string, Theme> = Object.fromEntries(
  [lightTheme, darkTheme].map((theme) => [theme.name, theme]),
);
export const THEME_NAMES = Object.keys(THEMES);
export const DEFAULT_THEME = lightTheme.name;

export function getTheme(name: string): Theme {
  const theme = THEMES[name];
  if (!theme) throw new Error(`Unknown theme "${name}". Available: ${THEME_NAMES.join(', ')}.`);
  return theme;
}

export function setDesignTokenThemes(themes: { light: Theme; dark: Theme }): void {
  THEMES.light = themes.light;
  THEMES.dark = themes.dark;
}

/**
 * Resolves `light` and `dark` from the CDN (`/v2/tokens.json`), falling back
 * to the bundled npm package, and updates the active theme registry.
 */
export async function refreshDesignTokenThemes(
  options?: Parameters<typeof fetchDesignTokenThemes>[0],
): Promise<LoadedDesignTokenThemes> {
  const loaded = await fetchDesignTokenThemes(options);
  setDesignTokenThemes(loaded.themes);
  return loaded;
}
