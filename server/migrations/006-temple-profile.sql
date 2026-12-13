-- General information about the temple, edited by the admin: address, phone, abbot, treasurer.
ALTER TABLE temples ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}';
