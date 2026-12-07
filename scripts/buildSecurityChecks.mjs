export function hasUnboundedHttpsConnectSource(html) {
  const match = html.match(/connect-src\s+([^;]+)/i);
  if (!match) return true;
  const sources = match[1].trim().split(/\s+/).map((source) => source.replace(/^['"]|['"]$/g, '').toLowerCase());
  return sources.some((source) =>
    source === '*' || source.includes('*') || source === 'https:'
    || source.startsWith('http:') || source.startsWith('wss:') || source.startsWith('ws:'),
  );
}

export function imgSrcAllowsSelf(html) {
  const match = html.match(/img-src\s+([^;"]+)/i);
  if (!match) return false;
  return match[1].trim().split(/\s+/).some((source) => source.toLowerCase() === "'self'");
}

function isSameOrigin(url) {
  return !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url.trim());
}

// Lists same-origin image refs (<img src>, <link rel=icon>, and local image
// filenames in the bundled JS) that the final CSP would block (img-src without 'self').
export function findBlockedSameOriginImages(html, bundledJs = '') {
  if (imgSrcAllowsSelf(html)) return [];
  const refs = new Set();
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const src = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if (src && isSameOrigin(src)) refs.add(src);
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel=["'][^"']*\bicon\b/i.test(tag)) continue;
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href && isSameOrigin(href)) refs.add(href);
  }
  for (const match of bundledJs.matchAll(/["'`]([\w./-]*[\w-]+\.(?:svg|png|ico|jpe?g|gif|webp))["'`]/gi)) {
    if (isSameOrigin(match[1])) refs.add(match[1]);
  }
  return [...refs];
}
