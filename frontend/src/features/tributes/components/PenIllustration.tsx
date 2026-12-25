import type { WallPenStyle } from "../types";

/** Draw three writing tools with a shared ink outline and distinct tips. */
export function PenIllustration({ pen }: { pen: WallPenStyle }) {
  return (
    <svg viewBox="0 0 92 44" width="92" height="44" aria-hidden="true" fill="none"
      stroke="#4b362b" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
      <g transform="rotate(-21 46 22)">
        {pen === "classic" && <>
          <path d="M13 22 26 17.5h45v9H26Z" fill="#efdfc8" />
          <path d="M26 17.5v9m17-9v9m-14-5.8h11m-11 3h11M13 22h-3" />
          <path d="M71 19h7v6h-7zM48 17v-2h19v2" fill="#b68b54" />
          <path d="M47 20h21" stroke="#fffaf0" />
        </>}
        {pen === "marker" && <>
          <path d="M13 20 23 18v8l-10-2Z" fill="#503d35" />
          <path d="M21 18h9v8h-9Z" fill="#cfb68d" />
          <rect x="27" y="15" width="52" height="14" rx="3" fill="#a7b5aa" />
          <path d="M62 15v14h14q3 0 3-3v-8q0-3-3-3Z" fill="#586c63" />
          <path d="M32 18h26M66 18h9" stroke="#f6f1de" />
          <path d="M32 26v-5m4 5v-5m4 5v-5" />
        </>}
        {pen === "fountain" && <>
          <path d="m10 22 15-6 9 3v6l-9 3Z" fill="#e7c383" />
          <path d="M10 22h11" />
          <circle cx="22" cy="22" r="1.4" fill="#5c3a30" />
          <path d="M31 17q27-4 46 1 6 4 0 8-19 5-46 1Z" fill="#82534a" />
          <path d="M31 17h6v10h-6ZM66 16h4v12h-4Z" fill="#f0cf8e" />
          <path d="M41 19q11-1 20 0" stroke="#f1d0aa" />
        </>}
      </g>
    </svg>
  );
}
