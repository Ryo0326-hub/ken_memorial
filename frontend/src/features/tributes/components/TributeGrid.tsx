import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { WallTribute } from "../types";

const ROW_HEIGHT = 4;
const NOTE_GAP = 32;

/** Read all heights before changing row spans to avoid a layout pass per card. */
function fit(cards: HTMLElement[]) {
  const spans = cards.map(card => Math.ceil((card.offsetHeight + NOTE_GAP) / ROW_HEIGHT));
  cards.forEach((card, index) => {
    const span = "span " + spans[index];
    if (card.style.gridRowEnd !== span) card.style.gridRowEnd = span;
  });
}

/** Fit real notes into short rows and restore the original CSS grid on cleanup. */
function packNotes(grid: HTMLDivElement) {
  const cards = Array.from(grid.children) as HTMLElement[];
  const observer = new ResizeObserver(entries => fit(entries.map(entry => entry.target as HTMLElement)));
  fit(cards);
  cards.forEach(card => observer.observe(card));
  grid.style.gridAutoRows = ROW_HEIGHT + "px";
  grid.style.rowGap = "0";
  return () => {
    observer.disconnect();
    grid.style.removeProperty("grid-auto-rows");
    grid.style.removeProperty("row-gap");
    cards.forEach(card => card.style.removeProperty("grid-row-end"));
  };
}

/** Only variable-height, multi-column walls need measured tracks. */
export function TributeGrid({ children, busy, tributes }: {
  children: ReactNode;
  busy: boolean;
  tributes: readonly WallTribute[] | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid || !tributes?.length || typeof ResizeObserver === "undefined") return;

    const singleColumn = window.matchMedia("(max-width: 639px)");
    let reset: (() => void) | undefined;
    const arrange = () => {
      reset?.();
      reset = singleColumn.matches ? undefined : packNotes(grid);
    };

    arrange();
    singleColumn.addEventListener("change", arrange);
    return () => {
      singleColumn.removeEventListener("change", arrange);
      reset?.();
    };
  }, [tributes]);

  return <div ref={ref} className="tribute-grid" aria-busy={busy}>{children}</div>;
}
