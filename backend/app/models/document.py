import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class DocumentStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING_TRANSLATION = "pending_translation"
    IN_TRANSLATION = "in_translation"
    TRANSLATED = "translated"
    ARCHIVED = "archived"


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("document_categories.id"), nullable=True
    )
    type_id: Mapped[int | None] = mapped_column(ForeignKey("document_types.id"), nullable=True)
    source_language_id: Mapped[int | None] = mapped_column(
        ForeignKey("languages.id"), nullable=True
    )
    target_language_id: Mapped[int | None] = mapped_column(
        ForeignKey("languages.id"), nullable=True
    )
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id"), nullable=True
    )
    uploaded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    status: Mapped[DocumentStatus] = mapped_column(
        Enum(DocumentStatus, name="document_status"),
        default=DocumentStatus.DRAFT,
        nullable=False,
    )
    page_count: Mapped[int] = mapped_column(Integer, default=0)
    file_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    file_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    file_size_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    cover_thumbnail_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    year_created: Mapped[int | None] = mapped_column(Integer, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    category: Mapped["DocumentCategory | None"] = relationship()  # noqa: F821
    type: Mapped["DocumentType | None"] = relationship()  # noqa: F821
    source_language: Mapped["Language | None"] = relationship(foreign_keys=[source_language_id])  # noqa: F821
    target_language: Mapped["Language | None"] = relationship(foreign_keys=[target_language_id])  # noqa: F821
    department: Mapped["Department | None"] = relationship()  # noqa: F821
    uploader: Mapped["User | None"] = relationship()  # noqa: F821

    pages: Mapped[list["DocumentPage"]] = relationship(  # noqa: F821
        back_populates="document", cascade="all, delete-orphan", order_by="DocumentPage.page_number"
    )
    translations: Mapped[list["Translation"]] = relationship(  # noqa: F821
        back_populates="document", cascade="all, delete-orphan"
    )
    metadata_entry: Mapped["DocumentMetadata | None"] = relationship(  # noqa: F821
        back_populates="document", cascade="all, delete-orphan", uselist=False
    )
    summary: Mapped["DocumentSummary | None"] = relationship(  # noqa: F821
        back_populates="document", cascade="all, delete-orphan", uselist=False
    )
