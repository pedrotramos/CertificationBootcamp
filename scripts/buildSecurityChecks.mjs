export function hasUnboundedHttpsConnectSource(html) {
  return /connect-src[^;]*\shttps:(\s|;|")/i.test(html);
}
