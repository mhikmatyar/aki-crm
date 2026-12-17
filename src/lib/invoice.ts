import { addMonths, format, parseISO } from 'date-fns'

/**
 * Store details printed on every invoice.
 *
 * Values in [BRACKETS] are placeholders until the client sends the real
 * ones (B2: store address, store WA number, signer name, warranty terms).
 * Change them here only; every invoice reads from this object.
 */
export const INVOICE_STORE = {
  nama: 'Pusat Aki',
  alamat: '[ALAMAT TOKO]',
  telp: '[NOMOR WA TOKO]',
  penandaTangan: '[NAMA PENANDA TANGAN]',
  ketentuanGaransi: [
    'Simpan invoice ini sebagai bukti garansi yang sah.',
    'Gratis cek aki berkala di toko kami selama masa garansi.',
    '[SYARAT GARANSI LAIN DARI TOKO]',
  ],
  ucapan: 'Terima kasih telah memilih Pusat Aki',
  logo: '/logo-app.png',
} as const

/** True while any store detail is still a [PLACEHOLDER]. */
export function invoiceStoreHasPlaceholders(): boolean {
  const values = [
    INVOICE_STORE.alamat,
    INVOICE_STORE.telp,
    INVOICE_STORE.penandaTangan,
    ...INVOICE_STORE.ketentuanGaransi,
  ]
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
  const d = telp.replace(/\D/g, '')
  if (d.length < 8) return telp
  return [d.slice(0, 4), d.slice(4, 8), d.slice(8)].filter(Boolean).join('-')
}

/** "Toyota Avanza · BG 1234 XY" */
export function itemKendaraan(item: InvoiceDocItem): string {
  const mobil = [item.merek_mobil, item.jenis_mobil]
    .filter((s) => s && s.trim() && s.trim() !== '-')
    .map((s) => s!.trim())
    .join(' ')
  return [mobil || null, item.plat_nomor?.trim() || null].filter(Boolean).join(' · ') || '-'
}
