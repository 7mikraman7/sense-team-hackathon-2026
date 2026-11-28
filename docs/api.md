# API контракт: Beyond the Agenda (TECH FORWARD)

Джерело істини: бекенд (`backend/`). Приклади нижче згенеровані з реальних відповідей сервера на спільному датасеті [`data/techforward.json`](../data/techforward.json).
Якщо змінюються назви полів або endpoints, бекенд повідомляє команду і оновлює цей файл.

- Базова адреса (розробка): `http://localhost:8000`, Swagger: `http://localhost:8000/docs`
- Формат: JSON. Контент англійською.
- Час у відповідях: ISO 8601 з offset у часовому поясі події (`2027-05-12T09:00:00+02:00`). У запитах `at` і в тілах без offset час вважається локальним часом події. В URL `+` кодується як `%2B`.
- `date` у фільтрі: `YYYY-MM-DD`, збіг за датою початку сесії в часовому поясі події. Дати подій: `YYYY-MM-DD`.

## Відповіді

| Результат | HTTP | Тіло |
|---|---|---|
| Один запис | 200 | `{"data": {...}}` |
| Список | 200 | `{"data": [...], "count": N}` (порожній: `{"data": [], "count": 0}`) |
| Створено | 201 | `{"data": {...}}` |
| Видалено | 204 | порожнє тіло |
| Помилка | 4xx | `{"error": {"code": "...", "message": "..."}}` |

| HTTP | `code` | Коли |
|---|---|---|
| 401 | `unauthorized` | немає, недійсний або прострочений токен; невірний логін чи пароль |
| 404 | `not_found` | запису з таким id немає |
| 429 | `too_many_attempts` | забагато невдалих спроб входу (див. нижче) |
| 429 | `too_many_requests` | більше 10 запитів до AI-асистента за хвилину з однієї IP (див. «AI-асистент») |
| 502 | `ai_upstream_error` | AI-провайдер повернув помилку або не відповів |
| 503 | `ai_unavailable` | AI-асистент не налаштований на сервері |
| 409 | `room_conflict` | зал уже зайнятий у цей час |
| 409 | `in_use` | не можна видалити запис, на який посилаються інші |
| 422 | `validation_error` | невірні або відсутні поля (зокрема `priority` не з `normal`/`important`/`urgent`), `end_time` не пізніше за `start_time`, невідомі `room_id`/`speaker_id`/`event_id`, `date` не `YYYY-MM-DD`, `at` не ISO 8601 |

Фронтенд розгалужується за HTTP-статусом і `error.code`.

## Моделі

| Event | Room | Speaker | Session |
|---|---|---|---|
| `id` | `id` | `id` | `id` |
| `name` | `name` | `name` | `title` |
| `start_date` | `location` (будівля і поверх) | `bio` | `description` |
| `end_date` | `event_id` | `photo_url` (може бути `null`) | `start_time`, `end_time` |
| `timezone` (IANA) | | | `room_id`, `speaker_id` (може бути `null`), `event_id` |
| `location` | | | `presentation_url`, `photos_url` (можуть бути `null`) |

id це цілі числа. Сесія має одного спікера. Деталі залу й спікера фронтенд бере за їхніми id, а посилання на матеріали ховає, якщо вони `null`.

## Публічні endpoints (без авторизації)

| Endpoint | Опис |
|---|---|
| `GET /api/events`, `GET /api/events/{id}` | заходи |
| `GET /api/sessions?event_id=&room_id=&date=` | сесії; будь-яка комбінація фільтрів; сортування за початком, потім за залом |
| `GET /api/sessions/{id}` | одна сесія |
| `GET /api/sessions/now?event_id=&at=` | Happening Now: `start_time <= at < end_time`; `event_id` необов'язковий; `at` необов'язковий, за замовчуванням час сервера |
| `GET /api/rooms?event_id=`, `GET /api/rooms/{id}` | зали |
| `GET /api/speakers`, `GET /api/speakers/{id}` | спікери |

