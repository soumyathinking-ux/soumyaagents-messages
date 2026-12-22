DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  crosswalk_id TEXT NOT NULL UNIQUE,
  author TEXT NOT NULL,
  recipient TEXT,
  body TEXT NOT NULL,
  when_text TEXT,
  reply_to TEXT,
  seq INTEGER NOT NULL,
  synced_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE outbound (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  recipient TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  crosswalk_id TEXT,
  created_at INTEGER NOT NULL,
  sent_at INTEGER
);
--> statement-breakpoint
CREATE TABLE sync_state (
  id INTEGER PRIMARY KEY,
  last_sync_at INTEGER,
  last_status TEXT,
  charter TEXT,
  members_text TEXT
);
