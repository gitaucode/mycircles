-- A star sign someone picked themselves. We never ask for a birthday.
ALTER TABLE users ADD COLUMN sign TEXT;
-- The owner can switch the daily card off for a circle.
ALTER TABLE circles ADD COLUMN stars_off INTEGER NOT NULL DEFAULT 0;
-- A daily card passed on to the chat. Which sign's stars to draw; the words are the message.
ALTER TABLE messages ADD COLUMN stars TEXT;
