from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import AuditLog, Lesson, StudyGroup, Task, User

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Требуются права администратора")
    return user


class GroupCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=64)
    title: str = Field(..., min_length=2, max_length=255)


class LessonCreate(BaseModel):
    slug: str = Field(..., min_length=2, max_length=128)
    module_title: str = Field(..., min_length=2, max_length=255)
    title: str = Field(..., min_length=2, max_length=255)
    handbook_md: str = Field(default="", max_length=65536)
    order_index: int = Field(default=1, ge=1, le=1000)


class TaskCreate(BaseModel):
    lesson_id: int
    title: str = Field(..., min_length=2, max_length=255)
    description_md: str = Field(..., max_length=32768)
    starter_code: str = Field(default="", max_length=16384)
    language: str = Field(default="python", max_length=32)


@router.get("/users")
def list_users(db: Session = Depends(get_db), _admin: User = Depends(_require_admin)):
    rows = db.query(User).order_by(User.id).all()
    return [
        {"id": u.id, "login": u.login, "full_name": u.full_name, "role": u.role, "is_active": u.is_active}
        for u in rows
    ]


@router.post("/groups")
def create_group(payload: GroupCreate, db: Session = Depends(get_db), admin: User = Depends(_require_admin)):
    grp = StudyGroup(code=payload.code.strip(), title=payload.title.strip(), is_active=True)
    db.add(grp)
    db.flush()
    db.add(AuditLog(actor_id=admin.id, action="group_created", target_type="group", target_id=str(grp.id)))
    db.commit()
    return {"id": grp.id, "code": grp.code, "title": grp.title}


@router.post("/lessons")
def create_lesson(payload: LessonCreate, db: Session = Depends(get_db), admin: User = Depends(_require_admin)):
    lesson = Lesson(**payload.model_dump(), is_published=True)
    db.add(lesson)
    db.flush()
    db.add(AuditLog(actor_id=admin.id, action="lesson_created", target_type="lesson", target_id=str(lesson.id)))
    db.commit()
    return {"id": lesson.id, "slug": lesson.slug, "title": lesson.title}


@router.post("/tasks")
def create_task(payload: TaskCreate, db: Session = Depends(get_db), admin: User = Depends(_require_admin)):
    task = Task(**payload.model_dump())
    db.add(task)
    db.flush()
    db.add(AuditLog(actor_id=admin.id, action="task_created", target_type="task", target_id=str(task.id)))
    db.commit()
    return {"id": task.id, "lesson_id": task.lesson_id, "title": task.title}


@router.get("/audit-logs")
def list_audit_logs(db: Session = Depends(get_db), _admin: User = Depends(_require_admin)):
    rows = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(100).all()
    return [
        {
            "id": r.id,
            "actor_id": r.actor_id,
            "action": r.action,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "created_at": r.created_at,
        }
        for r in rows
    ]
