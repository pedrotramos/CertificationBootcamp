// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import SafeImage from './SafeImage';

afterEach(cleanup);

describe('SafeImage fallback', () => {
  it('shows an unavailable message for a rejected image URL', () => {
    render(<SafeImage src="https://tracker.example/pixel.png" alt="imagem da questão" showFallback />);
    expect(screen.getByText(/Imagem indisponível/)).toBeTruthy();
  });

  it('shows the backend omission fallback without requiring a URL', () => {
    render(<SafeImage src={undefined} alt="imagem omitida" omitted />);
    expect(screen.getByText('Imagem indisponível')).toBeTruthy();
  });

  it('renders an approved raw.githubusercontent.com image', () => {
    const { container } = render(<SafeImage src="https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png" alt="imagem da questão" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png');
  });

  it('renders a backend-approved base64 raster image from a question image field', () => {
    const src = 'data:image/png;base64,aGVsbG8=';
    render(<SafeImage src={src} alt="imagem embutida" />);
    expect(screen.getByRole('img', { name: 'imagem embutida' }).getAttribute('src')).toBe(src);
  });
});
