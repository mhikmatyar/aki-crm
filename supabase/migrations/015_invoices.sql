-- ============================================================
-- Migration 015 — Invoices (Fase B, batch B1)
--
-- Adds two NEW tables and two functions. No existing table or row is
-- changed, so the live site keeps working exactly as before.
--
--   invoices        1 invoice = 1 kunjungan customer (PA-XXXXX + link token)
--   invoice_items   1 baris = 1 aki (salinan data pembelian saat invoice dibuat)
--
--   create_invoice_for_purchase(purchase_id)
--     Returns the active invoice that holds this purchase, or creates one.
--     A new invoice takes every purchase of the same customer on the same
--     date that has no invoice yet and was entered within 30 minutes of the
--     previous one (1 kunjungan = 1 invoice).
--
--   generate_invoice_number()
--     'PA-' + 5 characters without look-alikes (no 0/O, 1/I/L, U).
--
-- Undo (only while no real invoice has been made):
--   DROP FUNCTION IF EXISTS create_invoice_for_purchase(UUID, INT);
--   DROP FUNCTION IF EXISTS generate_invoice_number();
--   DROP TABLE IF EXISTS invoice_items;
--   DROP TABLE IF EXISTS invoices;
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE
    CHECK (invoice_number ~ '^PA-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{5}$'),
  -- Long random token for the public link (B7). Never derived from the number.
  public_token TEXT NOT NULL UNIQUE CHECK (length(public_token) >= 32),

  customer_profile_id UUID NOT NULL REFERENCES customer_profiles(id) ON DELETE CASCADE,
  -- Copies taken when the invoice is made, so an old invoice never changes.
  customer_nama TEXT NOT NULL,
  customer_telp TEXT,

  tanggal DATE NOT NULL,
  total NUMERIC NOT NULL DEFAULT 0,

  -- Sending (B3) and cancelling (B6)
  sent_at TIMESTAMPTZ,
  send_count INT NOT NULL DEFAULT 0,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users,
  revoke_reason TEXT,

  created_by UUID REFERENCES auth.users,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_customer
  ON invoices(customer_profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  -- SET NULL: deleting a purchase keeps the copy on the invoice.
  vehicle_purchase_id UUID REFERENCES vehicle_purchases(id) ON DELETE SET NULL,
  position INT NOT NULL DEFAULT 1,

  -- Copies of the purchase and vehicle at the time the invoice was made
  jenis_mobil TEXT,
  merek_mobil TEXT,
  plat_nomor TEXT,
  merek_aki TEXT NOT NULL,
  tipe_aki TEXT NOT NULL,
  harga NUMERIC NOT NULL DEFAULT 0,
  tanggal_pembelian DATE NOT NULL,
  durasi_garansi_bulan INT NOT NULL DEFAULT 12,
  tukar_tambah BOOLEAN NOT NULL DEFAULT false,

  -- Mirrors invoices.revoked_at, so the index below can free the purchase
  revoked BOOLEAN NOT NULL DEFAULT false,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice
  ON invoice_items(invoice_id, position);

-- 1 purchase can be in only 1 active invoice. A cancelled invoice frees it.
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoice_items_active_purchase
  ON invoice_items(vehicle_purchase_id)
  WHERE vehicle_purchase_id IS NOT NULL AND NOT revoked;

DROP TRIGGER IF EXISTS invoices_updated_at ON invoices;
CREATE TRIGGER invoices_updated_at BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ------------------------------------------------------------
-- 2. Row Level Security
--    Logged-in staff can read. Writing goes only through the functions
--    below (and later batches), never straight from the browser.
--    The public link (B7) will read through the server, not through anon.
-- ------------------------------------------------------------
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invoices_select" ON invoices;
CREATE POLICY "invoices_select" ON invoices
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "invoice_items_select" ON invoice_items;
CREATE POLICY "invoice_items_select" ON invoice_items
  FOR SELECT TO authenticated USING (true);

-- ------------------------------------------------------------
-- 3. Invoice number: PA-XXXXX
--    30 characters: digits 2-9 and letters without I, L, O, U.
--    30^5 = about 24 million codes; UNIQUE above guards against repeats.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION generate_invoice_number()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
DECLARE
  v_alphabet CONSTANT TEXT := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_bytes BYTEA := uuid_send(gen_random_uuid());
  v_code TEXT := 'PA-';
  i INT;
BEGIN
  -- Bytes 0-4 of a v4 UUID are fully random.
  FOR i IN 0..4 LOOP
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 30) + 1, 1);
  END LOOP;
  RETURN v_code;
