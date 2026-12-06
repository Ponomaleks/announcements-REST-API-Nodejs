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
| helmet                         | Безпечні HTTP-заголовки         |
| cors                           | CORS з білим списком origin     |
| express-rate-limit             | Ліміт запитів на `/auth`        |
| pino, pino-http, pino-pretty   | Логування                       |
| multer                         | Прийом файлів (multipart)       |
| cloudinary                     | Зберігання фото оголошень       |
| node-cron                      | Щоденна очистка фото-сиріт      |
| Vitest, supertest              | Unit- та integration-тести      |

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
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
NODE_ENV=development
# LOG_LEVEL=info
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
# CLOUDINARY_FOLDER=announcements
# CLEANUP_CRON=0 3 * * *
```

| Змінна              | Обов'язкова | Опис                                                                                     |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| `ALLOWED_ORIGINS`   | так         | Origin через кому, яким дозволено CORS. Порожній список — браузерні запити отримають 403 |
| `NODE_ENV`          | ні          | `production` — JSON-логи; інше значення або відсутність — dev (pino-pretty)              |
| `LOG_LEVEL`         | ні          | Рівень логів; за замовчуванням `debug` у dev і `info` у production                       |
| `CLOUDINARY_*`      | для фото    | Ключі Cloudinary. Без них API працює, але запит з фото поверне 500                       |
| `CLOUDINARY_FOLDER` | ні          | Папка на Cloudinary, за замовчуванням `announcements`. Окрема папка на кожне середовище  |
| `CLEANUP_CRON`      | ні          | Вмикає очистку фото-сиріт і задає розклад (cron, Europe/Kyiv), напр. `0 3 * * *`. Порожньо — вимкнено |

`http://localhost:3000` в `ALLOWED_ORIGINS` потрібен самому Swagger UI. Якщо API працює на іншому порту (`API_PORT` / `PORT` ≠ `3000`), змініть і `ALLOWED_ORIGINS`, і `servers` в `src/openapi.ts`.

4. Запустіть проект (PostgreSQL + API) через Docker Compose:

```bash
docker compose up --build
```

Для розробки з hot reload замість цього використовуйте `docker compose watch`.

При старті контейнер `api` сам виконує `prisma generate` та `prisma migrate deploy`, тож окремо застосовувати міграції не потрібно.

5. Після зміни `schema.prisma` створіть нову міграцію з хоста (база доступна на `localhost:${DB_PORT}`):

```bash
npm run prisma:migrate -- --name <migration_name>
npm run prisma:generate
```

Prisma 7 не генерує клієнт під час `migrate dev`, тому `prisma:generate` потрібен окремо (для `tsc`, тестів і локального запуску).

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

| `image`       | файл, необов'язковий: лише `image/*`, до 5 МБ          |

