import type { Branding } from './branding.js';

const AVATAR_FETCH_TIMEOUT_MS = 10_000;

export type AvatarWarning = (message: string) => void;

export function isImageDataUrl(value: string): boolean {
  return /^data:image\/[a-z0-9.+-]+[;,]/i.test(value);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Fetches an avatar URL and returns it as a `data:image/...` URL so rendering
 * never needs the network. On failure, reports a warning and returns `''`.
 */
export async function fetchAvatarDataUrl(
  url: string,
  warn: AvatarWarning,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (isImageDataUrl(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    warn(`Avatar URL is not valid (${trimmed}); continuing without an avatar.`);
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    warn('Avatar URL must use http://, https://, or a data:image/ URL; continuing without an avatar.');
    return '';
  }

  try {
    const response = await fetchImpl(parsed.href, { signal: AbortSignal.timeout(AVATAR_FETCH_TIMEOUT_MS) });
    if (!response.ok) {
      warn(`Failed to load avatar (${response.status} ${response.statusText}); continuing without an avatar.`);
      return '';
    }
    const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
    if (!contentType.startsWith('image/')) {
      warn(
        `Avatar URL did not return an image (${contentType || 'missing content-type'}); continuing without an avatar.`,
      );
      return '';
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length) {
      warn('Avatar URL returned an empty response; continuing without an avatar.');
      return '';
    }
    return `data:${contentType};base64,${bytesToBase64(bytes)}`;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    warn(`Failed to load avatar (${reason}); continuing without an avatar.`);
    return '';
  }
}

/**
 * Returns a copy of `branding` whose `avatarUrl` is either embedded as a
 * `data:image/...` URL or cleared (with a warning). When no author name is
 * set, the avatar is dropped without fetching.
 */
export async function resolveAvatar(
  branding: Branding,
  warn: AvatarWarning,
  fetchImpl?: typeof fetch,
): Promise<Branding> {
  if (!branding.author || !branding.avatarUrl) {
    return branding.avatarUrl ? { ...branding, avatarUrl: '' } : branding;
  }
  const avatarUrl = await fetchAvatarDataUrl(branding.avatarUrl, warn, fetchImpl);
  return avatarUrl === branding.avatarUrl ? branding : { ...branding, avatarUrl };
}
