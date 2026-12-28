import json
import os
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_password
from app.models.models import GroupMember, Lesson, StudyGroup, Task, User

DEMO_ACCOUNTS_CATALOG = (
    {"login": "student1", "full_name": "Иванов Алексей Петрович", "role": "student"},
    {"login": "teacher1", "full_name": "Смирнова Елена Сергеевна", "role": "teacher"},
    {"login": "admin1", "full_name": "Администратор Платформы Сириус", "role": "admin"},
)

CURRICULUM = [
    ("collections-refs", "Блок 1. Коллекции и цена операций", "1.1. Ссылки и копирование", "Переменные хранят ссылки. Вложенные списки требуют независимых объектов и copy.deepcopy.", "Независимые строки матрицы", "Исправь make_grid(n, m), чтобы изменение grid[0][0] не меняло остальные строки.", "def make_grid(n: int, m: int) -> list:\n    base = list(0 for _ in range(m))\n    return list(base for _ in range(n))\n", ["Каждая строка матрицы — отдельный объект", "Размеры берутся из n и m", "Для вложенных копий используется deepcopy"]),
    ("collections-keys", "Блок 1. Коллекции и цена операций", "1.2. Хешируемость и ключи", "Ключом dict и элементом set может быть только хешируемый неизменяемый объект.", "Учёт посещённых клеток", "Исправь mark_visited(points): сейчас ключ собирается из изменяемого списка.", "def mark_visited(points: list) -> set:\n    seen = set()\n    for x, y in points:\n        seen.add(list((x, y)))\n    return seen\n", ["Ключ и элемент множества — кортеж (x, y)", "Нет list/dict/set внутри ключа"]),
    ("collections-freq", "Блок 1. Коллекции и цена операций", "1.3. Цена поиска и частоты", "Проверка x in list идёт за O(n), а x in set и dict.get — за O(1) в среднем.", "Удаление повторов за O(n)", "Убери квадратичную проверку принадлежности по растущему списку, сохранив порядок.", "def dedup_order(items: list) -> list:\n    res = list()\n    for x in items:\n        if x not in res:\n            res.append(x)\n    return res\n", ["Проверка вхождения через set за O(1)", "Сохранён порядок первого появления"]),
    ("collections-nested", "Блок 1. Коллекции и цена операций", "1.4. Вложенные структуры", "При обращении словаря одинаковые значения должны собираться в список ключей.", "Обращение словаря без потерь", "Исправь invert_map(mapping), чтобы ключи с одинаковым значением не затирали друг друга.", "def invert_map(mapping: dict) -> dict:\n    inv = dict()\n    for k, v in mapping.items():\n        inv[v] = k\n    return inv\n", ["Значения сгруппированы в список через setdefault/defaultdict", "Ни один исходный ключ не потерян"]),
    ("adt-stack-brackets", "Блок 2. Стек, очередь и дек", "2.1. Стек (LIFO) и скобки", "Счётчик не различает виды скобок: нужен стек и словарь соответствия пар.", "Проверка вложенности скобок", "Замени числовой счётчик на стек с проверкой пары по вершине.", "def is_balanced(text: str) -> bool:\n    bal = 0\n    for ch in text:\n        if ch in '([{':\n            bal += 1\n        elif ch in ')]}':\n            bal -= 1\n    return bal == 0\n", ["Сопоставление видов скобок через словарь пар", "Проверка непустоты стека и пустоты в конце"]),
    ("adt-stack-rpn", "Блок 2. Стек, очередь и дек", "2.2. Обратная польская запись и undo/redo", "Первым со стека снимается правый операнд; в конце в стеке остаётся ровно одно число.", "Порядок операндов в ОПЗ", "Почини вычитание и деление в eval_rpn(tokens) и проверь остаток стека.", "def eval_rpn(tokens: list) -> int:\n    st = list()\n    for t in tokens:\n        if t in ('+', '-', '*', '/'):\n            a = st.pop()\n            b = st.pop()\n            st.append(a - b if t == '-' else a + b if t == '+' else a * b if t == '*' else int(a / b))\n        else:\n            st.append(int(t))\n    return st.pop()\n", ["Левый операнд снимается вторым (b - a, b / a)", "Проверка len(st) == 1 в конце"]),
    ("adt-queue-deque", "Блок 2. Стек, очередь и дек", "2.3. Очередь (FIFO) и дек", "Операции с обоими концами за O(1) даёт collections.deque, а не list.pop(0).", "Очередь без сдвига массива", "Переведи drain_fifo(items) с list.pop(0) на collections.deque.", "def drain_fifo(items: list) -> list:\n    q = list(items)\n    out = list()\n    while q:\n        out.append(q.pop(0))\n    return out\n", ["Используется collections.deque и popleft()", "Нет pop(0) и insert(0, x)"]),
    ("adt-mono-deque", "Блок 2. Стек, очередь и дек", "2.4. Монотонный дек", "Чтобы вовремя удалять элементы за левой границей окна, в деке хранят индексы.", "Максимум в окне длины k", "Исправь window_max(nums, k): сейчас в дек кладутся значения вместо индексов.", "from collections import deque\n\ndef window_max(nums: list, k: int) -> list:\n    d = deque()\n    ans = list()\n    for i, x in enumerate(nums):\n        while d and d[-1] <= x:\n            d.pop()\n        d.append(x)\n        if i >= k - 1:\n            ans.append(d[0])\n    return ans\n", ["В деке хранятся индексы элементов", "Слева удаляются индексы < i - k + 1"]),
]

