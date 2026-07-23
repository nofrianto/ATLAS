from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.document import DocumentStatus
from app.models.translation import TranslationStatus
from app.schemas.master_data import LanguageOut, NamedEntityOut
from app.schemas.user import UserOut


class DocumentPageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    page_number: int
    image_url: str | None = None
    original_text: str | None = None


class TranslationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    page_id: int | None = None
    translated_text: str | None = None
    status: TranslationStatus
    progress_percent: int
    translator: UserOut | None = None
    updated_at: datetime


class TranslationUpdate(BaseModel):
    translated_text: str | None = None
    status: TranslationStatus | None = None
    progress_percent: int | None = None
    translator_id: int | None = None


class DocumentMetadataOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    author: str | None = None
    subject: str | None = None
    classification_code: str | None = None
    keywords: str | None = None
    source_institution: str | None = None
    physical_condition: str | None = None
    access_level: str | None = None
    notes: str | None = None


class DocumentMetadataUpdate(BaseModel):
    author: str | None = None
    subject: str | None = None
    classification_code: str | None = None
    keywords: str | None = None
    source_institution: str | None = None
    physical_condition: str | None = None
    access_level: str | None = None
    notes: str | None = None


class DocumentSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    summary_text: str | None = None
    created_at: datetime
    author: UserOut | None = None


class DocumentSummaryUpdate(BaseModel):
    summary_text: str


class DocumentListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    title: str
    description: str | None = None
    status: DocumentStatus
    page_count: int
    file_name: str | None = None
    file_size_kb: int | None = None
    cover_thumbnail_url: str | None = None
    year_created: int | None = None
    created_at: datetime
    category: NamedEntityOut | None = None
    type: NamedEntityOut | None = None
    source_language: LanguageOut | None = None
    target_language: LanguageOut | None = None
    department: NamedEntityOut | None = None
    uploader: UserOut | None = None


class DocumentDetail(DocumentListItem):
    pages: list[DocumentPageOut] = []
    translations: list[TranslationOut] = []
    metadata_entry: DocumentMetadataOut | None = None
    summary: DocumentSummaryOut | None = None


class DocumentCreate(BaseModel):
    title: str
    description: str | None = None
    category_id: int | None = None
    type_id: int | None = None
    source_language_id: int | None = None
    target_language_id: int | None = None
    department_id: int | None = None
    year_created: int | None = None
