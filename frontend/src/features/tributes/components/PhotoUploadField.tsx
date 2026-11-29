import { useRef, useState, type DragEvent } from "react";
import { ParticleButton } from "@/components/ui/particle-button";
import uploadIconSrc from "@/assets/upload-icon.png";

/** Browser-only file input and drag state; validation and submission state live in the form hook. */
export function PhotoUploadField({ imageUrl, imageName, onSelect, onClear }: {
  imageUrl: string | null; imageName: string; onSelect: (file: File | null) => Promise<void>; onClear: () => void;
}) {
  const [photoDragActive, setPhotoDragActive] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  function handlePhotoDragEnter(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    if (Array.from(event.dataTransfer.types).includes("Files")) {
      setPhotoDragActive(true);
    }
  }

  function handlePhotoDragOver(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (Array.from(event.dataTransfer.types).includes("Files")) {
      setPhotoDragActive(true);
    }
  }

  function handlePhotoDragLeave(event: DragEvent<HTMLDivElement>): void {
    const nextTarget = event.relatedTarget;
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
      setPhotoDragActive(false);
    }
  }

  function handlePhotoDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setPhotoDragActive(false);
    void onSelect(event.dataTransfer.files?.[0] ?? null);
  }

  return (
    <div className="photo-upload-field">
      <div className="photo-upload-heading">
        <span className="photo-upload-label">
          Optional Photo
        </span>
        <span className="photo-upload-limit">Max 1 image · 3MB</span>
      </div>
      <div
        className={`photo-upload-box ${photoDragActive ? "is-dragging" : ""} ${
          imageUrl ? "has-photo" : ""
        }`}
        onDragEnter={handlePhotoDragEnter}
        onDragOver={handlePhotoDragOver}
        onDragLeave={handlePhotoDragLeave}
        onDrop={handlePhotoDrop}
      >
        <input
          ref={photoInputRef}
          className="photo-file-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Choose a photo"
          onChange={(event) => {
            void onSelect(event.target.files?.[0] ?? null);
            event.currentTarget.value = "";
          }}
        />
        <div className="photo-upload-simple">
          <span className="upload-icon-shell" aria-hidden="true">
            <img src={uploadIconSrc} alt="" className="upload-icon" />
          </span>
          {imageUrl ? (
            <button
              type="button"
              className="photo-upload-thumbnail"
              onClick={() => window.open(imageUrl ?? "", "_blank", "noopener,noreferrer")}
              aria-label="Open selected image preview"
            >
              <img src={imageUrl} alt="Selected tribute preview" />
            </button>
          ) : null}
          <div className="photo-upload-copy">
            <strong className="photo-upload-title">{imageUrl ? "Photo added" : "Add a photo"}</strong>
            <span className="photo-upload-help">Drag and drop or tap to choose</span>
            <span className="photo-upload-meta">
              {imageUrl ? imageName || "Selected image" : "JPEG, PNG or WEBP"}
            </span>
          </div>
          <div className="photo-upload-actions">
            <ParticleButton
              type="button"
              variant="soft"
              size="sm"
              className="action-button photo-upload-button"
              showIcon={false}
              onClick={() => photoInputRef.current?.click()}
            >
              {imageUrl ? "Choose another" : "Choose photo"}
            </ParticleButton>
            {imageUrl ? (
              <ParticleButton
                type="button"
                variant="soft"
                size="sm"
                className="action-button photo-upload-button"
                showIcon={false}
                onClick={onClear}
              >
                Remove image
              </ParticleButton>
            ) : null}
          </div>
        </div>
      </div>
    </div>

  );
}
