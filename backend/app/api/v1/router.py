from fastapi import APIRouter  # pyright: ignore[reportMissingImports]
from app.api.v1.endpoints import auth, attendance, approvals, employees, org

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(attendance.router, prefix="/attendance", tags=["attendance"])
api_router.include_router(approvals.router, prefix="/approvals", tags=["approvals"])
api_router.include_router(employees.router, prefix="/employees", tags=["employees"])
api_router.include_router(org.router, prefix="/org", tags=["org"])