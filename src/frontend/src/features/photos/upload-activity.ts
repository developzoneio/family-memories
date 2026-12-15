import { createContext } from 'react';

/** Lets the account ask before signing out during an upload on a nested route. */
export const UploadActivity = createContext<((active: boolean) => void) | null>(
  null,
);
