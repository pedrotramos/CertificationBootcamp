// @vitest-environment jsdom
import React from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import SafeHtml, { sanitizeHtml } from './SafeHtml';

const xssPayloads = [
  '<script>alert(1)</script><p>texto seguro</p>',
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)><circle /></svg>',
  '<a href="javascript:alert(1)" onclick="alert(1)">link</a>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<math><mi xlink:href="data:x,<script>alert(1)</script>">x</mi></math>',
];

describe('SafeHtml', () => {
  it.each(xssPayloads)('remove conteúdo executável do payload %s', (payload) => {
    const { container } = render(<SafeHtml html={payload} />);
    expect(container.querySelector('script, img, svg, iframe, math')).toBeNull();
    expect(container.querySelector('[onerror], [onload], [onclick], [srcdoc], [xlink\\:href]')).toBeNull();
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
  });
});
