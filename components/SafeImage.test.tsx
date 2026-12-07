// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import SafeImage from './SafeImage';

describe('SafeImage fallback', () => {
  it('shows an unavailable message for a rejected image URL', () => {
    render(<SafeImage src="https://tracker.example/pixel.png" alt="imagem da questão" showFallback />);
    expect(screen.getByText(/Imagem indisponível/)).toBeTruthy();
  });

  it('renders an approved raw.githubusercontent.com image', () => {
    const { container } = render(<SafeImage src="https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png" alt="imagem da questão" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://raw.githubusercontent.com/pedrotramos/mock-test-images/main/image.png');
  });
});
