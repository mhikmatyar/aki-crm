-- ============================================================
-- Migration 011 — Master vehicle_models + p_model filter on search_customer_page()
--
-- 1. Membuat tabel master `vehicle_models` (merek_mobil, nama_model) agar daftar
--    jenis/model kendaraan rapi dan otomatis bertambah saat admin input model baru.
-- 2. Memperbarui fungsi `search_customer_page()` dengan parameter opsional
--    `p_model TEXT DEFAULT NULL` (pencocokan fleksibel ILIKE '%model%').
-- Aman dijalankan ulang (idempotent). Tidak mengubah tabel/data `vehicles`.
-- ============================================================

-- 1. Tabel master model kendaraan
CREATE TABLE IF NOT EXISTS vehicle_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merek_mobil TEXT NOT NULL,
  nama_model TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicle_models_unique_brand_model
  ON vehicle_models (upper(btrim(merek_mobil)), upper(btrim(nama_model)));

CREATE INDEX IF NOT EXISTS idx_vehicle_models_brand
  ON vehicle_models (upper(btrim(merek_mobil)));

ALTER TABLE vehicle_models ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'vehicle_models' AND policyname = 'Authenticated users can view vehicle_models'
  ) THEN
    CREATE POLICY "Authenticated users can view vehicle_models"
      ON vehicle_models FOR SELECT
      TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'vehicle_models' AND policyname = 'Authenticated users can insert vehicle_models'
  ) THEN
    CREATE POLICY "Authenticated users can insert vehicle_models"
      ON vehicle_models FOR INSERT
      TO authenticated
      WITH CHECK (true);
  END IF;
END $$;

