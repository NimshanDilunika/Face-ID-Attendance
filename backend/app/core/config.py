from pathlib import Path
from pydantic_settings import BaseSettings


DEFAULT_FRONTEND_DIST = str(Path(__file__).resolve().parents[3] / "frontend" / "dist")


class Settings(BaseSettings):
    PROJECT_NAME: str = "Face-ID Attendance System"
    DATABASE_URL: str = "sqlite:///./attendance.db"
    SECRET_KEY: str = "PRODUCTION_SECRET_KEY_CHANGE_IN_ENV_2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    SIMILARITY_THRESHOLD: float = 0.48
    INSIGHTFACE_MODEL: str = "buffalo_l"
    PRELOAD_FACE_MODEL: bool = True
    CORS_ORIGINS: str = "*"
    FRONTEND_DIST_DIR: str = DEFAULT_FRONTEND_DIST
    MAX_IMAGE_BYTES: int = 10 * 1024 * 1024

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "ignore"


settings = Settings()
