import { useEffect, useRef } from 'react';

// TypeScript does not describe it yet. This is the part that is used here.
declare class CloseWatcher extends EventTarget {
  destroy(): void;
}

/**
 * Closes what is open when the browser asks for it: with the Back button of an Android phone, which would otherwise
 * leave the page behind it (#194). The Escape key stays with Radix, which handles it first. A browser without
 * `CloseWatcher` does what it did before.
 */
export function useCloseRequest(isOpen: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen === false || 'CloseWatcher' in window === false) {
      return;
    }

    const watcher = new CloseWatcher();
    watcher.addEventListener('close', () => latest.current());

    return () => watcher.destroy();
  }, [isOpen]);
}
