import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { isDismissSwipe } from "./useReadingDialog";

type Point = { x: number; y: number };
const fit = { x: 0, y: 0, scale: 1 };
const point = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Track each finger separately so lifting one after a pinch never dismisses the viewer. */
export function usePhotoGestures(onClose: () => void) {
  const image = useRef<HTMLImageElement>(null);
  const [view, setView] = useState(fit);
  const pointers = useRef(new Map<number, Point>());
  const start = useRef<Point | null>(null);
  const lastPointerType = useRef("");
  const tap = useRef<{ at: number; point: Point } | null>(null);

  function move(scale: number, x = 0, y = 0) {
    const size = Math.min(5, Math.max(1, scale));
    const limit = (offset: number, dimension: number) => {
      const maximum = (size - 1) * dimension / 2;
      return Math.max(-maximum, Math.min(maximum, offset));
    };
    setView({
      scale: size, x: limit(x, image.current?.offsetWidth ?? 0),
      y: limit(y, image.current?.offsetHeight ?? 0),
    });
  }

  function zoom(scale: number) {
    move(scale, view.x, view.y);
  }

  function toggle() {
    move(view.scale > 1 ? 1 : 2);
  }

  function onKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case "+": case "=": zoom(view.scale + 0.5); break;
      case "-": zoom(view.scale - 0.5); break;
      case "0": move(1); break;
      case "ArrowLeft": move(view.scale, view.x + 48, view.y); break;
      case "ArrowRight": move(view.scale, view.x - 48, view.y); break;
      case "ArrowUp": move(view.scale, view.x, view.y + 48); break;
      case "ArrowDown": move(view.scale, view.x, view.y - 48); break;
      default: return;
    }
    event.preventDefault();
  }

  function onPointerDown(event: PointerEvent) {
    const active = pointers.current;
    lastPointerType.current = event.pointerType;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    active.set(event.pointerId, point(event));
    start.current = active.size === 1 ? point(event) : null;
    if (active.size > 1) tap.current = null;
  }

  function onPointerMove(event: PointerEvent) {
    const active = pointers.current;
    const previous = active.get(event.pointerId);
    if (!previous) return;
    const next = point(event);
    active.set(event.pointerId, next);
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    if (active.size === 2) {
      const other = [...active.values()].find(value => value !== next)!;
      const ratio = distance(next, other) / Math.max(1, distance(previous, other));
      move(view.scale * ratio, view.x + dx / 2, view.y + dy / 2);
    } else if (active.size === 1 && view.scale > 1) {
      move(view.scale, view.x + dx, view.y + dy);
    }
  }

  function onPointerUp(event: PointerEvent) {
    pointers.current.delete(event.pointerId);
    const from = start.current;
    start.current = null;
    if (!from || event.pointerType !== "touch") return;
    const to = point(event);
    if (view.scale === 1 && isDismissSwipe(to.x - from.x, to.y - from.y)) return onClose();
    if (distance(from, to) > 10) return;
    const last = tap.current;
    if (last && event.timeStamp - last.at < 320 && distance(last.point, to) < 36) {
      toggle();
      tap.current = null;
    } else tap.current = { at: event.timeStamp, point: to };
  }

  function onPointerCancel(event: PointerEvent) {
    pointers.current.delete(event.pointerId);
    start.current = null;
    tap.current = null;
  }

  return { image, view, zoom, onKeyDown, gestureHandlers: {
    onPointerDown, onPointerMove, onPointerUp, onPointerCancel,
    onDoubleClick: () => { if (lastPointerType.current !== "touch") toggle(); },
  } };
}
