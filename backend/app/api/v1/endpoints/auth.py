from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Form
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.office_location import OfficeLocation
from app.models.user_home_location import UserHomeLocation
from app.models.user_biometric import UserBiometric
from app.core.security import verify_password, get_password_hash, create_access_token
from app.core.datetime_utils import utc_now_naive

router = APIRouter()


def _serialize_user_profile(user: User, db: Session) -> dict:
    has_bio = db.query(UserBiometric.id).filter(UserBiometric.user_id == user.id).first() is not None
    home = db.query(UserHomeLocation).filter(UserHomeLocation.user_id == user.id).first()
    office = (
        db.query(OfficeLocation).filter(OfficeLocation.id == user.office_location_id).first()
        if user.office_location_id
        else None
    )
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "employee_code": user.employee_code,
        "full_name": user.full_name,
        "role": user.role,
        "department_id": user.department_id,
        "office_location_id": user.office_location_id,
        "has_biometrics": has_bio,
        "has_home_location": home is not None,
        "office": (
            {
                "id": office.id,
                "name": office.name,
                "lat": office.latitude,
                "lon": office.longitude,
                "radius": office.radius_meters,
            }
            if office
            else None
        ),
        "home": (
            {
                "lat": home.latitude,
                "lon": home.longitude,
                "radius": home.radius_meters,
                "address_text": home.address_text,
            }
            if home
            else None
        ),
    }


@router.post("/login")
def login(
    identifier: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    clean_identifier = identifier.strip()
    user = db.query(User).filter(
        (User.username == clean_identifier) | (User.email == clean_identifier)
    ).first()

    if not user:
        raise HTTPException(status_code=401, detail="Invalid username/email or password")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled")

    now = utc_now_naive()
    if user.locked_until and user.locked_until > now:
        mins = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise HTTPException(status_code=423, detail=f"Account locked. Try again in {mins} minutes.")

    if not verify_password(password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= 5:
            user.locked_until = now + timedelta(minutes=15)
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid username/email or password")

    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = now
    db.commit()

    token = create_access_token(subject=user.id, role=user.role)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user_profile(user, db),
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_user_profile(current_user, db)


@router.post("/change-password")
def change_password(
    current_password: str = Form(...),
    new_password: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    current_user.password_hash = get_password_hash(new_password)
    db.commit()
    return {"status": "UPDATED", "message": "Password changed successfully"}
