-- Who you are inside one circle. Kept after leaving, so old messages never reveal the real profile.
CREATE TABLE IF NOT EXISTS circle_identities (
  circle_id      TEXT NOT NULL,
  user_id        TEXT NOT NULL,
  name           TEXT NOT NULL,
  initials       TEXT NOT NULL,
  gradient_index INTEGER NOT NULL DEFAULT 0,
  avatar_id      TEXT,
  photo_media_id TEXT,
  PRIMARY KEY (circle_id, user_id),
  FOREIGN KEY (circle_id) REFERENCES circles(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  circle_id  TEXT, -- where it happened, so the list can show the name you knew them by
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (blocker_id, blocked_id),
  FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Reports keep a copy of the message, in case it is deleted before anyone looks.
CREATE TABLE IF NOT EXISTS reports (
  id           TEXT PRIMARY KEY,
  reporter_id  TEXT NOT NULL,
  reported_id  TEXT NOT NULL,
  circle_id    TEXT NOT NULL,
  message_id   TEXT,
  reason       TEXT NOT NULL,
  message_text TEXT,
  status       TEXT NOT NULL DEFAULT 'open',
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);
