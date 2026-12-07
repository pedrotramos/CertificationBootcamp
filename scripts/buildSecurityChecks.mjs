export function hasUnboundedHttpsConnectSource(html) {
  const match = html.match(/connect-src\s+([^;]+)/i);
  if (!match) return true;
  const sources = match[1].trim().split(/\s+/).map((source) => source.replace(/^['"]|['"]$/g, '').toLowerCase());
  return sources.some((source) =>
    source === '*' || source.includes('*') || source === 'https:'
    || source.startsWith('http:') || source.startsWith('wss:') || source.startsWith('ws:'),
  );
}
