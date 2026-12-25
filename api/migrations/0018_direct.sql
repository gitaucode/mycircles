-- A private chat between two people. It is a circle of two underneath, so messages, photos and voice notes work the same,
-- but it is never listed, shared to, planned in or shown in a feed. `direct` says whose it is, so two people have one, not two.
ALTER TABLE circles ADD COLUMN direct TEXT;
ALTER TABLE circles ADD COLUMN asked_by TEXT; -- a request: this person wrote first and the other has not said yes
CREATE UNIQUE INDEX IF NOT EXISTS idx_circles_direct ON circles(direct) WHERE direct IS NOT NULL;