-- 2. Seed daftar master awal model kendaraan
INSERT INTO vehicle_models (merek_mobil, nama_model)
VALUES
  ('TOYOTA', 'AVANZA'),
  ('TOYOTA', 'VELOZ'),
  ('TOYOTA', 'RUSH'),
  ('TOYOTA', 'FORTUNER'),
  ('TOYOTA', 'INNOVA'),
  ('TOYOTA', 'INNOVA REBORN'),
  ('TOYOTA', 'INNOVA ZENIX'),
  ('TOYOTA', 'CALYA'),
  ('TOYOTA', 'AGYA'),
  ('TOYOTA', 'RAIZE'),
  ('TOYOTA', 'KIJANG'),
  ('TOYOTA', 'YARIS'),
  ('TOYOTA', 'HILUX'),
  ('TOYOTA', 'HIACE'),
  ('TOYOTA', 'SIENTA'),
  ('TOYOTA', 'VIOS'),
  ('TOYOTA', 'CAMRY'),
  ('TOYOTA', 'COROLLA'),
  ('TOYOTA', 'ALPHARD'),
  ('TOYOTA', 'VOXY'),
  ('HONDA', 'BRIO'),
  ('HONDA', 'CRV'),
  ('HONDA', 'HRV'),
  ('HONDA', 'BRV'),
  ('HONDA', 'JAZZ'),
  ('HONDA', 'MOBILIO'),
  ('HONDA', 'CIVIC'),
  ('HONDA', 'CITY'),
  ('HONDA', 'CITY HATCHBACK'),
  ('HONDA', 'WRV'),
  ('HONDA', 'ACCORD'),
  ('HONDA', 'FREED'),
  ('DAIHATSU', 'SIGRA'),
  ('DAIHATSU', 'TERIOS'),
  ('DAIHATSU', 'AYLA'),
  ('DAIHATSU', 'XENIA'),
  ('DAIHATSU', 'GRAN MAX'),
  ('DAIHATSU', 'ROCKY'),
  ('DAIHATSU', 'SIRION'),
  ('DAIHATSU', 'TAFT'),
  ('DAIHATSU', 'TARUNA'),
  ('DAIHATSU', 'ESPAS'),
  ('DAIHATSU', 'CHARADE'),
  ('MITSUBISHI', 'PAJERO'),
  ('MITSUBISHI', 'XPANDER'),
  ('MITSUBISHI', 'XPANDER CROSS'),
  ('MITSUBISHI', 'L300'),
  ('MITSUBISHI', 'TRITON'),
  ('MITSUBISHI', 'OUTLANDER'),
  ('MITSUBISHI', 'MIRAGE'),
  ('MITSUBISHI', 'XFORCE'),
  ('MITSUBISHI', 'CANTER'),
  ('MITSUBISHI', 'FUSO'),
  ('MITSUBISHI', 'STRADA'),
  ('SUZUKI', 'ERTIGA'),
  ('SUZUKI', 'CARRY'),
  ('SUZUKI', 'KARIMUN'),
  ('SUZUKI', 'XL7'),
  ('SUZUKI', 'SPLASH'),
  ('SUZUKI', 'IGNIS'),
  ('SUZUKI', 'APV'),
  ('SUZUKI', 'GRAND VITARA'),
  ('SUZUKI', 'SX4'),
  ('SUZUKI', 'JIMNY'),
  ('SUZUKI', 'SWIFT'),
  ('SUZUKI', 'BALENO'),
  ('SUZUKI', 'KATANA'),
  ('NISSAN', 'GRAND LIVINA'),
  ('NISSAN', 'MARCH'),
  ('NISSAN', 'X-TRAIL'),
  ('NISSAN', 'JUKE'),
  ('NISSAN', 'EVALIA'),
  ('NISSAN', 'TERRANO'),
  ('HYUNDAI', 'STARGAZER'),
  ('HYUNDAI', 'CRETA'),
  ('HYUNDAI', 'IONIQ 5'),
  ('HYUNDAI', 'PALISADE'),
  ('HYUNDAI', 'VERNA'),
  ('HYUNDAI', 'SANTA FE'),
  ('WULING', 'CONFERO'),
  ('WULING', 'CORTEZ'),
  ('WULING', 'ALMAZ'),
  ('WULING', 'ALVEZ'),
  ('WULING', 'AIR EV'),
  ('WULING', 'BINGUO'),
  ('MAZDA', 'CX-5'),
  ('MAZDA', 'CX-3'),
  ('MAZDA', 'MAZDA 2'),
  ('MAZDA', 'MAZDA 3'),
  ('MAZDA', 'BIANTE'),
  ('ISUZU', 'PANTHER'),
  ('ISUZU', 'ELF'),
  ('ISUZU', 'TRAGA'),
  ('ISUZU', 'MU-X'),
  ('HINO', 'DUTRO'),
  ('HINO', 'FM'),
  ('HINO', 'TRUK LOHAN'),
  ('CHEVROLET', 'SPIN'),
  ('CHEVROLET', 'TRAILBLAZER'),
  ('CHEVROLET', 'BLAZER'),
  ('CHEVROLET', 'COLORADO'),
  ('CHEVROLET', 'CAPTIVA'),
  ('FORD', 'ECOSPORT'),
  ('FORD', 'ESCAPE'),
  ('FORD', 'FIESTA'),
  ('FORD', 'RANGER'),
  ('MERCEDES-BENZ', 'C200'),
  ('MERCEDES-BENZ', 'E200'),
  ('MERCEDES-BENZ', 'GLB'),
  ('MERCEDES-BENZ', 'GLC 200'),
  ('BMW', 'E46'),
  ('BMW', 'X1'),
  ('BMW', 'X3'),
  ('BMW', '320i'),
  ('MINI', 'MINI COOPER'),
  ('KIA', 'PICANTO'),
  ('KIA', 'VISTO'),
  ('KIA', 'SONET'),
  ('KIA', 'SELTOS'),
  ('DATSUN', 'DATSUN GO'),
  ('MG', 'MG HS'),
  ('MG', 'MG GT'),
  ('MG', 'MG ZS'),
  ('CHERY', 'OMODA'),
  ('CHERY', 'TIGGO'),
  ('BYD', 'BYD M6'),
  ('BYD', 'ATTO 3'),
  ('BYD', 'DOLPHIN'),
  ('BYD', 'SEAL'),
  ('DFSK', 'GLORY'),
  ('DFSK', 'SUPER CAB'),
  ('HONDA (Motor)', 'VARIO'),
  ('HONDA (Motor)', 'BEAT'),
  ('HONDA (Motor)', 'PCX'),
  ('HONDA (Motor)', 'SCOOPY'),
  ('HONDA (Motor)', 'GENIO'),
  ('HONDA (Motor)', 'REVO'),
  ('HONDA (Motor)', 'STYLO'),
  ('HONDA (Motor)', 'CBR 150'),
  ('HONDA (Motor)', 'CBR 250'),
  ('HONDA (Motor)', 'SPACY'),
  ('HONDA (Motor)', 'BLADE'),
  ('HONDA (Motor)', 'SUPRA'),
  ('YAMAHA (Motor)', 'NMAX'),
  ('YAMAHA (Motor)', 'AEROX'),
  ('YAMAHA (Motor)', 'XMAX'),
  ('YAMAHA (Motor)', 'MIO'),
  ('YAMAHA (Motor)', 'JUPITER'),
  ('YAMAHA (Motor)', 'GEAR'),
  ('YAMAHA (Motor)', 'VIXION'),
  ('YAMAHA (Motor)', 'FREEGO'),
  ('YAMAHA (Motor)', 'FAZZIO'),
  ('YAMAHA (Motor)', 'SCORPIO'),
  ('KAWASAKI (Motor)', 'NINJA'),
  ('KAWASAKI (Motor)', 'NINJA 250'),
  ('KAWASAKI (Motor)', 'ZX-25R'),
  ('KAWASAKI (Motor)', 'KLX'),
  ('VESPA (Motor)', 'VESPA MATIC'),
  ('VESPA (Motor)', 'VESPA'),
  ('QJ MOTOR', 'QJ SRV 250'),
  ('MOTOR LISTRIK', 'MOTOR LISTRIK'),
  ('MOTOR (Lainnya)', 'MOTOR'),
  ('GENSET / BATERAI', 'GENSET'),
  ('ALAT BERAT / INDUSTRI', 'EXCAVATOR'),
  ('ALAT BERAT / INDUSTRI', 'FORKLIFT'),
  ('ALAT BERAT / INDUSTRI', 'TRAKTOR'),
  ('ALAT BERAT / INDUSTRI', 'ALAT BERAT'),
  ('KAPAL / MARINE', 'KAPAL'),
  ('MAINAN / HOBI', 'MAINAN ANAK'),
  ('LAINNYA', 'TRUK'),
  ('LAINNYA', 'LAINNYA')
