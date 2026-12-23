-- Add member birthday (for automatic age calculation) and newsletter opt-in preferences
ALTER TABLE accounts ADD COLUMN birthday TEXT;
ALTER TABLE accounts ADD COLUMN newsletter_buybackafrica INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN newsletter_absyfaber INTEGER NOT NULL DEFAULT 0;
