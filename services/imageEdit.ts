/** Editing a question's text while leaving its image field blank preserves the stored image. */
export function resolveEditedImageInput(editedValue: string, existingValue?: string): string | undefined {
  return editedValue.trim() || existingValue?.trim() || undefined;
}

interface EditedOptionImage {
  id: string;
  imageUrl?: string;
  imageOmitted?: boolean;
}

/** A backend-omitted image has no URL to preserve, so require a replacement before saving that edit. */
export function hasUnreplacedOmittedImages(
  enunciadoImageOmitted: boolean | undefined,
  editedEnunciadoImage: string,
  editedOptions: EditedOptionImage[],
): boolean {
  if (enunciadoImageOmitted && !editedEnunciadoImage.trim()) return true;

  return editedOptions.some((option) => option.imageOmitted === true && !option.imageUrl?.trim());
}
