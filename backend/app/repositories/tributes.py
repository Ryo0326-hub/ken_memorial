"""Tribute persistence, public projections and ordered queries."""

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.models.tribute import TributeModel
from app.schemas.tribute import DisplayMode, PublicTribute, TributeStatus, TributeType, Visibility


def _public_projection(*, include_images: bool) -> Select:
    """Select response fields and compute the legacy image flag at the database."""
    fields = (
        TributeModel.id,
        TributeModel.type,
        TributeModel.title,
        TributeModel.content,
        TributeModel.display_mode,
        TributeModel.relationship_to_ken,
        TributeModel.year_tag,
        TributeModel.occasion_date,
        TributeModel.sticky_note_color,
        TributeModel.pen_style,
        TributeModel.paper_theme,
        TributeModel.decorations,
        TributeModel.public_display_name,
        TributeModel.submitted_at,
        TributeModel.is_featured,
        TributeModel.created_at,
        TributeModel.approved_at,
    )
    image = TributeModel.image_data_url
    has_image = image.is_not(None)
    if include_images:
        fields += (image,)
        # Detail and inline reads already treated an empty legacy string as absent.
        has_image = has_image & (image != "")
    return select(*fields, has_image.label("has_image")).where(
        TributeModel.status == TributeStatus.approved,
        TributeModel.visibility == Visibility.public,
    )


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

    def list_public_tributes(
        self,
        tribute_type: TributeType | None = None,
        year_tag: int | None = None,
        anonymous: bool | None = None,
        featured_only: bool = False,
        page: int = 1,
        page_size: int = 20,
        include_images: bool = True,
    ) -> list[PublicTribute]:
        """Select only approved/public records with stable filters and bounded pages."""
        page = max(1, page)
        page_size = min(max(1, page_size), 100)

        filters = []

        if tribute_type:
            filters.append(TributeModel.type == tribute_type)
        if year_tag:
            filters.append(TributeModel.year_tag == year_tag)
        if anonymous is not None:
            mode = DisplayMode.anonymous if anonymous else DisplayMode.named
            filters.append(TributeModel.display_mode == mode)
        if featured_only:
            filters.append(TributeModel.is_featured.is_(True))

        query = (
            _public_projection(include_images=include_images)
            .where(*filters)
            .order_by(TributeModel.is_featured.desc(), TributeModel.created_at.desc(), TributeModel.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return [PublicTribute.model_validate(row) for row in self._db.execute(query).mappings()]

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

        query = query.order_by(TributeModel.created_at.desc(), TributeModel.id.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)
        return list(self._db.scalars(query).all())

    def get_by_id(self, tribute_id: str, *, for_update: bool = False) -> TributeModel | None:
        """Find a tribute and optionally lock and reload it before a write."""
        query: Select[tuple[TributeModel]] = select(TributeModel).where(TributeModel.id == tribute_id)
        if for_update:
            query = query.with_for_update().execution_options(populate_existing=True)
        return self._db.scalars(query).first()

    def get_public_by_id(self, tribute_id: str) -> PublicTribute | None:
        """Read the same public projection for a currently visible tribute."""
        query = _public_projection(include_images=True).where(TributeModel.id == tribute_id)
        row = self._db.execute(query).mappings().first()
        return PublicTribute.model_validate(row) if row is not None else None

    def get_public_image_url(self, tribute_id: str) -> str | None:
        """Read only the image column for a visible tribute."""
        query = select(TributeModel.image_data_url).where(
            TributeModel.id == tribute_id,
            TributeModel.status == TributeStatus.approved,
            TributeModel.visibility == Visibility.public,
        )
        return self._db.scalars(query).first()
