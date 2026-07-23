from sqlalchemy import func
from sqlalchemy.orm import Session
from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.activity_log import ActivityLog
from app.models.document import Document, DocumentStatus
from app.models.document_category import DocumentCategory
from app.models.user import User
from app.schemas.dashboard import ActivityItem, DashboardStats, StatusBreakdown

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
def get_dashboard_stats(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> DashboardStats:
    total_documents = db.query(func.count(Document.id)).scalar() or 0
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_pages = db.query(func.coalesce(func.sum(Document.page_count), 0)).scalar() or 0
    storage_used_kb = db.query(func.coalesce(func.sum(Document.file_size_kb), 0)).scalar() or 0

    status_counts = dict(
        db.query(Document.status, func.count(Document.id)).group_by(Document.status).all()
    )

    category_counts = (
        db.query(DocumentCategory.name, func.count(Document.id))
        .join(Document, Document.category_id == DocumentCategory.id)
        .group_by(DocumentCategory.name)
        .all()
    )

    return DashboardStats(
        total_documents=total_documents,
        total_users=total_users,
        pending_translation=status_counts.get(DocumentStatus.PENDING_TRANSLATION, 0),
        in_translation=status_counts.get(DocumentStatus.IN_TRANSLATION, 0),
        completed_translation=status_counts.get(DocumentStatus.TRANSLATED, 0),
        total_pages=int(total_pages),
        storage_used_mb=round(storage_used_kb / 1024, 2),
        documents_by_status=[
            StatusBreakdown(status=s.value if hasattr(s, "value") else str(s), count=c)
            for s, c in status_counts.items()
        ],
        documents_by_category=[
            StatusBreakdown(status=name, count=count) for name, count in category_counts
        ],
    )


@router.get("/activity", response_model=list[ActivityItem])
def get_recent_activity(
    limit: int = 10,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[ActivityItem]:
    logs = (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        ActivityItem(
            id=log.id,
            user_name=log.user.full_name if log.user else "Sistem",
            action=log.action,
            description=log.description,
            created_at=log.created_at.isoformat(),
        )
        for log in logs
    ]
