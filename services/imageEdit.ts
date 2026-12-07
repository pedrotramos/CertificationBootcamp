/** Editing a question's text while leaving its image field blank preserves the stored image. */
export function resolveEditedImageInput(editedValue: string, existingValue?: string): string | undefined {
  return editedValue.trim() || existingValue?.trim() || undefined;
}
