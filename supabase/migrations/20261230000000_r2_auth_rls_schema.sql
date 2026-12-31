CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS organization_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('Admin', 'Lead', 'Member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(100) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  avatar_color VARCHAR(20) DEFAULT '#3F3F46',
  is_active BOOLEAN NOT NULL DEFAULT true,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS activities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT check_activity_dates CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS activity_members (
  activity_id UUID NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  PRIMARY KEY (activity_id, member_id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  activity_id UUID NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  category VARCHAR(50) NOT NULL CHECK (category IN ('Desain', 'Publikasi', 'Dokumentasi', 'Administrasi', 'Lainnya')),
  phase VARCHAR(50) NOT NULL CHECK (phase IN ('Pra-acara', 'Hari-H', 'Pasca-acara')),
  priority VARCHAR(50) NOT NULL CHECK (priority IN ('Rendah', 'Sedang', 'Tinggi', 'Mendesak')),
  pic_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  start_date DATE NOT NULL,
  deadline DATE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Belum dikerjakan' CHECK (status IN ('Belum dikerjakan', 'Dikerjakan', 'Revisi', 'Selesai')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  review_status VARCHAR(50) NOT NULL DEFAULT 'Belum diajukan' CHECK (review_status IN ('Belum diajukan', 'Menunggu review', 'Disetujui', 'Perlu revisi')),
  revision_notes TEXT DEFAULT '',
  reference_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  result_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT check_task_dates CHECK (deadline >= start_date),
  CONSTRAINT check_task_completed_rules CHECK (
    status <> 'Selesai' OR (progress = 100 AND completed_at IS NOT NULL)
  ),
  CONSTRAINT check_task_revision_notes CHECK (
    (status <> 'Revisi' AND review_status <> 'Perlu revisi') OR length(trim(coalesce(revision_notes, ''))) > 0
  )
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES activities(id) ON DELETE SET NULL,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  actor_name VARCHAR(255) NOT NULL,
  action VARCHAR(100) NOT NULL,
  details TEXT NOT NULL,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_org_activity ON tasks(organization_id, activity_id);
CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks(deadline);
CREATE INDEX IF NOT EXISTS idx_logs_org_created ON activity_logs(organization_id, created_at DESC);

CREATE OR REPLACE FUNCTION is_org_member(org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members om
    WHERE om.organization_id = org_id AND om.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION has_org_role(org_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members om
    WHERE om.organization_id = org_id
      AND om.user_id = auth.uid()
      AND om.role = ANY(allowed_roles)
  );
$$;

CREATE OR REPLACE FUNCTION handle_new_organization()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    INSERT INTO organization_members (organization_id, user_id, role)
    VALUES (NEW.id, auth.uid(), 'Admin')
    ON CONFLICT (organization_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_organization_admin ON organizations;
CREATE TRIGGER trg_new_organization_admin
AFTER INSERT ON organizations
FOR EACH ROW EXECUTE FUNCTION handle_new_organization();

REVOKE ALL ON organizations, organization_members, members, activities, activity_members, tasks, activity_logs FROM anon;

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Akses publik organisasi" ON organizations;
DROP POLICY IF EXISTS "Akses publik anggota" ON members;
DROP POLICY IF EXISTS "Akses publik kegiatan" ON activities;
DROP POLICY IF EXISTS "Akses publik tugas" ON tasks;
DROP POLICY IF EXISTS "Akses publik log" ON activity_logs;

CREATE POLICY org_select ON organizations FOR SELECT TO authenticated USING (is_org_member(id));
CREATE POLICY org_insert ON organizations FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY org_update ON organizations FOR UPDATE TO authenticated USING (has_org_role(id, ARRAY['Admin'])) WITH CHECK (has_org_role(id, ARRAY['Admin']));
CREATE POLICY org_delete ON organizations FOR DELETE TO authenticated USING (has_org_role(id, ARRAY['Admin']));

CREATE POLICY om_select ON organization_members FOR SELECT TO authenticated USING (is_org_member(organization_id));
CREATE POLICY om_manage ON organization_members FOR ALL TO authenticated USING (has_org_role(organization_id, ARRAY['Admin'])) WITH CHECK (has_org_role(organization_id, ARRAY['Admin']));

CREATE POLICY members_select ON members FOR SELECT TO authenticated USING (is_org_member(organization_id));
CREATE POLICY members_manage ON members FOR ALL TO authenticated USING (has_org_role(organization_id, ARRAY['Admin', 'Lead'])) WITH CHECK (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

CREATE POLICY activities_select ON activities FOR SELECT TO authenticated USING (is_org_member(organization_id));
CREATE POLICY activities_manage ON activities FOR ALL TO authenticated USING (has_org_role(organization_id, ARRAY['Admin', 'Lead'])) WITH CHECK (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

CREATE POLICY am_select ON activity_members FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM activities a WHERE a.id = activity_id AND is_org_member(a.organization_id))
);
CREATE POLICY am_manage ON activity_members FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM activities a WHERE a.id = activity_id AND has_org_role(a.organization_id, ARRAY['Admin', 'Lead']))
) WITH CHECK (
  EXISTS (SELECT 1 FROM activities a WHERE a.id = activity_id AND has_org_role(a.organization_id, ARRAY['Admin', 'Lead']))
);

CREATE POLICY tasks_select ON tasks FOR SELECT TO authenticated USING (is_org_member(organization_id));
CREATE POLICY tasks_insert ON tasks FOR INSERT TO authenticated WITH CHECK (has_org_role(organization_id, ARRAY['Admin', 'Lead']));
CREATE POLICY tasks_update ON tasks FOR UPDATE TO authenticated USING (is_org_member(organization_id)) WITH CHECK (is_org_member(organization_id));
CREATE POLICY tasks_delete ON tasks FOR DELETE TO authenticated USING (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

CREATE POLICY logs_select ON activity_logs FOR SELECT TO authenticated USING (is_org_member(organization_id));
CREATE POLICY logs_insert ON activity_logs FOR INSERT TO authenticated WITH CHECK (is_org_member(organization_id));
CREATE POLICY logs_update ON activity_logs FOR UPDATE TO authenticated USING (has_org_role(organization_id, ARRAY['Admin'])) WITH CHECK (has_org_role(organization_id, ARRAY['Admin']));
