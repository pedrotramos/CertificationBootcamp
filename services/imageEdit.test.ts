import { describe, expect, it, vi } from 'vitest';
import { confirmAndRemoveImage, hasUnreplacedOmittedImages, resolveEditedImageInput } from './imageEdit';

describe('resolveEditedImageInput', () => {
  it('preserves an existing data URL when the image input is left blank during an edit', () => {
    const storedImage = 'data:image/png;base64,aGVsbG8=';
    expect(resolveEditedImageInput('   ', storedImage)).toBe(storedImage);
  });

  it('uses an explicitly edited image value when provided', () => {
    expect(resolveEditedImageInput(' data:image/webp;base64,aGVsbG8= ', 'https://images.databricks.com/old.png'))
      .toBe('data:image/webp;base64,aGVsbG8=');
  });

  it('removes an existing image only when explicit removal is confirmed', () => {
    const storedImage = 'https://databricks.com/image.png';
    expect(resolveEditedImageInput('', storedImage)).toBe(storedImage);
    expect(resolveEditedImageInput('', storedImage, true)).toBeUndefined();

    const onRemove = vi.fn();
    expect(confirmAndRemoveImage(() => false, onRemove)).toBe(false);
    expect(onRemove).not.toHaveBeenCalled();
    expect(confirmAndRemoveImage(() => true, onRemove)).toBe(true);
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('requires replacements for omitted images before saving an edit', () => {
    expect(hasUnreplacedOmittedImages(true, '', [])).toBe(true);
    expect(hasUnreplacedOmittedImages(false, '', [{ id: 'a', imageOmitted: true }])).toBe(true);
    expect(hasUnreplacedOmittedImages(true, 'data:image/png;base64,aGVsbG8=', [{ id: 'a', imageUrl: 'https://images.databricks.com/a.png', imageOmitted: true }])).toBe(false);
  });

  it('does not block saving when an omitted option was intentionally removed', () => {
    expect(hasUnreplacedOmittedImages(true, '', [], true)).toBe(false);
    expect(hasUnreplacedOmittedImages(false, '', [{ id: 'a', imageOmitted: true, imageRemoved: true }])).toBe(false);
  });
});
