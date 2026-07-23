from pydantic import BaseModel


class StatusBreakdown(BaseModel):
    status: str
    count: int


class DashboardStats(BaseModel):
    total_documents: int
    total_users: int
    pending_translation: int
    in_translation: int
    completed_translation: int
    total_pages: int
    storage_used_mb: float
    documents_by_status: list[StatusBreakdown]
    documents_by_category: list[StatusBreakdown]


class ActivityItem(BaseModel):
    id: int
    user_name: str | None = None
    action: str
    description: str | None = None
    created_at: str
