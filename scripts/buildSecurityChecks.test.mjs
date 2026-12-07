import { describe, expect, it } from 'vitest';
import { hasUnboundedHttpsConnectSource } from './buildSecurityChecks.mjs';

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
});
