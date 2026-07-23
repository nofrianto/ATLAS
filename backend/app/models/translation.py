import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class TranslationStatus(str, enum.Enum):
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    REVIEW = "review"
    COMPLETED = "completed"


class Translation(Base):
    """Translated text for a document page.

    In Phase 1 there is no AI/MT engine, so `translated_text` is either
    seeded dummy content or manually entered by a Penerjemah (translator).
    """

    __tablename__ = "translations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"), nullable=False)
    page_id: Mapped[int | None] = mapped_column(ForeignKey("document_pages.id"), nullable=True)
    translator_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    translated_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[TranslationStatus] = mapped_column(
        Enum(TranslationStatus, name="translation_status"),
        default=TranslationStatus.NOT_STARTED,
        nullable=False,
    )
    progress_percent: Mapped[int] = mapped_column(Integer, default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    document: Mapped["Document"] = relationship(back_populates="translations")  # noqa: F821
    page: Mapped["DocumentPage | None"] = relationship()  # noqa: F821
    translator: Mapped["User | None"] = relationship()  # noqa: F821
