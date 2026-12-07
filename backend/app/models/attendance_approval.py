import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, DateTime, ForeignKey, Enum, Text  # pyright: ignore[reportMissingImports]
from sqlalchemy.orm import relationship  # pyright: ignore[reportMissingImports]
from app.db.base import Base

class AttendanceApproval(Base):
    __tablename__ = "attendance_approvals"
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    attendance_log_id = Column(String(36), ForeignKey("attendance_logs.id"), nullable=False)
    punch_type = Column(String(10), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    department_id = Column(String(36), ForeignKey("departments.id"), nullable=False)
    dept_head_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    status = Column(Enum("AUTO_APPROVED", "PENDING", "APPROVED", "REJECTED", name="appr_types", native_enum=False), default="PENDING", nullable=False)
    captured_lat = Column(Float, nullable=False)
    captured_lon = Column(Float, nullable=False)
    captured_address = Column(Text, nullable=True)
    rejection_reason = Column(Text, nullable=True)
    decision_timestamp = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    attendance_log = relationship("AttendanceLog", back_populates="approvals")