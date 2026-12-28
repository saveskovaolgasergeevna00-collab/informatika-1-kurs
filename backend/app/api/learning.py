import hashlib
import json

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.core.database import get_db
from app.models.models import (
    AiReview,
    AuditLog,
    Lesson,
    LogicProgress,
    Submission,
    Task,
    TeacherReview,
    User,
)
from app.services.ai_adapter import chat_with_ai

router = APIRouter(prefix="/api/learning", tags=["learning"])


class SubmissionCreate(BaseModel):
    code_text: str = Field(..., max_length=65536)
    submit: bool = False


class AiAnalyzeRequest(BaseModel):
    question: str = Field(default="Найди ошибки в коде и кратко обоснуй каждую.", max_length=600)


class TeacherVerdictRequest(BaseModel):
    verdict: str = Field(..., pattern="^(passed|needs_fix)$")
    comment: str = Field(default="", max_length=4000)


class LogicProgressUpdate(BaseModel):
    gate_count: int = Field(..., ge=0, le=5000)
    completed: bool = False


@router.get("/lessons")
def list_lessons(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = db.query(Lesson)
    if user.role == "student":
        q = q.filter(Lesson.is_published.is_(True))
    lessons = q.order_by(Lesson.order_index, Lesson.id).all()
    return [
        {
            "id": l.id,
            "slug": l.slug,
            "module_title": l.module_title,
            "title": l.title,
            "handbook_md": l.handbook_md,
            "order_index": l.order_index,
        }
        for l in lessons
    ]


@router.get("/lessons/{lesson_id}/tasks")
def list_lesson_tasks(
    lesson_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson or (user.role == "student" and not lesson.is_published):
        raise HTTPException(status_code=404, detail="Урок не найден")
    tasks = db.query(Task).filter(Task.lesson_id == lesson_id).order_by(Task.order_index, Task.id).all()
    return [
        {
            "id": t.id,
            "lesson_id": t.lesson_id,
            "title": t.title,
            "description_md": t.description_md,
            "starter_code": t.starter_code,
            "language": t.language,
            "max_code_bytes": t.max_code_bytes, "rubric": json.loads(t.rubric_json or "[]"),
        }
        for t in tasks
    ]


@router.post("/tasks/{task_id}/submissions", status_code=status.HTTP_201_CREATED)
def create_submission(
    task_id: int,
    payload: SubmissionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    if len(payload.code_text.encode("utf-8")) > task.max_code_bytes:
        raise HTTPException(status_code=413, detail="Размер кода превышает лимит задачи")

    last_ver = (
        db.query(func.max(Submission.version))
        .filter(Submission.task_id == task_id, Submission.student_id == user.id)
        .scalar()
        or 0
    )
    sub = Submission(
        task_id=task_id,
        student_id=user.id,
        version=last_ver + 1,
        code_text=payload.code_text,
        status="submitted" if payload.submit else "draft",
    )
    db.add(sub)
    db.flush()
    db.add(
        AuditLog(
            user_id=user.id,
            action="submission_created",
            entity_type="submission",
            entity_id=str(sub.id),
        )
    )
    db.commit()
    db.refresh(sub)
    return {
        "id": sub.id,
        "task_id": sub.task_id,
        "version": sub.version,
        "status": sub.status,
        "created_at": sub.created_at,
    }


@router.get("/submissions/{submission_id}")
def get_submission(
    submission_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Решение не найдено")
    if user.role == "student" and sub.student_id != user.id:
        raise HTTPException(status_code=403, detail="Нет доступа к чужому решению")
    reviews = (
        db.query(AiReview)
        .filter(AiReview.submission_id == sub.id)
        .order_by(AiReview.created_at.desc())
        .all()
    )
    return {
        "id": sub.id,
        "task_id": sub.task_id,
        "student_id": sub.student_id,
        "version": sub.version,
        "code_text": sub.code_text,
        "status": sub.status,
        "ai_reviews": [
            {
                "id": r.id,
                "provider": r.provider,
                "summary": r.summary,
                "citations": json.loads(r.citations_json or "[]"),
                "created_at": r.timestamp,
            }
            for r in reviews
        ],
    }


@router.post("/submissions/{submission_id}/ai-analyze")
def analyze_submission(
    submission_id: int,
    payload: AiAnalyzeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Решение не найдено")
    if user.role == "student" and sub.student_id != user.id:
        raise HTTPException(status_code=403, detail="Нет доступа к чужому решению")

    task = db.query(Task).filter(Task.id == sub.task_id).first()
    language = task.language if task else "python"
    code_hash = hashlib.sha256(sub.code_text.encode("utf-8")).hexdigest()

    rubric = json.loads(task.rubric_json or "[]") if task else []
    res = chat_with_ai(
        app_context=sub.code_text,
        user_message=payload.question,
        examples=rubric,
        language=language,
    )
    review = AiReview(
        submission_id=sub.id,
        code_hash=code_hash,
        provider=res["provider"],
        summary=res["reply"],
        citations_json=json.dumps(res.get("citations", []), ensure_ascii=False),
    )
    db.add(review)
    db.commit()
    return {
        "provider": res["provider"],
        "reply": res["reply"],
        "citations": res.get("citations", []),
        "is_real_llm": res.get("is_real_llm", False),
    }


@router.post("/submissions/{submission_id}/teacher-review")
def review_submission(
    submission_id: int,
    payload: TeacherVerdictRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role not in ("teacher", "admin"):
        raise HTTPException(status_code=403, detail="Доступно только преподавателю")
    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Решение не найдено")
    sub.status = payload.verdict
    db.add(
        TeacherReview(
            submission_id=sub.id,
            teacher_id=user.id,
            verdict=payload.verdict,
            comment=payload.comment,
        )
    )
    db.add(
        AuditLog(
            user_id=user.id,
            action=f"teacher_verdict_{payload.verdict}",
            entity_type="submission",
            entity_id=str(sub.id),
        )
    )
    db.commit()
    return {"id": sub.id, "status": sub.status}


@router.put("/logic/{level_code}")
def save_logic_progress(
    level_code: str,
    payload: LogicProgressUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    clean_code = "".join(ch for ch in level_code if ch.isalnum() or ch in ("_", "-"))[:64]
    if not clean_code:
        raise HTTPException(status_code=400, detail="Некорректный код уровня")
    row = (
        db.query(LogicProgress)
        .filter(LogicProgress.user_id == user.id, LogicProgress.level_code == clean_code)
        .first()
    )
    if row is None:
        row = LogicProgress(
            user_id=user.id,
            level_code=clean_code,
            gate_count=payload.gate_count,
            completed=payload.completed,
        )
        db.add(row)
    else:
        row.gate_count = payload.gate_count
        row.completed = row.completed or payload.completed
    db.commit()
    return {
        "level_code": row.level_code,
        "gate_count": row.gate_count,
        "completed": row.completed,
    }
