import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, DateTime, Date, ForeignKey, Enum, Text, UniqueConstraint  # type: ignore[reportMissingImports]
from sqlalchemy.orm import relationship  # type: ignore[reportMissingImports]
from app.db.base import Base

class AttendanceLog(Base):
    __tablename__ = "attendance_logs"
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    date = Column(Date, nullable=False)

    check_in_time = Column(DateTime, nullable=False)
    check_in_location_type = Column(Enum("OFFICE", "HOME", "REMOTE", name="loc_types", native_enum=False), nullable=False)
    check_in_lat = Column(Float, nullable=False)
    check_in_lon = Column(Float, nullable=False)
    check_in_address = Column(Text, nullable=True)
    check_in_confidence = Column(Float, nullable=False)
    check_in_approval_status = Column(Enum("AUTO_APPROVED", "PENDING", "APPROVED", "REJECTED", name="appr_types", native_enum=False), default="AUTO_APPROVED", nullable=False)

    check_out_time = Column(DateTime, nullable=True)
    check_out_location_type = Column(Enum("OFFICE", "HOME", "REMOTE", name="loc_types", native_enum=False), nullable=True)
    check_out_lat = Column(Float, nullable=True)
    check_out_lon = Column(Float, nullable=True)
    check_out_address = Column(Text, nullable=True)
    check_out_confidence = Column(Float, nullable=True)
    check_out_approval_status = Column(Enum("AUTO_APPROVED", "PENDING", "APPROVED", "REJECTED", name="appr_types", native_enum=False), nullable=True)

    status_flag = Column(Enum("ON_TIME", "LATE", "HALF_DAY", "EARLY_LEAVE", name="flag_types", native_enum=False), default="ON_TIME")
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_user_date"),)
    user = relationship("User", back_populates="attendance_logs")
    approvals = relationship("AttendanceApproval", back_populates="attendance_log", cascade="all, delete-orphan")