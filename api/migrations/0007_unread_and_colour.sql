-- How far each member has read, for unread counts. Existing members start caught up.
ALTER TABLE circle_members ADD COLUMN last_read_seq INTEGER NOT NULL DEFAULT 0;
UPDATE circle_members SET last_read_seq = (SELECT COALESCE(MAX(seq), 0) FROM messages);
