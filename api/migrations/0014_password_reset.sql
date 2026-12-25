-- Changing a password signs out every other phone and browser: logins made before this moment stop working.
ALTER TABLE users ADD COLUMN logins_from INTEGER NOT NULL DEFAULT 0;

-- The one code that can reset a password right now. Only a scrambled form of it is kept.
CREATE TABLE IF NOT EXISTS password_resets (
  user_id    TEXT PRIMARY KEY,
  code_hash  TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  tries      INTEGER NOT NULL DEFAULT 0,
  sent_at    INTEGER NOT NULL,
  day        TEXT NOT NULL,
  sent_today INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
