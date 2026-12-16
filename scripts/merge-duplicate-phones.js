/**
 * Gabung customer yang memakai nomor HP sama (batch A3), dan bisa dibatalkan.
 *
 *   npm run merge:dobel -- <keputusan.json>                 → DRY-RUN (hanya laporan, tidak mengubah apa pun)
 *   npm run merge:dobel -- <keputusan.json> --apply         → jalankan penggabungan
 *   npm run merge:dobel -- --undo <log.json> [--nomor 08..] → batalkan (semua grup, atau satu nomor saja)
 *
 * Per grup: customer paling lama dipertahankan. Kendaraan (beserta pembelian,
 * garansi) dan log WA customer lain dipindah ke sana, lalu customer lain yang
 * sudah kosong dihapus. Nama lama dicatat di catatan customer.
 *
 * Sebelum mengubah satu grup, semua data aslinya ditulis ke file log
 * (backups/merge-log-*.json). File itu yang dipakai --undo untuk memisahkan
 * kembali persis seperti semula, dengan id yang sama.
 */
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

try {
  fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split('\n').forEach((line) => {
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
const db = createClient(url, serviceKey)

const args = process.argv.slice(2)
const APPLY = args.includes('--apply')
const UNDO = args.includes('--undo')
const argAfter = (flag) => {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}

function check(res, what) {
  if (res.error) throw new Error(`${what}: ${res.error.message}`)
  return res.data
}

function mergedNote(keep, others, finalName) {
  const lines = []
  const seen = new Set()
  for (const c of [keep, ...others]) {
    const note = (c.catatan_umum || '').trim()
    if (note && !seen.has(note.toLowerCase())) {
      seen.add(note.toLowerCase())
      lines.push(note)
    }
  }
  const oldNames = [...new Set([keep, ...others].map((c) => (c.nama || '').trim()))].filter(
    (n) => n && n.toLowerCase() !== finalName.trim().toLowerCase()
  )
  if (oldNames.length) {
    const today = new Date().toISOString().slice(0, 10)
    lines.push(`Data digabung ${today} (nomor sama). Nama sebelumnya: ${oldNames.join(', ')}`)
  }
  return lines.join('\n') || null
}

async function runMerge(decisionFile) {
  const decisions = JSON.parse(fs.readFileSync(decisionFile, 'utf8'))
  const groups = decisions.groups || []
  console.log(`${APPLY ? 'EKSEKUSI' : 'DRY-RUN (tidak ada yang diubah)'}: ${groups.length} grup dari ${path.basename(decisionFile)}\n`)

  const logFile = path.join(__dirname, '..', 'backups', `merge-log-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`)
  const log = { dibuat: new Date().toISOString(), sumber: path.basename(decisionFile), groups: [] }
  const saveLog = () => fs.writeFileSync(logFile, JSON.stringify(log, null, 2))

  let done = 0, skipped = 0, movedVehicles = 0, removed = 0
  for (const g of groups) {
    const label = `${g.nomor.slice(0, 4)}…${g.nomor.slice(-3)}`
    const current = check(
      await db.from('customer_profiles').select('*').eq('nomor_telp_norm', g.nomor).order('created_at'),
      'baca grup'
    )
    const expected = new Set([g.keep_id, ...g.merge_ids])
    const currentIds = new Set(current.map((c) => c.id))
    const same = expected.size === currentIds.size && [...expected].every((id) => currentIds.has(id))
    if (!same) {
      console.log(`⚠ ${label}: isi grup berubah sejak keputusan dibuat (sekarang ${current.length} customer). DILEWATI, perlu dicek.`)
      skipped++
      continue
    }

    const keep = current.find((c) => c.id === g.keep_id)
    const others = current.filter((c) => c.id !== g.keep_id)
    const vehicles = check(await db.from('vehicles').select('id, customer_id').in('customer_id', g.merge_ids), 'baca kendaraan')
    // Hanya customer_profile_id yang dipindah. Kolom lama wa_logs.customer_id
    // mengacu ke tabel customers (sistem lama), jadi dibiarkan apa adanya.
    const waLogs = check(await db.from('wa_logs').select('id, customer_profile_id').in('customer_profile_id', g.merge_ids), 'baca log WA')

    const finalName = g.nama_akhir
    const newNote = mergedNote(keep, others, finalName)
    const newKode = keep.kode_customer || others.find((o) => o.kode_customer)?.kode_customer || null
    const newAgen = keep.is_agen || others.some((o) => o.is_agen)
    const newDetailAgen = keep.detail_agen || others.find((o) => o.detail_agen)?.detail_agen || null

    console.log(`${APPLY ? '→' : '•'} ${label}  ${current.map((c) => `"${c.nama}"`).join(' + ')}  ⇒  "${finalName}"`)
    console.log(`    pindah ${vehicles.length} kendaraan, ${waLogs.length} log WA; hapus ${others.length} customer kosong${g.kind === 'cek' ? '  [menunggu konfirmasi client]' : ''}`)

    movedVehicles += vehicles.length
    removed += others.length
    if (!APPLY) {
      done++
      continue
    }

    // 1. Catat semua data asli dulu (untuk --undo)
    log.groups.push({
      nomor: g.nomor,
      keep_before: { id: keep.id, nama: keep.nama, catatan_umum: keep.catatan_umum, kode_customer: keep.kode_customer, is_agen: keep.is_agen, detail_agen: keep.detail_agen },
      removed_profiles: others.map(({ nomor_telp_norm, last_purchase_at, ...row }) => row),
      vehicles: vehicles.map((v) => ({ id: v.id, from: v.customer_id })),
      wa_logs: waLogs,
      status: 'mulai',
    })
    const entry = log.groups[log.groups.length - 1]
    saveLog()

    // 2. Pindahkan kendaraan dan log WA
    if (vehicles.length) {
      check(await db.from('vehicles').update({ customer_id: keep.id }).in('id', vehicles.map((v) => v.id)), 'pindah kendaraan')
    }
    if (waLogs.length) {
      check(await db.from('wa_logs').update({ customer_profile_id: keep.id }).in('id', waLogs.map((l) => l.id)), 'pindah log WA')
    }

    // 3. Pastikan customer lain sudah kosong, baru dihapus
    const leftover = check(await db.from('vehicles').select('id').in('customer_id', g.merge_ids), 'cek sisa kendaraan')
    if (leftover.length) throw new Error(`${label}: masih ada ${leftover.length} kendaraan di customer yang akan dihapus. Dihentikan.`)
    check(await db.from('customer_profiles').delete().in('id', g.merge_ids), 'hapus customer kosong')

    // 4. Rapikan customer yang dipertahankan
    check(
      await db.from('customer_profiles').update({ nama: finalName, catatan_umum: newNote, kode_customer: newKode, is_agen: newAgen, detail_agen: newDetailAgen }).eq('id', keep.id),
      'update customer'
    )

    entry.status = 'selesai'
    saveLog()
    done++
  }

  console.log(`\nRingkasan: ${done} grup ${APPLY ? 'digabung' : 'siap digabung'}, ${skipped} dilewati, ${movedVehicles} kendaraan dipindah, ${removed} customer dobel ${APPLY ? 'dihapus' : 'akan dihapus'}.`)
  if (APPLY) console.log(`Log pembatalan: ${logFile}`)
  else console.log('Tidak ada yang diubah. Tambahkan --apply untuk menjalankan.')
}

async function runUndo(logPath, onlyNomor) {
  const log = JSON.parse(fs.readFileSync(logPath, 'utf8'))
  const groups = log.groups.filter((g) => !onlyNomor || g.nomor === onlyNomor)
  if (!groups.length) {
    console.log('Tidak ada grup yang cocok di log.')
    return
  }
  for (const g of groups) {
    const label = `${g.nomor.slice(0, 4)}…${g.nomor.slice(-3)}`
    // 1. Kembalikan customer yang dihapus (id sama)
    if (g.removed_profiles.length) {
      check(await db.from('customer_profiles').upsert(g.removed_profiles, { onConflict: 'id' }), 'kembalikan customer')
    }
    // 2. Kembalikan kendaraan ke pemilik asal
    for (const v of g.vehicles) {
      check(await db.from('vehicles').update({ customer_id: v.from }).eq('id', v.id), 'kembalikan kendaraan')
    }
    // 3. Kembalikan log WA
    for (const l of g.wa_logs) {
      check(await db.from('wa_logs').update({ customer_profile_id: l.customer_profile_id }).eq('id', l.id), 'kembalikan log WA')
    }
    // 4. Kembalikan nama/catatan customer yang dipertahankan
    const { id, ...before } = g.keep_before
    check(await db.from('customer_profiles').update(before).eq('id', id), 'kembalikan customer utama')
    console.log(`↺ ${label}: dipisah kembali (${g.removed_profiles.length + 1} customer, ${g.vehicles.length} kendaraan dikembalikan)`)
  }
}

;(async () => {
  if (UNDO) {
    const logPath = argAfter('--undo')
    if (!logPath) throw new Error('Pakai: --undo <file merge-log.json> [--nomor 08xxxx]')
    await runUndo(logPath, argAfter('--nomor'))
  } else {
    const file = args.find((a) => !a.startsWith('--'))
    if (!file) throw new Error('Pakai: npm run merge:dobel -- <keputusan.json> [--apply]')
    await runMerge(file)
  }
})().catch((err) => {
  console.error('Gagal:', err.message)
  process.exit(1)
})
