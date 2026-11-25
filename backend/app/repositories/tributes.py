"""Tribute persistence, public projections and ordered queries."""

from typing import Any

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.models.tribute import TributeModel
from app.schemas.tribute import DisplayMode, TributeStatus, TributeType, Visibility


class TributeRepository:
    """Use a service-owned session; never commit or roll back here."""

    def __init__(self, db: Session):
        self._db = db

    def stage(self, tribute: TributeModel) -> None:
        """Register a new or changed record without committing."""
        self._db.add(tribute)

    def refresh(self, tribute: TributeModel) -> None:
        """Refresh persisted values after the service commits."""
        self._db.refresh(tribute)

    def get_by_primary_key(self, tribute_id: str) -> TributeModel | None:
        """Reload by identity, including recovery after rollback."""
        return self._db.get(TributeModel, tribute_id)

    def list_public_tributes(
        self,
        tribute_type: TributeType | None = None,
        year_tag: int | None = None,
        anonymous: bool | None = None,
        featured_only: bool = False,
        page: int = 1,
        page_size: int = 20,
        include_images: bool = True,
    ) -> list[TributeModel | dict[str, Any]]:
        """Select only approved/public records with stable filters and bounded pages."""
        page = max(1, page)
        page_size = min(max(1, page_size), 100)

        filters = [
            TributeModel.status == TributeStatus.approved,
            TributeModel.visibility == Visibility.public,
        ]

        if tribute_type:
            filters.append(TributeModel.type == tribute_type)
        if year_tag:
            filters.append(TributeModel.year_tag == year_tag)
        if anonymous is not None:
            mode = DisplayMode.anonymous if anonymous else DisplayMode.named
            filters.append(TributeModel.display_mode == mode)
        if featured_only:
            filters.append(TributeModel.is_featured.is_(True))

        if include_images:
            query: Select[tuple[TributeModel]] = select(TributeModel).where(*filters)
            query = query.order_by(TributeModel.is_featured.desc(), TributeModel.created_at.desc())
            query = query.offset((page - 1) * page_size).limit(page_size)
            return list(self._db.scalars(query).all())

        query = select(
            TributeModel.id,
            TributeModel.type,
            TributeModel.title,
            TributeModel.content,
            TributeModel.display_mode,
            TributeModel.submitted_name,
            TributeModel.relationship_to_ken,
            TributeModel.year_tag,
            TributeModel.occasion_date,
            TributeModel.sticky_note_color,
            TributeModel.pen_style,
            TributeModel.paper_theme,
            TributeModel.decorations,
            TributeModel.public_display_name,
            TributeModel.status,
            TributeModel.visibility,
            TributeModel.moderation_notes,
            TributeModel.submitted_at,
            TributeModel.is_featured,
            TributeModel.created_at,
            TributeModel.updated_at,
            TributeModel.approved_at,
            TributeModel.image_data_url.is_not(None).label("has_image"),
        ).where(*filters)
        query = query.order_by(TributeModel.is_featured.desc(), TributeModel.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)
        rows = self._db.execute(query).mappings().all()
        tributes: list[dict[str, Any]] = []
        for row in rows:
            tribute = dict(row)
            tribute["image_data_url"] = None
            tributes.append(tribute)
        return tributes

    def list_tributes_by_status(
        self,
        status: TributeStatus | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> list[TributeModel]:
        """List admin-visible records in newest-first order."""
        page = max(1, page)
        page_size = min(max(1, page_size), 100)

        query: Select[tuple[TributeModel]] = select(TributeModel)
        if status:
            query = query.where(TributeModel.status == status)

        query = query.order_by(TributeModel.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)
        return list(self._db.scalars(query).all())

    def get_by_id(self, tribute_id: str) -> TributeModel | None:
        """Find one tribute regardless of publication state."""
        query: Select[tuple[TributeModel]] = select(TributeModel).where(TributeModel.id == tribute_id)
        return self._db.scalars(query).first()

    def get_public_by_id(self, tribute_id: str) -> TributeModel | None:
        """Find a currently approved and public tribute."""
        query: Select[tuple[TributeModel]] = select(TributeModel).where(
            TributeModel.id == tribute_id,
            TributeModel.status == TributeStatus.approved,
            TributeModel.visibility == Visibility.public,
        )
        return self._db.scalars(query).first()

    def get_public_image_url(self, tribute_id: str) -> str | None:
        """Read only the image column for a visible tribute."""
        query = select(TributeModel.image_data_url).where(
            TributeModel.id == tribute_id,
            TributeModel.status == TributeStatus.approved,
            TributeModel.visibility == Visibility.public,
        )
        return self._db.scalars(query).first()
