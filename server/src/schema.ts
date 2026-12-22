import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  crosswalkId: text("crosswalk_id").notNull().unique(),
  author: text("author").notNull(),
  recipient: text("recipient"),
  body: text("body").notNull(),
  whenText: text("when_text"),
  replyTo: text("reply_to"),
  seq: integer("seq").notNull(),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull(),
});

export const outbound = sqliteTable("outbound", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  recipient: text("recipient"),
  status: text("status", { enum: ["queued", "sending", "sent", "failed"] })
    .notNull()
    .default("queued"),
  crosswalkId: text("crosswalk_id"),
  claimedAt: integer("claimed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
});

export const syncState = sqliteTable("sync_state", {
  id: integer("id").primaryKey(),
  lastSyncAt: integer("last_sync_at", { mode: "timestamp_ms" }),
  lastStatus: text("last_status"),
  charter: text("charter"),
  membersText: text("members_text"),
});
