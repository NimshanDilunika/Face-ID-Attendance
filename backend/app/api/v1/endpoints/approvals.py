from fastapi import APIRouter, Depends, HTTPException, Form, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.attendance_log import AttendanceLog
from app.models.attendance_approval import AttendanceApproval
from app.core.datetime_utils import utc_now_naive, utc_iso

router = APIRouter()


def _list_approvals(status_filter: str, current_user: User, db: Session) -> list[dict]:
    if current_user.role not in ["DEPT_HEAD", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Unauthorized")

    query = db.query(AttendanceApproval)
    if status_filter != "ALL":
        query = query.filter(AttendanceApproval.status == status_filter)
    if current_user.role == "DEPT_HEAD":
        query = query.filter(AttendanceApproval.department_id == current_user.department_id)

    rows = query.order_by(AttendanceApproval.created_at.desc()).all()
    user_ids = {r.user_id for r in rows}
    users_by_id = (
        {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}
        if user_ids
        else {}
    )

    results = []
    for r in rows:
        emp = users_by_id.get(r.user_id)
        results.append(
            {
                "approval_id": r.id,
                "employee_name": emp.full_name if emp else "Unknown",
                "employee_code": emp.employee_code if emp else "",
                "punch_type": r.punch_type,
                "status": r.status,
                "captured_lat": r.captured_lat,
                "captured_lon": r.captured_lon,
                "captured_address": r.captured_address,
                "rejection_reason": r.rejection_reason,
                "decision_timestamp": utc_iso(r.decision_timestamp),
                "created_at": utc_iso(r.created_at),
            }
        )
    return results


@router.get("")
def get_approvals(
    status: str = Query("PENDING"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    allowed = {"PENDING", "APPROVED", "REJECTED", "ALL"}
    normalized = status.upper()
    if normalized not in allowed:
        raise HTTPException(status_code=400, detail="Invalid status filter")
    return _list_approvals(normalized, current_user, db)


@router.get("/pending")
def get_pending_approvals(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _list_approvals("PENDING", current_user, db)


@router.patch("/{approval_id}/decision")
def resolve_approval(
    approval_id: str,
    decision: str = Form(...),
    rejection_reason: str = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ["DEPT_HEAD", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    if decision not in ["APPROVED", "REJECTED"]:
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")

    appr = db.query(AttendanceApproval).filter(AttendanceApproval.id == approval_id).first()
    if not appr:
        raise HTTPException(status_code=404, detail="Approval request not found")
    if current_user.role == "DEPT_HEAD" and appr.department_id != current_user.department_id:
        raise HTTPException(status_code=403, detail="Unauthorized for this department")
    if appr.status != "PENDING":
        raise HTTPException(status_code=400, detail="Approval request already resolved")

    appr.status = decision
    appr.dept_head_id = current_user.id
    appr.rejection_reason = rejection_reason.strip() if rejection_reason else None
    appr.decision_timestamp = utc_now_naive()

    log = db.query(AttendanceLog).filter(AttendanceLog.id == appr.attendance_log_id).first()
    if log:
        if appr.punch_type == "CHECK_IN":
            log.check_in_approval_status = decision
        else:
            log.check_out_approval_status = decision

    db.commit()
    return {"status": "RESOLVED", "decision": decision}
