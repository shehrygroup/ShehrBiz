-- Harden trusted-role checks and store access to verified cash handovers.

CREATE OR REPLACE FUNCTION public.is_security_definer_bypass()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce(auth.role(), '') = 'service_role'
    OR session_user IN ('postgres', 'supabase_admin');
$$;

REVOKE ALL ON FUNCTION public.is_security_definer_bypass() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_security_definer_bypass() TO authenticated, service_role;

-- Audit rows are written by audit_row_change, not directly by client sessions.
REVOKE ALL ON FUNCTION public.write_audit_log(text, text, uuid, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.write_audit_log(text, text, uuid, jsonb, jsonb)
  TO service_role;

CREATE OR REPLACE FUNCTION public.cash_handovers_protect_verified()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_security_definer_bypass() OR public.is_admin() THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.verified_by_admin THEN
      RAISE EXCEPTION 'not_allowed: only admins may verify cash handovers'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.verified_by_admin THEN
      RAISE EXCEPTION 'not_allowed: verified cash handovers are admin-only'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.verified_by_admin IS DISTINCT FROM OLD.verified_by_admin THEN
      RAISE EXCEPTION 'not_allowed: only admins may verify cash handovers'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.verified_by_admin THEN
      RAISE EXCEPTION 'not_allowed: verified cash handovers are admin-only'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS cash_handovers_protect_verified ON public.cash_handovers;
CREATE TRIGGER cash_handovers_protect_verified
  BEFORE INSERT OR UPDATE OR DELETE ON public.cash_handovers
  FOR EACH ROW
  EXECUTE FUNCTION public.cash_handovers_protect_verified();

REVOKE ALL ON FUNCTION public.cash_handovers_protect_verified() FROM PUBLIC;
