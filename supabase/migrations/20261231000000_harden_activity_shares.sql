ALTER TABLE organizations ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE members ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

DROP POLICY IF EXISTS "Akses publik anggota kegiatan" ON activity_members;
DO $$
BEGIN
  IF to_regclass('public.app_meta') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Akses publik meta aplikasi" ON app_meta;
    REVOKE ALL ON app_meta FROM anon, authenticated;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION enforce_task_same_org()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM activities a WHERE a.id = NEW.activity_id AND a.organization_id = NEW.organization_id)
     OR NOT EXISTS (SELECT 1 FROM members m WHERE m.id = NEW.pic_id AND m.organization_id = NEW.organization_id) THEN
    RAISE EXCEPTION 'Kegiatan atau PIC bukan milik organisasi ini.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_task_same_org ON tasks;
CREATE TRIGGER trg_task_same_org BEFORE INSERT OR UPDATE OF activity_id, organization_id, pic_id ON tasks
FOR EACH ROW EXECUTE FUNCTION enforce_task_same_org();

ALTER TABLE activity_shares ADD COLUMN IF NOT EXISTS member_id UUID REFERENCES members(id) ON DELETE CASCADE;
ALTER TABLE activity_shares DROP CONSTRAINT IF EXISTS activity_shares_token_len;
ALTER TABLE activity_shares ADD CONSTRAINT activity_shares_token_len CHECK (length(token) >= 32) NOT VALID;

DROP POLICY IF EXISTS activity_shares_insert ON activity_shares;
CREATE POLICY activity_shares_insert ON activity_shares FOR INSERT TO authenticated WITH CHECK (
  has_org_role(organization_id, ARRAY['Admin', 'Lead'])
  AND EXISTS (SELECT 1 FROM activities a WHERE a.id = activity_shares.activity_id AND a.organization_id = activity_shares.organization_id)
  AND (member_id IS NULL OR EXISTS (SELECT 1 FROM members m WHERE m.id = activity_shares.member_id AND m.organization_id = activity_shares.organization_id))
);

DROP POLICY IF EXISTS activity_shares_update ON activity_shares;
CREATE POLICY activity_shares_update ON activity_shares FOR UPDATE TO authenticated
USING (has_org_role(organization_id, ARRAY['Admin', 'Lead']))
WITH CHECK (
  has_org_role(organization_id, ARRAY['Admin', 'Lead'])
  AND EXISTS (SELECT 1 FROM activities a WHERE a.id = activity_shares.activity_id AND a.organization_id = activity_shares.organization_id)
  AND (member_id IS NULL OR EXISTS (SELECT 1 FROM members m WHERE m.id = activity_shares.member_id AND m.organization_id = activity_shares.organization_id))
);

CREATE OR REPLACE FUNCTION get_shared_activity(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_share activity_shares%ROWTYPE;
  v_activity activities%ROWTYPE;
  v_member members%ROWTYPE;
  v_members JSONB;
  v_tasks JSONB;
BEGIN
  SELECT * INTO v_share FROM activity_shares
  WHERE token = p_token AND is_active AND (expires_at IS NULL OR expires_at > now());
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan tidak ditemukan, sudah dinonaktifkan, atau kedaluwarsa.');
  END IF;

  SELECT * INTO v_activity FROM activities
  WHERE id = v_share.activity_id AND organization_id = v_share.organization_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Kegiatan sudah dihapus atau tidak tersedia.');
  END IF;

  IF v_share.member_id IS NOT NULL THEN
    SELECT * INTO v_member FROM members
    WHERE id = v_share.member_id AND organization_id = v_share.organization_id AND deleted_at IS NULL AND is_active;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Anggota pemilik tautan ini sudah tidak aktif.');
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'title', t.title, 'description', coalesce(t.description, ''),
    'category', t.category, 'phase', t.phase, 'priority', t.priority, 'picId', t.pic_id,
    'startDate', t.start_date, 'deadline', t.deadline, 'status', t.status, 'progress', t.progress,
    'revisionNotes', coalesce(t.revision_notes, ''), 'completedAt', t.completed_at, 'updatedAt', t.updated_at,
    'canEdit', v_share.permission = 'edit' AND NOT v_activity.is_archived
               AND (v_share.member_id IS NULL OR t.pic_id = v_share.member_id)
  ) ORDER BY t.deadline, t.title), '[]'::jsonb)
  INTO v_tasks FROM tasks t
  WHERE t.activity_id = v_activity.id AND t.organization_id = v_share.organization_id
    AND t.deleted_at IS NULL AND NOT t.is_archived;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'role', m.role) ORDER BY m.name), '[]'::jsonb)
  INTO v_members FROM members m
  WHERE m.organization_id = v_share.organization_id AND (
    m.id = v_share.member_id OR EXISTS (
      SELECT 1 FROM tasks t WHERE t.pic_id = m.id AND t.activity_id = v_activity.id
        AND t.deleted_at IS NULL AND NOT t.is_archived));

  RETURN jsonb_build_object(
    'ok', true, 'permission', v_share.permission, 'expiresAt', v_share.expires_at,
    'memberId', v_share.member_id,
    'activity', jsonb_build_object('id', v_activity.id, 'name', v_activity.name,
      'description', coalesce(v_activity.description, ''),
      'startDate', v_activity.start_date, 'endDate', v_activity.end_date),
    'members', v_members, 'tasks', v_tasks);
