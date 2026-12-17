CREATE TABLE chess_player_presence (
  username TEXT PRIMARY KEY NOT NULL,
  seen_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE chess_friends (
  low TEXT NOT NULL,
  high TEXT NOT NULL,
  sender TEXT NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (low, high)
);
--> statement-breakpoint
CREATE INDEX chess_friends_high ON chess_friends(high);
--> statement-breakpoint
CREATE TABLE chess_player_games (
  id TEXT PRIMARY KEY NOT NULL,
  sender TEXT NOT NULL,
  recipient TEXT NOT NULL,
  white TEXT NOT NULL,
  black TEXT NOT NULL,
  state TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL,
  fen TEXT NOT NULL,
  history TEXT NOT NULL DEFAULT '[]',
  white_ms INTEGER NOT NULL,
  black_ms INTEGER NOT NULL,
  turn_at INTEGER NOT NULL DEFAULT 0,
  draw_offer TEXT,
  result TEXT,
  reason TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX chess_games_sender ON chess_player_games(sender, updated_at);
--> statement-breakpoint
CREATE INDEX chess_games_recipient ON chess_player_games(recipient, updated_at);
