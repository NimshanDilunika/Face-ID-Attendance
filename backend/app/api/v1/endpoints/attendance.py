from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from sqlalchemy.orm import Session
import httpx

from app.db.session import get_db, SessionLocal
from app.api.deps import get_current_user
from app.models.user import User
from app.models.office_location import OfficeLocation
from app.models.user_home_location import UserHomeLocation
from app.models.user_biometric import UserBiometric
from app.models.attendance_log import AttendanceLog
from app.models.attendance_approval import AttendanceApproval
from app.services.geofence_service import evaluate_geofence
from app.services.biometrics_service import process_and_extract_embedding, verify_cosine_similarity
from app.core.config import settings
from app.core.datetime_utils import utc_now_naive, utc_iso

router = APIRouter()


async def resolve_remote_address_task(approval_id: str):
    db = SessionLocal()
    try:
        approval = db.query(AttendanceApproval).filter(AttendanceApproval.id == approval_id).first()
        if not approval:
            return
        address = f"GPS: {approval.captured_lat:.4f}, {approval.captured_lon:.4f}"
        try:
            url = (
                "https://nominatim.openstreetmap.org/reverse"
                f"?format=json&lat={approval.captured_lat}&lon={approval.captured_lon}"
            )
            async with httpx.AsyncClient() as client:
                resp = await client.get(url, headers={"User-Agent": "AttendanceSys/1.0"}, timeout=5.0)
                if resp.status_code == 200:
                    address = resp.json().get("display_name", address)
        except Exception:
            pass

        approval.captured_address = address
        log = db.query(AttendanceLog).filter(AttendanceLog.id == approval.attendance_log_id).first()
        if log:
            if approval.punch_type == "CHECK_IN":
                log.check_in_address = address
            else:
                log.check_out_address = address
        db.commit()
    finally:
        db.close()


@router.get("/today")
def get_today_status(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = utc_now_naive().date()
    log = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.user_id == current_user.id, AttendanceLog.date == today)
        .first()
    )
    office = (
        db.query(OfficeLocation).filter(OfficeLocation.id == current_user.office_location_id).first()
        if current_user.office_location_id
        else None
    )
    home = db.query(UserHomeLocation).filter(UserHomeLocation.user_id == current_user.id).first()
    has_bio = db.query(UserBiometric.id).filter(UserBiometric.user_id == current_user.id).first() is not None

    return {
        "date": today.isoformat(),
        "has_biometrics": has_bio,
        "has_home_location": home is not None,
        "has_office_location": office is not None,
        "office": (
            {"name": office.name, "lat": office.latitude, "lon": office.longitude, "radius": office.radius_meters}
            if office
            else None
        ),
        "home": (
            {"lat": home.latitude, "lon": home.longitude, "radius": home.radius_meters, "address_text": home.address_text}
            if home
            else None
        ),
        "today_log": (
            {
                "id": log.id,
                "check_in_time": utc_iso(log.check_in_time),
                "check_in_type": log.check_in_location_type,
                "check_in_status": log.check_in_approval_status,
                "check_out_time": utc_iso(log.check_out_time),
                "check_out_type": log.check_out_location_type,
                "check_out_status": log.check_out_approval_status,
            }
            if log
            else None
        ),
    }


