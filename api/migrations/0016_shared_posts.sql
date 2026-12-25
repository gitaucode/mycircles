-- A public post passed on to a circle. Only its id is kept, so what the circle sees is always the post itself, and it goes when the post goes.
ALTER TABLE messages ADD COLUMN shared_post TEXT;
