-- Harden core mutation invariants discovered during staging CRUD verification.

-- Cash handovers are append-only for store users. A slip may be attached once;
-- verification remains admin-only.
CREATE OR REPLACE FUNCTION public.cash_handovers_protect_store()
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

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'not_allowed: handovers are immutable' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.store_id IS DISTINCT FROM public.current_store_id()
       OR NEW.handover_date IS DISTINCT FROM public.current_sale_date()
       OR NEW.amount <= 0
       OR NEW.verified_by_admin
    THEN
      RAISE EXCEPTION 'not_allowed: invalid handover' USING ERRCODE = '42501';
    END IF;
    NEW.created_by := auth.uid();
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  IF OLD.verified_by_admin
     OR NEW.verified_by_admin
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.store_id IS DISTINCT FROM OLD.store_id
     OR NEW.handover_date IS DISTINCT FROM OLD.handover_date
     OR NEW.handover_type IS DISTINCT FROM OLD.handover_type
     OR NEW.amount IS DISTINCT FROM OLD.amount
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR (OLD.slip_key IS NOT NULL AND NEW.slip_key IS DISTINCT FROM OLD.slip_key)
  THEN
    RAISE EXCEPTION 'not_allowed: only an initial slip attachment is allowed'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cash_handovers_protect_store ON public.cash_handovers;
CREATE TRIGGER cash_handovers_protect_store
  BEFORE INSERT OR UPDATE OR DELETE ON public.cash_handovers
  FOR EACH ROW
  EXECUTE FUNCTION public.cash_handovers_protect_store();

REVOKE ALL ON FUNCTION public.cash_handovers_protect_store() FROM PUBLIC;

ALTER TABLE public.cash_handovers
  DROP CONSTRAINT IF EXISTS cash_handovers_amount_check;
ALTER TABLE public.cash_handovers
  ADD CONSTRAINT cash_handovers_amount_positive CHECK (amount > 0);

ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_amount_check;
ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_amount_positive CHECK (amount > 0);