@router.post("/punch")
async def punch_attendance(
    background_tasks: BackgroundTasks,
    punch_type: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    face_image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if punch_type not in ("CHECK_IN", "CHECK_OUT"):
        raise HTTPException(status_code=400, detail="punch_type must be CHECK_IN or CHECK_OUT")

    office = db.query(OfficeLocation).filter(OfficeLocation.id == current_user.office_location_id).first()
    home = db.query(UserHomeLocation).filter(UserHomeLocation.user_id == current_user.id).first()
    if not office or not home:
        raise HTTPException(
            status_code=400,
            detail="Office or Home geofence missing for user. Ask HR/Admin to complete enrollment.",
        )

    bio = db.query(UserBiometric).filter(UserBiometric.user_id == current_user.id).first()
    if not bio:
        raise HTTPException(
            status_code=404,
            detail="Biometric record not registered for user. Ask HR/Admin to enroll your face.",
        )

    now_utc = utc_now_naive()
    today = now_utc.date()
    log = db.query(AttendanceLog).filter(AttendanceLog.user_id == current_user.id, AttendanceLog.date == today).first()

    if punch_type == "CHECK_IN" and log and log.check_in_time:
        raise HTTPException(status_code=400, detail="Already checked in today")
    if punch_type == "CHECK_OUT":
        if not log or not log.check_in_time:
            raise HTTPException(status_code=400, detail="Must check in before checking out")
        if log.check_out_time:
            raise HTTPException(status_code=400, detail="Already checked out today")

    loc_type, approval_status = evaluate_geofence(
        latitude, longitude,
        office.latitude, office.longitude, office.radius_meters,
        home.latitude, home.longitude, home.radius_meters,
    )

    if loc_type == "REMOTE" and not current_user.department_id:
        raise HTTPException(status_code=400, detail="Department missing for remote attendance approval")

    img_bytes = await face_image.read()
    try:
        probe_vector = process_and_extract_embedding(img_bytes)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    similarity = verify_cosine_similarity(probe_vector, bio.face_embedding)
    if similarity < settings.SIMILARITY_THRESHOLD:
        raise HTTPException(
            status_code=401,
            detail=f"Face mismatch. Similarity {similarity:.2f} < {settings.SIMILARITY_THRESHOLD:.2f} threshold.",
        )

    if punch_type == "CHECK_IN":
        log = AttendanceLog(
            user_id=current_user.id,
            date=today,
            check_in_time=now_utc,
            check_in_location_type=loc_type,
            check_in_lat=latitude,
            check_in_lon=longitude,
            check_in_confidence=similarity,
            check_in_approval_status=approval_status,
        )
        db.add(log)
        db.flush()
    else:
        log.check_out_time = now_utc
        log.check_out_location_type = loc_type
        log.check_out_lat = latitude
        log.check_out_lon = longitude
        log.check_out_confidence = similarity
        log.check_out_approval_status = approval_status

    if loc_type == "REMOTE":
        appr = AttendanceApproval(
            attendance_log_id=log.id,
            punch_type=punch_type,
            user_id=current_user.id,
            department_id=current_user.department_id,
            status="PENDING",
            captured_lat=latitude,
            captured_lon=longitude,
        )
        db.add(appr)
        db.commit()
        background_tasks.add_task(resolve_remote_address_task, appr.id)
    else:
        db.commit()

    return {
        "status": "SUCCESS",
        "punch_type": punch_type,
        "location_type": loc_type,
        "approval_status": approval_status,
        "confidence": round(similarity, 4),
        "timestamp": utc_iso(now_utc),
    }


@router.get("/my-history")
def get_personal_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.user_id == current_user.id)
        .order_by(AttendanceLog.date.desc())
        .all()
    )
    log_ids = [l.id for l in logs]
    approvals_by_key: dict[tuple[str, str], AttendanceApproval] = {}
    if log_ids:
        approvals = (
            db.query(AttendanceApproval)
            .filter(AttendanceApproval.attendance_log_id.in_(log_ids))
            .all()
        )
        for a in approvals:
            approvals_by_key[(a.attendance_log_id, a.punch_type)] = a

    result = []
    for l in logs:
        in_appr = approvals_by_key.get((l.id, "CHECK_IN"))
        out_appr = approvals_by_key.get((l.id, "CHECK_OUT"))
        result.append(
            {
                "id": l.id,
                "date": l.date.isoformat(),
                "check_in_time": utc_iso(l.check_in_time),
                "check_in_type": l.check_in_location_type,
                "check_in_status": l.check_in_approval_status,
                "check_in_address": l.check_in_address or (in_appr.captured_address if in_appr else None),
                "check_in_rejection_reason": in_appr.rejection_reason if in_appr else None,
                "check_out_time": utc_iso(l.check_out_time),
                "check_out_type": l.check_out_location_type,
                "check_out_status": l.check_out_approval_status,
                "check_out_address": l.check_out_address or (out_appr.captured_address if out_appr else None),
                "check_out_rejection_reason": out_appr.rejection_reason if out_appr else None,
            }
        )
    return result
