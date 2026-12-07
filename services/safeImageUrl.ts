const ALLOWED_IMAGE_HOSTS = new Set([
  'databricks.com',
  'www.databricks.com',
  'docs.databricks.com',
  'images.databricks.com',
  'raw.githubusercontent.com',
]);

/** Accepts same-origin URLs and HTTPS images from explicitly approved Databricks hosts. */
export function safeImageUrl(value?: string | null): string | null {
  const candidate = value?.trim();
  if (!candidate || candidate.startsWith('//')) return null;

  try {
    const origin = typeof window === 'undefined' ? 'https://app.invalid' : window.location.origin;
    const url = new URL(candidate, origin);
    if (url.username || url.password) return null;

    if (url.origin === origin && (url.protocol === 'https:' || url.protocol === 'http:')) {
      return url.href;
    }

    if (url.protocol !== 'https:' || (url.port && url.port !== '443') || !ALLOWED_IMAGE_HOSTS.has(url.hostname.toLowerCase())) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}
