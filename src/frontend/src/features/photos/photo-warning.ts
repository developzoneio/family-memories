import type { MyPhoto, PhotoWarning } from '@/api/photos';

/** What deleting one's own photo takes with it (plan §7). */
export function getPhotoWarning(photo: MyPhoto): PhotoWarning {
  if (photo.postId === null) {
    return 'unposted';
  }

  return photo.postPhotoCount === 1 ? 'last' : 'posted';
}
