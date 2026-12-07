import { describe, expect, it } from 'vitest';
import { hasUnboundedHttpsConnectSource } from './buildSecurityChecks.mjs';

describe('build CSP verification', () => {
  it('rejects connect-src with an unscoped https: source', () => {
    expect(hasUnboundedHttpsConnectSource('<meta content="default-src \'self\'; connect-src \'self\' https:; object-src \'none\'">')).toBe(true);
  });

  it('allows connect-src scoped to the configured API host', () => {
    expect(hasUnboundedHttpsConnectSource('<meta content="default-src \'self\'; connect-src \'self\' https://api.example.test; object-src \'none\'">')).toBe(false);
  });
});
