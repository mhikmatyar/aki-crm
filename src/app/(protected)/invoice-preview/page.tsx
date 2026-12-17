import InvoiceDocument from '@/components/invoice/InvoiceDocument'
import { invoiceStoreHasPlaceholders, type InvoiceDoc } from '@/lib/invoice'

/**
 * Hidden design preview for the invoice document (batch B2).
 * Not linked from any menu. Uses made-up sample data only, never the database.
 */
export const metadata = { title: 'Pratinjau Invoice' }

const satuAki: InvoiceDoc = {
  invoice_number: 'PA-K7QX3',
  tanggal: '2026-11-20',
  total: 1250000,
  customer_nama: 'Contoh Customer',
  customer_telp: '081234567890',
  kode_customer: 'C0123',
  public_url: 'https://www.customerpusataki.com/i/contoh-token-acak',
  items: [
    {
      id: 'a',
      merek_aki: 'VARTA',
      tipe_aki: 'NS40ZL',
      harga: 1250000,
      tanggal_pembelian: '2026-11-20',
      durasi_garansi_bulan: 12,
      tukar_tambah: true,
      jenis_mobil: 'AVANZA',
      merek_mobil: 'TOYOTA',
      plat_nomor: 'BG 1234 XY',
    },
  ],
}

const tigaAki: InvoiceDoc = {
  ...satuAki,
  invoice_number: 'PA-W4RD9',
  total: 3350000,
  customer_nama: 'Contoh Customer Dengan Nama Usaha Yang Cukup Panjang',
  items: [
    satuAki.items[0],
    {
      id: 'b',
      merek_aki: 'GS ASTRA',
      tipe_aki: 'NS60',
      harga: 1200000,
      tanggal_pembelian: '2026-11-20',
      durasi_garansi_bulan: 10,
      tukar_tambah: false,
      jenis_mobil: 'BRIO',
      merek_mobil: 'HONDA',
      plat_nomor: 'BG 5678 AB',
    },
    {
      id: 'c',
      merek_aki: 'AMARON',
      tipe_aki: 'NS40',
      harga: 900000,
      tanggal_pembelian: '2026-11-20',
      durasi_garansi_bulan: 6,
      tukar_tambah: true,
      jenis_mobil: 'L300',
      merek_mobil: 'MITSUBISHI',
      plat_nomor: null,
    },
  ],
}

const dibatalkan: InvoiceDoc = {
  ...satuAki,
  invoice_number: 'PA-9MCTB',
  revoked_at: '2026-11-21T10:00:00Z',
  public_url: null,
}

const SAMPLES: { title: string; doc: InvoiceDoc }[] = [
  { title: '1 aki', doc: satuAki },
  { title: '3 aki dalam 1 kunjungan (beberapa kendaraan)', doc: tigaAki },
  { title: 'Invoice dibatalkan', doc: dibatalkan },
]

export default function InvoicePreviewPage() {
  const placeholders = invoiceStoreHasPlaceholders()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Pratinjau Invoice</h1>
        <p className="text-sm text-gray-500">
          Halaman uji desain. Semua data di bawah adalah contoh, bukan data customer.
        </p>
      </div>

      {placeholders && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Tulisan dalam [KURUNG SIKU] masih menunggu data dari toko: alamat, nomor WA toko, nama penanda
          tangan, dan syarat garansi.
        </div>
      )}

      {SAMPLES.map(({ title, doc }) => (
        <section key={doc.invoice_number} className="space-y-2">
          <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-gray-100 p-4">
            <div className="mx-auto w-fit shadow-md">
              <InvoiceDocument invoice={doc} />
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}
