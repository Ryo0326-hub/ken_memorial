import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Fit variable-height paper into small row tracks without changing the API or keyboard order. */
export function TributeGrid({ children, busy }: { children: ReactNode; busy: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid || typeof ResizeObserver === "undefined") return;
    const row = 4;
    // Batch measurements before writes to avoid a layout pass per card.
    function fit(cards: HTMLElement[]) {
      const spans = cards.map(card => Math.ceil((card.offsetHeight + 32) / row));
      cards.forEach((card, index) => { card.style.gridRowEnd = "span " + spans[index]; });
    }
    const observer = new ResizeObserver(entries => fit(entries.map(entry => entry.target as HTMLElement)));
    const cards = Array.from(grid.children) as HTMLElement[];
    fit(cards);
    cards.forEach(card => observer.observe(card));
    grid.style.gridAutoRows = row + "px";
    grid.style.rowGap = "0";
    return () => observer.disconnect();
  }, [children]);
  return <div ref={ref} className="tribute-grid" aria-busy={busy}>{children}</div>;
}
