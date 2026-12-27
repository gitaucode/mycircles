-- A repost is a post that points at another. With words of its own it is a full post; without, it lives and dies with the original.
ALTER TABLE posts ADD COLUMN repost_of TEXT;
CREATE INDEX IF NOT EXISTS idx_posts_repost ON posts(repost_of, user_id);
-- May people without an account open your public posts from a link?
ALTER TABLE users ADD COLUMN outside INTEGER NOT NULL DEFAULT 1;
