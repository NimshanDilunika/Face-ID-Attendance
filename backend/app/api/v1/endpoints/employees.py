from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.department import Department
from app.models.office_location import OfficeLocation
from app.models.user_home_location import UserHomeLocation
from app.models.user_biometric import UserBiometric
from app.core.security import get_password_hash
from app.core.datetime_utils import utc_iso
from app.services.biometrics_service import process_and_extract_embedding

router = APIRouter()

VALID_ROLES = {"ADMIN", "HR_MANAGER", "DEPT_HEAD", "EMPLOYEE"}


def _require_hr_or_admin(user: User):
    if user.role not in ("ADMIN", "HR_MANAGER"):
        raise HTTPException(status_code=403, detail="Only HR or Admin can manage employees")


@router.get("")
def list_employees(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_hr_or_admin(current_user)

    users = db.query(User).order_by(User.created_at.desc()).all()
    depts = {d.id: d.name for d in db.query(Department).all()}
    offices = {o.id: o.name for o in db.query(OfficeLocation).all()}
    bio_user_ids = {b.user_id for b in db.query(UserBiometric.user_id).all()}
    homes = {h.user_id: h for h in db.query(UserHomeLocation).all()}

    return [
        {
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "employee_code": u.employee_code,
            "full_name": u.full_name,
            "role": u.role,
            "is_active": u.is_active,
            "department_id": u.department_id,
            "department_name": depts.get(u.department_id, "-"),
            "office_location_id": u.office_location_id,
            "office_name": offices.get(u.office_location_id, "-"),
            "has_biometrics": u.id in bio_user_ids,
            "has_home_location": u.id in homes,
            "home_lat": homes[u.id].latitude if u.id in homes else None,
            "home_lon": homes[u.id].longitude if u.id in homes else None,
            "home_radius": homes[u.id].radius_meters if u.id in homes else 50,
            "address_text": homes[u.id].address_text if u.id in homes else "",
            "created_at": utc_iso(u.created_at),
        }
        for u in users
    ]


@router.post("/new")
async def register_employee(
    username: str = Form(...),
    password: str = Form(...),
    employee_code: str = Form(...),
    full_name: str = Form(...),
    email: str = Form(...),
    role: str = Form("EMPLOYEE"),
    department_id: str = Form(...),
    office_location_id: str = Form(...),
    home_lat: float = Form(...),
    home_lon: float = Form(...),
    home_radius: int = Form(50),
    address_text: str = Form(""),
    face_image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_hr_or_admin(current_user)

    if role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role specified")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    if home_radius < 10:
        raise HTTPException(status_code=400, detail="Home radius must be at least 10 meters")

    if not db.query(Department).filter(Department.id == department_id).first():
        raise HTTPException(status_code=400, detail="Invalid department_id")

    if not db.query(OfficeLocation).filter(OfficeLocation.id == office_location_id).first():
        raise HTTPException(status_code=400, detail="Invalid office_location_id")

    clean_username = username.strip()
    clean_email = email.strip()
    clean_code = employee_code.strip()

    if db.query(User).filter(
        (User.username == clean_username) | (User.email == clean_email) | (User.employee_code == clean_code)
    ).first():
        raise HTTPException(status_code=400, detail="Username, Email, or Employee Code already in use")

    img_bytes = await face_image.read()
    try:
        embedding = process_and_extract_embedding(img_bytes)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    new_user = User(
        username=clean_username,
        email=clean_email,
        password_hash=get_password_hash(password),
        employee_code=clean_code,
        full_name=full_name.strip(),
        role=role,
        department_id=department_id,
        office_location_id=office_location_id,
    )
    db.add(new_user)
    db.flush()

    home_loc = UserHomeLocation(
        user_id=new_user.id,
        latitude=home_lat,
        longitude=home_lon,
        radius_meters=home_radius,
        address_text=address_text.strip(),
    )
    bio = UserBiometric(user_id=new_user.id, face_embedding=embedding)
    db.add(home_loc)
    db.add(bio)
    db.commit()

    return {"status": "SUCCESS", "user_id": new_user.id}


@router.patch("/{user_id}")
def update_employee(
    user_id: str,
    full_name: str | None = Form(None),
    role: str | None = Form(None),
    department_id: str | None = Form(None),
    office_location_id: str | None = Form(None),
    is_active: bool | None = Form(None),
    home_lat: float | None = Form(None),
    home_lon: float | None = Form(None),
    home_radius: int | None = Form(None),
    address_text: str | None = Form(None),
    new_password: str | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_hr_or_admin(current_user)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")

    if full_name is not None and full_name.strip():
        user.full_name = full_name.strip()
    if role is not None:
        if role not in VALID_ROLES:
            raise HTTPException(status_code=400, detail="Invalid role specified")
        user.role = role
    if department_id is not None:
        if not db.query(Department).filter(Department.id == department_id).first():
            raise HTTPException(status_code=400, detail="Invalid department_id")
        user.department_id = department_id
    if office_location_id is not None:
        if not db.query(OfficeLocation).filter(OfficeLocation.id == office_location_id).first():
            raise HTTPException(status_code=400, detail="Invalid office_location_id")
        user.office_location_id = office_location_id
    if is_active is not None:
        if user.id == current_user.id and not is_active:
            raise HTTPException(status_code=400, detail="Cannot deactivate your own account")
        user.is_active = is_active
    if new_password:
        if len(new_password) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
        user.password_hash = get_password_hash(new_password)
        user.failed_login_attempts = 0
        user.locked_until = None

    if home_lat is not None or home_lon is not None:
        if home_lat is None or home_lon is None:
            raise HTTPException(status_code=400, detail="Both home_lat and home_lon are required")
        radius = home_radius if home_radius is not None else 50
        if radius < 10:
            raise HTTPException(status_code=400, detail="Home radius must be at least 10 meters")
        home = db.query(UserHomeLocation).filter(UserHomeLocation.user_id == user.id).first()
        if home:
            home.latitude = home_lat
            home.longitude = home_lon
            home.radius_meters = radius
            if address_text is not None:
                home.address_text = address_text.strip()
        else:
            db.add(
                UserHomeLocation(
                    user_id=user.id,
                    latitude=home_lat,
                    longitude=home_lon,
                    radius_meters=radius,
                    address_text=(address_text or "").strip(),
                )
            )
    elif home_radius is not None or address_text is not None:
        home = db.query(UserHomeLocation).filter(UserHomeLocation.user_id == user.id).first()
        if home:
            if home_radius is not None:
                if home_radius < 10:
                    raise HTTPException(status_code=400, detail="Home radius must be at least 10 meters")
                home.radius_meters = home_radius
            if address_text is not None:
                home.address_text = address_text.strip()

    db.commit()
    return {"status": "UPDATED", "user_id": user.id}


@router.post("/{user_id}/biometrics")
async def enroll_user_biometrics(
    user_id: str,
    face_image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_hr_or_admin(current_user)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")

    img_bytes = await face_image.read()
    try:
        embedding = process_and_extract_embedding(img_bytes)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    bio = db.query(UserBiometric).filter(UserBiometric.user_id == user.id).first()
    if bio:
        bio.face_embedding = embedding
    else:
        db.add(UserBiometric(user_id=user.id, face_embedding=embedding))
    db.commit()

    return {"status": "ENROLLED", "user_id": user.id}
