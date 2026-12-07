// @vitest-environment jsdom
import React from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import SafeHtml, { sanitizeHtml } from './SafeHtml';

const xssPayloads = [
  '<script>alert(1)</script><p>texto seguro</p>',
  '<svg onload=alert(1)><circle /></svg>',
  '<a href="javascript:alert(1)" onclick="alert(1)">link</a>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<math><mi xlink:href="data:x,<script>alert(1)</script>">x</mi></math>',
];

describe('SafeHtml', () => {
  it.each(xssPayloads)('remove conteúdo executável do payload %s', (payload) => {
    const { container } = render(<SafeHtml html={payload} />);
    expect(container.querySelector('script, svg, iframe, math')).toBeNull();
    expect(container.querySelector('[onerror], [onload], [onclick], [srcdoc], [xlink\\:href]')).toBeNull();
  });

  it('allows images only with validated src and a narrow attribute allowlist', () => {
    const imageMarkup = sanitizeHtml('<img src="https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png" alt="question" width="640" height="480" srcset="https://tracker.example/x 2x" style="display:none" onerror="alert(1)">');
    const { container } = render(<SafeHtml html={imageMarkup} />);
    const image = container.querySelector('img');
    expect(image?.getAttribute('src')).toBe('https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png');
    expect(image?.getAttribute('alt')).toBe('question');
    expect(image?.getAttribute('width')).toBe('640');
    expect(image?.getAttribute('height')).toBe('480');
    expect(image?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(image?.hasAttribute('srcset')).toBe(false);
    expect(image?.hasAttribute('style')).toBe(false);
    expect(image?.hasAttribute('onerror')).toBe(false);
  });

  it.each([
    '//raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png',
    'https://user:pass@raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'https://raw.githubusercontent.com/pedrotramos/another-repo/main/image.png',
  ])('removes an image source outside the shared URL policy: %s', (src) => {
    const { container } = render(<SafeHtml html={`<img src="${src}" alt="safe fallback" referrerpolicy="unsafe-url">`} />);
    expect(container.querySelector('img')).toBeNull();
  });

  it('preserva HTML permitido e define atributos seguros em links com href', () => {
    const html = sanitizeHtml('<p class="injetada" style="color:red"><strong>válido</strong> <a href="https://docs.databricks.com" target="_blank">docs</a></p>');
    const { container } = render(<SafeHtml html={html} as="h2" className="heading" />);
    expect(container.querySelector('h2.heading strong')?.textContent).toBe('válido');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://docs.databricks.com');
    expect(container.querySelector('p')?.hasAttribute('style')).toBe(false);
    expect(container.querySelector('a')?.getAttribute('target')).toBe('_blank');
    expect(container.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('não abre links relativos em nova aba', () => {
    const { container } = render(<SafeHtml html={'<a href="/internal">interno</a>'} />);
    expect(container.querySelector('a')?.hasAttribute('target')).toBe(false);
    expect(container.querySelector('a')?.hasAttribute('rel')).toBe(false);
  });

  it('mantém o único dangerouslySetInnerHTML centralizado neste helper', () => {
    const root = process.cwd();
    const sources: string[] = [];
    const visit = (directory: string) => {
      for (const name of readdirSync(directory)) {
        if (['.git', 'node_modules', 'dist', 'coverage'].includes(name)) continue;
        const path = join(directory, name);
        const stat = statSync(path);
        if (stat.isDirectory()) visit(path);
        else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\./.test(name)) sources.push(path);
      }
    };
    visit(root);

    const uses = sources.filter((path) => readFileSync(path, 'utf8').includes('dangerouslySetInnerHTML'));
    expect(uses.map((path) => relative(root, path))).toEqual(['components/SafeHtml.tsx']);
  });

  it('o HTML de entrada não reintroduz CDNs de script nem import map', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(html).not.toMatch(/cdn\.tailwindcss\.com|esm\.sh|type=["']importmap/i);
    expect(html).toContain('Content-Security-Policy');
    expect(html).toMatch(/img-src data:[^;]*https:\/\/\*\.databricks\.com/i);
    expect(html).not.toMatch(/img-src[^;]*['"]self['"]/i);
    expect(html).not.toMatch(/img-src[^;]*localhost/i);
    expect(html).toContain('https://*.databricks.com');
  });
});
