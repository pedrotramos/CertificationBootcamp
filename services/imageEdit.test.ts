import { describe, expect, it } from 'vitest';
import { hasUnreplacedOmittedImages, resolveEditedImageInput } from './imageEdit';

describe('resolveEditedImageInput', () => {
  it('preserves an existing data URL when the image input is left blank during an edit', () => {
    const storedImage = 'data:image/png;base64,aGVsbG8=';
    expect(resolveEditedImageInput('   ', storedImage)).toBe(storedImage);
  });

  it('uses an explicitly edited image value when provided', () => {
    expect(resolveEditedImageInput(' data:image/webp;base64,aGVsbG8= ', 'https://images.databricks.com/old.png'))
      .toBe('data:image/webp;base64,aGVsbG8=');
  });

  it('requires replacements for omitted images before saving an edit', () => {
    expect(hasUnreplacedOmittedImages(true, '', [])).toBe(true);
    expect(hasUnreplacedOmittedImages(false, '', [{ id: 'a', imageOmitted: true }])).toBe(true);
    expect(hasUnreplacedOmittedImages(true, 'data:image/png;base64,aGVsbG8=', [{ id: 'a', imageUrl: 'https://images.databricks.com/a.png', imageOmitted: true }])).toBe(false);
  });

  it('does not block saving when an omitted option was intentionally removed', () => {
    expect(hasUnreplacedOmittedImages(false, '', [])).toBe(false);
  });
});