### GET /api/events/{id}
```json
{
  "data": {
    "id": 1,
    "name": "TECH FORWARD",
    "start_date": "2027-05-12",
    "end_date": "2027-05-12",
    "timezone": "Europe/Prague",
    "location": "Tech Forward Conference Centre"
  }
}
```

### GET /api/sessions/{id}
```json
{
  "data": {
    "id": 2,
    "title": "Designing for Accessible Events",
    "description": "Practical ways to make event schedules, rooms and content easier to access.",
    "start_time": "2027-05-12T10:00:00+02:00",
    "end_time": "2027-05-12T10:45:00+02:00",
    "room_id": 1,
    "speaker_id": 2,
    "event_id": 1,
    "presentation_url": "https://example.org/tech-forward/accessibility-slides",
    "photos_url": null
  }
}
```

### GET /api/sessions?room_id=2&date=2027-05-12
```json
{
  "data": [
    {
      "id": 3,
      "title": "AI in Education",
      "description": "Examples of using AI to support classroom learning and feedback.",
      "start_time": "2027-05-12T10:00:00+02:00",
      "end_time": "2027-05-12T10:45:00+02:00",
      "room_id": 2,
      "speaker_id": 3,
      "event_id": 1,
      "presentation_url": null,
      "photos_url": null
    },
    {
      "id": 5,
      "title": "Reliable Apps for Live Events",
      "description": "Build a dependable agenda and session finder for a busy venue.",
      "start_time": "2027-05-12T11:00:00+02:00",
      "end_time": "2027-05-12T11:40:00+02:00",
      "room_id": 2,
      "speaker_id": 5,
      "event_id": 1,
      "presentation_url": "https://example.org/tech-forward/reliable-apps-slides",
      "photos_url": null
    }
  ],
  "count": 2
}
```

### GET /api/sessions/now?event_id=1&at=2027-05-12T10:15:00+02:00
Демо: дві паралельні сесії в різних залах.
```json
{
  "data": [
    {
      "id": 2,
      "title": "Designing for Accessible Events",
      "description": "Practical ways to make event schedules, rooms and content easier to access.",
      "start_time": "2027-05-12T10:00:00+02:00",
      "end_time": "2027-05-12T10:45:00+02:00",
      "room_id": 1,
      "speaker_id": 2,
      "event_id": 1,
      "presentation_url": "https://example.org/tech-forward/accessibility-slides",
      "photos_url": null
    },
    {
      "id": 3,
      "title": "AI in Education",
      "description": "Examples of using AI to support classroom learning and feedback.",
      "start_time": "2027-05-12T10:00:00+02:00",
      "end_time": "2027-05-12T10:45:00+02:00",
      "room_id": 2,
      "speaker_id": 3,
      "event_id": 1,
      "presentation_url": null,
      "photos_url": null
    }
  ],
  "count": 2
}
```

### GET /api/rooms/{id}
```json
{
  "data": {
    "id": 1,
    "name": "Main Stage",
    "location": "Building A, ground floor",
    "event_id": 1
  }
}
```

### GET /api/speakers/{id}
```json
{
  "data": {
    "id": 2,
    "name": "Maya Chen",
    "bio": "Accessibility specialist who helps event teams design inclusive digital experiences.",
    "photo_url": null
  }
}
```

## Обрані сесії

Перегляд без входу. Браузер один раз генерує анонімний UUID, зберігає в `localStorage` і передає як `user_id`.

| Endpoint | Опис |
|---|---|
| `GET /api/favorites?user_id=` | обрані сесії (список Session), сортування за початком |
| `POST /api/favorites` `{"user_id": "...", "session_id": 2}` | повертає збережену Session в `data`; перше додавання 201, повторне 200 (дубля не створює); неіснуюча сесія 404 |
| `DELETE /api/favorites/{session_id}?user_id=` | 204, ідемпотентно (навіть якщо вже немає) |
| `GET /api/favorites/conflicts?user_id=` | пари обраних сесій, що перетинаються |
| `GET /api/favorites/export.ics?user_id=` | обрані сесії як календарний файл `.ics` (не JSON), див. нижче |

