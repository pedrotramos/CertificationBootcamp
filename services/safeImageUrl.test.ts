// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeImageUrl } from './safeImageUrl';

afterEach(() => vi.unstubAllGlobals());

describe('safeImageUrl', () => {
  it('allows same-origin paths and approved HTTPS hosts', () => {
    expect(safeImageUrl('/assets/question.png')).toBe(new URL('/assets/question.png', window.location.origin).href);
    expect(safeImageUrl('https://docs.databricks.com/images/question.png')).toBe('https://docs.databricks.com/images/question.png');
    expect(safeImageUrl('https://images.databricks.com/question.png')).toBe('https://images.databricks.com/question.png');
    expect(safeImageUrl('https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png')).toBe('https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png');
  });

  it.each([
    'javascript:alert(1)',
    'http://databricks.com/question.png',
    'https://tracker.example/pixel.png',
    '//tracker.example/pixel.png',
    'https://user:password@databricks.com/image.png',
    'https://docs.databricks.com:8443/image.png',
    'https://raw.githubusercontent.com/pedrotramos/another-repo/main/image.png',
    'https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/../other/image.png',
    'https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/%2e%2e/other/image.png',
    'https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/%252e%252e/other/image.png',
  ])('rejects untrusted image URL %s', (url) => {
    expect(safeImageUrl(url)).toBeNull();
  });
});
