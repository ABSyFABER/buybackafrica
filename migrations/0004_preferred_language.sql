-- Store the member's signup language (en, fr, sw, de, it) for localized confirmation emails
ALTER TABLE accounts ADD COLUMN preferred_language TEXT NOT NULL DEFAULT 'en';
