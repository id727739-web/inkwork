CREATE TABLE handwriting_profiles (
  profile_key TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  envelope TEXT NOT NULL
);