ON CONFLICT DO NOTHING;

-- 3. Update fungsi search_customer_page dengan p_model
BEGIN;

DROP FUNCTION IF EXISTS search_customer_page(
  TEXT, TEXT, TEXT, INT, INT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION search_customer_page(
  p_search TEXT DEFAULT NULL,
  p_age TEXT DEFAULT 'all',
  p_sort TEXT DEFAULT 'newest',
  p_limit INT DEFAULT 20,
  p_offset INT DEFAULT 0,
  p_brand TEXT DEFAULT NULL,
  p_branch TEXT DEFAULT NULL,
  p_customer_type TEXT DEFAULT 'all',
  p_warranty TEXT DEFAULT 'all',
  p_warranty_months INT DEFAULT NULL,
  p_battery_brand TEXT DEFAULT NULL,
  p_battery_type TEXT DEFAULT NULL,
  p_trade_in TEXT DEFAULT 'all',
  p_model TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH params AS (
    SELECT
      CASE
        WHEN NULLIF(btrim(p_search), '') IS NULL THEN NULL
        ELSE '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      END AS pat,
      NULLIF(lower(btrim(p_brand)), '') AS brand_norm,
      CASE
        WHEN NULLIF(btrim(p_model), '') IS NULL THEN NULL
        ELSE '%' || replace(replace(replace(btrim(p_model), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      END AS model_pat,
      NULLIF(lower(btrim(p_branch)), '') AS branch_norm,
      COALESCE(NULLIF(lower(btrim(p_customer_type)), ''), 'all') AS customer_type_norm,
      COALESCE(NULLIF(lower(btrim(p_warranty)), ''), 'all') AS warranty_norm,
      p_warranty_months AS warranty_months_val,
      NULLIF(lower(btrim(p_battery_brand)), '') AS battery_brand_norm,
      NULLIF(lower(btrim(p_battery_type)), '') AS battery_type_norm,
      COALESCE(NULLIF(lower(btrim(p_trade_in)), ''), 'all') AS trade_in_norm
  ),
  filtered AS (
    SELECT
      cp.id,
      cp.nama,
      COALESCE(cp.last_purchase_at::timestamptz, cp.created_at) AS sort_date
    FROM customer_profiles cp, params p
    WHERE
      -- 1. Text search
      (
        p.pat IS NULL
        OR cp.nama ILIKE p.pat
        OR cp.nomor_telp ILIKE p.pat
        OR cp.kode_customer ILIKE p.pat
        OR EXISTS (
          SELECT 1 FROM vehicles v
          WHERE v.customer_id = cp.id
            AND (v.plat_nomor ILIKE p.pat OR v.jenis_mobil ILIKE p.pat OR v.merek_mobil ILIKE p.pat)
        )
        OR EXISTS (
          SELECT 1 FROM vehicles v
          JOIN vehicle_purchases vp ON vp.vehicle_id = v.id
          WHERE v.customer_id = cp.id
            AND (vp.merek_aki ILIKE p.pat OR vp.tipe_aki ILIKE p.pat)
        )
      )
      -- 2. Usia pembelian terakhir
      AND (
        COALESCE(p_age, 'all') = 'all'
        OR (p_age = '<3'    AND cp.last_purchase_at >= CURRENT_DATE - INTERVAL '3 months')
        OR (p_age = '3-6'   AND cp.last_purchase_at <  CURRENT_DATE - INTERVAL '3 months'
                            AND cp.last_purchase_at >= CURRENT_DATE - INTERVAL '6 months')
        OR (p_age = '6-12'  AND cp.last_purchase_at <  CURRENT_DATE - INTERVAL '6 months'
                            AND cp.last_purchase_at >= CURRENT_DATE - INTERVAL '12 months')
        OR (p_age = '12-18' AND cp.last_purchase_at <  CURRENT_DATE - INTERVAL '12 months'
                            AND cp.last_purchase_at >= CURRENT_DATE - INTERVAL '18 months')
        OR (p_age = '>18'   AND cp.last_purchase_at <  CURRENT_DATE - INTERVAL '18 months')
      )
      -- 3. Tipe customer (Agen / Regular)
      AND (
        p.customer_type_norm = 'all'
        OR (p.customer_type_norm = 'agen' AND cp.is_agen IS TRUE)
        OR (p.customer_type_norm = 'regular' AND COALESCE(cp.is_agen, FALSE) IS FALSE)
      )
      -- 4. Merek & Model kendaraan
      AND (
        (p.brand_norm IS NULL AND p.model_pat IS NULL)
        OR EXISTS (
          SELECT 1 FROM vehicles v
          WHERE v.customer_id = cp.id
            AND (p.brand_norm IS NULL OR lower(btrim(v.merek_mobil)) = p.brand_norm)
            AND (p.model_pat IS NULL OR v.jenis_mobil ILIKE p.model_pat)
        )
      )
      -- 5. Filter level pembelian
      AND (
        (
          p.branch_norm IS NULL
          AND p.warranty_norm = 'all'
          AND p.warranty_months_val IS NULL
          AND p.battery_brand_norm IS NULL
          AND p.battery_type_norm IS NULL
          AND p.trade_in_norm = 'all'
        )
        OR EXISTS (
          SELECT 1
          FROM vehicles v
          JOIN vehicle_purchases vp ON vp.vehicle_id = v.id
          WHERE v.customer_id = cp.id
            AND (p.brand_norm IS NULL OR lower(btrim(v.merek_mobil)) = p.brand_norm)
            AND (p.model_pat IS NULL OR v.jenis_mobil ILIKE p.model_pat)
            AND (p.branch_norm IS NULL OR lower(btrim(vp.lokasi_cabang)) = p.branch_norm)
            AND (p.warranty_months_val IS NULL OR vp.durasi_garansi_bulan = p.warranty_months_val)
            AND (p.battery_brand_norm IS NULL OR lower(btrim(vp.merek_aki)) = p.battery_brand_norm)
            AND (p.battery_type_norm IS NULL OR lower(btrim(vp.tipe_aki)) = p.battery_type_norm)
            AND (
              p.trade_in_norm = 'all'
              OR (p.trade_in_norm = 'yes' AND vp.tukar_tambah IS TRUE)
              OR (p.trade_in_norm = 'no' AND COALESCE(vp.tukar_tambah, FALSE) IS FALSE)
            )
            AND (
              p.warranty_norm = 'all'
              OR (
                p.warranty_norm = 'valid'
                AND vp.tanggal_pembelian IS NOT NULL
                AND (vp.tanggal_pembelian + make_interval(months => COALESCE(vp.durasi_garansi_bulan, 0)))::date >= CURRENT_DATE
              )
              OR (
                p.warranty_norm = 'expiring'
                AND vp.tanggal_pembelian IS NOT NULL
                AND (vp.tanggal_pembelian + make_interval(months => COALESCE(vp.durasi_garansi_bulan, 0)))::date >= CURRENT_DATE
                AND (vp.tanggal_pembelian + make_interval(months => COALESCE(vp.durasi_garansi_bulan, 0)))::date <= (CURRENT_DATE + INTERVAL '30 days')::date
              )
              OR (
                p.warranty_norm = 'expired'
                AND (
                  vp.tanggal_pembelian IS NULL
                  OR (vp.tanggal_pembelian + make_interval(months => COALESCE(vp.durasi_garansi_bulan, 0)))::date < CURRENT_DATE
                )
              )
            )
        )
      )
  ),
  page AS (
    SELECT
      f.id,
      ROW_NUMBER() OVER (
        ORDER BY
          CASE WHEN p_sort = 'name' THEN lower(f.nama) END ASC,
          CASE WHEN p_sort = 'oldest' THEN f.sort_date END ASC,
          CASE WHEN p_sort NOT IN ('name', 'oldest') OR p_sort IS NULL THEN f.sort_date END DESC,
          f.id
      ) AS rn
    FROM filtered f
  )
  SELECT jsonb_build_object(
    'total', (SELECT COUNT(*) FROM filtered),
    'ids', COALESCE(
      (SELECT jsonb_agg(pg.id ORDER BY pg.rn)
       FROM page pg
       WHERE pg.rn > GREATEST(p_offset, 0)
         AND pg.rn <= GREATEST(p_offset, 0) + LEAST(GREATEST(p_limit, 1), 500)),
      '[]'::jsonb
    )
  );
$$;

GRANT EXECUTE ON FUNCTION search_customer_page(
  TEXT, TEXT, TEXT, INT, INT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT
) TO authenticated;

COMMIT;

