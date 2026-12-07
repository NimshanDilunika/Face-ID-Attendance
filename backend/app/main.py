import logging
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException  # type: ignore[reportMissingImports]
from fastapi.middleware.cors import CORSMiddleware  # type: ignore[reportMissingImports]
from fastapi.responses import FileResponse  # type: ignore[reportMissingImports]
from fastapi.staticfiles import StaticFiles  # type: ignore[reportMissingImports]

from app.core.config import settings
from app.core.security import get_password_hash
from app.db.session import engine, SessionLocal
from app.db.base import Base
from app.models import Department, OfficeLocation, User
from app.api.v1.router import api_router
from app.services.biometrics_service import get_face_analyzer

logger = logging.getLogger(__name__)


def seed_initial_data():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        dept = db.query(Department).first()
        if not dept:
            dept = Department(name="Engineering", code="ENG")
            db.add(dept)
            db.commit()
            db.refresh(dept)

        office = db.query(OfficeLocation).first()
        if not office:
            office = OfficeLocation(name="HQ Colombo", latitude=6.9271, longitude=79.8612, radius_meters=50)
            db.add(office)
            db.commit()
            db.refresh(office)

        admin_user = db.query(User).filter(User.username == "admin").first()
        if not admin_user:
            admin_user = User(
                username="admin",
                email="admin@company.com",
                password_hash=get_password_hash("admin123"),
                employee_code="EMP-001",
                full_name="System Administrator",
                role="ADMIN",
                department_id=dept.id,
                office_location_id=office.id,
            )
            db.add(admin_user)
            db.commit()
    finally:
        db.close()


def _preload_face_model():
    try:
        get_face_analyzer()
        logger.info("InsightFace model '%s' preloaded.", settings.INSIGHTFACE_MODEL)
    except Exception as exc:
        logger.warning("InsightFace preload deferred: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_initial_data()
    if settings.PRELOAD_FACE_MODEL:
        threading.Thread(target=_preload_face_model, daemon=True).start()
    yield


app = FastAPI(title=settings.PROJECT_NAME, version="1.1.0", lifespan=lifespan)

cors_origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/health")
def health_check():
    return {"status": "ok"}


frontend_dist = Path(settings.FRONTEND_DIST_DIR)
if frontend_dist.is_dir():
    assets_dir = frontend_dist / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (frontend_dist / full_path).resolve()
        if (
            full_path
            and candidate.is_file()
            and candidate.is_relative_to(frontend_dist.resolve())
        ):
            return FileResponse(str(candidate))
        return FileResponse(str(frontend_dist / "index.html"))
