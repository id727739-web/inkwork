CREATE TABLE inkwork_accounts (
  username TEXT PRIMARY KEY NOT NULL,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  wrapped_key TEXT NOT NULL
);
