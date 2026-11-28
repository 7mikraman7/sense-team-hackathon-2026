# Backend — Beyond the Agenda

FastAPI + SQLAlchemy + SQLite (Python 3.12). Адреса для фронтенду: `http://localhost:8000`.
Інтерактивна документація (Swagger): `http://localhost:8000/docs`.

## Запуск

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # за потреби змініть ADMIN_PASSWORD і JWT_SECRET
uvicorn app.main:app --reload --port 8000
```

При першому старті створюється `app.db` і імпортуються дані зі спільного файлу `data/techforward.json`
у корені репозиторію (лише якщо база порожня). Скинути базу й завантажити дані заново:

```bash
python -m app.seed --reset              # або: python -m app.seed --reset шлях/до/файлу.json
```

Тести: `python -m pytest -q`

## Формат відповідей

- Один запис: `{"data": {...}}`; список: `{"data": [...], "count": N}`
- Помилка: `{"error": {"code": "...", "message": "..."}}`
  (`unauthorized` 401, `not_found` 404, `validation_error` 422, `room_conflict` 409, `in_use` 409)
- Час — ISO 8601 з offset у часовому поясі події, напр. `2027-05-12T09:00:00+02:00`.
  У запитах час без offset вважається локальним часом події.

## Публічні endpoints

| Метод і шлях | Опис |
|---|---|
| `GET /api/events`, `/api/events/{id}` | заходи |
| `GET /api/sessions?event_id=&room_id=&date=YYYY-MM-DD` | сесії, фільтри комбінуються |
| `GET /api/sessions/now?event_id=&at=` | Happening Now: `start_time <= now < end_time`; `at` підміняє «зараз» для демо |
| `GET /api/sessions/{id}` | одна сесія |
| `GET /api/rooms?event_id=`, `/api/rooms/{id}` | зали |
| `GET /api/speakers`, `/api/speakers/{id}` | спікери |
| `GET /api/announcements?event_id=` | оголошення, нові спочатку |
| `POST /api/ai/chat` `{"message": "...", "history": [...]}` | AI-асистент: відповіді про програму на основі БД (див. нижче) |

## AI-асистент

`POST /api/ai/chat` `{"message": "...", "history": [...]}` → `{"data": {"reply": "..."}}`.
Публічний, без JWT. Перед викликом PERUN сервер щоразу читає з БД подію, зали, сесії,
спікерів і посилання на матеріали (`app/services/conference_context.py`) і вставляє їх у
системний промпт. Модель відповідає тією ж мовою, що й запитання, і не вигадує розклад,
зали, спікерів чи матеріали — відсутні дані позначаються як такі.

- Ліміт: `AI_MAX_REQUESTS` (10) запитів / `AI_WINDOW_SECONDS` (60) з однієї IP → 429 `too_many_requests`
  + `Retry-After`. IP і `TRUST_PROXY` — ті самі, що для входу в адмінку, але лічильник окремий
  (`SlidingWindowLimiter` з `app/ratelimit.py`). Запити з некоректним тілом (422) квоту не витрачають.
- `503 ai_unavailable` — не задані `PERUN_API_KEY`/`PERUN_BASE_URL` (у `PERUN_MODEL` є дефолт).
- `502 ai_upstream_error` — PERUN недоступний, таймаут або некоректна відповідь.
- Ключ API й тіло відповіді провайдера ніколи не повертаються клієнту.

Для роботи AI потрібні `PERUN_API_KEY`, `PERUN_BASE_URL`, `PERUN_MODEL`
(див. `.env.example`).

## Обрані (анонімний `user_id` з localStorage)

| Метод і шлях | Опис |
|---|---|
| `GET /api/favorites?user_id=` | обрані сесії |
| `POST /api/favorites` `{"user_id","session_id"}` | додати; повертає сесію, перше додавання 201, повторне 200 |
| `DELETE /api/favorites/{session_id}?user_id=` | прибрати, 204 (ідемпотентно) |
| `GET /api/favorites/conflicts?user_id=` | пари обраних сесій, що перетинаються: `{"session_a": {...}, "session_b": {...}}`, `session_a.id < session_b.id`. Якщо одна закінчується рівно тоді, коли починається інша, це не конфлікт |

## Адмін (JWT)

`POST /api/admin/login` `{"username","password"}` → `{"data": {"access_token", "token_type": "bearer", "expires_in"}}`.
Далі в усіх запитах: `Authorization: Bearer <token>`.

| Ресурс | Endpoints |
|---|---|
| Заходи | `POST /api/admin/events`, `PUT|DELETE /api/admin/events/{id}` |
| Сесії | `POST /api/admin/sessions`, `PUT|DELETE /api/admin/sessions/{id}` |
| Зали | `POST /api/admin/rooms`, `PUT|DELETE /api/admin/rooms/{id}` |
| Спікери | `POST /api/admin/speakers`, `PUT|DELETE /api/admin/speakers/{id}` |
| Оголошення | `POST /api/admin/announcements`, `PUT|DELETE /api/admin/announcements/{id}` (поля `event_id`, `title`, `message`, `priority`: `normal`/`important`/`urgent`; `created_at` ставить сервер) |

`POST` → 201, `PUT` приймає повний об'єкт, `DELETE` → 204 без тіла.
Сервер перевіряє: `end_time` пізніше за `start_time`, існування зали/спікера/події, залу не можна
призначити на дві сесії одночасно (`room_conflict`), а залу, спікера чи захід зі зв'язаними записами
не можна видалити (`in_use`). Презентації та фото — поля сесії `presentation_url` і `photos_url`.

## Змінні середовища

`ENV` (`development` за замовчуванням; на сервері **`production`**: бекенд не стартує, якщо `ADMIN_PASSWORD` слабкий (< 10 символів, `admin` тощо) або `JWT_SECRET` не заданий чи коротший за 32 символи),
`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `JWT_SECRET` (**обов'язково змінити на деплої**),
`DATABASE_URL`, `CORS_ORIGINS` (через кому), `SEED_FILE`,
`LOGIN_MAX_ATTEMPTS` (5) і `LOGIN_WINDOW_SECONDS` (60): після стількох невдалих входів з однієї IP відповідь 429;
`TRUST_PROXY=true` лише якщо бекенд стоїть за proxy хостингу (тоді IP береться з `X-Forwarded-For`, інакше всі клієнти матимуть адресу проксі).
`PERUN_API_KEY`, `PERUN_BASE_URL`, `PERUN_MODEL` (типово `deepseek-v4.1-flash-1017`), `PERUN_TIMEOUT_SECONDS` (60)
для AI-асистента; `AI_MAX_REQUESTS` (10) і `AI_WINDOW_SECONDS` (60) для обмеження частоти з однієї IP,
`AI_HISTORY_MESSAGES` (10) — скільки останніх реплік діалогу передавати моделі.
На хостингу файл бази має лежати на постійному диску, інакше зміни з адмінки зникнуть після перезапуску.

## Ще не реалізовано

Завантаження файлів (лише посилання), кілька спікерів на сесію,
переклади (uk/sk), міграції Alembic (схема створюється через `create_all`).

## AI-асистент (PERUN)

Змінні: `PERUN_API_KEY`, `PERUN_BASE_URL`, `PERUN_MODEL` (отримати у учасника 5, не комітити), `AI_MAX_REQUESTS` (10) і `AI_WINDOW_SECONDS` (60) для обмеження частоти з однієї IP.
Без `PERUN_*` ендпоінт відповідає 503 `ai_unavailable`.
