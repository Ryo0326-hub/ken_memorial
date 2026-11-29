/** Client-side photo checks; backend validation remains authoritative. */
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export function validateImage(file: File): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Please upload a JPEG, PNG, or WEBP image.";
  if (file.size > MAX_IMAGE_BYTES) return "Image must be 3MB or smaller.";
  return null;
}

export async function fileToDataUrl(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Unable to read image file"));
    reader.readAsDataURL(file);
  });
}
