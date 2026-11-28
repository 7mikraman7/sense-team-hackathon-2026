# API контракт: Beyond the Agenda

Джерело істини: бекенд (`backend/`). Приклади нижче згенеровані з реальних відповідей запущеного сервера.
Якщо змінюються назви полів або endpoints, бекенд повідомляє команду і оновлює цей файл.

- Базова адреса (розробка): `http://localhost:8000`
- Swagger: `http://localhost:8000/docs`
- Формат: JSON, час у ISO 8601 з offset у часовому поясі події (`2027-05-12T09:00:00+02:00`).
  У тілах запитів час без offset вважається локальним часом події.
- Один запис: `{"data": {...}}`; список: `{"data": [...], "count": N}`
- Помилка: `{"error": {"code": "...", "message": "..."}}`

| HTTP | `code` | Коли |
|---|---|---|
| 401 | `unauthorized` | немає, недійсний або прострочений токен; невірний логін чи пароль |
| 404 | `not_found` | запису з таким id немає |
| 409 | `room_conflict` | зал уже зайнятий у цей час |
| 409 | `in_use` | не можна видалити запис, на який посилаються інші |
| 422 | `validation_error` | невірні або відсутні поля, `end_time` не пізніше за `start_time`, невідомі `room_id`/`speaker_id`/`event_id`, `date` не `YYYY-MM-DD` |

## Моделі

| Event | Room | Speaker | Session |
|---|---|---|---|
| `id` | `id` | `id` | `id` |
| `name` | `name` | `name` | `title` |
| `start_date` (`YYYY-MM-DD`) | `location` | `bio` | `description` |
| `end_date` | `event_id` | `photo_url` | `start_time`, `end_time` |
| `timezone` (IANA) | | | `room_id`, `speaker_id` (може бути `null`), `event_id` |
| `location` | | | `presentation_url`, `photos_url` (можуть бути `null`) |

## Публічні endpoints (без авторизації)

### GET /api/events/{id} (також `GET /api/events`)
```json
{
  "data": {
    "id": 1,
    "name": "TECH FORWARD",
    "start_date": "2027-05-12",
    "end_date": "2027-05-12",
    "timezone": "Europe/Prague",
    "location": "Technical University of Košice"
  }
}
```

### GET /api/sessions
Фільтри `event_id`, `room_id`, `date=YYYY-MM-DD` (день за часовим поясом події) комбінуються.
Сортування: за початком, потім за залом.
Приклад `GET /api/sessions?room_id=2&date=2027-05-12`:
```json
{
  "data": [
    {
      "id": 2,
      "title": "Breakout Session 1: AI in Education",
      "description": "Parallel breakout session.",
      "start_time": "2027-05-12T11:00:00+02:00",
      "end_time": "2027-05-12T12:00:00+02:00",
      "room_id": 2,
      "speaker_id": 2,
      "event_id": 1,
      "presentation_url": null,
      "photos_url": null
    }
  ],
  "count": 1
}
```

### GET /api/sessions/{id}
```json
{
  "data": {
    "id": 2,
    "title": "Breakout Session 1: AI in Education",
    "description": "Parallel breakout session.",
    "start_time": "2027-05-12T11:00:00+02:00",
    "end_time": "2027-05-12T12:00:00+02:00",
    "room_id": 2,
    "speaker_id": 2,
    "event_id": 1,
    "presentation_url": null,
    "photos_url": null
  }
}
```

