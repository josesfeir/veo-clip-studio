import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { EditState } from "@/lib/edit";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  fullName: text("full_name"),
  ...timestamps,
});

export const matches = pgTable("matches", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  competition: text("competition"),
  matchDate: timestamp("match_date", { withTimezone: true }),
  veoUrl: text("veo_url"),
  ...timestamps,
});

/**
 * Estados de un clip:
 * imported -> processed (exportado 9:16) -> approved | rejected -> published
 */
export const clips = pgTable("clips", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  description: text("description"),
  source: text("source").notNull().default("upload"), // upload | veo
  sourceUrl: text("source_url").notNull(),
  processedUrl: text("processed_url"),
  thumbnailUrl: text("thumbnail_url"),
  durationSeconds: doublePrecision("duration_seconds"),
  width: integer("width"),
  height: integer("height"),
  status: text("status").notNull().default("imported"),
  edit: jsonb("edit").$type<EditState>(),
  reviewNotes: text("review_notes"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  ...timestamps,
});

export const publications = pgTable("publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clipId: uuid("clip_id")
    .notNull()
    .references(() => clips.id, { onDelete: "cascade" }),
  integrationId: text("integration_id").notNull(),
  integrationName: text("integration_name"),
  platform: text("platform").notNull(), // tiktok | youtube | instagram | ...
  content: text("content").notNull(),
  status: text("status").notNull().default("pending"), // pending | scheduled | published | error
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  postizPostId: text("postiz_post_id"),
  errorMessage: text("error_message"),
  ...timestamps,
});

/** Sesión de navegador de Veo (cookies de Playwright), cifrada con AES-GCM. */
export const veoSessions = pgTable("veo_sessions", {
  ownerId: uuid("owner_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  email: text("email"),
  encryptedState: text("encrypted_state").notNull(),
  valid: boolean("valid").notNull().default(true),
  ...timestamps,
});

export type User = typeof users.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type Clip = typeof clips.$inferSelect;
export type Publication = typeof publications.$inferSelect;
