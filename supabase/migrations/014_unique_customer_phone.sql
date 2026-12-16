-- ============================================================
-- Migration 014 — 1 nomor HP = 1 customer (batch A4)
--
-- Memasang aturan unik pada customer_profiles.nomor_telp_norm (kolom dari
-- migration 013). Setelah ini database MENOLAK customer baru atau edit
-- customer yang nomornya sudah dipakai customer lain, termasuk beda format
-- ("0812-...", "+62 812...", "62812...").
-- Customer tanpa nomor valid (kosong, "-", < 8 digit) tidak terkena aturan ini.
--
-- Syarat: nomor dobel sudah dibereskan (batch A3). Kalau masih ada nomor
-- dobel, migration berhenti dengan pesan jelas dan TIDAK mengubah apa pun.
--
-- Cara membatalkan (kalau diperlukan):
--   DROP INDEX IF EXISTS uq_customer_profiles_nomor_telp_norm;
--   CREATE INDEX IF NOT EXISTS idx_customer_profiles_nomor_telp_norm
--     ON customer_profiles(nomor_telp_norm);
-- ============================================================

BEGIN;

-- 1. Pastikan tidak ada nomor dobel
DO $$
DECLARE
  dup_count INTEGER;
  dup_sample TEXT;
BEGIN
  SELECT COUNT(*), string_agg(nomor_telp_norm, ', ')
  INTO dup_count, dup_sample
  FROM (
    SELECT nomor_telp_norm
    FROM customer_profiles
    WHERE nomor_telp_norm IS NOT NULL
    GROUP BY nomor_telp_norm
    HAVING COUNT(*) > 1
    LIMIT 10
  ) d;

  IF dup_count > 0 THEN
    RAISE EXCEPTION 'Masih ada % nomor dobel (contoh: %). Jalankan npm run report:dobel dan bereskan dulu.', dup_count, dup_sample;
  END IF;
END $$;

-- 2. Ganti index biasa dari migration 013 dengan index unik
DROP INDEX IF EXISTS idx_customer_profiles_nomor_telp_norm;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_profiles_nomor_telp_norm
  ON customer_profiles(nomor_telp_norm)
  WHERE nomor_telp_norm IS NOT NULL;

COMMIT;
