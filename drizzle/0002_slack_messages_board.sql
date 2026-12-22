DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slack_ts TEXT NOT NULL UNIQUE,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  thread_ts TEXT,
  synced_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE outbound (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  recipient TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  slack_ts TEXT,
  claimed_at INTEGER,
  created_at INTEGER NOT NULL,
  sent_at INTEGER
);
--> statement-breakpoint
CREATE TABLE sync_state (
  id INTEGER PRIMARY KEY,
  last_sync_at INTEGER,
  last_sync_started_at INTEGER,
  last_status TEXT,
  charter TEXT
);
