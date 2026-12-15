export const MAX_PHOTOS = 20;
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

export const PHOTO_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/heic': ['.heic'],
  'image/heif': ['.heif'],
};

/** The API checks the entire photo. Here the first bytes catch obvious mislabelled files before upload. */
export async function hasPhotoHeader(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 256).arrayBuffer());
  const startsWith = (signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);
  if (
    startsWith([0xff, 0xd8, 0xff]) ||
    startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return true;
  }

  const brand = (offset: number) =>
    String.fromCharCode(...bytes.slice(offset, offset + 4));
  if (bytes.length < 16 || brand(4) !== 'ftyp') return false;
  const length = new DataView(bytes.buffer).getUint32(0);
  if (length < 16 || length > bytes.length || length % 4 !== 0) return false;
  const isHeic = (offset: number) => ['heic', 'heix'].includes(brand(offset));
  if (isHeic(8)) return true;
  if (brand(8) !== 'mif1') return false;
  for (let offset = 16; offset < length; offset += 4) {
    if (isHeic(offset)) return true;
  }

  return false;
}
