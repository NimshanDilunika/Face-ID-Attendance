import uuid
from datetime import datetime
from sqlalchemy import (  # type: ignore[import-not-found]
    Column,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Text,
    Enum,
)
from sqlalchemy.orm import relationship  # type: ignore[import-not-found]
from app.db.base import Base

class User(Base):
    __tablename__ = "users"
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    employee_code = Column(String(30), unique=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    role = Column(
        Enum("ADMIN", "HR_MANAGER", "DEPT_HEAD", "EMPLOYEE", name="user_roles", native_enum=False),
        default="EMPLOYEE",
        nullable=False
    )
    department_id = Column(String(36), ForeignKey("departments.id"), nullable=True)
    office_location_id = Column(String(36), ForeignKey("office_locations.id"), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    failed_login_attempts = Column(Integer, default=0, nullable=False)
    locked_until = Column(DateTime, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    fcm_token = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    department = relationship("Department", back_populates="users")
    office_location = relationship("OfficeLocation", back_populates="users")
    home_location = relationship("UserHomeLocation", back_populates="user", uselist=False, cascade="all, delete-orphan")
    biometrics = relationship("UserBiometric", back_populates="user", uselist=False, cascade="all, delete-orphan")
    attendance_logs = relationship("AttendanceLog", back_populates="user", cascade="all, delete-orphan")