// Crea o actualiza las tablas al arrancar el contenedor (antes de `next start`).
// Es idempotente: se puede ejecutar las veces que haga falta, con la base
// vacía o con tablas de versiones anteriores. Si no hay DATABASE_URL, no hace nada.
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL no definida: se omite la migración");
  process.exit(0);
}

const sql = new pg.Client({ connectionString: url });
await sql.connect().catch((err) => {
  console.error("[migrate] No se pudo conectar a la base de datos:", err.message ?? err);
  process.exit(1);
});

const statements = [
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "email" text NOT NULL,
    "password_hash" text NOT NULL,
    "full_name" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "users_email_unique" UNIQUE("email")
  )`,
  `CREATE TABLE IF NOT EXISTS "matches" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
    "name" text NOT NULL,
    "competition" text,
    "match_date" timestamp with time zone,
    "veo_url" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "clips" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
    "match_id" uuid REFERENCES "matches"("id") ON DELETE set null,
    "title" text NOT NULL,
    "description" text,
    "source" text DEFAULT 'upload' NOT NULL,
    "source_url" text NOT NULL,
    "processed_url" text,
    "thumbnail_url" text,
    "duration_seconds" double precision,
    "width" integer,
    "height" integer,
    "status" text DEFAULT 'imported' NOT NULL,
    "edit" jsonb,
    "review_notes" text,
    "approved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "social_accounts" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
    "platform" text NOT NULL,
    "external_id" text NOT NULL,
    "name" text NOT NULL,
    "avatar_url" text,
    "access_token" text NOT NULL,
    "refresh_token" text,
    "expires_at" timestamp with time zone,
    "token_issued_at" timestamp with time zone DEFAULT now() NOT NULL,
    "scopes" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "social_accounts_owner_platform_external"
    ON "social_accounts" ("owner_id", "platform", "external_id")`,
  `CREATE TABLE IF NOT EXISTS "publications" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
    "clip_id" uuid NOT NULL REFERENCES "clips"("id") ON DELETE cascade,
    "account_id" text NOT NULL,
    "account_name" text,
    "platform" text NOT NULL,
    "title" text,
    "content" text NOT NULL,
    "options" jsonb,
    "status" text DEFAULT 'scheduled' NOT NULL,
    "scheduled_at" timestamp with time zone,
    "external_post_id" text,
    "external_url" text,
    "error_message" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  // Versión anterior (con Postiz): renombra columnas y añade las nuevas.
  `DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='publications' AND column_name='integration_id') THEN
      ALTER TABLE "publications" RENAME COLUMN "integration_id" TO "account_id";
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='publications' AND column_name='integration_name') THEN
      ALTER TABLE "publications" RENAME COLUMN "integration_name" TO "account_name";
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='publications' AND column_name='postiz_post_id') THEN
      ALTER TABLE "publications" RENAME COLUMN "postiz_post_id" TO "external_post_id";
    END IF;
  END $$`,
  `ALTER TABLE "publications" ADD COLUMN IF NOT EXISTS "title" text`,
  `ALTER TABLE "publications" ADD COLUMN IF NOT EXISTS "options" jsonb`,
  `ALTER TABLE "publications" ADD COLUMN IF NOT EXISTS "external_url" text`,
  `ALTER TABLE "publications" ALTER COLUMN "status" SET DEFAULT 'scheduled'`,
  `CREATE TABLE IF NOT EXISTS "veo_sessions" (
    "owner_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
    "email" text,
    "encrypted_state" text NOT NULL,
    "valid" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
];

try {
  for (const statement of statements) await sql.query(statement);
  console.log(`[migrate] Base de datos al día (${statements.length} pasos)`);
} catch (err) {
  console.error("[migrate] Error migrando la base de datos:", err.message ?? err);
  process.exit(1);
} finally {
  await sql.end().catch(() => {});
}
