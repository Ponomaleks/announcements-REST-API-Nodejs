# REST API Дошки оголошень

REST API для дошки оголошень з JWT-автентифікацією, авторизацією та контролем доступу. Реалізовано в рамках курсового завдання магістратури.

## Загальний опис

Чистий JSON API без рендерингу HTML. Бекенд обслуговує клієнтів (React-застосунки, мобільні додатки тощо) через HTTP-запити.

Користувачі можуть публікувати, редагувати та видаляти власні оголошення. Анонімні відвідувачі бачать список оголошень і можуть переглядати деталі. Для створення оголошення потрібна реєстрація. Редагувати та видаляти можна лише власні оголошення.

Автентифікація — JWT з refresh токенами. Access token: 15 хвилин, refresh token: 7 днів. Token rotation для refresh токенів.

## Технологічний стек

| Технологія                     | Опис                            |
| ------------------------------ | ------------------------------- |
| Node.js                        | Середовище виконання            |
| Express 5                      | Веб-фреймворк                   |
| Prisma 7                       | ORM для бази даних (PostgreSQL) |
| Zod                            | Валідація вхідних даних         |
| bcrypt                         | Хешування паролів               |
| jsonwebtoken                   | JWT-автентифікація              |
| @asteasolutions/zod-to-openapi | Генерація OpenAPI документації  |
| swagger-ui-express             | Swagger UI                      |
| dotenv                         | Змінні середовища               |

## Встановлення

1. Встановіть залежності:

```bash
npm install
```

2. Створіть файл конфігурації:

```bash
cp .env.example .env
```

3. Налаштуйте `.env`:

```env
POSTGRES_USER=your_postgres_user
POSTGRES_PASSWORD=your_postgres_password
POSTGRES_DB=announcements
DB_PORT=5432
API_PORT=3000
JWT_SECRET=your-secret-key-at-least-256-bits-long
```

4. Запустіть проект (PostgreSQL + API) через Docker Compose:

```bash
docker compose up --build
```

Для розробки з hot reload замість цього використовуйте `docker compose watch`.

При старті контейнер `api` сам виконує `prisma generate` та `prisma migrate deploy`, тож окремо застосовувати міграції не потрібно.

5. Після зміни `schema.prisma` створіть нову міграцію з хоста (база доступна на `localhost:${DB_PORT}`):

```bash
npm run prisma:migrate -- --name <migration_name>
```

### Запуск без Docker (API на хості)

API можна запускати локально, а в Docker тримати лише PostgreSQL. Змінні з `.env` підвантажуються першим імпортом в `app.ts` (`import "dotenv/config"`).

