import math
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.database import get_db
from app.models.user import User, UserRole
from app.models.resume import Resume
from app.models.interview import InterviewSession, InterviewTemplate
from app.models.audit_log import AuditLog, SystemSetting
from app.api.deps import log_activity, require_roles

router = APIRouter()

@router.get("/metrics")
def get_platform_metrics(
    current_user: User = Depends(require_roles([UserRole.ADMIN])),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Get platform overview statistics for admin dashboard."""
    total_users = db.query(User).count()
    candidates = db.query(User).filter(User.role == UserRole.CANDIDATE).count()
    recruiters = db.query(User).filter(User.role == UserRole.RECRUITER).count()
    admins = db.query(User).filter(User.role == UserRole.ADMIN).count()
    
    total_resumes = db.query(Resume).count()
    total_sessions = db.query(InterviewSession).count()
    total_templates = db.query(InterviewTemplate).count()
    recent_activities = db.query(AuditLog).count()

    return {
        "users": {
            "total": total_users,
            "candidates": candidates,
            "recruiters": recruiters,
            "admins": admins
        },
        "resumes": {
            "total": total_resumes
        },
        "interviews": {
            "total_sessions": total_sessions,
            "total_templates": total_templates
        },
        "system": {
            "audit_logs_count": recent_activities,
            "version": "1.0.0",
            "status": "Healthy"
        }
    }

@router.get("/audit-logs")
def get_audit_logs(
    skip: int = 0,
    limit: int = 50,
    current_user: User = Depends(require_roles([UserRole.ADMIN])),
    db: Session = Depends(get_db)
):
    """Retrieve system activity logs."""
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).offset(skip).limit(limit).all()
    return [
        {
            "id": l.id,
            "user_id": l.user_id,
            "action": l.action,
            "details": l.details,
            "ip_address": l.ip_address,
            "created_at": l.created_at
        }
        for l in logs
    ]

@router.get("/settings")
def get_system_settings(
    current_user: User = Depends(require_roles([UserRole.ADMIN])),
    db: Session = Depends(get_db)
):
    """Get active platform AI and scoring configurations."""
    settings_records = db.query(SystemSetting).all()
    if not settings_records:
        # Default configuration seeded if empty
        defaults = {
            "scoring_weights": {
                "communication": 0.30,
                "confidence": 0.25,
                "technical": 0.30,
                "professionalism": 0.15
            },
            "ai_providers": {
                "speech_to_text": "whisper",
                "facial_monitoring": "mediapipe",
                "llm_engine": "gpt-4o-mini"
            },
            "rate_limits": {
                "max_interviews_per_day": 5
            }
        }
        return defaults
    return {s.key: s.value for s in settings_records}


@router.put("/settings")
def update_system_settings(
    payload: Dict[str, Any],
    request: Request,
    current_user: User = Depends(require_roles([UserRole.ADMIN])),
    db: Session = Depends(get_db)
):
    """Persist platform scoring weights, AI provider selections, and rate limits (Admin only)."""
    allowed_keys = {"scoring_weights", "ai_providers", "rate_limits"}
    updates = {k: v for k, v in (payload or {}).items() if k in allowed_keys and isinstance(v, dict)}
    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No valid configuration keys supplied")

    if "scoring_weights" in updates:
        sw = updates["scoring_weights"]
        required_pillars = ("communication", "confidence", "technical", "professionalism")
        vals = []
        for pillar in required_pillars:
            try:
                num = float(sw.get(pillar, 0))
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail=f"Invalid weight for '{pillar}'")
            if not math.isfinite(num) or num < 0 or num > 1:
                raise HTTPException(status_code=400, detail=f"Weight for '{pillar}' must be between 0 and 1")
            vals.append(num)
        if abs(sum(vals) - 1.0) > 0.015:
            raise HTTPException(
                status_code=400,
                detail=f"Scoring weights must sum to 100% (currently {round(sum(vals) * 100)}%)",
            )
        updates["scoring_weights"] = {p: round(float(sw.get(p, 0)), 4) for p in required_pillars}

    for key, val in updates.items():
        record = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if record:
            record.value = val
        else:
            db.add(SystemSetting(key=key, value=val, description=f"Platform setting: {key}"))

    db.commit()
    log_activity(
        db,
        "SETTINGS_UPDATE",
        user_id=current_user.id,
        details={"updated_keys": sorted(updates.keys())},
        request=request,
    )
    all_records = db.query(SystemSetting).all()
    return {s.key: s.value for s in all_records}
