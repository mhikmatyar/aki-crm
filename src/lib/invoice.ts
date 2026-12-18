import { addMonths, format, parseISO } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'

/**
 * Store details printed on every invoice.
 *
 * Change them here only; every invoice reads from this object when it is
 * shown, so a change here also shows on invoices made earlier.
 *
 * The signature area shows only the store stamp (no signer name), as the
 * client asked on 2026-12-18. Warranty terms are left empty for now; the
 * "Ketentuan Garansi" block is hidden while the list is empty.
 */
export const INVOICE_STORE: {
  nama: string
  alamat: string
  telp: string
  ketentuanGaransi: readonly string[]
  ucapan: string
  logo: string
  cap: string
} = {
  nama: 'Pusat Aki',
  alamat: 'Jl. Dr. M. Isa, Duku, Kec. Ilir Tim. II, Kota Palembang, Sumatera Selatan 30114',
  telp: '0821-7263-678',
  ketentuanGaransi: [],
  ucapan: 'Terima kasih telah memilih Pusat Aki',
  logo: '/logo-app.png',
  cap: '/cap-toko.png',
}

/** True while any store detail is still a [PLACEHOLDER]. */
export function invoiceStoreHasPlaceholders(): boolean {
  const values = [INVOICE_STORE.alamat, INVOICE_STORE.telp, ...INVOICE_STORE.ketentuanGaransi]
  return values.some((v) => /^\[.*\]$/.test(v.trim()))
}

export interface InvoiceDocItem {
  id: string
  merek_aki: string
  tipe_aki: string
  harga: number
  tanggal_pembelian: string
  durasi_garansi_bulan: number
  tukar_tambah: boolean
  jenis_mobil: string | null
  merek_mobil: string | null
  plat_nomor: string | null
}

export interface InvoiceDoc {
  invoice_number: string
  tanggal: string
  total: number
  customer_nama: string
  customer_telp: string | null
  kode_customer?: string | null
  revoked_at?: string | null
  /** Full public link (B7). Left out, the footer line is not printed. */
  public_url?: string | null
  items: InvoiceDocItem[]
}

/** 1250000 -> "1.250.000" (no currency sign, for table cells). */
export function formatAngka(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(n) || 0)
}

/** "2026-11-20" -> "20/11/2026" */
export function formatTanggalInvoice(date: string): string {
  try {
    return format(parseISO(date), 'dd/MM/yyyy')
  } catch {
    return '-'
  }
}

/** Last day covered by the warranty, as dd/MM/yyyy. */
export function garansiSampai(tanggalPembelian: string, bulan: number): string {
  try {
    return format(addMonths(parseISO(tanggalPembelian), bulan), 'dd/MM/yyyy')
  } catch {
    return '-'
  }
}

/** "0812345678901" -> "0812-3456-78901" for print. */
export function formatTelpInvoice(telp: string | null | undefined): string {
  if (!telp) return '-'
  if (telp.includes('*')) return telp // already masked (public page)
  const d = telp.replace(/\D/g, '')
  if (d.length < 8) return telp
  return [d.slice(0, 4), d.slice(4, 8), d.slice(8)].filter(Boolean).join('-')
}

/** "081234567890" -> "0812-****-7890": for the public invoice page. */
export function maskTelp(telp: string | null | undefined): string | null {
  if (!telp) return null
  const d = telp.replace(/\D/g, '')
  if (d.length < 8) return '****'
  return `${d.slice(0, 4)}-****-${d.slice(-4)}`
}

/** "Toyota Avanza · BG 1234 XY" */
export function itemKendaraan(item: InvoiceDocItem): string {
  const mobil = [item.merek_mobil, item.jenis_mobil]
    .filter((s) => s && s.trim() && s.trim() !== '-')
    .map((s) => s!.trim())
    .join(' ')
  return [mobil || null, item.plat_nomor?.trim() || null].filter(Boolean).join(' · ') || '-'
}

// ------------------------------------------------------------
// Invoice rows as stored (tables invoices / invoice_items)
// ------------------------------------------------------------

export interface InvoiceItemRecord extends InvoiceDocItem {
  invoice_id: string
  vehicle_purchase_id: string | null
  position: number
}

export interface InvoiceRecord {
  id: string
  invoice_number: string
  public_token: string
  customer_profile_id: string
  customer_nama: string
  customer_telp: string | null
  tanggal: string
  total: number
  sent_at: string | null
  send_count: number
  revoked_at: string | null
  revoke_reason?: string | null
  created_at: string
  invoice_items: InvoiceItemRecord[]
}

export type InvoiceStatus = 'belum' | 'terkirim' | 'batal'

export function invoiceStatus(inv: Pick<InvoiceRecord, 'revoked_at' | 'send_count'>): InvoiceStatus {
  if (inv.revoked_at) return 'batal'
  return inv.send_count > 0 ? 'terkirim' : 'belum'
}

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  belum: 'Belum dikirim',
  terkirim: 'Terkirim',
  batal: 'Dibatalkan',
}

export function toInvoiceDoc(inv: InvoiceRecord, kodeCustomer?: string | null, publicUrl?: string | null): InvoiceDoc {
  return {
    invoice_number: inv.invoice_number,
    tanggal: inv.tanggal,
    total: Number(inv.total) || 0,
    customer_nama: inv.customer_nama,
    customer_telp: inv.customer_telp,
    kode_customer: kodeCustomer ?? null,
    revoked_at: inv.revoked_at,
    public_url: publicUrl ?? null,
    items: [...inv.invoice_items]
      .sort((a, b) => a.position - b.position)
      .map((it) => ({ ...it, harga: Number(it.harga) || 0 })),
  }
}