END;
$$;

-- ------------------------------------------------------------
-- 4. Get or create the invoice for a purchase
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_invoice_for_purchase(
  p_purchase_id UUID,
  p_gap_minutes INT DEFAULT 30
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer UUID;
  v_tanggal DATE;
  v_existing UUID;
  v_ids UUID[];
  v_invoice UUID;
  v_attempt INT := 0;
  v_gap INTERVAL := make_interval(mins => LEAST(GREATEST(COALESCE(p_gap_minutes, 30), 0), 720));
BEGIN
  SELECT v.customer_id, vp.tanggal_pembelian
    INTO v_customer, v_tanggal
  FROM vehicle_purchases vp
  JOIN vehicles v ON v.id = vp.vehicle_id
  WHERE vp.id = p_purchase_id;

  IF v_customer IS NULL THEN
    RAISE EXCEPTION 'Pembelian tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  -- One invoice job per customer at a time, so two admins opening the
  -- modal together get the same invoice instead of two.
  PERFORM pg_advisory_xact_lock(hashtextextended('invoice:' || v_customer::text, 0));

  SELECT ii.invoice_id INTO v_existing
  FROM invoice_items ii
  WHERE ii.vehicle_purchase_id = p_purchase_id AND NOT ii.revoked
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- Purchases of this customer on this date without an invoice, split into
  -- visits wherever the gap between two inputs is longer than v_gap.
  WITH cand AS (
    SELECT vp.id, vp.created_at
    FROM vehicle_purchases vp
    JOIN vehicles v ON v.id = vp.vehicle_id
    WHERE v.customer_id = v_customer
      AND vp.tanggal_pembelian = v_tanggal
      AND NOT EXISTS (
        SELECT 1 FROM invoice_items ii
        WHERE ii.vehicle_purchase_id = vp.id AND NOT ii.revoked
      )
  ),
  marked AS (
    SELECT id, created_at,
      CASE
        WHEN lag(created_at) OVER w IS NULL THEN 1
        WHEN created_at - lag(created_at) OVER w > v_gap THEN 1
        ELSE 0
      END AS is_new_visit
    FROM cand
    WINDOW w AS (ORDER BY created_at, id)
  ),
  grouped AS (
    SELECT id, created_at,
      sum(is_new_visit) OVER (ORDER BY created_at, id) AS visit
    FROM marked
  )
  SELECT array_agg(id ORDER BY created_at, id) INTO v_ids
  FROM grouped
  WHERE visit = (SELECT visit FROM grouped WHERE id = p_purchase_id);

  LOOP
    BEGIN
      INSERT INTO invoices (
        invoice_number, public_token, customer_profile_id,
        customer_nama, customer_telp, tanggal, total, created_by
      )
      SELECT
        generate_invoice_number(),
        replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
        cp.id, cp.nama, cp.nomor_telp, v_tanggal,
        (SELECT COALESCE(sum(harga_beli), 0) FROM vehicle_purchases WHERE id = ANY (v_ids)),
        auth.uid()
      FROM customer_profiles cp
      WHERE cp.id = v_customer
      RETURNING id INTO v_invoice;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      -- Number (or token) already taken: try a new one.
      v_attempt := v_attempt + 1;
      IF v_attempt >= 10 THEN
        RAISE;
      END IF;
    END;
  END LOOP;

  INSERT INTO invoice_items (
    invoice_id, vehicle_purchase_id, position,
    jenis_mobil, merek_mobil, plat_nomor,
    merek_aki, tipe_aki, harga, tanggal_pembelian,
    durasi_garansi_bulan, tukar_tambah
  )
  SELECT
    v_invoice, vp.id,
    row_number() OVER (ORDER BY vp.created_at, vp.id),
    v.jenis_mobil, v.merek_mobil, v.plat_nomor,
    vp.merek_aki, vp.tipe_aki, vp.harga_beli, vp.tanggal_pembelian,
    vp.durasi_garansi_bulan, vp.tukar_tambah
  FROM vehicle_purchases vp
  JOIN vehicles v ON v.id = vp.vehicle_id
  WHERE vp.id = ANY (v_ids);

  RETURN v_invoice;
END;
$$;

REVOKE ALL ON FUNCTION create_invoice_for_purchase(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_invoice_for_purchase(UUID, INT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION generate_invoice_number() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION generate_invoice_number() TO authenticated, service_role;

COMMIT;
