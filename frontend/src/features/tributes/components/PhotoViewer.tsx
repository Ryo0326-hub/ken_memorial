import { Minus, Plus, RotateCcw, X } from "lucide-react";
import { usePhotoGestures } from "../usePhotoGestures";
import { useReadingDialog } from "../useReadingDialog";

/** Present the uncropped original over either the wall or an open letter. */
export function PhotoViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const ref = useReadingDialog();
  const { image, view, zoom, onKeyDown, gestureHandlers } = usePhotoGestures(onClose);
  return (
    <dialog ref={ref} className="photo-viewer" aria-label="Tribute photo" onKeyDown={onKeyDown}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="photo-controls">
        <button type="button" aria-label="Close image viewer" onClick={onClose}><X /></button>
        <button type="button" aria-label="Zoom out" disabled={view.scale <= 1} onClick={() => zoom(view.scale - 0.5)}><Minus /></button>
        <button type="button" aria-label="Reset zoom" onClick={() => zoom(1)}><RotateCcw /></button>
        <button type="button" aria-label="Zoom in" disabled={view.scale >= 5} onClick={() => zoom(view.scale + 0.5)}><Plus /></button>
      </div>
      <img {...gestureHandlers} ref={image} src={url} alt="Tribute memory full view" draggable={false}
        style={{ transform: "translate(" + view.x + "px," + view.y + "px) scale(" + view.scale + ")",
          cursor: view.scale > 1 ? "grab" : "zoom-in" }} />
    </dialog>
  );
}
