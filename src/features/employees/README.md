# Employees

Admin card list, search, add/edit, full details, and soft-delete.
Passport and employee document photos are captured or selected, cropped, compressed to WebP, and stored in private R2. Database rows retain only R2 object keys; legacy Supabase Storage keys remain readable/deletable.
CR80 ID printing is available from the employee card. Salary stays out of this screen (Approvals / payroll).

Store users can submit the same non-salary employee details and a passport photo for their assigned shop. Records remain pending approval; salary and subsequent employee edits retain their existing restrictions. A failed photo attachment can be retried on the same saved employee without submitting another record.
