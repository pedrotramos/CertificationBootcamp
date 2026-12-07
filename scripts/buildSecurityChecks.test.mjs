import { describe, expect, it } from 'vitest';
import { findBlockedSameOriginImages, hasUnboundedHttpsConnectSource, imgSrcAllowsSelf } from './buildSecurityChecks.mjs';

describe('build CSP verification', () => {
  it.each(['*', 'https:', 'http:', 'wss:', 'ws:'])('rejects open connect-src source %s', (source) => {
    expect(hasUnboundedHttpsConnectSource(`<meta content="default-src 'self'; connect-src 'self' ${source}; object-src 'none'">`)).toBe(true);
  });

  it('allows connect-src scoped to the configured API host', () => {
    expect(hasUnboundedHttpsConnectSource('<meta content="default-src \'self\'; connect-src \'self\' https://api.example.test; object-src \'none\'">')).toBe(false);
  });

  it('rejects a missing connect-src directive', () => {
    expect(hasUnboundedHttpsConnectSource('<meta content="default-src \'self\'">')).toBe(true);
  });

  const csp = (imgSrc) => `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src ${imgSrc}; object-src 'none'">`;
  const page = (imgSrc) => `<html><head>${csp(imgSrc)}<link rel="icon" href="/favicon.svg"></head><body><img src="/databricks-logo.svg"></body></html>`;

  it('requires self in img-src', () => {
    expect(imgSrcAllowsSelf(csp("'self' data: https://*.databricks.com"))).toBe(true);
    expect(imgSrcAllowsSelf(csp('data: https://*.databricks.com'))).toBe(false);
  });

  it('flags same-origin img/icon/bundled logo blocked by img-src without self', () => {
    const blocked = findBlockedSameOriginImages(page('data: https://raw.githubusercontent.com'), 'src:`${b}databricks-logo.svg`;x="/assets/a.png"');
    expect(blocked).toEqual(expect.arrayContaining(['/favicon.svg', '/databricks-logo.svg']));
  });

  it('passes when img-src has self, and ignores external images', () => {
    expect(findBlockedSameOriginImages(page("'self' data:"), '"databricks-logo.svg"')).toEqual([]);
    expect(findBlockedSameOriginImages(`${csp('data:')}<img src="https://raw.githubusercontent.com/x.png">`)).toEqual([]);
  });
});
