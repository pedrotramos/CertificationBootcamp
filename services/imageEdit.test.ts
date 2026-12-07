import { describe, expect, it } from 'vitest';
import { resolveEditedImageInput } from './imageEdit';

describe('resolveEditedImageInput', () => {
  it('preserves an existing data URL when the image input is left blank during an edit', () => {
    const storedImage = 'data:image/png;base64,aGVsbG8=';
    expect(resolveEditedImageInput('   ', storedImage)).toBe(storedImage);
  });

  it('uses an explicitly edited image value when provided', () => {
    expect(resolveEditedImageInput(' data:image/webp;base64,aGVsbG8= ', 'https://images.databricks.com/old.png'))
      .toBe('data:image/webp;base64,aGVsbG8=');
  });
});
