from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.roles import ADMINISTRATOR
from app.db.session import get_db
from app.models.department import Department
from app.models.document_category import DocumentCategory
from app.models.document_type import DocumentType
from app.models.language import Language
from app.models.user import User
from app.schemas.master_data import (
    LanguageCreate,
    LanguageOut,
    LanguageUpdate,
    NamedEntityCreate,
    NamedEntityOut,
    NamedEntityUpdate,
)

router = APIRouter(prefix="/master-data", tags=["master-data"])


def _build_named_entity_router(model, prefix: str, tag_name: str) -> APIRouter:
    sub = APIRouter(prefix=f"/{prefix}", tags=[tag_name])

    @sub.get("", response_model=list[NamedEntityOut])
    def list_items(
        db: Session = Depends(get_db), _: User = Depends(get_current_user)
    ) -> list:
        return db.query(model).order_by(model.name).all()

    @sub.post("", response_model=NamedEntityOut, status_code=status.HTTP_201_CREATED)
    def create_item(
        payload: NamedEntityCreate,
        db: Session = Depends(get_db),
        _: User = Depends(require_roles(ADMINISTRATOR)),
    ):
        if db.query(model).filter(model.name == payload.name).first():
            raise HTTPException(status_code=400, detail="Nama sudah digunakan.")
        item = model(name=payload.name, description=payload.description)
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    @sub.patch("/{item_id}", response_model=NamedEntityOut)
    def update_item(
        item_id: int,
        payload: NamedEntityUpdate,
        db: Session = Depends(get_db),
        _: User = Depends(require_roles(ADMINISTRATOR)),
    ):
        item = db.get(model, item_id)
        if not item:
            raise HTTPException(status_code=404, detail="Data tidak ditemukan.")
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(item, field, value)
        db.commit()
        db.refresh(item)
        return item

    @sub.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_item(
        item_id: int,
        db: Session = Depends(get_db),
        _: User = Depends(require_roles(ADMINISTRATOR)),
    ):
        item = db.get(model, item_id)
        if not item:
            raise HTTPException(status_code=404, detail="Data tidak ditemukan.")
        db.delete(item)
        db.commit()

    return sub


router.include_router(_build_named_entity_router(DocumentCategory, "categories", "categories"))
router.include_router(_build_named_entity_router(DocumentType, "document-types", "document-types"))
router.include_router(_build_named_entity_router(Department, "departments", "departments"))


@router.get("/languages", response_model=list[LanguageOut])
def list_languages(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[Language]:
    return db.query(Language).order_by(Language.name).all()


@router.post("/languages", response_model=LanguageOut, status_code=status.HTTP_201_CREATED)
def create_language(
    payload: LanguageCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(ADMINISTRATOR)),
) -> Language:
    if db.query(Language).filter(Language.code == payload.code).first():
        raise HTTPException(status_code=400, detail="Kode bahasa sudah digunakan.")
    language = Language(code=payload.code, name=payload.name)
    db.add(language)
    db.commit()
    db.refresh(language)
    return language


@router.patch("/languages/{language_id}", response_model=LanguageOut)
def update_language(
    language_id: int,
    payload: LanguageUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(ADMINISTRATOR)),
) -> Language:
    language = db.get(Language, language_id)
    if not language:
        raise HTTPException(status_code=404, detail="Bahasa tidak ditemukan.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(language, field, value)
    db.commit()
    db.refresh(language)
    return language


@router.delete("/languages/{language_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_language(
    language_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(ADMINISTRATOR)),
) -> None:
    language = db.get(Language, language_id)
    if not language:
        raise HTTPException(status_code=404, detail="Bahasa tidak ditemukan.")
    db.delete(language)
    db.commit()
