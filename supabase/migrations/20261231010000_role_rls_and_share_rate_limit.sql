
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE UNLOGGED TABLE IF NOT EXISTS private.share_rate_limits (
  bucket_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  hit_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket_key)
);

REVOKE ALL ON TABLE private.share_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.get_request_client_ip()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_headers JSONB;
  v_fwd TEXT;
BEGIN
  v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_fwd := coalesce(v_headers->>'x-forwarded-for', v_headers->>'cf-connecting-ip', 'unknown');
  RETURN trim(split_part(v_fwd, ',', 1));
EXCEPTION WHEN OTHERS THEN
  RETURN 'unknown';
END;
$$;

CREATE OR REPLACE FUNCTION private.check_share_rate_limit(
  p_bucket_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_window INTERVAL := make_interval(secs => p_window_seconds);
  v_count INTEGER;
BEGIN
  DELETE FROM private.share_rate_limits
  WHERE window_start < v_now - interval '15 minutes';

  INSERT INTO private.share_rate_limits (bucket_key, window_start, hit_count)
  VALUES (p_bucket_key, v_now, 1)
  ON CONFLICT (bucket_key) DO UPDATE SET
    hit_count = CASE
      WHEN private.share_rate_limits.window_start + v_window <= v_now THEN 1
      ELSE private.share_rate_limits.hit_count + 1
    END,
    window_start = CASE
      WHEN private.share_rate_limits.window_start + v_window <= v_now THEN v_now
      ELSE private.share_rate_limits.window_start
    END
  RETURNING hit_count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION private.get_request_client_ip(), private.check_share_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_task_pic(p_org_id UUID, p_pic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.members m
    WHERE m.id = p_pic_id
      AND m.organization_id = p_org_id
      AND m.deleted_at IS NULL
      AND (
        (auth.uid() IS NOT NULL AND m.user_id = auth.uid())
        OR (
          auth.jwt()->>'email' IS NOT NULL
          AND m.email IS NOT NULL
          AND lower(m.email) = lower(auth.jwt()->>'email')
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_task_pic(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_task_pic(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS tasks_update ON public.tasks;
CREATE POLICY tasks_update ON public.tasks FOR UPDATE TO authenticated
USING (
  public.has_org_role(organization_id, ARRAY['Admin', 'Lead'])
  OR (public.is_org_member(organization_id) AND public.is_task_pic(organization_id, pic_id))
)
WITH CHECK (
  public.has_org_role(organization_id, ARRAY['Admin', 'Lead'])
  OR (public.is_org_member(organization_id) AND public.is_task_pic(organization_id, pic_id))
);

CREATE OR REPLACE FUNCTION public.enforce_task_update_by_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.allow_share_progress_update', true) = 'on'
     OR coalesce(auth.role(), '') = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF public.has_org_role(NEW.organization_id, ARRAY['Admin', 'Lead']) THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_task_pic(OLD.organization_id, OLD.pic_id) THEN
    RAISE EXCEPTION 'Hanya Admin, Lead, atau PIC tugas yang dapat mengubah tugas ini.';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.activity_id IS DISTINCT FROM OLD.activity_id
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.category IS DISTINCT FROM OLD.category
     OR NEW.phase IS DISTINCT FROM OLD.phase
     OR NEW.priority IS DISTINCT FROM OLD.priority
     OR NEW.pic_id IS DISTINCT FROM OLD.pic_id
     OR NEW.start_date IS DISTINCT FROM OLD.start_date
     OR NEW.deadline IS DISTINCT FROM OLD.deadline
     OR NEW.revision_notes IS DISTINCT FROM OLD.revision_notes
     OR NEW.reference_links IS DISTINCT FROM OLD.reference_links
     OR NEW.result_links IS DISTINCT FROM OLD.result_links
     OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
     OR NEW.is_archived IS DISTINCT FROM OLD.is_archived
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'Peran Member hanya dapat memperbarui status dan progres tugas sendiri.';
  END IF;

  IF NEW.review_status IS DISTINCT FROM OLD.review_status
     AND NEW.review_status NOT IN ('Menunggu review', 'Belum diajukan') THEN
    RAISE EXCEPTION 'Peran Member tidak dapat menyetujui atau meminta revisi tugas.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_task_update_by_role ON public.tasks;
CREATE TRIGGER trg_enforce_task_update_by_role
BEFORE UPDATE ON public.tasks
FOR EACH ROW
EXECUTE FUNCTION public.enforce_task_update_by_role();

CREATE OR REPLACE FUNCTION public.update_shared_task_progress(
  p_token TEXT,
  p_task_id UUID,
  p_status TEXT,
  p_progress INTEGER,
  p_expected_updated_at TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_share public.activity_shares%ROWTYPE;
  v_task public.tasks%ROWTYPE;
  v_actor TEXT;
  v_progress INTEGER;
  v_ip TEXT;
  v_token_hash TEXT;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 32 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan tidak valid.');
  END IF;

  v_ip := private.get_request_client_ip();
  v_token_hash := left(md5(p_token), 12);

  IF NOT private.check_share_rate_limit('upd:' || v_token_hash || ':' || v_ip, 20, 60)
     OR NOT private.check_share_rate_limit('upd:' || v_token_hash, 60, 60) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Terlalu banyak permintaan. Coba lagi sebentar.');
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('Belum dikerjakan', 'Dikerjakan', 'Selesai') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Status tugas tidak valid.');
  END IF;

  SELECT * INTO v_share
  FROM public.activity_shares
  WHERE token = p_token
    AND is_active
    AND (expires_at IS NULL OR expires_at > now());

  IF NOT FOUND OR v_share.permission <> 'edit' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Tautan tidak valid, kedaluwarsa, atau hanya lihat.');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.activities a
    WHERE a.id = v_share.activity_id
      AND a.organization_id = v_share.organization_id
      AND a.deleted_at IS NULL
      AND NOT a.is_archived
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Kegiatan sudah diarsipkan atau dihapus.');
  END IF;

  IF v_share.member_id IS NOT NULL THEN
    SELECT name INTO v_actor
    FROM public.members
    WHERE id = v_share.member_id AND deleted_at IS NULL AND is_active;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Anggota pemilik tautan ini sudah tidak aktif.');
    END IF;
  END IF;

  SELECT * INTO v_task
  FROM public.tasks
  WHERE id = p_task_id
    AND activity_id = v_share.activity_id
    AND organization_id = v_share.organization_id
    AND deleted_at IS NULL
    AND NOT is_archived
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
    ELSE greatest(0, least(95, coalesce(p_progress, v_task.progress)))
  END;

  PERFORM set_config('app.allow_share_progress_update', 'on', true);

  UPDATE public.tasks SET
    status = p_status,
    progress = v_progress,
    completed_at = CASE WHEN p_status = 'Selesai' THEN coalesce(v_task.completed_at, now()) ELSE NULL END,
    review_status = CASE
      WHEN p_status = 'Selesai' AND v_task.status <> 'Selesai' THEN 'Menunggu review'
      WHEN p_status <> 'Selesai' AND v_task.review_status IN ('Menunggu review', 'Disetujui') THEN 'Belum diajukan'
      ELSE v_task.review_status
    END,
    updated_at = now()
  WHERE id = v_task.id
  RETURNING * INTO v_task;

  INSERT INTO public.activity_logs (organization_id, activity_id, task_id, actor_name, action, details)
  VALUES (
    v_share.organization_id,
    v_share.activity_id,
    v_task.id,
    coalesce(v_actor || ' (tautan)', 'Tautan Berbagi'),
    'Ubah progres via tautan',
    v_task.title || ' (' || p_status || ', ' || v_progress || '%)'
  );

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

REVOKE ALL ON FUNCTION public.update_shared_task_progress(TEXT, UUID, TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_shared_task_progress(TEXT, UUID, TEXT, INTEGER, TIMESTAMPTZ) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
