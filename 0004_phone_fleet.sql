CREATE TABLE inkwork_phone_devices (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  pairing_hash TEXT UNIQUE,
  pairing_expires INTEGER NOT NULL,
  credential_hash TEXT UNIQUE,
  last_seen INTEGER
);
--> statement-breakpoint
CREATE TABLE inkwork_phone_tasks (
  id TEXT PRIMARY KEY NOT NULL,
  device_id TEXT NOT NULL REFERENCES inkwork_phone_devices(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  value TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  acknowledged INTEGER,
  delivered INTEGER
);
--> statement-breakpoint
CREATE INDEX inkwork_phone_tasks_inbox ON inkwork_phone_tasks(device_id, acknowledged, created_at);
