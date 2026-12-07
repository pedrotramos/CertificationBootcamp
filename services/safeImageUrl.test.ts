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

  it.each(['png', 'jpeg', 'gif', 'webp'])('allows valid base64 data:image/%s for image fields', (mime) => {
    const value = `data:image/${mime};base64,aGVsbG8=`;
    expect(safeImageUrl(value)).toBe(value);
  });

  it('allows a data image of exactly 1 MB decoded', () => {
    const value = `data:image/png;base64,${'A'.repeat(1_333_334)}==`;
    expect(safeImageUrl(value)).toBeTruthy();
  });

  it('rejects a data image above 1 MB decoded', () => {
    const value = `data:image/png;base64,${'A'.repeat(1_333_336)}`;
    expect(safeImageUrl(value)).toBeNull();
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
    'data:image/svg+xml;base64,PHN2Zy8+',
    'data:text/html;base64,PGgxPkhlbGxvPC9oMT4=',
    'data:image/png;charset=utf-8;base64,aGVsbG8=',
    'data:image/png;base64,aGVsbG8?',
    'data:image/png;base64,aGVsbG8===',
    'data:image/png;base64,AB==',
  ])('rejects untrusted image URL %s', (url) => {
    expect(safeImageUrl(url)).toBeNull();
  });
});
