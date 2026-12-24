-- Plans get a real time, so their camera can open and their photos can come out on their own.
ALTER TABLE plans ADD COLUMN created_by TEXT;
ALTER TABLE plans ADD COLUMN starts_at TEXT;
ALTER TABLE plans ADD COLUMN opens_at TEXT;
ALTER TABLE plans ADD COLUMN reveals_at TEXT;
ALTER TABLE plans ADD COLUMN needed INTEGER NOT NULL DEFAULT 2;
ALTER TABLE plans ADD COLUMN announced INTEGER NOT NULL DEFAULT 0; -- 1: camera open, 2: photos out
CREATE INDEX IF NOT EXISTS idx_plans_moments ON plans(announced, opens_at, reveals_at);

CREATE TABLE IF NOT EXISTS moment_photos (
  id         TEXT PRIMARY KEY,
  plan_id    TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  media_id   TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_moment_photos_plan ON moment_photos(plan_id, created_at);

CREATE TABLE IF NOT EXISTS moment_likes (
  photo_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  PRIMARY KEY (photo_id, user_id),
  FOREIGN KEY (photo_id) REFERENCES moment_photos(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

ALTER TABLE messages ADD COLUMN reply_to TEXT;
ALTER TABLE messages ADD COLUMN plan_id TEXT;
CREATE TABLE IF NOT EXISTS message_reactions (
  message_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  emoji      TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id),
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
