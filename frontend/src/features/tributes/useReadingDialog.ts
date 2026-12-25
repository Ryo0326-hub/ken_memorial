import { useLayoutEffect, useRef } from "react";

/** Keep native modal stacking and return focus without moving the wall or underlying note. */
export function useReadingDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

/** Ignore short taps and sideways drags. */
export function isDismissSwipe(dx: number, dy: number) {
  return dy > 90 && dy > Math.abs(dx) * 1.5;
}