CURRICULUM.extend([
    ("linked-node", "Блок 3. Связные списки", "3.1. Узел и односвязная цепочка", "При вставке после узла сначала прицепляй старый node.next к новому узлу.", "Сохранение хвоста при вставке", "Исправь insert_after(node, value), чтобы остаток списка не терялся.", "class Node:\n    def __init__(self, value, next=None):\n        self.value = value\n        self.next = next\n\ndef insert_after(node: Node, value) -> None:\n    node.next = Node(value)\n", ["Новый узел получает старый node.next", "Остаток цепочки не теряется"]),
    ("linked-queue", "Блок 3. Связные списки", "3.2. Stack и Queue на узлах", "При удалении последнего элемента очереди и head, и tail обязаны стать None.", "Сброс tail на пустой очереди", "Исправь dequeue() в LinkedQueue и поддерживай счётчик _size.", "class LinkedQueue:\n    def __init__(self):\n        self.head = None\n        self.tail = None\n        self._size = 0\n\n    def dequeue(self):\n        if self.head is None:\n            raise IndexError('empty')\n        val = self.head.value\n        self.head = self.head.next\n        self._size -= 1\n        return val\n", ["При self.head is None выставляется self.tail = None", "Счётчик _size обновляется за O(1)"]),
    ("linked-cycle", "Блок 3. Связные списки", "3.3. Двусвязный Deque и указатели", "Встречу быстрого и медленного указателей проверяют через is, а не по .value.", "Поиск цикла без лишней памяти", "Исправь has_cycle(head), чтобы повторы значений не давали ложный цикл.", "def has_cycle(head) -> bool:\n    slow = head\n    fast = head\n    while fast is not None and fast.next is not None:\n        slow = slow.next\n        fast = fast.next.next\n        if slow.value == fast.value:\n            return True\n    return False\n", ["Проверка fast is not None до обращения", "Сравнение slow is fast вместо .value"]),
    ("algo-sorted-keys", "Блок 4. Сортировки, поиск и проверка", "4.1. Ключи и устойчивость sorted", "Числовые строки без key=int сравниваются по кодам символов.", "Сортировка записей по двум полям", "Исправь sort_records(items) для пары (имя, балл): балл по убыванию, имя по возрастанию.", "def sort_records(items: list) -> list:\n    return sorted(items, key=lambda r: (str(r[1]), r[0]), reverse=True)\n", ["Числовой ключ с отрицательным знаком (-r[1], r[0])", "Учтена устойчивость sorted"]),
    ("algo-suspect-sorts", "Блок 4. Сортировки, поиск и проверка", "4.2. Вставки, слияние и быстрая сортировка", "Типовые баги: j > 0 вместо j >= 0, потеря хвоста b в merge, потеря дублей pivot.", "Починка insertion_sort_s", "Найди и исправь границу внутреннего цикла в сортировке вставками.", "def insertion_sort_s(a: list) -> list:\n    a = list(a)\n    for i in range(1, len(a)):\n        key = a[i]\n        j = i - 1\n        while j > 0 and a[j] > key:\n            a[j + 1] = a[j]\n            j -= 1\n        a[j + 1] = key\n    return a\n", ["Условие цикла while j >= 0 and a[j] > key", "Входной список не изменяется"]),
    ("algo-bsearch-inv", "Блок 4. Сортировки, поиск и проверка", "4.3. Двоичный поиск и поиск по ответу", "Полуинтервал lo = 0, hi = len(a) и переход hi = mid в ветке >=.", "Инвариант lower_bound", "Исправь границы в lower_bound(a, x) для пустого списка и повторов.", "def lower_bound(a: list, x: int) -> int:\n    lo = 0\n    hi = len(a) - 1\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if a[mid] < x:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return lo\n", ["hi = len(a)", "В ветке else: hi = mid"]),
    ("algo-stress-props", "Блок 4. Сортировки, поиск и проверка", "4.4. Свойства, эталон и стресс-тест", "Одного неубывания мало: проверяй перестановку (Counter) и неизменность входа.", "Три свойства сортировки", "Дополни check_sort(func, arr) проверкой частот элементов и сохранности входа.", "def check_sort(func, arr: list) -> bool:\n    res = func(arr)\n    return all(res[i] <= res[i + 1] for i in range(len(res) - 1))\n", ["Сравнение Counter(res) == Counter(original)", "Проверка неизменности исходного arr"]),
    ("graphs-memo", "Блок 5. Рекурсия и графы", "5.1. Рекурсия и мемоизация", "Повторяющиеся вызовы кэшируются по неизменяемому ключу-кортежу аргументов.", "Мемоизация числа сочетаний", "Добавь кэширование подзадач к comb(n, k).", "def comb(n: int, k: int) -> int:\n    if k == 0 or k == n:\n        return 1\n    return comb(n - 1, k - 1) + comb(n - 1, k)\n", ["Есть базовый случай k == 0 or k == n", "Кэш по ключу (n, k) или @functools.cache"]),
    ("graphs-bfs", "Блок 5. Рекурсия и графы", "5.2. Обходы графа (DFS и BFS)", "В BFS вершину добавляют в visited сразу при постановке в очередь deque.", "BFS без повторных посещений", "Исправь bfs_order(graph, start), чтобы вершины не попадали в очередь дважды.", "from collections import deque\n\ndef bfs_order(graph: dict, start: int) -> list:\n    q = deque((start,))\n    visited = set()\n    order = list()\n    while q:\n        v = q.popleft()\n        visited.add(v)\n        order.append(v)\n        for nxt in graph.get(v, ()):\n            q.append(nxt)\n    return order\n", ["Проверка nxt not in visited до q.append", "Начальная вершина добавляется в visited сразу"]),
])

