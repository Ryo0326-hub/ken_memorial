from datetime import date, datetime, timezone
from uuid import uuid4

from typing import Any

from sqlalchemy import JSON, BigInteger, Boolean, Date, DateTime, Enum, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.schemas.tribute import (
    AIConsentBasis,
    AIUseStatus,
    DisplayMode,
    PenStyle,
    PaperTheme,
    StickyNoteColor,
    TributeStatus,
    TributeType,
    Visibility,
)


class TributeModel(Base):
    __tablename__ = "tributes"
    __table_args__ = (
        Index("ix_tributes_public_wall", "status", "visibility", "is_featured", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    type: Mapped[TributeType] = mapped_column(
        Enum(TributeType, name="tribute_type", native_enum=False, length=32), nullable=False
    )
    title: Mapped[str | None] = mapped_column(String(140), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    submitted_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    display_mode: Mapped[DisplayMode] = mapped_column(
        Enum(DisplayMode, name="display_mode", native_enum=False), nullable=False
    )
    relationship_to_ken: Mapped[str | None] = mapped_column(String(80), nullable=True)
    year_tag: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    occasion_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    image_data_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    sticky_note_color: Mapped[StickyNoteColor] = mapped_column(
        Enum(StickyNoteColor, name="sticky_note_color", native_enum=False),
        nullable=False,
        default=StickyNoteColor.sunshine,
    )
    pen_style: Mapped[PenStyle] = mapped_column(
        Enum(PenStyle, name="pen_style", native_enum=False),
        nullable=False,
        default=PenStyle.classic,
    )
    paper_theme: Mapped[PaperTheme] = mapped_column(
        Enum(PaperTheme, name="paper_theme", native_enum=False),
        nullable=False,
        default=PaperTheme.plain,
    )
    decorations: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    public_display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    visibility: Mapped[Visibility] = mapped_column(
        Enum(Visibility, name="tribute_visibility", native_enum=False),
        nullable=False,
        default=Visibility.public,
    )
    status: Mapped[TributeStatus] = mapped_column(
        Enum(TributeStatus, name="tribute_status", native_enum=False),
        nullable=False,
        default=TributeStatus.pending,
    )
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    moderation_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ai_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ai_consent_policy_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ai_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ai_consent_basis: Mapped[AIConsentBasis | None] = mapped_column(
        Enum(AIConsentBasis, name="ai_consent_basis", native_enum=False), nullable=True
    )
    ai_use_status: Mapped[AIUseStatus] = mapped_column(
        Enum(AIUseStatus, name="ai_use_status", native_enum=False),
        nullable=False,
        default=AIUseStatus.excluded,
    )
    ai_redacted_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_indexed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ai_index_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_index_revision: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default="0")

    @property
    def has_image(self) -> bool:
        return bool(self.image_data_url)
