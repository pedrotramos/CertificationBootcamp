const RAW_GITHUB_IMAGE_PREFIX = ['pedrotramos', 'mock-test-images'];
const MAX_DATA_IMAGE_BYTES = 1_000_000;
const MAX_DATA_IMAGE_URL_CHARS = 1_400_000;
const BASE64_PAYLOAD = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/;
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function isValidBase64(payload: string): boolean {
  if (!BASE64_PAYLOAD.test(payload)) return false;
  if (payload.endsWith('==')) return (BASE64_ALPHABET.indexOf(payload[payload.length - 3]) & 0b1111) === 0;
  if (payload.endsWith('=')) return (BASE64_ALPHABET.indexOf(payload[payload.length - 2]) & 0b11) === 0;
  return true;
}

function isSafeDataImage(candidate: string): boolean {
  if (candidate.length > MAX_DATA_IMAGE_URL_CHARS) return false;
  const match = candidate.match(/^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !isValidBase64(match[2])) return false;
  const payload = match[2];
  const paddingBytes = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  const decodedBytes = (payload.length / 4) * 3 - paddingBytes;
  return decodedBytes <= MAX_DATA_IMAGE_BYTES;
}

function isInsideApprovedRawGithubRepo(candidate: string): boolean {
  const match = candidate.match(/^https:\/\/raw\.githubusercontent\.com(?::443)?(\/[^?#]*)/i);
  if (!match) return false;

  const rawSegments = match[1].split('/').slice(1);
  const segments: string[] = [];
  for (const rawSegment of rawSegments) {
    let decoded = rawSegment;
    try {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      }
    } catch {
      return false;
    }
    if (decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\')) return false;
    segments.push(decoded);
  }

  return RAW_GITHUB_IMAGE_PREFIX.every((part, index) => segments[index] === part)
    && segments.length > RAW_GITHUB_IMAGE_PREFIX.length;
}

/** Accepts HTTPS Databricks/raw-image hosts, bounded raster data URLs, and localhost URLs in development. */
export function safeImageUrl(
  value?: string | null,
  options: { development?: boolean } = {},
): string | null {
  const candidate = value?.trim();
  if (!candidate || candidate.startsWith('//')) return null;
  if (candidate.startsWith('data:')) return isSafeDataImage(candidate) ? candidate : null;

  try {
    const origin = typeof window === 'undefined' ? 'https://app.invalid' : window.location.origin;
    const url = new URL(candidate, origin);
    if (url.username || url.password) return null;

    const development = options.development ?? import.meta.env.DEV;
    if (development && url.protocol === 'http:' && url.hostname.toLowerCase() === 'localhost') {
      return url.href;
    }

    const hostname = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || (url.port && url.port !== '443')) {
      return null;
    }

    if (hostname === 'raw.githubusercontent.com') {
      return isInsideApprovedRawGithubRepo(candidate) ? url.href : null;
    }
    if (hostname === 'databricks.com' || hostname.endsWith('.databricks.com')) {
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
}