def _get_or_create_user(db: Session, login: str, password: str, full_name: str, role: str) -> User:
    user = db.query(User).filter(User.login == login).first()
    if user is None:
        user = User(login=login, password_hash=hash_password(password), full_name=full_name, role=role, department="ИТ-специалитет", is_active=True)
        db.add(user)
        db.flush()
    return user

def seed_database(db: Session) -> None:
    boot_login = (os.getenv("BOOTSTRAP_ADMIN_LOGIN") or "").strip()
    boot_pass = os.getenv("BOOTSTRAP_ADMIN_PASSWORD") or ""
    if boot_login and boot_pass:
        _get_or_create_user(db, boot_login, boot_pass, "Главный Администратор Сириус", "admin")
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
            if not db.query(GroupMember).filter(GroupMember.group_id == group.id, GroupMember.user_id == u.id).first():
                db.add(GroupMember(group_id=group.id, user_id=u.id, member_role=mrole))
    for idx, (slug, mod_title, title, md, t_title, t_desc, starter, rubric) in enumerate(CURRICULUM, start=1):
        lesson = db.query(Lesson).filter(Lesson.slug == slug).first()
        if lesson is None:
            lesson = Lesson(slug=slug, module_title=mod_title, title=title, handbook_md=md, order_index=idx, is_published=True)
            db.add(lesson)
            db.flush()
        else:
            lesson.module_title = mod_title
            lesson.title = title
            lesson.handbook_md = md
            lesson.order_index = idx
        task = db.query(Task).filter(Task.lesson_id == lesson.id).first()
        if task is None:
            db.add(Task(lesson_id=lesson.id, title=t_title, description_md=t_desc, starter_code=starter, language="python", rubric_json=json.dumps(rubric, ensure_ascii=False), max_code_bytes=16384, order_index=1))
        else:
            task.title = t_title
            task.description_md = t_desc
            task.starter_code = starter
            task.rubric_json = json.dumps(rubric, ensure_ascii=False)
    db.commit()
