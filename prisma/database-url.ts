// Builds the PostgreSQL connection string from POSTGRES_* variables so the
// credentials live only in .env. DB_HOST/DB_PORT default to the host setup;
// docker-compose overrides them with db:5432 for the api container.
export function getDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const {
    POSTGRES_USER,
    POSTGRES_PASSWORD,
    POSTGRES_DB,
    DB_HOST = "localhost",
    DB_PORT = "5432",
  } = process.env;

  if (!POSTGRES_USER || !POSTGRES_PASSWORD || !POSTGRES_DB) {
    throw new Error(
      "Set POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB in .env",
    );
  }

  const user = encodeURIComponent(POSTGRES_USER);
  const password = encodeURIComponent(POSTGRES_PASSWORD);
  const database = encodeURIComponent(POSTGRES_DB);

  return `postgresql://${user}:${password}@${DB_HOST}:${DB_PORT}/${database}?schema=public`;
}
