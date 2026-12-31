CREATE TABLE IF NOT EXISTS activity_shares (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  activity_id UUID NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  permission TEXT NOT NULL CHECK (permission IN ('view', 'edit')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_activity_shares_token ON activity_shares(token);
CREATE INDEX IF NOT EXISTS idx_activity_shares_activity ON activity_shares(activity_id);

REVOKE ALL ON activity_shares FROM anon;
ALTER TABLE activity_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS activity_shares_select ON activity_shares;
CREATE POLICY activity_shares_select ON activity_shares
FOR SELECT TO authenticated
USING (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

DROP POLICY IF EXISTS activity_shares_insert ON activity_shares;
CREATE POLICY activity_shares_insert ON activity_shares
FOR INSERT TO authenticated
WITH CHECK (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

DROP POLICY IF EXISTS activity_shares_update ON activity_shares;
CREATE POLICY activity_shares_update ON activity_shares
FOR UPDATE TO authenticated
USING (has_org_role(organization_id, ARRAY['Admin', 'Lead']))
WITH CHECK (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

DROP POLICY IF EXISTS activity_shares_delete ON activity_shares;
CREATE POLICY activity_shares_delete ON activity_shares
FOR DELETE TO authenticated
USING (has_org_role(organization_id, ARRAY['Admin', 'Lead']));

CREATE OR REPLACE FUNCTION get_shared_activity(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_share activity_shares%ROWTYPE;
  v_activity RECORD;
  v_members JSONB;
  v_tasks JSONB;
BEGIN
  SELECT * INTO v_share
  FROM activity_shares
  WHERE token = p_token
    AND is_active = true
    AND (expires_at IS NULL OR expires_at > now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan tidak ditemukan, sudah dinonaktifkan, atau kedaluwarsa.');
  END IF;

  SELECT id, name, description, start_date, end_date
  INTO v_activity
  FROM activities
  WHERE id = v_share.activity_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Kegiatan sudah dihapus atau tidak tersedia.');
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'name', m.name,
    'role', m.role
  ) ORDER BY m.name), '[]'::jsonb)
  INTO v_members
  FROM members m
  WHERE m.organization_id = v_share.organization_id
    AND m.deleted_at IS NULL;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'title', t.title,
    'description', coalesce(t.description, ''),
    'category', t.category,
    'phase', t.phase,
    'priority', t.priority,
    'picId', t.pic_id,
    'startDate', t.start_date,
    'deadline', t.deadline,
    'status', t.status,
    'progress', t.progress,
    'revisionNotes', coalesce(t.revision_notes, ''),
    'completedAt', t.completed_at,
    'updatedAt', t.updated_at
  ) ORDER BY t.deadline ASC, t.title ASC), '[]'::jsonb)
  INTO v_tasks
  FROM tasks t
  WHERE t.activity_id = v_share.activity_id
    AND t.deleted_at IS NULL
    AND t.is_archived = false;

  RETURN jsonb_build_object(
    'ok', true,
    'permission', v_share.permission,
    'expiresAt', v_share.expires_at,
    'activity', jsonb_build_object(
      'id', v_activity.id,
      'name', v_activity.name,
      'description', coalesce(v_activity.description, ''),
      'startDate', v_activity.start_date,
      'endDate', v_activity.end_date
    ),
    'members', v_members,
    'tasks', v_tasks
  );
END;
$$;

CREATE OR REPLACE FUNCTION update_shared_task_progress(
  p_token TEXT,
  p_task_id UUID,
  p_status TEXT,
  p_progress INTEGER,
  p_revision_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_share activity_shares%ROWTYPE;
  v_task tasks%ROWTYPE;
  v_progress INTEGER;
  v_completed TIMESTAMPTZ;
  v_notes TEXT;
BEGIN
  IF p_status NOT IN ('Belum dikerjakan', 'Dikerjakan', 'Revisi', 'Selesai') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Status tugas tidak valid.');
  END IF;

  SELECT * INTO v_share
  FROM activity_shares
  WHERE token = p_token
    AND is_active = true
    AND (expires_at IS NULL OR expires_at > now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan tidak valid atau sudah kedaluwarsa.');
  END IF;

  IF v_share.permission <> 'edit' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan ini hanya memiliki izin lihat.');
  END IF;

  SELECT * INTO v_task
  FROM tasks
  WHERE id = p_task_id
    AND activity_id = v_share.activity_id
    AND deleted_at IS NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tugas tidak ditemukan pada kegiatan ini.');
  END IF;

  v_progress := greatest(0, least(100, coalesce(p_progress, v_task.progress)));
  v_notes := trim(coalesce(p_revision_notes, ''));

  IF p_status = 'Selesai' THEN
    v_progress := 100;
    v_completed := coalesce(v_task.completed_at, now());
  ELSE
    v_completed := NULL;
  END IF;

  IF p_status = 'Revisi' AND length(v_notes) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Catatan revisi wajib diisi saat status Revisi.');
  END IF;

  UPDATE tasks
  SET status = p_status,
      progress = v_progress,
      completed_at = v_completed,
      revision_notes = CASE WHEN p_status = 'Revisi' THEN v_notes ELSE revision_notes END,
      updated_at = timezone('utc'::text, now())
  WHERE id = v_task.id;

  INSERT INTO activity_logs (organization_id, activity_id, task_id, actor_name, action, details)
  VALUES (
    v_share.organization_id,
    v_share.activity_id,
    v_task.id,
    'Tautan Berbagi',
    'Ubah progres publik',
    v_task.title || ' (' || p_status || ', ' || v_progress || '%)'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'status', p_status,
    'progress', v_progress,
    'completedAt', v_completed,
    'revisionNotes', CASE WHEN p_status = 'Revisi' THEN v_notes ELSE v_task.revision_notes END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_shared_activity(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_shared_task_progress(TEXT, UUID, TEXT, INTEGER, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';