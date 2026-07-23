import os
import shutil
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_roles
from app.core.config import settings
from app.core.roles import ADMINISTRATOR, PENERJEMAH
from app.db.session import get_db
from app.models.activity_log import ActivityLog
from app.models.document import Document, DocumentStatus
from app.models.document_metadata import DocumentMetadata
from app.models.document_page import DocumentPage
from app.models.document_summary import DocumentSummary
from app.models.translation import Translation, TranslationStatus
from app.models.user import User
from app.schemas.document import (
    DocumentDetail,
    DocumentListItem,
    DocumentMetadataUpdate,
    DocumentSummaryUpdate,
    TranslationUpdate,
)

router = APIRouter(prefix="/documents", tags=["documents"])

DOCUMENT_RELATIONS = (
    joinedload(Document.category),
    joinedload(Document.type),
    joinedload(Document.source_language),
    joinedload(Document.target_language),
    joinedload(Document.department),
    joinedload(Document.uploader),
)


def _log_activity(db: Session, user: User | None, action: str, description: str, target_id: int | None = None):
    db.add(
        ActivityLog(
            user_id=user.id if user else None,
            action=action,
            target_type="document",
            target_id=target_id,
            description=description,
        )
    )


@router.get("", response_model=list[DocumentListItem])
def list_documents(
    status_filter: DocumentStatus | None = None,
    category_id: int | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[Document]:
    query = db.query(Document).options(*DOCUMENT_RELATIONS)
    if status_filter:
        query = query.filter(Document.status == status_filter)
    if category_id:
        query = query.filter(Document.category_id == category_id)
    if search:
        like = f"%{search}%"
        query = query.filter((Document.title.ilike(like)) | (Document.code.ilike(like)))
    return query.order_by(Document.created_at.desc()).all()


@router.get("/{document_id}", response_model=DocumentDetail)
def get_document(
    document_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> Document:
    document = (
        db.query(Document)
        .options(
            *DOCUMENT_RELATIONS,
            joinedload(Document.pages),
            joinedload(Document.translations).joinedload(Translation.translator),
            joinedload(Document.metadata_entry),
            joinedload(Document.summary).joinedload(DocumentSummary.author),
        )
        .filter(Document.id == document_id)
        .first()
    )
    if not document:
        raise HTTPException(status_code=404, detail="Dokumen tidak ditemukan.")
    return document


@router.post("/upload", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
async def upload_document(
    title: str = Form(...),
    description: str | None = Form(None),
    category_id: int | None = Form(None),
    type_id: int | None = Form(None),
    source_language_id: int | None = Form(None),
    target_language_id: int | None = Form(None),
    department_id: int | None = Form(None),
    year_created: int | None = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Document:
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    extension = os.path.splitext(file.filename or "")[1]
    stored_name = f"{uuid.uuid4().hex}{extension}"
    disk_path = os.path.join(settings.UPLOAD_DIR, stored_name)
    public_path = f"/uploads/{stored_name}"

    with open(disk_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    file_size_kb = int(os.path.getsize(disk_path) / 1024)

    year = year_created or datetime.utcnow().year
    code = f"ATLAS-{year}-{uuid.uuid4().hex[:6].upper()}"

    document = Document(
        code=code,
        title=title,
        description=description,
        category_id=category_id,
        type_id=type_id,
        source_language_id=source_language_id,
        target_language_id=target_language_id,
        department_id=department_id,
        uploaded_by=current_user.id,
        status=DocumentStatus.PENDING_TRANSLATION,
        page_count=1,
        file_name=file.filename,
        file_path=public_path,
        file_size_kb=file_size_kb,
        year_created=year_created,
    )
    db.add(document)
    db.flush()

    db.add(
        DocumentPage(
            document_id=document.id,
            page_number=1,
            original_text=(
                "Teks asli belum tersedia. Modul OCR akan tersedia pada tahap berikutnya. "
                "Berkas telah berhasil diunggah dan siap untuk diproses secara manual."
            ),
        )
    )
    db.add(
        Translation(
            document_id=document.id,
            status=TranslationStatus.NOT_STARTED,
            progress_percent=0,
        )
    )
    db.add(DocumentMetadata(document_id=document.id))
    _log_activity(
        db, current_user, "upload_document", f"Mengunggah dokumen '{title}'", document.id
    )

    db.commit()
    db.refresh(document)
    return get_document(document.id, db=db, _=current_user)  # type: ignore[arg-type]


@router.patch("/{document_id}/metadata", response_model=DocumentDetail)
def update_document_metadata(
    document_id: int,
    payload: DocumentMetadataUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(ADMINISTRATOR, PENERJEMAH)),
) -> Document:
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Dokumen tidak ditemukan.")

    metadata_entry = document.metadata_entry
    if not metadata_entry:
        metadata_entry = DocumentMetadata(document_id=document_id)
        db.add(metadata_entry)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(metadata_entry, field, value)

    _log_activity(db, current_user, "update_metadata", "Memperbarui metadata dokumen", document_id)
    db.commit()
    return get_document(document_id, db=db, _=current_user)  # type: ignore[arg-type]


@router.put("/{document_id}/summary", response_model=DocumentDetail)
def upsert_document_summary(
    document_id: int,
    payload: DocumentSummaryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(ADMINISTRATOR, PENERJEMAH)),
) -> Document:
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Dokumen tidak ditemukan.")

    summary = document.summary
    if not summary:
        summary = DocumentSummary(document_id=document_id)
        db.add(summary)

    summary.summary_text = payload.summary_text
    summary.created_by = current_user.id

    _log_activity(db, current_user, "update_summary", "Memperbarui resume dokumen", document_id)
    db.commit()
    return get_document(document_id, db=db, _=current_user)  # type: ignore[arg-type]


@router.patch("/{document_id}/translations/{translation_id}", response_model=DocumentDetail)
def update_translation(
    document_id: int,
    translation_id: int,
    payload: TranslationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(ADMINISTRATOR, PENERJEMAH)),
) -> Document:
    translation = db.get(Translation, translation_id)
    if not translation or translation.document_id != document_id:
        raise HTTPException(status_code=404, detail="Data terjemahan tidak ditemukan.")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(translation, field, value)
    if translation.translator_id is None:
        translation.translator_id = current_user.id

    document = db.get(Document, document_id)
    if translation.status == TranslationStatus.COMPLETED:
        document.status = DocumentStatus.TRANSLATED
    elif translation.status in (TranslationStatus.IN_PROGRESS, TranslationStatus.REVIEW):
        document.status = DocumentStatus.IN_TRANSLATION

    _log_activity(db, current_user, "update_translation", "Memperbarui hasil terjemahan", document_id)
    db.commit()
    return get_document(document_id, db=db, _=current_user)  # type: ignore[arg-type]


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(ADMINISTRATOR)),
) -> None:
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Dokumen tidak ditemukan.")
    if document.file_path:
        disk_path = os.path.join(settings.UPLOAD_DIR, os.path.basename(document.file_path))
        if os.path.exists(disk_path):
            os.remove(disk_path)
    db.delete(document)
    db.commit()
