"""Decode supported stored image data URLs without touching persistence."""

import base64
import binascii

def decode_image_data_url(image_data_url: str) -> tuple[str, bytes] | None:
    """Return MIME type and bytes, or None for an unsupported stored image."""
    if not image_data_url.startswith("data:image/") or ";base64," not in image_data_url:
        return None

    header, encoded = image_data_url.split(",", 1)
    media_type = header[5:].split(";")[0]
    if media_type not in {"image/jpeg", "image/png", "image/webp"}:
        return None

    try:
        return media_type, base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        return None
