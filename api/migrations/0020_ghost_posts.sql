-- Ghost posts: public posts that go away by themselves after a time their author picks.
ALTER TABLE posts ADD COLUMN ghost_hours INTEGER;
ALTER TABLE posts ADD COLUMN expires_at TEXT;
CREATE INDEX IF NOT EXISTS idx_posts_expiry ON posts(expires_at) WHERE expires_at IS NOT NULL;
