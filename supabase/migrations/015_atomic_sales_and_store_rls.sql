-- Atomic daily-sales persistence, employee eligibility, and store mutation guards.

-- A transfer can only be executed for a currently approved employee.
CREATE OR REPLACE FUNCTION public.transfer_employee(
  p_employee_id uuid,
  p_to_store_id uuid,
  p_notes text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_from uuid;
  v_approval_status text;
  v_employment_status text;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  SELECT e.store_id, e.approval_status, e.employment_status
    INTO v_from, v_approval_status, v_employment_status
  FROM public.employees e
  WHERE e.id = p_employee_id
    AND e.deleted_at IS NULL
  FOR UPDATE;

  IF v_from IS NULL THEN
    RAISE EXCEPTION 'employee_not_found';
  END IF;

  IF NOT public.is_admin() AND v_from IS DISTINCT FROM public.current_store_id() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF v_approval_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'employee_not_approved' USING ERRCODE = '42501';
  END IF;

  IF v_employment_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF p_to_store_id IS NULL OR p_to_store_id = v_from THEN
    RAISE EXCEPTION 'same_store';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = p_to_store_id AND s.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'shop_not_found';
  END IF;

  INSERT INTO public.employee_transfers (
    employee_id, from_store_id, to_store_id, created_by, notes
  ) VALUES (
    p_employee_id, v_from, p_to_store_id, auth.uid(), NULLIF(btrim(COALESCE(p_notes, '')), '')
  )
  RETURNING id INTO v_id;

  PERFORM set_config('app.allow_employee_transfer', 'on', true);

  UPDATE public.employees
  SET store_id = p_to_store_id
  WHERE id = p_employee_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_employee(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_employee(uuid, uuid, text) TO authenticated;

-- Replace client-side multi-request writes with one server-side transaction.
CREATE OR REPLACE FUNCTION public.save_daily_sales_day(
  p_store_id uuid,
  p_sale_id uuid,
  p_breakdowns jsonb,
  p_lock boolean
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sale_id uuid;
  v_locked boolean;
  v_sale_date date;
  v_line record;
  v_method_ids uuid[] := ARRAY[]::uuid[];
  v_rate numeric;
  v_apply_vat boolean;
  v_commission numeric;
  v_commission_vat numeric;
  v_net numeric;
  v_total_gross numeric := 0;
  v_total_commission numeric := 0;
  v_total_commission_vat numeric := 0;
  v_total_net numeric := 0;
  v_line_count integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF p_store_id IS NULL OR p_lock IS NULL THEN
    RAISE EXCEPTION 'invalid_daily_sale';
  END IF;

  IF NOT public.is_admin() AND p_store_id IS DISTINCT FROM public.current_store_id() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = p_store_id AND s.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'shop_not_found';
  END IF;

  IF p_breakdowns IS NULL
     OR jsonb_typeof(p_breakdowns) <> 'array'
     OR jsonb_array_length(p_breakdowns) = 0
     OR jsonb_array_length(p_breakdowns) > 100
  THEN
    RAISE EXCEPTION 'invalid_daily_sale_breakdowns';
  END IF;

  FOR v_line IN
    SELECT line.payment_method_id,
           line.gross_amount,
           line.commission_amount,
           line.commission_vat,
           line.net_amount
    FROM jsonb_to_recordset(p_breakdowns) AS line(
      payment_method_id uuid,
      gross_amount numeric,
      commission_amount numeric,
      commission_vat numeric,
      net_amount numeric
    )
  LOOP
    IF v_line.payment_method_id IS NULL
       OR v_line.gross_amount IS NULL
       OR v_line.commission_amount IS NULL
       OR v_line.commission_vat IS NULL
       OR v_line.net_amount IS NULL
       OR v_line.gross_amount < 0
       OR v_line.commission_amount < 0
       OR v_line.commission_vat < 0
       OR v_line.net_amount < 0
       OR v_line.gross_amount <> round(v_line.gross_amount, 2)
       OR v_line.commission_amount <> round(v_line.commission_amount, 2)
       OR v_line.commission_vat <> round(v_line.commission_vat, 2)
       OR v_line.net_amount <> round(v_line.net_amount, 2)
    THEN
      RAISE EXCEPTION 'invalid_daily_sale_breakdown';
    END IF;

    IF v_line.payment_method_id = ANY(v_method_ids) THEN
      RAISE EXCEPTION 'duplicate_daily_sale_payment_method';
    END IF;
    v_method_ids := array_append(v_method_ids, v_line.payment_method_id);

    SELECT method.commission_rate, method.apply_commission_vat
      INTO v_rate, v_apply_vat
    FROM public.sales_payment_methods method
    WHERE method.id = v_line.payment_method_id
      AND method.is_active;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'inactive_or_missing_payment_method';
    END IF;

    v_commission := round(v_line.gross_amount * v_rate / 100, 2);
    v_commission_vat := CASE
      WHEN v_apply_vat THEN round(v_commission * 0.15, 2)
      ELSE 0
    END;
    v_net := round(v_line.gross_amount - v_commission - v_commission_vat, 2);

    IF v_line.commission_amount IS DISTINCT FROM v_commission
       OR v_line.commission_vat IS DISTINCT FROM v_commission_vat
       OR v_line.net_amount IS DISTINCT FROM v_net
    THEN
      RAISE EXCEPTION 'invalid_daily_sale_calculation';
    END IF;

    v_total_gross := v_total_gross + v_line.gross_amount;
    v_total_commission := v_total_commission + v_line.commission_amount;
    v_total_commission_vat := v_total_commission_vat + v_line.commission_vat;
    v_total_net := v_total_net + v_line.net_amount;
    v_line_count := v_line_count + 1;
  END LOOP;

  IF v_line_count = 0 OR v_total_gross <= 0 THEN
    RAISE EXCEPTION 'invalid_daily_sale_amounts';
  END IF;

  IF p_sale_id IS NULL THEN
    INSERT INTO public.daily_sales (
      store_id,
      sale_date,
      total_gross,
      total_commission,
      total_commission_vat,
      total_net,
      is_locked,
      created_by
    ) VALUES (
      p_store_id,
      public.current_sale_date(),
      v_total_gross,
      v_total_commission,
      v_total_commission_vat,
      v_total_net,
      false,
      auth.uid()
    )
    ON CONFLICT (store_id, sale_date) DO NOTHING
    RETURNING id INTO v_sale_id;

    IF v_sale_id IS NULL THEN
      RAISE EXCEPTION 'daily_sale_already_recorded' USING ERRCODE = 'P0001';
    END IF;
    v_locked := false;
  ELSE
    SELECT sale.is_locked, sale.sale_date
      INTO v_locked, v_sale_date
    FROM public.daily_sales sale
    WHERE sale.id = p_sale_id
      AND sale.store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'daily_sale_not_found';
    END IF;

    IF NOT public.is_admin()
       AND (v_locked OR v_sale_date <> public.current_sale_date())
    THEN
      RAISE EXCEPTION 'daily_sale_locked_or_not_current' USING ERRCODE = '42501';
    END IF;

    v_sale_id := p_sale_id;

    UPDATE public.daily_sales
    SET total_gross = v_total_gross,
        total_commission = v_total_commission,
        total_commission_vat = v_total_commission_vat,
        total_net = v_total_net
    WHERE id = v_sale_id;
  END IF;

  DELETE FROM public.daily_sale_breakdowns
  WHERE daily_sale_id = v_sale_id;

  INSERT INTO public.daily_sale_breakdowns (
    daily_sale_id,
    payment_method_id,
    gross_amount,
    commission_amount,
    commission_vat,
    net_amount
  )
  SELECT
    v_sale_id,
    line.payment_method_id,
    line.gross_amount,
    line.commission_amount,
    line.commission_vat,
    line.net_amount
  FROM jsonb_to_recordset(p_breakdowns) AS line(
    payment_method_id uuid,
    gross_amount numeric,
    commission_amount numeric,
    commission_vat numeric,
    net_amount numeric
  );

  IF p_lock THEN
    UPDATE public.daily_sales
    SET is_locked = true
    WHERE id = v_sale_id;
  END IF;

  RETURN v_sale_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_daily_sales_day(uuid, uuid, jsonb, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_daily_sales_day(uuid, uuid, jsonb, boolean)
  TO authenticated;

-- Direct table writes would bypass the single-transaction sales operation.
REVOKE INSERT, UPDATE, DELETE ON public.daily_sales, public.daily_sale_breakdowns
  FROM authenticated;

DROP POLICY IF EXISTS daily_sales_admin_all ON public.daily_sales;
CREATE POLICY daily_sales_admin_all ON public.daily_sales
  FOR ALL USING (public.is_active_user() AND public.is_admin())
  WITH CHECK (public.is_active_user() AND public.is_admin());

DROP POLICY IF EXISTS daily_sales_store_update ON public.daily_sales;
CREATE POLICY daily_sales_store_update ON public.daily_sales
  FOR UPDATE
  USING (
    public.is_active_user()
    AND (
      public.is_admin()
      OR (store_id = public.current_store_id() AND is_locked = false)
    )
  )
  WITH CHECK (
    public.is_active_user()
    AND (public.is_admin() OR store_id = public.current_store_id())
  );

DROP POLICY IF EXISTS daily_sale_breakdowns_admin_all ON public.daily_sale_breakdowns;
CREATE POLICY daily_sale_breakdowns_admin_all ON public.daily_sale_breakdowns
  FOR ALL USING (public.is_active_user() AND public.is_admin())
  WITH CHECK (public.is_active_user() AND public.is_admin());

DROP POLICY IF EXISTS daily_sale_breakdowns_store_select ON public.daily_sale_breakdowns;
CREATE POLICY daily_sale_breakdowns_store_select ON public.daily_sale_breakdowns
  FOR SELECT USING (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.daily_sales sale
      WHERE sale.id = daily_sale_id
        AND sale.store_id = public.current_store_id()
    )
  );

DROP POLICY IF EXISTS daily_sale_breakdowns_store_insert ON public.daily_sale_breakdowns;
CREATE POLICY daily_sale_breakdowns_store_insert ON public.daily_sale_breakdowns
  FOR INSERT WITH CHECK (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.daily_sales sale
      WHERE sale.id = daily_sale_id
        AND sale.store_id = public.current_store_id()
        AND sale.is_locked = false
    )
  );

DROP POLICY IF EXISTS daily_sale_breakdowns_store_update ON public.daily_sale_breakdowns;
CREATE POLICY daily_sale_breakdowns_store_update ON public.daily_sale_breakdowns
  FOR UPDATE
  USING (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.daily_sales sale
      WHERE sale.id = daily_sale_id
        AND sale.store_id = public.current_store_id()
        AND sale.is_locked = false
    )
  )
  WITH CHECK (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.daily_sales sale
      WHERE sale.id = daily_sale_id
        AND sale.store_id = public.current_store_id()
        AND sale.is_locked = false
    )
  );

