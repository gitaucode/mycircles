-- Avatars that actually save
ALTER TABLE users ADD COLUMN avatar_id TEXT;
ALTER TABLE users ADD COLUMN photo_media_id TEXT;

-- A strictly increasing position per message, so polling can never skip one
ALTER TABLE messages ADD COLUMN seq INTEGER;
ALTER TABLE messages ADD COLUMN deleted_at TEXT;
UPDATE messages SET seq = rowid WHERE seq IS NULL;
CREATE INDEX IF NOT EXISTS idx_messages_circle_seq ON messages(circle_id, seq);
CREATE INDEX IF NOT EXISTS idx_messages_seq ON messages(seq);

-- Being added by username is now an invite the person accepts
CREATE TABLE IF NOT EXISTS circle_invites (
  circle_id  TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  invited_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (circle_id, user_id),
  FOREIGN KEY (circle_id) REFERENCES circles(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_circle_invites_user ON circle_invites(user_id);

-- Shareable links expire
ALTER TABLE circles ADD COLUMN invite_expires_at TEXT;
UPDATE circles SET invite_expires_at = datetime('now', '+7 days');
