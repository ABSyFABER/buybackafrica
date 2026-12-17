-- Add uniting principle confirmation column for inclusive global membership:
-- "For anyone to be free anywhere, Africa must be defended."
ALTER TABLE accounts ADD COLUMN agrees_africa_must_be_defended INTEGER NOT NULL DEFAULT 1;
