import { dark, light, shared } from '@manjunathhk/design-tokens';
import assert from 'node:assert/strict';
import test from 'node:test';
import { brandingFromEnv } from './branding.js';
import { renderDocument } from './template.js';
import {
  buildDesignTokenThemes,
  fetchDesignTokenThemes,
  isDesignTokenSet,
  refreshDesignTokenThemes,
  setDesignTokenThemes,
} from './themes/index.js';
import { validateCard } from './validate.js';

const npmThemes = buildDesignTokenThemes({ light, dark, shared });
const branding = brandingFromEnv({ CARD_AUTHOR: 'Ada Lovelace' });

test('fetchDesignTokenThemes uses CDN tokens when available and falls back to npm otherwise', async () => {
  const cdnPayload = {
    light: { ...light, 'color.bg': '#102030', 'color.accent': '#405060' },
    dark: { ...dark, 'color.bg': '#010203', 'color.accent': '#040506' },
    shared,
  };

  const fromCdn = await fetchDesignTokenThemes({
    fetchFn: async () => new Response(JSON.stringify(cdnPayload), { status: 200 }),
  });
  assert.equal(fromCdn.source, 'cdn');
  assert.match(fromCdn.themes.light.css, /--bg: #102030;/);
  assert.match(fromCdn.themes.dark.css, /--bg: #010203;/);

  const fromHttpError = await fetchDesignTokenThemes({
    fetchFn: async () => new Response('unavailable', { status: 503 }),
  });
  assert.equal(fromHttpError.source, 'npm');
  assert.match(fromHttpError.themes.light.css, new RegExp(`--bg: ${light['color.bg']};`));

  const fromNetworkError = await fetchDesignTokenThemes({
    fetchFn: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(fromNetworkError.source, 'npm');
  assert.match(fromNetworkError.themes.dark.css, new RegExp(`--bg: ${dark['color.bg']};`));

  const fromMalformed = await fetchDesignTokenThemes({
    fetchFn: async () => new Response(JSON.stringify({ light: { 'color.bg': '#fff' } }), { status: 200 }),
  });
  assert.equal(fromMalformed.source, 'npm');
  assert.equal(isDesignTokenSet({ light: { 'color.bg': '#fff' } }), false);
  assert.equal(isDesignTokenSet({ light, dark, shared }), true);
});

test('refreshDesignTokenThemes updates rendered HTML without adding external URLs', async () => {
  const cdnPayload = {
    light: { ...light, 'color.bg': '#abcdef' },
    dark: { ...dark, 'color.bg': '#123456' },
    shared,
  };
  try {
    const loaded = await refreshDesignTokenThemes({
      fetchFn: async () => new Response(JSON.stringify(cdnPayload), { status: 200 }),
    });
    assert.equal(loaded.source, 'cdn');
    const card = validateCard({
      title: 'T',
      subtitle: 'S',
      theme: 'light',
      panels: [{ language: 'csharp', code: 'x' }],
    });
    const html = await renderDocument([card], branding);
    assert.match(html, /\.theme-light \{\s*--bg: #abcdef;/);
    assert.ok(!/https?:\/\//.test(html.replace(/<title>.*<\/title>/, '')), 'no external URLs');
  } finally {
    setDesignTokenThemes(npmThemes);
  }
});
