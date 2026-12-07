import uuid
from datetime import datetime
from sqlalchemy import Column, String, JSON, DateTime, ForeignKey  # type: ignore[reportMissingImports]
from sqlalchemy.orm import relationship  # type: ignore[reportMissingImports]
from app.db.base import Base

class UserBiometric(Base):
    __tablename__ = "user_biometrics"
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), unique=True, nullable=False)
    face_embedding = Column(JSON, nullable=False)
    enrolled_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User", back_populates="biometrics")