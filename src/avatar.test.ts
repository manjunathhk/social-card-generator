import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchAvatarDataUrl, isImageDataUrl, resolveAvatar } from './avatar.js';
import { brandingFromEnv } from './branding.js';

const TINY_PNG_BYTES = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const TINY_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo=';

test('isImageDataUrl recognises embedded image URLs only', () => {
  assert.equal(isImageDataUrl(TINY_PNG_DATA_URL), true);
  assert.equal(isImageDataUrl('data:image/svg+xml,<svg/>'), true);
  assert.equal(isImageDataUrl('https://example.com/avatar.png'), false);
  assert.equal(isImageDataUrl('data:text/html,<b>hi</b>'), false);
});

test('fetchAvatarDataUrl embeds remote images as data URLs', async () => {
  const warnings: string[] = [];
  const dataUrl = await fetchAvatarDataUrl(
    'https://example.com/avatar.png',
    (w) => warnings.push(w),
    async () =>
      new Response(TINY_PNG_BYTES, {
        status: 200,
        headers: { 'content-type': 'image/png; charset=binary' },
      }),
  );
  assert.equal(dataUrl, TINY_PNG_DATA_URL);
  assert.deepEqual(warnings, []);
});

test('fetchAvatarDataUrl passes through existing data URLs without fetching', async () => {
  let called = false;
  const warnings: string[] = [];
  const result = await fetchAvatarDataUrl(
    TINY_PNG_DATA_URL,
    (w) => warnings.push(w),
    async () => {
      called = true;
      throw new Error('should not fetch');
    },
  );
  assert.equal(result, TINY_PNG_DATA_URL);
  assert.equal(called, false);
  assert.deepEqual(warnings, []);
});

test('fetchAvatarDataUrl warns and returns empty string on invalid URL, bad status, non-image, empty body or network error', async () => {
  const cases: Array<{ url: string; fetch?: typeof fetch; pattern: RegExp }> = [
    { url: 'not a url', pattern: /not valid/ },
    { url: 'file:///tmp/avatar.png', pattern: /http:\/\/, https:\/\/, or a data:image\// },
    {
      url: 'https://example.com/404.png',
      fetch: async () => new Response('missing', { status: 404, statusText: 'Not Found' }),
      pattern: /404 Not Found/,
    },
    {
      url: 'https://example.com/page.html',
      fetch: async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }),
      pattern: /did not return an image/,
    },
    {
      url: 'https://example.com/empty.png',
      fetch: async () => new Response(new Uint8Array(), { status: 200, headers: { 'content-type': 'image/png' } }),
      pattern: /empty response/,
    },
    {
      url: 'https://example.com/offline.png',
      fetch: async () => {
        throw new TypeError('fetch failed');
      },
      pattern: /fetch failed/,
    },
  ];

  for (const item of cases) {
    const warnings: string[] = [];
    const result = await fetchAvatarDataUrl(item.url, (w) => warnings.push(w), item.fetch);
    assert.equal(result, '', item.url);
    assert.equal(warnings.length, 1, item.url);
    assert.match(warnings[0], item.pattern, item.url);
  }
});

test('resolveAvatar skips fetching when author is blank and embeds when both are set', async () => {
  let called = false;
  const warnings: string[] = [];
  const noAuthor = await resolveAvatar(
    brandingFromEnv({ CARD_AVATAR_URL: 'https://example.com/avatar.png' }),
    (w) => warnings.push(w),
    async () => {
      called = true;
      return new Response(TINY_PNG_BYTES, { status: 200, headers: { 'content-type': 'image/png' } });
    },
  );
  assert.equal(noAuthor.avatarUrl, '');
  assert.equal(called, false);
  assert.deepEqual(warnings, []);

  const withAuthorWarnings: string[] = [];
  const withAuthor = await resolveAvatar(
    brandingFromEnv({ CARD_AUTHOR: 'Ada', CARD_AVATAR_URL: 'https://example.com/avatar.png' }),
    (w) => withAuthorWarnings.push(w),
    async () => new Response(TINY_PNG_BYTES, { status: 200, headers: { 'content-type': 'image/png' } }),
  );
  assert.equal(withAuthor.avatarUrl, TINY_PNG_DATA_URL);
  assert.deepEqual(withAuthorWarnings, []);
});