/** "20 Nov 2026" */
function tanggalPanjang(date: string): string {
  try {
    return format(parseISO(date), 'd MMM yyyy', { locale: idLocale })
  } catch {
    return '-'
  }
}

/**
 * WhatsApp text for an invoice. One numbered block per item, total at the
 * end. publicUrl (B7) adds the "lihat / unduh" line when given.
 */
export function buildInvoiceDocWAMessage(inv: InvoiceDoc, publicUrl?: string | null): string {
  const toko = INVOICE_STORE.nama
  const lines: string[] = [
    `*INVOICE ${inv.invoice_number} · ${toko.toUpperCase()}*`,
    `Halo Kak *${inv.customer_nama}*, terima kasih telah berbelanja di *${toko}*! 🙏`,
    '',
    `📅 *Tanggal*: ${tanggalPanjang(inv.tanggal)}`,
    '',
  ]

  inv.items.forEach((it, i) => {
    const mobil = [it.merek_mobil, it.jenis_mobil].filter((s) => s && s.trim() && s.trim() !== '-').join(' ') || 'Kendaraan'
    const plat = it.plat_nomor?.trim() ? ` (${it.plat_nomor.trim()})` : ''
    const prefix = inv.items.length > 1 ? `${i + 1}. ` : ''
    const indent = inv.items.length > 1 ? '    ' : ''
    lines.push(`${prefix}🚗 ${mobil}${plat}`)
    lines.push(`${indent}🔋 *${it.merek_aki} ${it.tipe_aki}* · Rp ${formatAngka(it.harga)}`)
    lines.push(
      `${indent}🛡️ Garansi ${it.durasi_garansi_bulan} bln` +
        (it.durasi_garansi_bulan > 0
          ? ` (s.d. ${tanggalPanjang(format(addMonths(parseISO(it.tanggal_pembelian), it.durasi_garansi_bulan), 'yyyy-MM-dd'))})`
          : '') +
        (it.tukar_tambah ? ' · Tukar tambah' : '')
    )
  })

  lines.push('', `💰 *Total*: Rp ${formatAngka(inv.total)}`)

  if (publicUrl) {
    lines.push('', '📄 Lihat / unduh invoice:', publicUrl)
  }

  lines.push('', 'Simpan pesan ini sebagai bukti garansi yang sah. Terima kasih! 😊')
  return lines.join('\n')
}

// ------------------------------------------------------------
// Invoice shown on each purchase card (customer detail)
// ------------------------------------------------------------

export interface PurchaseInvoiceInfo {
  invoice_id: string
  invoice_number: string
  status: InvoiceStatus
  /** The purchase was edited after the invoice copied its data. */
  changed: boolean
}

export interface PurchaseLike {
  id: string
  merek_aki: string
  tipe_aki: string
  harga_beli: number
  tanggal_pembelian: string
  durasi_garansi_bulan: number
  tukar_tambah: boolean
}

export function itemDiffers(item: InvoiceItemRecord, p: PurchaseLike): boolean {
  return (
    item.merek_aki !== p.merek_aki ||
    item.tipe_aki !== p.tipe_aki ||
    Number(item.harga) !== Number(p.harga_beli) ||
    item.tanggal_pembelian !== p.tanggal_pembelian ||
    Number(item.durasi_garansi_bulan) !== Number(p.durasi_garansi_bulan) ||
    Boolean(item.tukar_tambah) !== Boolean(p.tukar_tambah)
  )
}

/**
 * For each purchase: its active invoice, or else its latest cancelled one.
 * Purchases that never had an invoice are left out of the map.
 */
export function invoiceInfoByPurchase(
  invoices: InvoiceRecord[],
  purchases: PurchaseLike[]
): Record<string, PurchaseInvoiceInfo> {
  const byId = new Map(purchases.map((p) => [p.id, p]))
  const result: Record<string, PurchaseInvoiceInfo> = {}
  // invoices arrive newest first; the active one wins over cancelled ones
  for (const inv of invoices) {
    const status = invoiceStatus(inv)
    for (const item of inv.invoice_items) {
      if (!item.vehicle_purchase_id) continue
      const purchase = byId.get(item.vehicle_purchase_id)
      if (!purchase) continue
      const current = result[item.vehicle_purchase_id]
      if (current && (current.status !== 'batal' || status === 'batal')) continue
      result[item.vehicle_purchase_id] = {
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        status,
        changed: status !== 'batal' && itemDiffers(item, purchase),
      }
    }
  }
  return result
}

/** Supabase select for an invoice with its items. */
export const INVOICE_SELECT = `
  id, invoice_number, public_token, customer_profile_id, customer_nama, customer_telp,
  tanggal, total, sent_at, send_count, revoked_at, revoke_reason, created_at,
  invoice_items (
    id, invoice_id, vehicle_purchase_id, position,
    jenis_mobil, merek_mobil, plat_nomor, merek_aki, tipe_aki, harga,
    tanggal_pembelian, durasi_garansi_bulan, tukar_tambah
  )
`

/** Public link of an invoice, on the site the app is opened from. */
export function invoicePublicUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/i/${token}`
}

/** A public token is 64 hex characters (256 random bits). */
export function isInvoiceToken(token: string): boolean {
  return /^[0-9a-f]{64}$/.test(token)
}
