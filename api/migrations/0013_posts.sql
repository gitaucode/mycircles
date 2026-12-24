-- A post is a chat message someone also wanted on the feed. Photos and playable links get there by themselves; plain words need this.
-- Sharing one post with several circles sends one message to each, all with the same post_id, so nobody sees it twice.
ALTER TABLE messages ADD COLUMN post_id TEXT;
CREATE INDEX IF NOT EXISTS idx_messages_post ON messages(post_id) WHERE post_id IS NOT NULL;