### GET /api/sessions/now (Happening Now)
Сесії, де `start_time <= now < end_time`. Параметри: `event_id` (необов'язковий), `at` (ISO 8601, підміняє «зараз» для демо й тестів).
Приклад `GET /api/sessions/now?at=2027-05-12T11:30:00+02:00` (два паралельні брейкаути):
```json
{
  "data": [
    {
      "id": 2,
      "title": "Breakout Session 1: AI in Education",
      "description": "Parallel breakout session.",
      "start_time": "2027-05-12T11:00:00+02:00",
      "end_time": "2027-05-12T12:00:00+02:00",
      "room_id": 2,
      "speaker_id": 2,
      "event_id": 1,
      "presentation_url": null,
      "photos_url": null
    },
    {
      "id": 3,
      "title": "Breakout Session 2: Smart IoT",
      "description": "Parallel breakout session.",
      "start_time": "2027-05-12T11:00:00+02:00",
      "end_time": "2027-05-12T12:00:00+02:00",
      "room_id": 3,
      "speaker_id": 3,
      "event_id": 1,
      "presentation_url": null,
      "photos_url": null
    }
  ],
  "count": 2
}
```

### GET /api/rooms/{id} (також `GET /api/rooms?event_id=`)
```json
{
  "data": {
    "id": 1,
    "name": "BCT1 Aurel",
    "location": "BCT building",
    "event_id": 1
  }
}
```

### GET /api/speakers/{id} (також `GET /api/speakers`)
```json
{
  "data": {
    "id": 2,
    "name": "Test Speaker Two",
    "bio": "Test data: works on AI in education.",
    "photo_url": null
  }
}
```

## Обрані сесії

Користувач ідентифікується анонімним `user_id`, який фронтенд генерує один раз і зберігає в `localStorage`.

- `GET /api/favorites?user_id=` повертає список сесій (формат як у `/api/sessions`).
- `POST /api/favorites` з тілом `{"user_id": "abc-123", "session_id": 2}`. Статус 201, повторне додавання не помилка:
```json
{
  "data": {
    "user_id": "abc-123",
    "session_id": 2
  }
}
```
- `DELETE /api/favorites/{session_id}?user_id=`:
```json
{
  "data": {
    "user_id": "abc-123",
    "session_id": 4,
    "deleted": true
  }
}
```
- `GET /api/favorites/conflicts?user_id=` повертає пари обраних сесій, що перетинаються. Сесія, яка починається рівно тоді, коли інша закінчується, не конфлікт (тут обрано 2, 3 і 4, конфлікт лише між 2 і 3):
```json
{
  "data": [
    {
      "session_a": {
        "id": 2,
        "title": "Breakout Session 1: AI in Education",
        "description": "Parallel breakout session.",
        "start_time": "2027-05-12T11:00:00+02:00",
        "end_time": "2027-05-12T12:00:00+02:00",
        "room_id": 2,
        "speaker_id": 2,
        "event_id": 1,
        "presentation_url": null,
        "photos_url": null
      },
      "session_b": {
        "id": 3,
        "title": "Breakout Session 2: Smart IoT",
        "description": "Parallel breakout session.",
        "start_time": "2027-05-12T11:00:00+02:00",
        "end_time": "2027-05-12T12:00:00+02:00",
        "room_id": 3,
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

## Адмін-endpoints (JWT)

### POST /api/admin/login
Тіло: `{"username": "...", "password": "..."}`. Токен дійсний 12 годин.
```json
{
  "data": {
    "access_token": "eyJhbGciOi...",
    "token_type": "bearer",
    "expires_in": 43200
  }
}
```
Далі в усіх `/api/admin/*` запитах заголовок `Authorization: Bearer <access_token>`. Без нього або з простроченим токеном: 401, фронт має перенаправити на повторний вхід.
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

- Тіло запиту: усі поля моделі, крім `id` (див. таблицю моделей). `PUT` приймає повний об'єкт.
- `POST` повертає 201 і створений об'єкт з `id`, `PUT` повертає 200 і оновлений об'єкт, `DELETE` повертає 200 і `{"data": {"id": N, "deleted": true}}`.
- Презентації й фото: це поля сесії `presentation_url` і `photos_url` (посилання), окремої таблиці матеріалів немає.
- Видалення сесії також прибирає її з обраних.

Приклад створення сесії, `POST /api/admin/sessions`:
```json
{
  "title": "Workshop",
  "description": "Hands-on",
  "start_time": "2027-05-12T14:00:00+02:00",
  "end_time": "2027-05-12T15:00:00+02:00",
  "room_id": 1,
  "speaker_id": 1,
  "event_id": 1,
  "presentation_url": "https://example.com/slides.pdf",
  "photos_url": null
}
```
Відповідь (201):
```json
{
  "data": {
    "id": 5,
    "title": "Workshop",
    "description": "Hands-on",
    "start_time": "2027-05-12T14:00:00+02:00",
    "end_time": "2027-05-12T15:00:00+02:00",
    "room_id": 1,
    "speaker_id": 1,
    "event_id": 1,
    "presentation_url": "https://example.com/slides.pdf",
    "photos_url": null
  }
}
```
Видалення:
```json
{
  "data": {
    "id": 5,
    "deleted": true
  }
}
```

### Помилки
Зал зайнятий (409):
```json
{
  "error": {
    "code": "room_conflict",
    "message": "Room is already used by session 2 ('Breakout Session 1: AI in Education') at this time"
  }
}
```
Не можна видалити зал, на який є сесії (409):
```json
{
  "error": {
    "code": "in_use",
    "message": "Room is still referenced by 2 record(s)"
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

## Ще не реалізовано
Оголошення (announcements), завантаження файлів (лише посилання), кілька спікерів на сесію, переклади (uk/sk).
