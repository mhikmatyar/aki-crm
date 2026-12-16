-- ============================================================
-- Migration 013 — Penyeragaman nomor telepon customer (batch A1)
--
-- Menambah kolom customer_profiles.nomor_telp_norm berisi nomor yang
-- diseragamkan, dipakai sebagai acuan "1 nomor = 1 customer":
--   "0812-3456-7890", "+62 812 3456 7890", "62812...", "812..."  →  "081234567890"
--   kosong, "-", atau kurang dari 8 digit                        →  NULL
--
-- Batch ini BELUM mengunci apa pun (index biasa, bukan UNIQUE).
-- Aturan unik baru dipasang di batch A4, setelah data dobel dibereskan (A3).
-- Aturan yang sama ada di aplikasi: src/lib/phone.ts → normalizePhone().
-- Aman dijalankan ulang (idempotent). Tidak mengubah nomor_telp asli,
-- dan tidak mengubah updated_at customer saat mengisi data lama.
-- Semua langkah dalam satu transaksi: kalau ada yang gagal, tidak ada yang berubah.
--
-- Cara membatalkan (kalau diperlukan):
--   DROP TRIGGER IF EXISTS customer_profiles_phone_norm ON customer_profiles;
--   DROP FUNCTION IF EXISTS trg_customer_profiles_phone_norm();
--   DROP INDEX IF EXISTS idx_customer_profiles_nomor_telp_norm;
--   ALTER TABLE customer_profiles DROP COLUMN IF EXISTS nomor_telp_norm;
--   DROP FUNCTION IF EXISTS normalize_phone(TEXT);
-- ============================================================

BEGIN;

-- 1. Fungsi penyeragaman (IMMUTABLE supaya bisa dipakai di index)
CREATE OR REPLACE FUNCTION normalize_phone(p_raw TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH d AS (
    SELECT regexp_replace(COALESCE(p_raw, ''), '\D', '', 'g') AS digits
  ),
  n AS (
    SELECT CASE
      WHEN digits LIKE '62%' THEN '0' || substr(digits, 3)
      WHEN digits LIKE '8%'  THEN '0' || digits
      ELSE digits
    END AS num
    FROM d
  )
  SELECT CASE WHEN length(num) >= 8 THEN num ELSE NULL END FROM n;
$$;

-- 2. Kolom + index (belum unik)
ALTER TABLE customer_profiles
  ADD COLUMN IF NOT EXISTS nomor_telp_norm TEXT;

CREATE INDEX IF NOT EXISTS idx_customer_profiles_nomor_telp_norm
  ON customer_profiles(nomor_telp_norm);

-- 3. Trigger: isi otomatis setiap kali customer dibuat atau nomornya diubah
CREATE OR REPLACE FUNCTION trg_customer_profiles_phone_norm()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.nomor_telp_norm := normalize_phone(NEW.nomor_telp);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS customer_profiles_phone_norm ON customer_profiles;
CREATE TRIGGER customer_profiles_phone_norm
  BEFORE INSERT OR UPDATE OF nomor_telp ON customer_profiles
  FOR EACH ROW EXECUTE FUNCTION trg_customer_profiles_phone_norm();

-- 4. Isi data lama, tanpa mengubah updated_at customer
--    (trigger updated_at dimatikan sebentar khusus untuk pengisian ini)
DO $$
DECLARE
  has_updated_at_trigger BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'customer_profiles_updated_at'
      AND tgrelid = 'customer_profiles'::regclass
  ) INTO has_updated_at_trigger;

  IF has_updated_at_trigger THEN
    EXECUTE 'ALTER TABLE customer_profiles DISABLE TRIGGER customer_profiles_updated_at';
  END IF;

  UPDATE customer_profiles
  SET nomor_telp_norm = normalize_phone(nomor_telp)
  WHERE nomor_telp_norm IS DISTINCT FROM normalize_phone(nomor_telp);

  IF has_updated_at_trigger THEN
    EXECUTE 'ALTER TABLE customer_profiles ENABLE TRIGGER customer_profiles_updated_at';
  END IF;
END $$;

COMMIT;
