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
};
