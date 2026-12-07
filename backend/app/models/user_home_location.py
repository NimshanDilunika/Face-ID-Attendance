import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, Integer, Text, DateTime, ForeignKey  # type: ignore[reportMissingImports]
from sqlalchemy.orm import relationship  # type: ignore[reportMissingImports]
from app.db.base import Base

class UserHomeLocation(Base):
    __tablename__ = "user_home_locations"
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), unique=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    radius_meters = Column(Integer, default=50, nullable=False)
    address_text = Column(Text, nullable=True)
    registered_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User", back_populates="home_location")