-- Credit settlement reads and locks the authoritative row total. Callers cannot
-- settle a stale displayed total.
CREATE OR REPLACE FUNCTION public.settle_credit_bill(
  p_bill_id uuid,
  p_payment_status text,
  p_paid_amount numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bill public.bills%ROWTYPE;
  v_paid numeric(14,2);
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_bill
  FROM public.bills
  WHERE id = p_bill_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'bill_not_found';
  END IF;

  IF NOT public.is_admin()
     AND v_bill.store_id IS DISTINCT FROM public.current_store_id()
  THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF v_bill.payment_method <> 'Credit' THEN
    RAISE EXCEPTION 'invalid_bill_payment' USING ERRCODE = '23514';
  END IF;
  IF v_bill.payment_status = 'paid'
     AND (p_payment_status IS DISTINCT FROM 'paid'
          OR p_paid_amount IS DISTINCT FROM v_bill.total_amount)
  THEN
    RAISE EXCEPTION 'not_allowed: settled bill is immutable' USING ERRCODE = '42501';
  END IF;

  IF p_payment_status = 'paid' THEN
    v_paid := v_bill.total_amount;
  ELSIF p_payment_status = 'unpaid' THEN
    v_paid := 0;
  ELSIF p_payment_status = 'partial' THEN
    v_paid := round(p_paid_amount, 2);
  ELSE
    RAISE EXCEPTION 'invalid_bill_payment' USING ERRCODE = '23514';
  END IF;

  IF v_paid < v_bill.paid_amount
     OR (p_payment_status = 'unpaid' AND v_paid <> 0)
     OR (p_payment_status = 'partial'
       AND (v_paid <= 0 OR v_paid >= v_bill.total_amount))
     OR (p_payment_status = 'paid' AND v_paid <> v_bill.total_amount)
  THEN
    RAISE EXCEPTION 'invalid_bill_payment' USING ERRCODE = '23514';
  END IF;

  UPDATE public.bills
  SET payment_status = p_payment_status,
      paid_amount = v_paid
  WHERE id = p_bill_id;

  RETURN p_bill_id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_credit_bill(uuid, text, numeric)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.settle_credit_bill(uuid, text, numeric)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.bills_validate_payment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.total_amount <= 0
     OR NEW.amount_excl_tax < 0
     OR NEW.tax_amount < 0
     OR NEW.paid_amount < 0
     OR NEW.paid_amount > NEW.total_amount
     OR round(NEW.amount_excl_tax + NEW.tax_amount, 2) <> round(NEW.total_amount, 2)
     OR (NEW.payment_status = 'unpaid' AND NEW.paid_amount <> 0)
     OR (NEW.payment_status = 'partial'
       AND (NEW.paid_amount <= 0 OR NEW.paid_amount >= NEW.total_amount))
     OR (NEW.payment_status = 'paid' AND NEW.paid_amount <> NEW.total_amount)
     OR (NEW.payment_method <> 'Credit'
       AND (NEW.payment_status <> 'paid' OR NEW.paid_amount <> NEW.total_amount))
  THEN
    RAISE EXCEPTION 'invalid_bill_payment' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bills_validate_payment ON public.bills;
CREATE TRIGGER bills_validate_payment
  BEFORE INSERT OR UPDATE ON public.bills
  FOR EACH ROW
  EXECUTE FUNCTION public.bills_validate_payment();

REVOKE ALL ON FUNCTION public.bills_validate_payment() FROM PUBLIC;

-- A vendor bill number is unique per company after whitespace/case
-- normalization. Existing rows must be reconciled before applying this index.
CREATE UNIQUE INDEX IF NOT EXISTS bills_company_bill_number_unique
  ON public.bills (
    company_id,
    lower(btrim(bill_number))
  )
  WHERE company_id IS NOT NULL
    AND NULLIF(btrim(bill_number), '') IS NOT NULL;

CREATE OR REPLACE FUNCTION public.list_store_employee_transfers(
  p_store_id uuid
)
RETURNS TABLE (
  id uuid,
  employee_id uuid,
  from_store_id uuid,
  to_store_id uuid,
  transferred_at timestamptz,
  notes text,
  employee jsonb,
  from_store jsonb,
  to_store jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.is_active_user()
     OR (NOT public.is_admin()
       AND p_store_id IS DISTINCT FROM public.current_store_id())
  THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    transfer.id,
    transfer.employee_id,
    transfer.from_store_id,
    transfer.to_store_id,
    transfer.transferred_at,
    transfer.notes,
    jsonb_build_object(
      'id', employee.id,
      'employee_code', employee.employee_code,
      'name_en', employee.name_en,
      'name_ar', employee.name_ar,
      'store_id', employee.store_id,
      'employment_status', employee.employment_status
    ),
    jsonb_build_object(
      'id', from_store.id,
      'store_code', from_store.store_code,
      'name_en', from_store.name_en,
      'name_ar', from_store.name_ar
    ),
    jsonb_build_object(
      'id', to_store.id,
      'store_code', to_store.store_code,
      'name_en', to_store.name_en,
      'name_ar', to_store.name_ar
    )
  FROM public.employee_transfers transfer
  JOIN public.employees employee ON employee.id = transfer.employee_id
  JOIN public.stores from_store ON from_store.id = transfer.from_store_id
  JOIN public.stores to_store ON to_store.id = transfer.to_store_id
  WHERE transfer.from_store_id = p_store_id
     OR transfer.to_store_id = p_store_id
  ORDER BY transfer.transferred_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_store_employee_transfers(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_store_employee_transfers(uuid)
  TO authenticated;

-- Payroll rows must never contain negative components or an invalid period.
ALTER TABLE public.monthly_payrolls
  DROP CONSTRAINT IF EXISTS monthly_payrolls_component_nonnegative;
ALTER TABLE public.monthly_payrolls
  ADD CONSTRAINT monthly_payrolls_component_nonnegative CHECK (
    base_salary >= 0
    AND bonus >= 0
    AND advances >= 0
    AND deductions >= 0
    AND net_salary >= 0
  );

ALTER TABLE public.monthly_payrolls
  DROP CONSTRAINT IF EXISTS monthly_payrolls_period_year_valid;
ALTER TABLE public.monthly_payrolls
  ADD CONSTRAINT monthly_payrolls_period_year_valid
  CHECK (period_year BETWEEN 2000 AND 2100);

-- An assigned driver must match the vehicle store and remain approved/active.
CREATE OR REPLACE FUNCTION public.vehicles_protect_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store_id uuid;
  v_approval_status text;
  v_employment_status text;
BEGIN
  IF NEW.assigned_employee_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT employee.store_id, employee.approval_status, employee.employment_status
    INTO v_store_id, v_approval_status, v_employment_status
  FROM public.employees employee
  WHERE employee.id = NEW.assigned_employee_id
    AND employee.deleted_at IS NULL;

  IF NOT FOUND
     OR v_approval_status IS DISTINCT FROM 'approved'
     OR v_employment_status IS DISTINCT FROM 'active'
     OR v_store_id IS DISTINCT FROM NEW.store_id
  THEN
    RAISE EXCEPTION 'invalid_vehicle_assignment' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehicles_protect_assignment ON public.vehicles;
CREATE TRIGGER vehicles_protect_assignment
  BEFORE INSERT OR UPDATE ON public.vehicles
  FOR EACH ROW
  EXECUTE FUNCTION public.vehicles_protect_assignment();

REVOKE ALL ON FUNCTION public.vehicles_protect_assignment() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.employees_protect_vehicle_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (
    NEW.store_id IS DISTINCT FROM OLD.store_id
    OR NEW.employment_status IS DISTINCT FROM OLD.employment_status
    OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
    OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
  ) AND EXISTS (
    SELECT 1
    FROM public.vehicles vehicle
    WHERE vehicle.assigned_employee_id = NEW.id
      AND vehicle.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'employee_has_assigned_vehicle' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS employees_protect_vehicle_assignment ON public.employees;
CREATE TRIGGER employees_protect_vehicle_assignment
  BEFORE UPDATE ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION public.employees_protect_vehicle_assignment();

REVOKE ALL ON FUNCTION public.employees_protect_vehicle_assignment() FROM PUBLIC;

-- Archive a store only after its operational references are cleared.
CREATE OR REPLACE FUNCTION public.stores_protect_archive()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.user_profiles profile
      WHERE profile.assigned_store_id = NEW.id
        AND profile.is_active
        AND profile.deleted_at IS NULL
    ) OR EXISTS (
      SELECT 1 FROM public.employees employee
      WHERE employee.store_id = NEW.id
        AND employee.deleted_at IS NULL
    ) OR EXISTS (
      SELECT 1 FROM public.vehicles vehicle
      WHERE vehicle.store_id = NEW.id
        AND vehicle.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'shop_in_use' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stores_protect_archive ON public.stores;
CREATE TRIGGER stores_protect_archive
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.stores_protect_archive();

REVOKE ALL ON FUNCTION public.stores_protect_archive() FROM PUBLIC;

-- Stakeholder ledger entries are archived, not permanently deleted.
ALTER TABLE public.stakeholder_transactions
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

REVOKE DELETE ON public.stakeholder_transactions FROM authenticated;

CREATE INDEX IF NOT EXISTS stakeholder_transactions_active_idx
  ON public.stakeholder_transactions (stakeholder_id, txn_date DESC)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS audit_stakeholder_transactions
  ON public.stakeholder_transactions;
CREATE TRIGGER audit_stakeholder_transactions
  AFTER INSERT OR UPDATE OR DELETE ON public.stakeholder_transactions
  FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

-- Never remove, demote, or deactivate the final active administrator.
CREATE OR REPLACE FUNCTION public.user_profiles_protect_last_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  removes_active_admin boolean := TG_OP = 'DELETE';
BEGIN
  IF TG_OP = 'UPDATE' THEN
    removes_active_admin :=
      NEW.role IS DISTINCT FROM 'admin'
      OR NOT NEW.is_active
      OR NEW.deleted_at IS NOT NULL;
  END IF;

  IF OLD.role = 'admin'
     AND OLD.is_active
     AND OLD.deleted_at IS NULL
     AND removes_active_admin
     AND NOT EXISTS (
       SELECT 1
       FROM public.user_profiles profile
       WHERE profile.id <> OLD.id
         AND profile.role = 'admin'
         AND profile.is_active
         AND profile.deleted_at IS NULL
     )
  THEN
    RAISE EXCEPTION 'last_active_admin' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS user_profiles_protect_last_admin ON public.user_profiles;
CREATE TRIGGER user_profiles_protect_last_admin
  BEFORE UPDATE OR DELETE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.user_profiles_protect_last_admin();

REVOKE ALL ON FUNCTION public.user_profiles_protect_last_admin() FROM PUBLIC;
