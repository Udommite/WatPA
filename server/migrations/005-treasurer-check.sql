-- Two-step checking: the treasurer (ไวยาวัจกร) checks first, the abbot checks last.
-- Any edit clears both checks so the entry is verified again from the start.
ALTER TABLE fin_entries ADD COLUMN IF NOT EXISTS treasurer_by uuid REFERENCES users(id);
ALTER TABLE fin_entries ADD COLUMN IF NOT EXISTS treasurer_at timestamptz;
