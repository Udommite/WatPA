-- Loans (credit) and their repayments (debit); sent-report tracking for deadline reminders.
ALTER TABLE fin_categories ADD COLUMN IF NOT EXISTS kind text;
ALTER TABLE fin_categories DROP CONSTRAINT IF EXISTS fin_categories_kind_check;
ALTER TABLE fin_categories ADD CONSTRAINT fin_categories_kind_check CHECK(kind IS NULL OR kind IN ('loan','repay'));
UPDATE fin_categories SET kind='loan' WHERE kind IS NULL AND direction='in' AND name LIKE 'เงินยืม%';
UPDATE fin_categories SET kind='repay' WHERE kind IS NULL AND direction='out' AND name LIKE 'เงินคืน%';
ALTER TABLE fin_entries ADD COLUMN IF NOT EXISTS loan_entry_id uuid;
CREATE INDEX IF NOT EXISTS fin_entries_loan ON fin_entries(temple_id,loan_entry_id);

-- period is 'month:YYYY-MM' (month-end balance report) or 'year:YYYY' (yearly summary), Gregorian.
CREATE TABLE IF NOT EXISTS fin_reports_sent(temple_id uuid NOT NULL REFERENCES temples(id),period text NOT NULL,sent_by uuid NOT NULL REFERENCES users(id),sent_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(temple_id,period));
ALTER TABLE fin_reports_sent ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_scope ON fin_reports_sent;
CREATE POLICY tenant_scope ON fin_reports_sent USING (temple_id::text=current_setting('app.temple_id',true)) WITH CHECK (temple_id::text=current_setting('app.temple_id',true));
