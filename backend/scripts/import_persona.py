"""Import a validated private profile through the persona service."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.db import SessionLocal
from app.schemas.persona import PersonaProfileContent
from app.services.ai.persona import import_persona_profile


DEFAULT_PERSONA_PATH = Path(__file__).resolve().parents[1] / "private" / "ken_persona_v1.json"


def main() -> None:
    """Parse CLI arguments; the service owns any database changes."""
    parser = argparse.ArgumentParser(
        description="Import a private, structured Ken Profile draft into the memorial database."
    )
    parser.add_argument("path", nargs="?", type=Path, default=DEFAULT_PERSONA_PATH)
    parser.add_argument(
        "--activate",
        action="store_true",
        help="Activate the imported version. Omit until Ryo has reviewed it in the admin UI.",
    )
    parser.add_argument("--created-by", default="Ryo private workbook import")
    args = parser.parse_args()

    raw = json.loads(args.path.read_text(encoding="utf-8"))
    profile = PersonaProfileContent.model_validate(raw["profile"])
    change_note = str(raw.get("change_note") or "Imported private Ken Profile draft v1")

    with SessionLocal() as db:
        persona = import_persona_profile(
            db, profile, change_note, args.created_by, activate=args.activate
        )
        print(
            f"Imported Ken Profile version {persona.version} with status {persona.status.value}."
        )


if __name__ == "__main__":
    main()
