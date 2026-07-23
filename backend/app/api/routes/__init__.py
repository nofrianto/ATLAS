from fastapi import APIRouter

from app.api.routes import auth, dashboard, documents, master_data, users

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(master_data.router)
api_router.include_router(documents.router)
api_router.include_router(dashboard.router)
