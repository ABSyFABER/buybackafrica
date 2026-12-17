-- Add member demographic fields (age, gender, occupation) and admin session table
ALTER TABLE accounts ADD COLUMN age INTEGER;
ALTER TABLE accounts ADD COLUMN gender TEXT;
ALTER TABLE accounts ADD COLUMN occupation TEXT;

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);