Тіло приймається як `application/json` або як `multipart/form-data` (обов'язково, якщо є фото). У multipart усі поля — рядки, тому `price` приводиться до числа.

PATCH використовує ті ж правила валідації, але всі поля опціональні (хоча б одне має бути присутнє; фото рахується як поле).

## Безпека

- **helmet** — безпечні HTTP-заголовки (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options` тощо), без `X-Powered-By`.
- **CORS** — дозволені лише origin з `ALLOWED_ORIGINS`; методи `GET`, `POST`, `PATCH`, `DELETE`; заголовки `Content-Type`, `Authorization`. Запити без заголовка `Origin` (curl, Postman, server-to-server) дозволені. Інший origin → `403 { "error": "Not allowed by CORS" }`.
- **Rate limiting** — усі маршрути `/auth/*`: 10 запитів за 15 хвилин з одного IP, далі `429 { "error": "Too many requests, please try again later" }`. Лічильники зберігаються в пам'яті процесу.

## Логування

Логи пише [pino](https://getpino.io); кожен HTTP-запит логує `pino-http` (метод, URL, статус, час відповіді).

- Development (`NODE_ENV` ≠ `production`): читабельний вивід через `pino-pretty`.
- Production (`NODE_ENV=production`): JSON-рядки для зовнішніх систем (Datadog, Grafana, ELK). `pino-pretty` — dev-залежність і в production не потрібен.
- Рівні: 2xx/3xx — `info`, 4xx — `warn`, 5xx — `error` зі стеком.
- Події: реєстрація, вхід, невдалий вхід (з `reason`), створення оголошення, завантаження фото. Вони пишуться через `req.log`, тому мають той самий `req.id`, що й рядок запиту.
- Заголовки `authorization` і `cookie` у логи не потрапляють.

## Фото оголошень

Фото приймається в полі `image` (`multipart/form-data`) у `POST /announcements` і `PATCH /announcements/:id`. Multer тимчасово зберігає файл у `uploads/`, після чого він завантажується на Cloudinary і видаляється з диска. У БД зберігається лише URL (`imageUrl`, `null`, якщо фото немає).

```bash
curl -X POST http://localhost:3000/announcements \
  -H "Authorization: Bearer <accessToken>" \
  -F title="Продам велосипед" \
  -F description="Майже новий, катався двічі" \
  -F price=5000 \
  -F category=sale \
  -F image=@./bike.jpg
```

Помилки файлу (не зображення, більше 5 МБ, поле з іншою назвою) → `400 { "error": "..." }`.

При заміні фото через PATCH і при видаленні оголошення старе фото видаляється з Cloudinary — після запису в БД і вже після відповіді клієнту. Помилка видалення не впливає на відповідь, а лише пишеться в лог.

### Очистка фото-сиріт

Фото може залишитися на Cloudinary без запису в БД («сирота»): наприклад, якщо Cloudinary був недоступний під час видалення або процес зупинився одразу після відповіді. Їх прибирає задача `node-cron`. Вона **вимкнена за замовчуванням**, бо видаляє файли з Cloudinary: щоб увімкнути, задайте розклад у `CLEANUP_CRON` (наприклад, `0 3 * * *` — щодня о 03:00 за Києвом). Задача запускається лише за розкладом, не при старті сервера. Кожен запуск:

1. бере всі фото з папки `CLOUDINARY_FOLDER` на Cloudinary і всі `imageUrl` з БД;
2. видаляє фото, яких немає в БД і які старші за 1 годину (свіжі можуть належати запиту, що ще зберігає запис).

Задача нічого не видаляє, якщо хоч один `imageUrl` у БД не вдалося розібрати, або якщо в БД немає жодного фото, а в папці є старі (наприклад, після `migrate reset` чи при спільній папці з іншим середовищем). Тому папка `CLOUDINARY_FOLDER` має належати лише одній БД.

Задача не планується, якщо `CLEANUP_CRON` порожній, не задані `CLOUDINARY_*` або вираз невалідний — причину видно в лозі при старті. Під Vitest cron не стартує.

## Тести

Vitest + supertest:

- `tests/auth.test.ts` — unit-тести JWT і bcrypt, integration-тести `POST /auth/register` (201) і `POST /auth/login` з невірним паролем (401);
- `tests/cleanup.test.ts` — unit-тести пошуку фото-сиріт і розбору `public_id` з URL Cloudinary (без БД і Cloudinary).

Integration-тести працюють з реальною БД з `.env`, тому спершу запустіть PostgreSQL і застосуйте міграції:

```bash
docker compose up -d db
npx prisma migrate deploy
npm test -- --run
```

Запускайте з кореня проєкту (там лежить `.env`). Тести створюють користувачів з унікальними іменами і видаляють їх після себе. Під Vitest сервер не стартує (`app.listen` пропускається), а логи вимкнені (`LOG_LEVEL=silent`).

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
│   ├── jobs/
│   │   ├── cleanup-orphan-images.ts  # cron-задача очистки фото-сиріт
│   │   └── orphans.ts        # чиста логіка пошуку сиріт
│   ├── middleware/
│   │   ├── authenticate.ts
│   │   ├── upload.ts         # multer: прийом фото, прибирання тимчасових файлів
│   │   └── validate.ts
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   └── announcements.routes.ts
│   ├── types/
│   │   └── express.d.ts      # req.user
│   ├── utils/
│   │   ├── cloudinary.ts     # завантаження і видалення фото на Cloudinary
│   │   └── jwt.ts            # створення та перевірка JWT
│   ├── validators/
│   │   ├── auth.validator.ts
│   │   └── announcements.validator.ts
│   ├── logger.ts             # pino-логер
│   └── openapi.ts
├── tests/
│   ├── auth.test.ts
│   └── cleanup.test.ts
├── uploads/                  # тимчасові файли multer (не в git)
├── app.ts
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── .env
├── package.json
├── tsconfig.json
├── prisma.config.ts
├── vitest.config.ts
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

| Команда                   | Опис                                  |
| ------------------------- | ------------------------------------- |
| `npm run dev`             | Запуск з hot reload (`tsx --watch`)   |
| `npm start`               | Запуск без hot reload                 |
| `npm run prisma:migrate`  | Створення та застосування міграцій    |
| `npm run prisma:generate` | Генерація Prisma Client               |
| `npm test`                | Тести Vitest (`-- --run` — без watch) |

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

| Код | Коли                                                                                     |
| --- | ---------------------------------------------------------------------------------------- |
| 400 | Невалідне тіло, параметри чи query; невалідний файл                                      |
| 401 | Немає токена, токен невалідний/прострочений, невірні облікові дані                       |
| 403 | Чуже оголошення (`Access denied`); origin не з `ALLOWED_ORIGINS` (`Not allowed by CORS`) |
| 404 | Оголошення не знайдено або невідомий маршрут                                             |
| 409 | `username` або `email` уже зайняті                                                       |
| 429 | Перевищено ліміт запитів до `/auth/*`                                                    |
| 500 | Внутрішня помилка сервера                                                                |

## Prisma schema

Три моделі: `User`, `RefreshToken`, `Announcement`.

- `User` — `username` (унікальний), хешований `password`, `email` (унікальний), `name`, `createdAt`
- `RefreshToken` — `token` (унікальний), зв'язок з `User`
- `Announcement` — `title`, `description`, `price`, `category`, `imageUrl` (URL фото на Cloudinary або `null`), зв'язок з `User`, `createdAt`, `updatedAt`

## Ліцензія

ISC