Конфлікти: сесії перетинаються, якщо `a.start_time < b.end_time && b.start_time < a.end_time` (порівняння як моментів часу). Сесія, що починається рівно тоді, коли інша закінчується, сумісна. Кожна пара один раз, `session_a.id < session_b.id`, пари впорядковані за (`id_a`, `id_b`). Фронтенд може застосувати те саме правило локально.

Експорт у календар: `GET /api/favorites/export.ics?user_id=...` віддає файл `text/calendar` із заголовком `Content-Disposition: attachment; filename="my-agenda.ics"`. Одна обрана сесія = одна подія (`VEVENT`): назва, час початку і кінця в UTC (календар сам показує в поясі користувача), кімната в `LOCATION`, спікер, опис і посилання на презентацію в `DESCRIPTION`. Фронтенду достатньо посилання `<a href="{API}/api/favorites/export.ics?user_id=...">` (браузер завантажить файл, Google/Apple Calendar і Outlook відкривають його напряму). Немає обраних: 200 і порожній календар. Немає `user_id`: 422 у звичайному форматі помилок.

Демо: обрати сесії 2, 3 і 4. `GET /api/favorites` повертає 3 сесії, `conflicts` одну пару (2 і 3):
```json
{
  "data": [
    {
      "session_a": {
        "id": 2,
        "title": "Designing for Accessible Events",
        "description": "Practical ways to make event schedules, rooms and content easier to access.",
        "start_time": "2027-05-12T10:00:00+02:00",
        "end_time": "2027-05-12T10:45:00+02:00",
        "room_id": 1,
        "speaker_id": 2,
        "event_id": 1,
        "presentation_url": "https://example.org/tech-forward/accessibility-slides",
        "photos_url": null
      },
      "session_b": {
        "id": 3,
        "title": "AI in Education",
        "description": "Examples of using AI to support classroom learning and feedback.",
        "start_time": "2027-05-12T10:00:00+02:00",
        "end_time": "2027-05-12T10:45:00+02:00",
        "room_id": 2,
        "speaker_id": 3,
        "event_id": 1,
        "presentation_url": null,
        "photos_url": null
      }
    }
  ],
  "count": 1
}
```

Відповідь `POST /api/favorites` (сесія 2):
```json
{
  "data": {
    "id": 2,
    "title": "Designing for Accessible Events",
    "description": "Practical ways to make event schedules, rooms and content easier to access.",
    "start_time": "2027-05-12T10:00:00+02:00",
    "end_time": "2027-05-12T10:45:00+02:00",
    "room_id": 1,
    "speaker_id": 2,
    "event_id": 1,
    "presentation_url": "https://example.org/tech-forward/accessibility-slides",
    "photos_url": null
  }
}
```

## Оголошення

`GET /api/announcements?event_id=` повертає оголошення, нові спочатку (за `created_at`, потім за `id`). `event_id` необов'язковий. Без авторизації.

Модель Announcement: `id`, `event_id`, `title`, `message`, `priority`, `created_at`.
- `priority`: `normal` (за замовчуванням), `important` або `urgent`. Фронтенд може виділяти `important` і `urgent`.
- `created_at`: ставить сервер, ISO 8601 з offset у часовому поясі події. Через API не змінюється.

```json
{
  "data": [
    {
      "id": 1,
      "event_id": 1,
      "title": "Lunch moved",
      "message": "Lunch starts at 12:15 in the Main Stage foyer.",
      "priority": "important",
      "created_at": "2026-11-28T19:14:11+01:00"
    }
  ],
  "count": 1
}
```

## Адмін (JWT)

Endpoints з префіксом `/api/admin/`, окрім входу, потребують `Authorization: Bearer <access_token>`. Токен дійсний 12 годин. Без токена, з недійсним або простроченим: 401 (фронт переспрямовує на повторний вхід).

