-- Explicitly limit store-user employee updates to pending-photo attachment and
-- document-card maintenance. Salary remains in admin-only employee_salaries.

CREATE OR REPLACE FUNCTION public.employees_protect_store_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  allow_transfer boolean :=
    coalesce(current_setting('app.allow_employee_transfer', true), '') = 'on';
  photo_fill boolean;
BEGIN
  IF public.is_security_definer_bypass() OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  photo_fill :=
    OLD.photo_key IS NULL
    AND NEW.photo_key IS NOT NULL
    AND OLD.approval_status = 'pending'
    AND NEW.approval_status = 'pending';

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.employee_code IS DISTINCT FROM OLD.employee_code
     OR NEW.name_en IS DISTINCT FROM OLD.name_en
     OR NEW.name_ar IS DISTINCT FROM OLD.name_ar
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.date_of_joining IS DISTINCT FROM OLD.date_of_joining
     OR NEW.iqama_number IS DISTINCT FROM OLD.iqama_number
     OR NEW.bank_name IS DISTINCT FROM OLD.bank_name
     OR NEW.bank_code IS DISTINCT FROM OLD.bank_code
     OR NEW.iban IS DISTINCT FROM OLD.iban
     OR NEW.phone IS DISTINCT FROM OLD.phone
     OR NEW.address IS DISTINCT FROM OLD.address
     OR NEW.job_position IS DISTINCT FROM OLD.job_position
     OR NEW.is_external IS DISTINCT FROM OLD.is_external
     OR NEW.external_employer_name IS DISTINCT FROM OLD.external_employer_name
     OR NEW.external_employer_phone IS DISTINCT FROM OLD.external_employer_phone
     OR NEW.care_of_details IS DISTINCT FROM OLD.care_of_details
     OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
     OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR (NEW.photo_key IS DISTINCT FROM OLD.photo_key AND NOT photo_fill)
     OR (NEW.store_id IS DISTINCT FROM OLD.store_id AND NOT allow_transfer)
  THEN
    RAISE EXCEPTION 'not_allowed: store_user cannot edit this employee field'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.employment_status IS DISTINCT FROM OLD.employment_status
     AND NEW.employment_status NOT IN ('active', 'inactive', 'terminated')
  THEN
    RAISE EXCEPTION 'not_allowed: invalid employee status'
      USING ERRCODE = '42501';
  END IF;

  IF photo_fill
     AND NEW.photo_key !~ ('^employees/' || NEW.id::text || '/passport-[0-9]+\\.webp$')
  THEN
    RAISE EXCEPTION 'not_allowed: invalid pending employee photo key'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.saudi_id_key IS DISTINCT FROM OLD.saudi_id_key
     AND NEW.saudi_id_key IS NOT NULL
     AND NEW.saudi_id_key !~ ('^employees/' || NEW.id::text || '/saudi-id-[0-9]+\\.webp$')
  THEN
    RAISE EXCEPTION 'not_allowed: invalid employee Saudi ID key'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.baladiya_key IS DISTINCT FROM OLD.baladiya_key
     AND NEW.baladiya_key IS NOT NULL
     AND NEW.baladiya_key !~ ('^employees/' || NEW.id::text || '/baladiya-[0-9]+\\.webp$')
  THEN
    RAISE EXCEPTION 'not_allowed: invalid employee baladiya key'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS employees_protect_store_columns ON public.employees;
CREATE TRIGGER employees_protect_store_columns
  BEFORE UPDATE ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION public.employees_protect_store_columns();

REVOKE ALL ON FUNCTION public.employees_protect_store_columns() FROM PUBLIC;

-- Keep salary writes and reads admin-only at the database boundary.
DROP POLICY IF EXISTS employee_salaries_admin_all ON public.employee_salaries;
CREATE POLICY employee_salaries_admin_all ON public.employee_salaries
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
