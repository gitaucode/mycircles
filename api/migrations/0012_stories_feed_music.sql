-- Stories last a day and belong to the circles they were shared with.
-- kind: photo, text, or free ("I'm free tonight", which turns into a plan once enough people join).
CREATE TABLE IF NOT EXISTS stories (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  kind       TEXT NOT NULL,
  media_id   TEXT UNIQUE,
  text       TEXT,
  tone       INTEGER NOT NULL DEFAULT 0,
  date_label TEXT,
  time_label TEXT,
  starts_at  TEXT,
  opens_at   TEXT,
  reveals_at TEXT,
  needed     INTEGER,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_stories_expires ON stories(expires_at);

CREATE TABLE IF NOT EXISTS story_circles (
  story_id  TEXT NOT NULL,
  circle_id TEXT NOT NULL,
  plan_id   TEXT,
  PRIMARY KEY (story_id, circle_id),
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  FOREIGN KEY (circle_id) REFERENCES circles(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_story_circles_circle ON story_circles(circle_id);

CREATE TABLE IF NOT EXISTS story_views (
  story_id  TEXT NOT NULL,
  circle_id TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  PRIMARY KEY (story_id, user_id),
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS story_joins (
  story_id  TEXT NOT NULL,
  circle_id TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  PRIMARY KEY (story_id, circle_id, user_id),
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- A reply to a story is a chat message that remembers whose story it was, and its words if it had any.
ALTER TABLE messages ADD COLUMN story_by TEXT;
ALTER TABLE messages ADD COLUMN story_text TEXT;

-- One vote each, each week, for the circle's song of the week.
CREATE TABLE IF NOT EXISTS song_votes (
  circle_id TEXT NOT NULL,
  week      TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  url       TEXT NOT NULL,
  PRIMARY KEY (circle_id, week, user_id),
  FOREIGN KEY (circle_id) REFERENCES circles(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