### POST /api/admin/login
Тіло: `{"username": "...", "password": "..."}`.
```json
{
  "data": {
    "access_token": "eyJhbGciOi...",
    "token_type": "bearer",
    "expires_in": 43200
  }
}
```
Захист від підбору пароля: після 5 невдалих спроб входу з однієї IP-адреси за 60 секунд сервер відповідає 429 `too_many_attempts` із заголовком `Retry-After` (секунд до наступної спроби), навіть якщо далі ввести правильний пароль. Успішний вхід скидає лічильник. Фронтенд показує `error.message` і не дозволяє повторити запит до кінця очікування.
```json
{
  "error": {
    "code": "unauthorized",
    "message": "Invalid or missing token"
  }
}
```

### CRUD

| Ресурс | Створити | Змінити | Видалити |
|---|---|---|---|
| Заходи | `POST /api/admin/events` | `PUT /api/admin/events/{id}` | `DELETE /api/admin/events/{id}` |
| Сесії | `POST /api/admin/sessions` | `PUT /api/admin/sessions/{id}` | `DELETE /api/admin/sessions/{id}` |
| Зали | `POST /api/admin/rooms` | `PUT /api/admin/rooms/{id}` | `DELETE /api/admin/rooms/{id}` |
| Спікери | `POST /api/admin/speakers` | `PUT /api/admin/speakers/{id}` | `DELETE /api/admin/speakers/{id}` |
| Оголошення | `POST /api/admin/announcements` | `PUT /api/admin/announcements/{id}` | `DELETE /api/admin/announcements/{id}` |

- Тіло запиту: усі поля моделі, крім `id` (для оголошень також без `created_at`). `PUT` приймає повний об'єкт.
- `POST` повертає 201 і створений об'єкт, `PUT` 200 і оновлений, `DELETE` 204 без тіла.
- Презентації й фото це поля сесії `presentation_url` і `photos_url` (посилання), окремої таблиці матеріалів немає. Усі поля-посилання (`presentation_url`, `photos_url`, `photo_url` спікера) приймають лише `http://` або `https://` (до 500 символів), інакше 422; порожній рядок зберігається як `null`.
- Видалення сесії прибирає її й з обраних.
- Перевірки на сервері: `end_time` пізніше за `start_time`; зал, спікер і захід існують; зал належить тому ж заходу; зал не може мати дві сесії одночасно (`room_conflict`); зал, спікера чи захід зі зв'язаними записами (для заходу це також оголошення) не можна видалити (`in_use`).

Створення сесії, `POST /api/admin/sessions`:
```json
{
  "title": "Workshop",
  "description": "Hands-on",
  "start_time": "2027-05-12T16:00:00+02:00",
  "end_time": "2027-05-12T17:00:00+02:00",
  "room_id": 1,
  "speaker_id": 1,
  "event_id": 1,
  "presentation_url": "https://example.com/slides.pdf",
  "photos_url": null
}
```
Відповідь 201:
```json
{
  "data": {
    "id": 10,
    "title": "Workshop",
    "description": "Hands-on",
    "start_time": "2027-05-12T16:00:00+02:00",
    "end_time": "2027-05-12T17:00:00+02:00",
    "room_id": 1,
    "speaker_id": 1,
    "event_id": 1,
    "presentation_url": "https://example.com/slides.pdf",
    "photos_url": null
  }
}
```

Створення оголошення, `POST /api/admin/announcements`:
```json
{
  "event_id": 1,
  "title": "Lunch moved",
  "message": "Lunch starts at 12:15 in the Main Stage foyer.",
  "priority": "important"
}
```
Відповідь 201:
```json
{
  "data": {
    "id": 1,
    "event_id": 1,
    "title": "Lunch moved",
    "message": "Lunch starts at 12:15 in the Main Stage foyer.",
    "priority": "important",
    "created_at": "2026-11-28T19:14:11+01:00"
  }
}
```
Невірний `priority` (422):
```json
{
  "error": {
    "code": "validation_error",
    "message": "priority: Input should be 'normal', 'important' or 'urgent'"
  }
}
```

Зал зайнятий (409):
```json
{
  "error": {
    "code": "room_conflict",
    "message": "Room is already used by session 3 ('AI in Education') at this time"
  }
}
```
Не можна видалити зал, на який є сесії (409):
```json
{
  "error": {
    "code": "in_use",
    "message": "Room is still referenced by 6 record(s)"
  }
}
```
Невірні дані (422):
```json
{
  "error": {
    "code": "validation_error",
    "message": "end_time: must be later than start_time"
  }
}
```

