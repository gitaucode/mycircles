-- Posts anyone in the app can see. Kept apart from circle messages, so a private one can never turn public by a slip in a query.
CREATE TABLE IF NOT EXISTS posts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  text       TEXT,
  media_id   TEXT,
  created_at TEXT NOT NULL,
  hidden     INTEGER NOT NULL DEFAULT 0, -- several people reported it: out of sight until someone looks
  checked    INTEGER NOT NULL DEFAULT 0, -- someone looked and kept it, so reports no longer hide it by themselves
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_posts_time ON posts(created_at, id);
CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id, created_at);

CREATE TABLE IF NOT EXISTS post_comments (
  id         TEXT PRIMARY KEY,
  post_id    TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  hidden     INTEGER NOT NULL DEFAULT 0,
  checked    INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_post_comments ON post_comments(post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_post_comments_user ON post_comments(user_id, created_at);

CREATE TABLE IF NOT EXISTS post_reactions (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  emoji   TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- A circle stays invisible to strangers unless its owner lists it. Listing shows its name, photo and size, never its people or messages.
ALTER TABLE circles ADD COLUMN listed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE circles ADD COLUMN about TEXT;
CREATE INDEX IF NOT EXISTS idx_circles_listed ON circles(listed) WHERE listed = 1;

CREATE TABLE IF NOT EXISTS circle_requests (
  circle_id  TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'waiting', -- or 'declined', which the person asking is never told
  created_at TEXT NOT NULL,
  PRIMARY KEY (circle_id, user_id),
  FOREIGN KEY (circle_id) REFERENCES circles(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

ALTER TABLE users ADD COLUMN findable INTEGER NOT NULL DEFAULT 1; -- shows up when someone searches a name
ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0; -- can answer reports

-- Reports can now be about something public. For those, circle_id is empty and message_id is the post, the comment or nothing.
ALTER TABLE reports ADD COLUMN kind TEXT NOT NULL DEFAULT 'message';
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_once ON reports(reporter_id, message_id) WHERE kind IN ('post', 'comment');