END;
$$;

DROP FUNCTION IF EXISTS update_shared_task_progress(TEXT, UUID, TEXT, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION update_shared_task_progress(
  p_token TEXT, p_task_id UUID, p_status TEXT, p_progress INTEGER, p_expected_updated_at TIMESTAMPTZ
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_share activity_shares%ROWTYPE;
  v_task tasks%ROWTYPE;
  v_actor TEXT;
  v_progress INTEGER;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('Belum dikerjakan', 'Dikerjakan', 'Selesai') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Status tugas tidak valid.');
  END IF;

  SELECT * INTO v_share FROM activity_shares
  WHERE token = p_token AND is_active AND (expires_at IS NULL OR expires_at > now());
  IF NOT FOUND OR v_share.permission <> 'edit' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan tidak valid, kedaluwarsa, atau hanya lihat.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM activities a WHERE a.id = v_share.activity_id
      AND a.organization_id = v_share.organization_id AND a.deleted_at IS NULL AND NOT a.is_archived) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Kegiatan sudah diarsipkan atau dihapus.');
  END IF;

  IF v_share.member_id IS NOT NULL THEN
    SELECT name INTO v_actor FROM members WHERE id = v_share.member_id AND deleted_at IS NULL AND is_active;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Anggota pemilik tautan ini sudah tidak aktif.');
    END IF;
  END IF;

  SELECT * INTO v_task FROM tasks
  WHERE id = p_task_id AND activity_id = v_share.activity_id AND organization_id = v_share.organization_id
    AND deleted_at IS NULL AND NOT is_archived
  FOR UPDATE;
  IF NOT FOUND OR (v_share.member_id IS NOT NULL AND v_task.pic_id <> v_share.member_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tugas ini tidak bisa diubah lewat tautan Anda.');
  END IF;

  IF p_expected_updated_at IS NULL OR v_task.updated_at <> p_expected_updated_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tugas baru saja diubah orang lain. Muat ulang lalu coba lagi.');
  END IF;

  v_progress := CASE p_status
    WHEN 'Selesai' THEN 100
    WHEN 'Belum dikerjakan' THEN 0
    ELSE greatest(0, least(95, coalesce(p_progress, v_task.progress))) END;

  UPDATE tasks SET
    status = p_status,
    progress = v_progress,
    completed_at = CASE WHEN p_status = 'Selesai' THEN coalesce(v_task.completed_at, now()) END,
    review_status = CASE
      WHEN p_status = 'Selesai' AND v_task.status <> 'Selesai' THEN 'Menunggu review'
      WHEN p_status <> 'Selesai' AND v_task.review_status IN ('Menunggu review', 'Disetujui') THEN 'Belum diajukan'
      ELSE v_task.review_status END,
    updated_at = now()
  WHERE id = v_task.id
  RETURNING * INTO v_task;

  INSERT INTO activity_logs (organization_id, activity_id, task_id, actor_name, action, details)
  VALUES (v_share.organization_id, v_share.activity_id, v_task.id,
    coalesce(v_actor || ' (tautan)', 'Tautan Berbagi'), 'Ubah progres via tautan',
    v_task.title || ' (' || p_status || ', ' || v_progress || '%)');

  RETURN jsonb_build_object(
    'ok', true,
    'status', v_task.status,
    'progress', v_task.progress,
    'completedAt', v_task.completed_at,
    'reviewStatus', v_task.review_status,
    'updatedAt', v_task.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION get_shared_activity(TEXT), update_shared_task_progress(TEXT, UUID, TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_shared_activity(TEXT), update_shared_task_progress(TEXT, UUID, TEXT, INTEGER, TIMESTAMPTZ) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
