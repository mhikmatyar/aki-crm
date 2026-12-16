/**
 * Laporan nomor HP dobel (batch A1) — hanya MEMBACA database.
 *
 * Pakai: npm run report:dobel
 * Hasil: backups/laporan-nomor-dobel-YYYY-MM-DD.csv (bisa dibuka di Excel)
 *        Kolom "KEPUTUSAN" dikosongkan untuk diisi client (batch A2).
 *
 * Kalau migration 013 sudah dijalankan, script juga mengecek bahwa kolom
 * customer_profiles.nomor_telp_norm sama dengan aturan di bawah.
 */
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

try {
  const envContent = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8')
  envContent.split('\n').forEach((line) => {
    const [k, ...v] = line.trim().split('=')
    if (k && v.length > 0) process.env[k] = v.join('=')
  })
} catch {}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error('NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local')
  process.exit(1)
}
const client = createClient(url, serviceKey)

// Harus sama dengan src/lib/phone.ts dan normalize_phone() di migration 013
function normalizePhone(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '')
  let num = digits
  if (digits.startsWith('62')) num = '0' + digits.slice(2)
  else if (digits.startsWith('8')) num = '0' + digits
  return num.length >= 8 ? num : null
}

const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
// Nomor ditulis sebagai teks supaya Excel tidak membuang angka 0 di depan
const csvPhone = (val) => (val ? `="${String(val).replace(/"/g, '')}"` : '""')

function suggestion(group) {
  const names = group.map((c) => (c.nama || '').trim().toLowerCase())
  const realNames = names.filter((n) => !n.startsWith('pelanggan'))
  if (new Set(names).size === 1) return 'Nama sama: kemungkinan orang yang sama'
  if (realNames.length < names.length && new Set(realNames).size <= 1) {
    return 'Ada nama sementara "Pelanggan ...": gunakan nama asli'
  }
  const firstWords = new Set(realNames.map((n) => n.replace(/^(pak|bu|ibu|bapak|suk)\s+/, '').split(/\s+/).pop()))
  if (firstWords.size === 1) return 'Nama mirip: kemungkinan orang yang sama'
  return 'Nama berbeda: perlu dicek (keluarga / orang lain?)'
}

async function run() {
  console.log('Membaca data customer...')
  let all = []
  let hasNormColumn = true
  for (let from = 0; ; from += 1000) {
    let { data, error } = await client
      .from('customer_profiles')
      .select('id, kode_customer, nama, nomor_telp, nomor_telp_norm, is_agen, created_at, vehicles(jenis_mobil, plat_nomor, vehicle_purchases(tanggal_pembelian))')
      .order('created_at', { ascending: true })
      .range(from, from + 999)
    if (error && /nomor_telp_norm/.test(error.message)) {
      hasNormColumn = false
      ;({ data, error } = await client
        .from('customer_profiles')
        .select('id, kode_customer, nama, nomor_telp, is_agen, created_at, vehicles(jenis_mobil, plat_nomor, vehicle_purchases(tanggal_pembelian))')
        .order('created_at', { ascending: true })
        .range(from, from + 999))
    }
    if (error) {
      console.error('Gagal membaca data:', error.message)
      process.exit(1)
    }
    all.push(...data)
    if (data.length < 1000) break
  }

  // Verifikasi kolom database vs aturan aplikasi
  if (hasNormColumn) {
    const mismatch = all.filter((c) => (c.nomor_telp_norm ?? null) !== normalizePhone(c.nomor_telp))
    console.log(`Cek kolom nomor_telp_norm: ${all.length - mismatch.length}/${all.length} cocok`)
    mismatch.slice(0, 5).forEach((c) => console.log('  TIDAK COCOK:', c.id, JSON.stringify(c.nomor_telp), '→ db:', c.nomor_telp_norm, '| app:', normalizePhone(c.nomor_telp)))
  } else {
    console.log('Kolom nomor_telp_norm belum ada (migration 013 belum dijalankan). Laporan tetap dibuat.')
  }

  const groups = new Map()
  const noPhone = []
  for (const c of all) {
    const norm = normalizePhone(c.nomor_telp)
    if (!norm) {
      noPhone.push(c)
      continue
    }
    if (!groups.has(norm)) groups.set(norm, [])
    groups.get(norm).push(c)
  }
  const dupGroups = [...groups.entries()].filter(([, g]) => g.length > 1).sort((a, b) => b[1].length - a[1].length)

  const summarize = (c) => {
    const vehicles = c.vehicles || []
    const purchases = vehicles.flatMap((v) => v.vehicle_purchases || [])
    const last = purchases.map((p) => p.tanggal_pembelian).filter(Boolean).sort().pop() || ''
    return {
      kendaraan: vehicles.map((v) => [v.jenis_mobil, v.plat_nomor].filter(Boolean).join(' ')).join(' | '),
      jumlahPembelian: purchases.length,
      terakhir: last,
    }
  }

  const header = ['Grup', 'Nomor (diseragamkan)', 'Jumlah customer', 'Kode customer', 'Nama', 'Nomor asli', 'Agen', 'Kendaraan', 'Jumlah pembelian', 'Pembelian terakhir', 'Customer sejak', 'Saran', 'KEPUTUSAN (GABUNG ke nama ini / PISAH + nomor baru)']
  const rows = []
  dupGroups.forEach(([norm, group], i) => {
    const hint = suggestion(group)
    group.forEach((c, j) => {
      const s = summarize(c)
      rows.push([
        csvCell(i + 1),
        csvPhone(norm),
        csvCell(group.length),
        csvCell(c.kode_customer || ''),
        csvCell(c.nama),
        csvPhone(c.nomor_telp),
        csvCell(c.is_agen ? 'Ya' : ''),
        csvCell(s.kendaraan),
        csvCell(s.jumlahPembelian),
        csvCell(s.terakhir),
        csvCell((c.created_at || '').slice(0, 10)),
        csvCell(j === 0 ? hint : ''),
        csvCell(''),
      ].join(','))
    })
  })

  const noPhoneRows = noPhone.map((c) => {
    const s = summarize(c)
    return [csvCell('-'), csvCell(''), csvCell(''), csvCell(c.kode_customer || ''), csvCell(c.nama), csvPhone(c.nomor_telp || ''), csvCell(c.is_agen ? 'Ya' : ''), csvCell(s.kendaraan), csvCell(s.jumlahPembelian), csvCell(s.terakhir), csvCell((c.created_at || '').slice(0, 10)), csvCell('Tanpa nomor valid: lengkapi nomor atau biarkan'), csvCell('')].join(',')
  })

  const lines = [
    'sep=,',
    header.map(csvCell).join(','),
    ...rows,
    '',
    csvCell(`CUSTOMER TANPA NOMOR VALID (${noPhone.length})`),
    ...noPhoneRows,
  ]

  const dir = path.join(__dirname, '..', 'backups')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `laporan-nomor-dobel-${new Date().toISOString().slice(0, 10)}.csv`)
  fs.writeFileSync(file, '﻿' + lines.join('\r\n'), 'utf8')

  console.log(`Total customer           : ${all.length}`)
  console.log(`Nomor dobel              : ${dupGroups.length} nomor (${dupGroups.reduce((s, [, g]) => s + g.length, 0)} customer)`)
  console.log(`Tanpa nomor valid        : ${noPhone.length} customer`)
  console.log(`Laporan                  : ${file}`)
}

run().catch((err) => {
  console.error('Laporan gagal:', err)
  process.exit(1)
})