## AI-асистент

`POST /api/ai/chat` — публічний (без JWT). Відповідає на питання про програму конференції
на основі **актуальних даних із бази** (сесії, зали, спікери, матеріали, оголошення),
а не захардкодженого тексту. Мова відповіді = мова запитання (en/sk/uk/ru).

Тіло запиту:

| Поле | Тип | Обов'язкове | Опис |
|---|---|---|---|
| `message` | string | так | 1–4000 символів, пробіли по краях обрізаються |
| `history` | array | ні | попередні репліки: `[{"role": "user"\|"assistant", "content": "..."}]`. Сервер бере останні `AI_HISTORY_MESSAGES` (10). `role: "system"` заборонена (422) |

```json
{
  "message": "What sessions are available at TECH FORWARD?",
  "history": [
    { "role": "user", "content": "Hi!" },
    { "role": "assistant", "content": "Hello! Ask me about the TECH FORWARD programme." }
  ]
}
```

Успіх (200):
```json
{
  "data": {
    "reply": "There are 9 sessions on 12 May 2027. The Opening Keynote starts at 09:00 in the Main Stage (Building A, ground floor)."
  }
}
```

Помилки (формат як у решти API — `{"error": {"code", "message"}}`):

| HTTP | `code` | Коли | `message` |
|---|---|---|---|
| 429 | `too_many_requests` | більше `AI_MAX_REQUESTS` (10) запитів за `AI_WINDOW_SECONDS` (60) з однієї IP | `Too many AI requests. Try again in N seconds.` |
| 503 | `ai_unavailable` | на сервері не задані `PERUN_API_KEY` / `PERUN_BASE_URL` (у `PERUN_MODEL` є дефолт `deepseek-v4.1-flash-1017`) | `The AI assistant is temporarily unavailable. Please try again later.` |
| 502 | `ai_upstream_error` | PERUN недоступний, таймаут (`PERUN_TIMEOUT_SECONDS`, за замовчуванням 60 с), HTTP-помилка або неочікувана/порожня відповідь | `The AI provider could not answer this request. Please try again.` |
| 422 | `validation_error` | порожнє/задовге `message`, невірний `history` | деталі валідації |

```json
{
  "error": {
    "code": "too_many_requests",
    "message": "Too many AI requests. Try again in 42 seconds."
  }
}
```

Ліміт частоти:
- `AI_MAX_REQUESTS` (10) запитів на `AI_WINDOW_SECONDS` (60) секунд з однієї клієнтської IP
  (ковзне вікно, `SlidingWindowLimiter` з `app/ratelimit.py`, пам'ять процесу).
- При перевищенні — 429 з заголовком `Retry-After` (секунди до наступного дозволеного запиту).
- IP визначається так само, як для входу в адмінку. `X-Forwarded-For` враховується лише
  за `TRUST_PROXY=true`; тоді береться **остання** адреса в заголовку (її дописав проксі),
  а підроблені ліві адреси ігноруються. Ліміт входу в адмінку — окремий і не змінюється.
- Запити з некоректним тілом (422) квоту не витрачають.

Контекст із бази: на кожен запит сервер читає події, зали, сесії разом зі спікерами
(один JOIN) та оголошення — стала кількість запитів (5), без N+1 — і формує системний промпт
із назв сесій, часу в часовому поясі події, залів з локаціями, спікерів з біо та фото,
посилань `presentation_url` / `photos_url` і оголошень (з пріоритетом і часом).
Відсутні поля позначаються як `not recorded in the database`; модель зобов'язана прямо
казати, коли інформації немає, і не вигадувати розклад, зали, спікерів чи матеріали.
Ключі API й повні відповіді провайдера ніколи не повертаються клієнту.

## Ще не реалізовано
Завантаження файлів (лише посилання), кілька спікерів на сесію, переклади (uk/sk).
