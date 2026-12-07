from fastapi import APIRouter, Depends, HTTPException, Form
from typing import Any
from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.department import Department
from app.models.office_location import OfficeLocation

router = APIRouter()


@router.get("/metadata")
def get_metadata(current_user: User = Depends(get_current_user), db: Any = Depends(get_db)):
    depts = db.query(Department).order_by(Department.name.asc()).all()
    offices = db.query(OfficeLocation).order_by(OfficeLocation.name.asc()).all()
    return {
        "departments": [{"id": d.id, "name": d.name, "code": d.code} for d in depts],
        "offices": [
            {"id": o.id, "name": o.name, "lat": o.latitude, "lon": o.longitude, "radius": o.radius_meters}
            for o in offices
        ],
    }


@router.post("/offices")
def create_office(
    name: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    radius_meters: int = Form(50),
    current_user: User = Depends(get_current_user),
    db: Any = Depends(get_db),
):
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only Admin can add offices")
    if radius_meters < 10:
        raise HTTPException(status_code=400, detail="Radius must be at least 10 meters")
    office = OfficeLocation(name=name.strip(), latitude=latitude, longitude=longitude, radius_meters=radius_meters)
    db.add(office)
    db.commit()
    db.refresh(office)
    return {"status": "CREATED", "id": office.id}


@router.put("/offices/{office_id}")
def update_office(
    office_id: str,
    name: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    radius_meters: int = Form(50),
    current_user: User = Depends(get_current_user),
    db: Any = Depends(get_db),
):
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only Admin can update offices")
    if radius_meters < 10:
        raise HTTPException(status_code=400, detail="Radius must be at least 10 meters")
    office = db.query(OfficeLocation).filter(OfficeLocation.id == office_id).first()
    if not office:
        raise HTTPException(status_code=404, detail="Office location not found")

    office.name = name.strip()
    office.latitude = latitude
    office.longitude = longitude
    office.radius_meters = radius_meters
    db.commit()
    return {"status": "UPDATED", "id": office.id}


@router.delete("/offices/{office_id}")
def delete_office(
    office_id: str,
    current_user: User = Depends(get_current_user),
    db: Any = Depends(get_db),
):
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only Admin can delete offices")
    office = db.query(OfficeLocation).filter(OfficeLocation.id == office_id).first()
    if not office:
        raise HTTPException(status_code=404, detail="Office location not found")
    assigned = db.query(User.id).filter(User.office_location_id == office_id).first()
    if assigned:
        raise HTTPException(status_code=400, detail="Cannot delete office assigned to existing employees")
    db.delete(office)
    db.commit()
    return {"status": "DELETED"}


@router.post("/departments")
def create_department(
    name: str = Form(...),
    code: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Any = Depends(get_db),
):
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only Admin can add departments")
    clean_name = name.strip()
    clean_code = code.strip().upper()
    if not clean_name or not clean_code:
        raise HTTPException(status_code=400, detail="Department name and code are required")
    if db.query(Department).filter((Department.name == clean_name) | (Department.code == clean_code)).first():
        raise HTTPException(status_code=400, detail="Department name or code already exists")
    dept = Department(name=clean_name, code=clean_code)
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return {"status": "CREATED", "id": dept.id}


@router.delete("/departments/{dept_id}")
def delete_department(
    dept_id: str,
    current_user: User = Depends(get_current_user),
    db: Any = Depends(get_db),
):
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only Admin can delete departments")
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    assigned = db.query(User.id).filter(User.department_id == dept_id).first()
    if assigned:
        raise HTTPException(status_code=400, detail="Cannot delete department assigned to existing employees")
    db.delete(dept)
    db.commit()
    return {"status": "DELETED"}
