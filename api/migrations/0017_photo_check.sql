-- Public photos are looked at by software first. `sensitive`: shown blurred until tapped. `held`: waiting for a person to decide, and hidden until then.
ALTER TABLE posts ADD COLUMN sensitive INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN held INTEGER NOT NULL DEFAULT 0;
