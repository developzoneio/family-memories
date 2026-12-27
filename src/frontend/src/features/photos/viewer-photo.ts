/** A photo that is ready to be shown in the viewer, with the text that names it. */
export type ViewerPhoto = {
  id: string;
  width: number | null;
  height: number | null;
  label: string;
};

export type PhotoViewerProps = {
  photos: ViewerPhoto[];
  index: number;
  onClose: () => void;
  /** With it, the viewer offers to delete the shown photo. It closes first, and then calls this instead. */
  onDelete?: (photo: ViewerPhoto) => void;
  /** With it, the viewer offers "Xem bài đăng" for the shown photo. It closes first, and then calls this. */
  onOpenPost?: (photo: ViewerPhoto) => void;
};