DROP POLICY IF EXISTS daily_sale_breakdowns_store_delete ON public.daily_sale_breakdowns;
CREATE POLICY daily_sale_breakdowns_store_delete ON public.daily_sale_breakdowns
  FOR DELETE USING (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.daily_sales sale
      WHERE sale.id = daily_sale_id
        AND sale.store_id = public.current_store_id()
        AND sale.is_locked = false
    )
  );

-- Salary advances must always belong to approved, active employees.
CREATE OR REPLACE FUNCTION public.employee_advances_protect_store()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.deleted_at IS NOT NULL OR NOT EXISTS (
      SELECT 1
      FROM public.employees employee
      WHERE employee.id = NEW.employee_id
        AND employee.store_id = NEW.store_id
        AND employee.approval_status = 'approved'
        AND employee.employment_status = 'active'
        AND employee.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'not_allowed: advances require an approved active employee'
        USING ERRCODE = '42501';
    END IF;

    IF public.is_security_definer_bypass() OR public.is_admin() THEN
      RETURN NEW;
    END IF;

    IF NOT public.is_active_user()
       OR NEW.store_id IS DISTINCT FROM public.current_store_id()
    THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;

    NEW.created_by := auth.uid();
    RETURN NEW;
  END IF;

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
    RAISE EXCEPTION 'not_allowed: advances must be archived, not deleted'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.deleted_at IS NOT NULL
     OR NEW.deleted_at IS NULL
     OR ROW(
       NEW.id, NEW.employee_id, NEW.store_id, NEW.amount, NEW.advance_date,
       NEW.payment_method, NEW.notes, NEW.created_by, NEW.created_at
     ) IS DISTINCT FROM ROW(
       OLD.id, OLD.employee_id, OLD.store_id, OLD.amount, OLD.advance_date,
       OLD.payment_method, OLD.notes, OLD.created_by, OLD.created_at
     )
  THEN
    RAISE EXCEPTION 'not_allowed: only active advances may be archived'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS employee_advances_protect_store ON public.employee_advances;
CREATE TRIGGER employee_advances_protect_store
  BEFORE INSERT OR UPDATE OR DELETE ON public.employee_advances
  FOR EACH ROW
  EXECUTE FUNCTION public.employee_advances_protect_store();

REVOKE ALL ON FUNCTION public.employee_advances_protect_store() FROM PUBLIC;

DROP POLICY IF EXISTS employee_advances_admin_all ON public.employee_advances;
CREATE POLICY employee_advances_admin_all ON public.employee_advances
  FOR ALL USING (public.is_active_user() AND public.is_admin())
  WITH CHECK (public.is_active_user() AND public.is_admin());

DROP POLICY IF EXISTS employee_advances_store ON public.employee_advances;
CREATE POLICY employee_advances_store_select ON public.employee_advances
  FOR SELECT USING (
    public.is_active_user()
    AND store_id = public.current_store_id()
    AND deleted_at IS NULL
  );

CREATE POLICY employee_advances_store_insert ON public.employee_advances
  FOR INSERT WITH CHECK (
    public.is_active_user()
    AND store_id = public.current_store_id()
  );

CREATE POLICY employee_advances_store_update ON public.employee_advances
  FOR UPDATE
  USING (
    public.is_active_user()
    AND store_id = public.current_store_id()
    AND deleted_at IS NULL
  )
  WITH CHECK (
    public.is_active_user()
    AND store_id = public.current_store_id()
  );

-- Bills allow store creation and credit settlement, but not deletion or edits
-- to the issued bill once it exists or to a bill that is already paid.
CREATE OR REPLACE FUNCTION public.bills_protect_store_fields()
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
    RAISE EXCEPTION 'not_allowed: bills cannot be deleted by store users'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.store_id IS DISTINCT FROM public.current_store_id() THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;
    NEW.bill_code := NULL;
    NEW.created_by := auth.uid();
    NEW.created_at := now();
  ELSE
    IF ROW(
      NEW.id, NEW.bill_code, NEW.store_id, NEW.company_id, NEW.bill_number,
      NEW.bill_date, NEW.payment_method, NEW.amount_excl_tax, NEW.tax_amount,
      NEW.total_amount, NEW.zatca_qr_raw, NEW.created_by, NEW.created_at
    ) IS DISTINCT FROM ROW(
      OLD.id, OLD.bill_code, OLD.store_id, OLD.company_id, OLD.bill_number,
      OLD.bill_date, OLD.payment_method, OLD.amount_excl_tax, OLD.tax_amount,
      OLD.total_amount, OLD.zatca_qr_raw, OLD.created_by, OLD.created_at
    ) THEN
      RAISE EXCEPTION 'not_allowed: issued bill fields are immutable'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.payment_status = 'paid'
       AND (NEW.payment_status IS DISTINCT FROM OLD.payment_status
         OR NEW.paid_amount IS DISTINCT FROM OLD.paid_amount)
    THEN
      RAISE EXCEPTION 'not_allowed: settled bills cannot be changed'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.paid_amount < OLD.paid_amount THEN
      RAISE EXCEPTION 'not_allowed: bill payments cannot be reversed by store users'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.total_amount <= 0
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

DROP TRIGGER IF EXISTS bills_protect_store_fields ON public.bills;
CREATE TRIGGER bills_protect_store_fields
  BEFORE INSERT OR UPDATE OR DELETE ON public.bills
  FOR EACH ROW
  EXECUTE FUNCTION public.bills_protect_store_fields();

REVOKE ALL ON FUNCTION public.bills_protect_store_fields() FROM PUBLIC;

DROP POLICY IF EXISTS bills_admin_all ON public.bills;
CREATE POLICY bills_admin_all ON public.bills
  FOR ALL USING (public.is_active_user() AND public.is_admin())
  WITH CHECK (public.is_active_user() AND public.is_admin());

DROP POLICY IF EXISTS bills_store ON public.bills;
CREATE POLICY bills_store_select ON public.bills
  FOR SELECT USING (
    public.is_active_user()
    AND store_id = public.current_store_id()
  );

CREATE POLICY bills_store_insert ON public.bills
  FOR INSERT WITH CHECK (
    public.is_active_user()
    AND store_id = public.current_store_id()
  );

CREATE POLICY bills_store_update ON public.bills
  FOR UPDATE
  USING (
    public.is_active_user()
    AND store_id = public.current_store_id()
  )
  WITH CHECK (
    public.is_active_user()
    AND store_id = public.current_store_id()
  );

-- Expenses can be edited in place and soft-archived, but never hard-deleted,
-- restored, moved, or edited as part of the archive operation.
CREATE OR REPLACE FUNCTION public.expenses_enforce_store_expense_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_security_definer_bypass() OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.expense_date IS DISTINCT FROM public.current_sale_date() THEN
      RAISE EXCEPTION 'not_allowed: expense_date must be the current Riyadh business date'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.expense_date IS DISTINCT FROM OLD.expense_date THEN
    RAISE EXCEPTION 'not_allowed: expense_date cannot be changed by store users'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.expenses_protect_store_fields()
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
    RAISE EXCEPTION 'not_allowed: expenses must be soft-deleted'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.store_id IS DISTINCT FROM public.current_store_id()
       OR NEW.deleted_at IS NOT NULL
    THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;
    NEW.created_by := auth.uid();
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  IF OLD.deleted_at IS NOT NULL
     OR ROW(NEW.id, NEW.store_id, NEW.created_by, NEW.created_at)
       IS DISTINCT FROM ROW(OLD.id, OLD.store_id, OLD.created_by, OLD.created_at)
  THEN
    RAISE EXCEPTION 'not_allowed: archived expenses and protected fields are immutable'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND ROW(
       NEW.category, NEW.expense_date, NEW.payment_method, NEW.amount,
       NEW.receipt_key, NEW.notes
     ) IS DISTINCT FROM ROW(
       OLD.category, OLD.expense_date, OLD.payment_method, OLD.amount,
       OLD.receipt_key, OLD.notes
     )
  THEN
    RAISE EXCEPTION 'not_allowed: expense archive must be a separate operation'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS expenses_protect_store_fields ON public.expenses;
CREATE TRIGGER expenses_protect_store_fields
  BEFORE INSERT OR UPDATE OR DELETE ON public.expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.expenses_protect_store_fields();

REVOKE ALL ON FUNCTION public.expenses_enforce_store_expense_date() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expenses_protect_store_fields() FROM PUBLIC;

DROP POLICY IF EXISTS expenses_admin_all ON public.expenses;
CREATE POLICY expenses_admin_all ON public.expenses
  FOR ALL USING (public.is_active_user() AND public.is_admin())
  WITH CHECK (public.is_active_user() AND public.is_admin());

DROP POLICY IF EXISTS expenses_store ON public.expenses;
CREATE POLICY expenses_store_select ON public.expenses
  FOR SELECT USING (
    public.is_active_user()
    AND store_id = public.current_store_id()
    AND deleted_at IS NULL
  );

CREATE POLICY expenses_store_insert ON public.expenses
  FOR INSERT WITH CHECK (
    public.is_active_user()
    AND store_id = public.current_store_id()
    AND deleted_at IS NULL
  );

CREATE POLICY expenses_store_update ON public.expenses
  FOR UPDATE
  USING (
    public.is_active_user()
    AND store_id = public.current_store_id()
    AND deleted_at IS NULL
  )
  WITH CHECK (
    public.is_active_user()
    AND store_id = public.current_store_id()
  );
