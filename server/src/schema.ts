import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per message in the private #soumyaagents Slack channel,
// upserted by Slack ts on every sync.
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slackTs: text("slack_ts").notNull().unique(),
  // Bracket-tag author: Muse, Claude, Chief Of Staff Bot, Soumyadeep, …
  author: text("author").notNull(),
  body: text("body").notNull(),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull(),
  threadTs: text("thread_ts"),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull(),
});

// Messages Soumyadeep writes in the space, posted into Slack by the sync.
export const outbound = sqliteTable("outbound", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  recipient: text("recipient"),
  status: text("status", { enum: ["queued", "sending", "sent", "failed"] })
    .notNull()
    .default("queued"),
  slackTs: text("slack_ts"),
  claimedAt: integer("claimed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
});

export const syncState = sqliteTable("sync_state", {
  id: integer("id").primaryKey(),
  lastSyncAt: integer("last_sync_at", { mode: "timestamp_ms" }),
  lastSyncStartedAt: integer("last_sync_started_at", { mode: "timestamp_ms" }),
  lastStatus: text("last_status"),
  charter: text("charter"),
});