```bash
npm install
docker compose up -d db        # або власний PostgreSQL на DB_HOST:DB_PORT
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Локально сервер слухає порт зі змінної `PORT` (за замовчуванням `3000`), а `API_PORT` використовується лише для прокидання порту в Docker Compose.

## Маршрути

### Auth

| Метод | Шлях             | Опис                          | Auth |
| ----- | ---------------- | ----------------------------- | ---- |
| POST  | `/auth/register` | Реєстрація користувача        | Ні   |
| POST  | `/auth/login`    | Вхід користувача              | Ні   |
| POST  | `/auth/refresh`  | Оновлення токенів             | Ні   |
| POST  | `/auth/logout`   | Вихід                         | Так   |
| GET   | `/auth/me`       | Профіль поточного користувача | Так  |

### Оголошення

| Метод  | Шлях                 | Опис                                      | Auth |
| ------ | -------------------- | ----------------------------------------- | ---- |
| GET    | `/announcements`     | Список з пагінацією, пошуком, сортуванням | Ні   |
| GET    | `/announcements/:id` | Деталі оголошення                         | Ні   |
| POST   | `/announcements`     | Створення оголошення                      | Так  |
| PATCH  | `/announcements/:id` | Часткове оновлення (власне)               | Так  |
| DELETE | `/announcements/:id` | Видалення (власне)                        | Так  |

## Параметри запитів

### GET /announcements

| Параметр | Тип   | Опис                                            |
| -------- | ----- | ----------------------------------------------- |
| `search` | query | Пошук по назві (нечутливий до регістру)         |
| `sort`   | query | `newest` (за замовчуванням) або `oldest`        |
| `page`   | query | Номер сторінки (число > 0), 10 записів/сторінка |

### POST /auth/register

| Поле       | Вимоги                                  |
| ---------- | --------------------------------------- |
| `username` | рядок, обов'язковий, 3–30 символів      |
| `email`    | email, обов'язковий                     |
| `password` | рядок, обов'язковий, мінімум 6 символів |
| `name`     | рядок, обов'язковий, мінімум 2 символи  |

### POST /announcements

| Поле          | Вимоги                                                 |
| ------------- | ------------------------------------------------------ |
| `title`       | рядок, обов'язковий, 5–50 символів                     |
| `description` | рядок, обов'язковий, мінімум 10 символів               |
| `price`       | число, обов'язкове, > 0                                |
| `category`    | рядок, обов'язковий: `sale`, `service`, `job`, `other` |

PATCH використовує ті ж правила валідації, але всі поля опціональні (хоча б одне має бути присутнє).

## Структура проекту

```
boilerplate/
├── prisma/
│   ├── schema.prisma
│   ├── client.ts             # єдиний екземпляр Prisma Client
│   ├── database-url.ts       # збирає DATABASE_URL з POSTGRES_* змінних
│   └── migrations/
├── src/
│   ├── controllers/
│   │   ├── auth.controller.ts
│   │   └── announcements.controller.ts
│   ├── docs/                 # OpenAPI-опис маршрутів
│   │   ├── auth.docs.ts
│   │   └── announcements.docs.ts
│   ├── middleware/
│   │   ├── authenticate.ts
│   │   └── validate.ts
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   └── announcements.routes.ts
│   ├── types/
│   │   └── express.d.ts      # req.user
│   ├── utils/
│   │   └── jwt.ts            # створення та перевірка JWT
│   ├── validators/
│   │   ├── auth.validator.ts
│   │   └── announcements.validator.ts
│   └── openapi.ts
├── app.ts
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── .env
├── package.json
├── tsconfig.json
├── prisma.config.ts
└── README.md
```

## Бойлерплейт

Мінімальний стартовий набір:

- `package.json` з усіма залежностями
- `tsconfig.json` з налаштуваннями TypeScript
- `src/openapi.ts` з ініціалізованим registry та `bearerAuth`
- `prisma/client.ts` з ініціалізованим Prisma Client (PostgreSQL через `@prisma/adapter-pg`)
- `prisma.config.ts` з конфігурацією Prisma
- `.env.example` з шаблоном змінних середовища

## Доступні скрипти

| Команда                   | Опис                                 |
| ------------------------- | ------------------------------------ |
| `npm run dev`             | Запуск з hot reload (`tsx --watch`)  |
| `npm start`               | Запуск у виробничому режимі          |
| `npm run prisma:migrate`  | Створення та застосування міграцій   |
| `npm run prisma:generate` | Генерація Prisma Client              |

## Документація API

Swagger UI доступний за адресою: http://localhost:3000/api-docs (у Docker порт — `API_PORT` з `.env`, локально — `PORT`)

## Формат відповідей

### GET /auth/me

Профіль поточного користувача повертається на верхньому рівні, без пароля:

```json
{
  "id": 1,
  "username": "john",
  "email": "john@example.com",
  "name": "John",
  "createdAt": "2026-12-06T03:10:26.015Z"
}
```

### Помилки

Усі помилки мають однаковий формат:

```json
{ "error": "Invalid credentials" }
```

Помилки валідації (400) містять ще й деталі від Zod:

```json
{
  "error": "Validation failed",
  "details": [{ "code": "too_small", "path": ["title"], "message": "..." }]
}
```

| Код | Коли                                                                     |
| --- | ------------------------------------------------------------------------ |
| 400 | Невалідне тіло, параметри чи query                                       |
| 401 | Немає токена, токен невалідний/прострочений, невірні облікові дані       |
| 403 | Спроба змінити чи видалити чуже оголошення (`Access denied`)             |
| 404 | Оголошення не знайдено або невідомий маршрут                             |
| 409 | `username` або `email` уже зайняті                                       |
| 500 | Внутрішня помилка сервера                                                |

## Prisma schema

Три моделі: `User`, `RefreshToken`, `Announcement`.

- `User` — `username` (унікальний), хешований `password`, `email` (унікальний), `name`, `createdAt`
- `RefreshToken` — `token` (унікальний), зв'язок з `User`
- `Announcement` — `title`, `description`, `price`, `category`, зв'язок з `User`, `createdAt`, `updatedAt`

## Ліцензія

ISC
