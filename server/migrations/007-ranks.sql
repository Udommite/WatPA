-- Rank (ยศ) system: each temple defines ranks; a rank lists what its holders can do.
-- permissions: assets.read/write, finance.read/write, documents.read/write,
--   review (final finance check, edit any entry, dispose assets, see hidden assets, audit log),
--   treasurer_check (first-step finance check), admin (users, ranks, temple info, setup, deletes)
-- signer: which of the 3 finance signers a holder counts as (abbot / treasurer / delegate)
CREATE TABLE IF NOT EXISTS ranks(id uuid PRIMARY KEY,temple_id uuid NOT NULL REFERENCES temples(id),name text NOT NULL,description text NOT NULL DEFAULT '',permissions jsonb NOT NULL DEFAULT '[]',signer text CHECK(signer IN ('abbot','treasurer','delegate')),sort integer NOT NULL DEFAULT 0,UNIQUE(temple_id,name));
ALTER TABLE ranks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_scope ON ranks;
CREATE POLICY tenant_scope ON ranks USING (temple_id::text=current_setting('app.temple_id',true)) WITH CHECK (temple_id::text=current_setting('app.temple_id',true));
ALTER TABLE temple_memberships ADD COLUMN IF NOT EXISTS rank_id uuid REFERENCES ranks(id);

-- Convert existing members: one rank per distinct (name, permissions, signer) per temple.
DO $$ BEGIN
IF EXISTS (SELECT 1 FROM temple_memberships WHERE rank_id IS NULL) THEN
  CREATE TEMP TABLE m_map ON COMMIT DROP AS
  SELECT m.temple_id,m.user_id,
    CASE WHEN m.role IN ('super_admin','temple_admin') THEN 'ผู้ดูแลระบบ'
         WHEN m.role='abbot' THEN 'เจ้าอาวาส'
         WHEN m.role='viewer' THEN 'ผู้ชมทั้งหมด'
         WHEN m.role='guest' THEN 'รหัสกลาง'
         WHEN m.signer='treasurer' THEN 'ไวยาวัจกร'
         WHEN m.signer='delegate' THEN 'ผู้ได้รับมอบหมาย'
         ELSE 'ผู้บันทึกข้อมูล' END
    || CASE WHEN m.role NOT IN ('super_admin','temple_admin','abbot','viewer') THEN ' (' || COALESCE((SELECT string_agg(CASE x WHEN 'assets' THEN 'ทรัพย์สิน' WHEN 'finance' THEN 'บัญชี' ELSE 'เอกสาร' END, ', ' ORDER BY x) FROM jsonb_array_elements_text(m.modules) x),'') || ')' ELSE '' END name,
    CASE WHEN m.role IN ('super_admin','temple_admin') THEN '["assets.read","assets.write","finance.read","finance.write","documents.read","documents.write","review","treasurer_check","admin"]'::jsonb
         WHEN m.role='abbot' THEN '["assets.read","assets.write","finance.read","finance.write","documents.read","documents.write","review"]'::jsonb
         WHEN m.role='viewer' THEN '["assets.read","finance.read","documents.read"]'::jsonb
         WHEN m.role='guest' THEN COALESCE((SELECT jsonb_agg(x||'.read') FROM jsonb_array_elements_text(m.modules) x),'[]'::jsonb)
         ELSE COALESCE((SELECT jsonb_agg(x||s) FROM jsonb_array_elements_text(m.modules) x,(VALUES ('.read'),('.write')) v(s)),'[]'::jsonb)
              || CASE WHEN m.signer='treasurer' THEN '["treasurer_check"]'::jsonb ELSE '[]'::jsonb END END perms,
    CASE WHEN m.role='abbot' THEN 'abbot' WHEN m.role IN ('super_admin','temple_admin','viewer','guest') THEN NULL ELSE m.signer END signer
  FROM temple_memberships m WHERE m.rank_id IS NULL;
  INSERT INTO ranks(id,temple_id,name,permissions,signer,sort)
  SELECT gen_random_uuid(),temple_id,name,perms,signer,0 FROM (SELECT DISTINCT temple_id,name,perms,signer FROM m_map) d
  ON CONFLICT (temple_id,name) DO NOTHING;
  UPDATE temple_memberships m SET rank_id=(SELECT r.id FROM ranks r JOIN m_map x ON x.temple_id=r.temple_id AND x.name=r.name WHERE x.temple_id=m.temple_id AND x.user_id=m.user_id LIMIT 1)
  WHERE m.rank_id IS NULL;
END IF;
END $$;
