-- ============================================================
-- Migration 012 — Purchase date range filter on search_customer_page()
--
-- Menambahkan parameter opsional:
--   - p_date_from : DATE (tanggal_pembelian >= p_date_from)
--   - p_date_to   : DATE (tanggal_pembelian <= p_date_to)
-- Aman dijalankan ulang (idempotent). Tidak mengubah struktur tabel maupun data.
-- ============================================================

BEGIN;

DROP FUNCTION IF EXISTS search_customer_page(
  TEXT, TEXT, TEXT, INT, INT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT
);

DROP FUNCTION IF EXISTS search_customer_page(
  TEXT, TEXT, TEXT, INT, INT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT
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
  p_model TEXT DEFAULT NULL,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL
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
      COALESCE(NULLIF(lower(btrim(p_trade_in)), ''), 'all') AS trade_in_norm,
      p_date_from AS date_from_val,
      p_date_to AS date_to_val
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
      -- 5. Filter level pembelian (Cabang, Garansi, Aki, Tukar Tambah, Tanggal Pembelian)
      AND (
        (
          p.branch_norm IS NULL
          AND p.warranty_norm = 'all'
          AND p.warranty_months_val IS NULL
          AND p.battery_brand_norm IS NULL
          AND p.battery_type_norm IS NULL
          AND p.trade_in_norm = 'all'
          AND p.date_from_val IS NULL
          AND p.date_to_val IS NULL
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
            AND (p.date_from_val IS NULL OR vp.tanggal_pembelian >= p.date_from_val)
            AND (p.date_to_val IS NULL OR vp.tanggal_pembelian <= p.date_to_val)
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
  TEXT, TEXT, TEXT, INT, INT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT, DATE, DATE
) TO authenticated;

COMMIT;
