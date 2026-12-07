/** Editing a question's text while leaving its image field blank preserves the stored image. */
export function resolveEditedImageInput(
  editedValue: string,
  existingValue?: string,
  explicitlyRemoved = false,
): string | undefined {
  if (explicitlyRemoved) return undefined;
  return editedValue.trim() || existingValue?.trim() || undefined;
}

/** Runs an explicit image removal only after the user confirms it. */
export function confirmAndRemoveImage(confirm: () => boolean, onRemove: () => void): boolean {
  if (!confirm()) return false;
  onRemove();
  return true;
}

interface EditedOptionImage {
  id: string;
  imageUrl?: string;
  imageOmitted?: boolean;
  imageRemoved?: boolean;
}

/** A backend-omitted image has no URL to preserve, so require a replacement before saving that edit. */
export function hasUnreplacedOmittedImages(
  enunciadoImageOmitted: boolean | undefined,
  editedEnunciadoImage: string,
  editedOptions: EditedOptionImage[],
  enunciadoImageRemoved = false,
): boolean {
  if (enunciadoImageOmitted && !editedEnunciadoImage.trim() && !enunciadoImageRemoved) return true;

  return editedOptions.some((option) => option.imageOmitted === true && !option.imageUrl?.trim() && !option.imageRemoved);
}
