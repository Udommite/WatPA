-- Roles, module access, extra asset fields, finance ledger and document archive.
ALTER TABLE temple_memberships DROP CONSTRAINT IF EXISTS temple_memberships_role_check;
ALTER TABLE temple_memberships ADD COLUMN IF NOT EXISTS modules jsonb NOT NULL DEFAULT '["assets","finance","documents"]';
ALTER TABLE temple_memberships ADD COLUMN IF NOT EXISTS signer text;
UPDATE temple_memberships SET modules='["assets"]', role='editor' WHERE role IN ('manager','staff');
UPDATE temple_memberships SET role='viewer' WHERE role='approver';
ALTER TABLE temple_memberships ADD CONSTRAINT temple_memberships_role_check CHECK(role IN ('super_admin','temple_admin','abbot','editor','viewer','guest'));

ALTER TABLE asset_types DROP CONSTRAINT IF EXISTS asset_types_id_check;
INSERT INTO asset_types VALUES('fixed_movable','สังหาริมทรัพย์ที่เคลื่อนที่ไม่ได้'),('supplies','วัสดุ') ON CONFLICT DO NOTHING;
UPDATE asset_types SET name_th='สังหาริมทรัพย์ที่เคลื่อนที่ได้' WHERE id='movable';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS size text NOT NULL DEFAULT 'small';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS show_in_form boolean NOT NULL DEFAULT true;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS disposal_reason text;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS disposal_date date;
UPDATE assets SET status='repair' WHERE status='review';
UPDATE records SET data=jsonb_set(data,'{status}','"repair"') WHERE kind='asset' AND data->>'status'='review';

-- Finance ledger. Money values use numeric(14,2); entries are never deleted.
CREATE TABLE IF NOT EXISTS fin_accounts(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),kind text NOT NULL CHECK(kind IN ('cash','bank')),name text NOT NULL,bank_name text NOT NULL DEFAULT '',account_no text NOT NULL DEFAULT '',opening_balance numeric(14,2) NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT true,UNIQUE(temple_id,id));
CREATE TABLE IF NOT EXISTS fin_categories(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),direction text NOT NULL CHECK(direction IN ('in','out')),name text NOT NULL,active boolean NOT NULL DEFAULT true,UNIQUE(temple_id,id),UNIQUE(temple_id,direction,name));
CREATE TABLE IF NOT EXISTS fin_entries(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),account_id uuid NOT NULL,direction text NOT NULL CHECK(direction IN ('in','out')),entry_date date NOT NULL,category_id uuid NOT NULL,detail text NOT NULL,amount numeric(14,2) NOT NULL CHECK(amount>0),receipt_kind text NOT NULL CHECK(receipt_kind IN ('receipt','invoice','voucher')),receipt_no text NOT NULL DEFAULT '',needs_signatures boolean NOT NULL DEFAULT false,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified')),verified_by uuid REFERENCES users(id),verified_at timestamptz,verify_note text NOT NULL DEFAULT '',edited boolean NOT NULL DEFAULT false,created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),updated_by uuid NOT NULL REFERENCES users(id),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(temple_id,id),FOREIGN KEY(temple_id,account_id) REFERENCES fin_accounts(temple_id,id),FOREIGN KEY(temple_id,category_id) REFERENCES fin_categories(temple_id,id));
CREATE INDEX IF NOT EXISTS fin_entries_date ON fin_entries(temple_id,entry_date);
CREATE TABLE IF NOT EXISTS fin_history(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),entry_id uuid NOT NULL,user_id uuid NOT NULL REFERENCES users(id),action text NOT NULL,note text NOT NULL DEFAULT '',before_data jsonb,after_data jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS fin_history_entry ON fin_history(temple_id,entry_id,created_at);
CREATE TABLE IF NOT EXISTS fin_signatures(temple_id uuid NOT NULL REFERENCES temples(id),entry_id uuid NOT NULL,user_id uuid NOT NULL REFERENCES users(id),signer text NOT NULL,signed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(entry_id,signer));
CREATE TABLE IF NOT EXISTS fin_counters(temple_id uuid NOT NULL REFERENCES temples(id),year integer NOT NULL,last integer NOT NULL,PRIMARY KEY(temple_id,year));
CREATE TABLE IF NOT EXISTS stored_files(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),owner_kind text NOT NULL CHECK(owner_kind IN ('fin_entry','fin_statement','archive')),owner_id uuid,name text NOT NULL,mime text NOT NULL,bytes integer NOT NULL,created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS stored_files_owner ON stored_files(temple_id,owner_kind,owner_id);
CREATE TABLE IF NOT EXISTS fin_statements(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),account_id uuid NOT NULL,month text NOT NULL CHECK(month ~ '^\d{4}-\d{2}$'),file_id uuid NOT NULL REFERENCES stored_files(id),closing_balance numeric(14,2),created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(temple_id,account_id) REFERENCES fin_accounts(temple_id,id));
CREATE TABLE IF NOT EXISTS archive_docs(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),year integer NOT NULL,title text NOT NULL,note text NOT NULL DEFAULT '',file_id uuid NOT NULL REFERENCES stored_files(id),created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS archive_year ON archive_docs(temple_id,year);
DO $$ DECLARE tab text; BEGIN
FOREACH tab IN ARRAY ARRAY['fin_accounts','fin_categories','fin_entries','fin_history','fin_signatures','fin_counters','stored_files','fin_statements','archive_docs'] LOOP
EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tab);
EXECUTE format('DROP POLICY IF EXISTS tenant_scope ON %I',tab);
EXECUTE format('CREATE POLICY tenant_scope ON %I USING (temple_id::text=current_setting(''app.temple_id'',true)) WITH CHECK (temple_id::text=current_setting(''app.temple_id'',true))',tab);
END LOOP; END $$;
