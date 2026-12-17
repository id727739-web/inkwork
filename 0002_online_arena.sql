ALTER TABLE inkwork_accounts ADD COLUMN arena_owner INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE chess_arena_rooms (
  room TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  game INTEGER NOT NULL,
  started_game INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  elapsed_ms INTEGER NOT NULL,
  paused INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
