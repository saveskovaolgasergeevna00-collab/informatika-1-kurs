import json
import os

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.models import (
    GroupMember,
    Lesson,
    StudyGroup,
    Task,
    User,
)

DEMO_ACCOUNTS_CATALOG = [
    {"login": "student1", "full_name": "Иванов Алексей Петрович", "role": "student"},
    {"login": "teacher1", "full_name": "Смирнова Елена Сергеевна", "role": "teacher"},
    {"login": "admin1", "full_name": "Администратор Платформы Сириус", "role": "admin"},
]


def _get_or_create_user(
    db: Session,
    login: str,
    password: str,
    full_name: str,
    role: str,
) -> User:
    user = db.query(User).filter(User.login == login).first()
    if user is None:
        user = User(
            login=login,
            password_hash=hash_password(password),
            full_name=full_name,
            role=role,
            department="ИТ-специалитет",
            is_active=True,
        )
        db.add(user)
        db.flush()
    return user


def seed_database(db: Session) -> None:
    boot_login = (os.getenv("BOOTSTRAP_ADMIN_LOGIN") or "").strip()
    boot_pass = os.getenv("BOOTSTRAP_ADMIN_PASSWORD") or ""
    if boot_login and boot_pass:
        _get_or_create_user(
            db,
            login=boot_login,
            password=boot_pass,
            full_name="Главный Администратор Сириус",
            role="admin",
        )

    group = db.query(StudyGroup).filter(StudyGroup.code == "IT-101").first()
    if group is None:
        group = StudyGroup(code="IT-101", title="Информатика · 1 курс (группа 101)", is_active=True)
        db.add(group)
        db.flush()

    if settings.DEMO_MODE:
        demo_pw = os.getenv("DEMO_DEFAULT_PASSWORD", "SiriusDemo2026!")
        student = _get_or_create_user(db, "student1", demo_pw, "Иванов Алексей Петрович", "student")
        teacher = _get_or_create_user(db, "teacher1", demo_pw, "Смирнова Елена Сергеевна", "teacher")
        _get_or_create_user(db, "admin1", demo_pw, "Администратор Платформы Сириус", "admin")

        for u, mrole in ((student, "student"), (teacher, "teacher")):
            exists = (
                db.query(GroupMember)
                .filter(GroupMember.group_id == group.id, GroupMember.user_id == u.id)
                .first()
            )
            if not exists:
                db.add(GroupMember(group_id=group.id, user_id=u.id, member_role=mrole))

    lesson1 = db.query(Lesson).filter(Lesson.slug == "bool-logic-nand").first()
    if lesson1 is None:
        lesson1 = Lesson(
            slug="bool-logic-nand",
            module_title="Модуль 1. Булева логика и схемы",
            title="Базовые вентили и элемент NAND",
            handbook_md=(
                "# Элемент NAND\n\n"
                "Операция **И-НЕ (NAND)** функционально полна: через неё можно собрать "
                "`NOT`, `AND`, `OR` и `XOR`.\n\n"
                "- `NOT(a) = NAND(a, a)`\n"
                "- `AND(a, b) = NOT(NAND(a, b))`\n"
            ),
            order_index=1,
            is_published=True,
        )
        db.add(lesson1)
        db.flush()

    if not db.query(Task).filter(Task.lesson_id == lesson1.id).first():
        db.add(
            Task(
                lesson_id=lesson1.id,
                title="Реализация NOT и AND через nand()",
                description_md=(
                    "Используя только функцию `nand(a, b)`, допишите функции `gate_not(a)` "
                    "и `gate_and(a, b)` для булевых значений `0` и `1`."
                ),
                starter_code=(
                    "def nand(a: int, b: int) -> int:\n"
                    "    return 0 if (a == 1 and b == 1) else 1\n\n"
                    "def gate_not(a: int) -> int:\n"
                    "    return nand(a, a)\n\n"
                    "def gate_and(a: int, b: int) -> int:\n"
                    "    pass\n"
                ),
                language="python",
                rubric_json=json.dumps(["Использована только функция nand", "Нет eval/exec"], ensure_ascii=False),
                max_code_bytes=16384,
                order_index=1,
            )
        )

    lesson2 = db.query(Lesson).filter(Lesson.slug == "python-conditions-loops").first()
    if lesson2 is None:
        lesson2 = Lesson(
            slug="python-conditions-loops",
            module_title="Модуль 2. Основы Python",
            title="Условия, циклы и типичные ошибки",
            handbook_md=(
                "# Условия и циклы в Python\n\n"
                "Следите за разницей между присваиванием `=` и сравнением `==`, "
                "проверяйте деление на ноль и условие выхода из цикла `while`.\n"
            ),
            order_index=2,
            is_published=True,
        )
        db.add(lesson2)
        db.flush()

    if not db.query(Task).filter(Task.lesson_id == lesson2.id).first():
        db.add(
            Task(
                lesson_id=lesson2.id,
                title="Среднее арифметическое непустого списка",
                description_md=(
                    "Напишите функцию `safe_mean(nums)`, которая возвращает среднее значение "
                    "списка чисел или `0.0`, если список пуст."
                ),
                starter_code=(
                    "def safe_mean(nums: list[float]) -> float:\n"
                    "    total = 0.0\n"
                    "    for x in nums:\n"
                    "        total += x\n"
                    "    return total / len(nums)\n"
                ),
                language="python",
                rubric_json=json.dumps(["Обработан пустой список"], ensure_ascii=False),
                max_code_bytes=16384,
                order_index=1,
            )
        )

    db.commit()
