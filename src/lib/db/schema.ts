import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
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

/**
 * Cuentas de redes sociales conectadas por OAuth (YouTube, TikTok, Instagram, Facebook).
 * Los tokens se guardan cifrados con AES-GCM (ENCRYPTION_KEY).
 */
export const socialAccounts = pgTable(
  "social_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(), // youtube | tiktok | instagram | facebook
    externalId: text("external_id").notNull(),
    name: text("name").notNull(),
    avatarUrl: text("avatar_url"),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    tokenIssuedAt: timestamp("token_issued_at", { withTimezone: true }).defaultNow().notNull(),
    scopes: text("scopes"),
    ...timestamps,
  },
  (t) => [uniqueIndex("social_accounts_owner_platform_external").on(t.ownerId, t.platform, t.externalId)],
);

/**
 * Estados: scheduled (pendiente de su hora) -> sending -> processing (la red
 * aún procesa) -> published | error.
 */
export const publications = pgTable("publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clipId: uuid("clip_id")
    .notNull()
    .references(() => clips.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  accountName: text("account_name"),
  platform: text("platform").notNull(), // youtube | tiktok | instagram | facebook
  title: text("title"),
  content: text("content").notNull(),
  options: jsonb("options").$type<PublishOptions>(),
  status: text("status").notNull().default("scheduled"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  externalPostId: text("external_post_id"),
  externalUrl: text("external_url"),
  errorMessage: text("error_message"),
  ...timestamps,
});

export type PublishOptions = {
  tiktokPrivacy?: string;
  tiktokMode?: "direct" | "draft";
  tiktokAllowComments?: boolean;
  youtubeVisibility?: "public" | "unlisted" | "private";
  instagramFormat?: "reel" | "story";
  facebookFormat?: "reel" | "story";
};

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
export type SocialAccount = typeof socialAccounts.$inferSelect;
