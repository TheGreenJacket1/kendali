CREATE TABLE IF NOT EXISTS public.organization_invites (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (email = lower(email)),
  role VARCHAR(20) NOT NULL CHECK (role IN ('Admin', 'Lead', 'Member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, email)
);
ALTER TABLE public.organization_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_invites FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_org_invites()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email TEXT;
  v_count INTEGER := 0;
BEGIN
  SELECT lower(u.email) INTO v_email FROM auth.users u
  WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN RETURN 0; END IF;

  WITH claimed AS (
    DELETE FROM organization_invites i WHERE i.email = v_email
    RETURNING i.organization_id, i.role
  )
  INSERT INTO organization_members (organization_id, user_id, role)
  SELECT c.organization_id, auth.uid(), c.role FROM claimed c
  ON CONFLICT (organization_id, user_id) DO NOTHING;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_org_access(p_org UUID, p_email TEXT, p_role TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email TEXT := lower(trim(p_email));
  v_uid UUID;
BEGIN
  IF NOT has_org_role(p_org, ARRAY['Admin']) THEN
    RAISE EXCEPTION 'Hanya Admin yang dapat mengatur akses.';
  END IF;
  IF p_role NOT IN ('Admin', 'Lead', 'Member') OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Email atau peran tidak valid.';
  END IF;

  SELECT u.id INTO v_uid FROM auth.users u
  WHERE lower(u.email) = v_email AND u.email_confirmed_at IS NOT NULL LIMIT 1;

  IF v_uid = auth.uid() THEN
    RAISE EXCEPTION 'Anda tidak dapat mengubah akses akun sendiri.';
  END IF;

  IF v_uid IS NULL THEN
    INSERT INTO organization_invites (organization_id, email, role) VALUES (p_org, v_email, p_role)
    ON CONFLICT (organization_id, email) DO UPDATE SET role = EXCLUDED.role;
    RETURN 'invited';
  END IF;

  INSERT INTO organization_members (organization_id, user_id, role) VALUES (p_org, v_uid, p_role)
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role;
  DELETE FROM organization_invites i WHERE i.organization_id = p_org AND i.email = v_email;
  RETURN 'active';
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_org_access(p_org UUID, p_email TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email TEXT := lower(trim(p_email));
BEGIN
  IF NOT has_org_role(p_org, ARRAY['Admin']) THEN
    RAISE EXCEPTION 'Hanya Admin yang dapat mengatur akses.';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND lower(u.email) = v_email) THEN
    RAISE EXCEPTION 'Anda tidak dapat mencabut akses akun sendiri.';
  END IF;
  DELETE FROM organization_members om USING auth.users u
  WHERE om.organization_id = p_org AND om.user_id = u.id AND lower(u.email) = v_email;
  DELETE FROM organization_invites i WHERE i.organization_id = p_org AND i.email = v_email;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_org_access(p_org UUID)
RETURNS TABLE (email TEXT, role TEXT, status TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.email::text, om.role::text, 'active'::text
  FROM organization_members om JOIN auth.users u ON u.id = om.user_id
  WHERE om.organization_id = p_org AND has_org_role(p_org, ARRAY['Admin'])
  UNION ALL
  SELECT i.email, i.role::text, 'invited'::text
  FROM organization_invites i
  WHERE i.organization_id = p_org AND has_org_role(p_org, ARRAY['Admin'])
  ORDER BY 3, 1;
$$;

REVOKE ALL ON FUNCTION public.claim_org_invites(), public.set_org_access(UUID, TEXT, TEXT),
  public.remove_org_access(UUID, TEXT), public.list_org_access(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_org_invites(), public.set_org_access(UUID, TEXT, TEXT),
  public.remove_org_access(UUID, TEXT), public.list_org_access(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
