'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, ImageDown, Loader2 } from 'lucide-react'
import { downloadInvoicePdf, downloadInvoicePng } from '@/lib/invoice-export'
import {
  INVOICE_STORE,
  formatAngka,
  formatTanggalInvoice,
  garansiSampai,
  itemKendaraan,
  type InvoiceDoc,
} from '@/lib/invoice'
import InvoiceDocument from './InvoiceDocument'

/**
 * What the customer sees on the phone: a compact invoice card, plus the full
 * A4 document kept off screen for the PDF and picture downloads.
 */
export default function PublicInvoiceView({ doc }: { doc: InvoiceDoc }) {
  const docRef = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState<'pdf' | 'png' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The downloaded file carries this page's link, like the one staff send
  const [pageUrl, setPageUrl] = useState<string | null>(null)
  useEffect(() => setPageUrl(window.location.origin + window.location.pathname), [])

  async function download(kind: 'pdf' | 'png') {
    if (!docRef.current) return
    setBusy(kind)
    setError(null)
    try {
      const name = `Invoice-${doc.invoice_number}`
      if (kind === 'pdf') await downloadInvoicePdf(docRef.current, `${name}.pdf`)
      else await downloadInvoicePng(docRef.current, `${name}.png`)
    } catch {
      setError('Gagal menyiapkan file. Coba lagi, atau buka link ini di Chrome.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 text-gray-800">
      <div className="max-w-md mx-auto p-3.5 sm:p-6 flex flex-col gap-3">
        <section className="bg-white border border-gray-200 rounded-xl px-4 py-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={INVOICE_STORE.logo} alt="Pusat Aki" className="w-32 h-auto" />
            <div className="text-right text-[11px] text-gray-600 leading-snug">
              <b className="text-gray-900">{INVOICE_STORE.nama}</b>
              <br />
              {INVOICE_STORE.alamat}
            </div>
          </div>

          <div className="flex border-2 border-gray-300 text-center">
            <div className="flex-1 px-1 py-2">
              <div className="text-[10px] font-bold text-gray-900">NO. INVOICE</div>
              <div className="text-xs mt-0.5">{doc.invoice_number}</div>
            </div>
            <div className="flex-1 px-1 py-2 border-l-2 border-gray-300">
              <div className="text-[10px] font-bold text-gray-900">TANGGAL</div>
              <div className="text-xs mt-0.5">{formatTanggalInvoice(doc.tanggal)}</div>
            </div>
            <div className="flex-[1.2] px-1 py-2 bg-red-600 text-white">
              <div className="text-[10px] font-bold">TOTAL · LUNAS</div>
              <div className="text-xs mt-0.5">Rp {formatAngka(doc.total)}</div>
            </div>
          </div>

          <div className="text-xs leading-relaxed">
            <div className="font-bold text-gray-900">TAGIHAN KEPADA</div>
            {doc.customer_nama}
            {doc.customer_telp && <> · {doc.customer_telp}</>}
          </div>

          <div>
            <div className="flex justify-between text-[11px] font-bold text-red-700 border-b-[3px] border-gray-300 pb-1.5">
              <span>Produk</span>
              <span>Jumlah</span>
            </div>
            {doc.items.map((it, i) => (
              <div key={i} className="flex justify-between gap-2.5 py-2.5 border-b border-gray-200 text-xs">
                <div>
                  <div className="font-semibold text-gray-900">
                    {it.merek_aki} {it.tipe_aki}
                  </div>
                  <div className="text-gray-600">{itemKendaraan(it)}</div>
                  <div className="text-green-700">
                    Garansi s.d. {garansiSampai(it.tanggal_pembelian, it.durasi_garansi_bulan)}
                  </div>
                </div>
                <div className="whitespace-nowrap">{formatAngka(it.harga)}</div>
              </div>
            ))}
            <div className="flex justify-end gap-5 pt-2.5 text-[13px] font-bold">
              <span className="text-red-700">Total</span>
              <span className="text-gray-900">Rp {formatAngka(doc.total)}</span>
            </div>
          </div>
        </section>

        {error && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => download('pdf')}
          disabled={!!busy}
          className="flex justify-center items-center gap-2 p-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60"
        >
          {busy === 'pdf' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          Unduh invoice (PDF)
        </button>
        <button
          type="button"
          onClick={() => download('png')}
          disabled={!!busy}
          className="flex justify-center items-center gap-2 p-3 rounded-lg border border-gray-300 bg-white text-gray-700 text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
        >
          {busy === 'png' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ImageDown size={16} aria-hidden="true" />}
          Simpan sebagai gambar
        </button>

        <p className="mt-2 px-2 text-center text-[11px] text-gray-600 leading-relaxed">
          <span className="text-red-700">Terima kasih telah memilih {INVOICE_STORE.nama}</span>
          <br />
          Link ini khusus untuk Anda. Simpan sebagai bukti garansi.
        </p>
      </div>

      {/* Full A4 document, off screen, used only for the downloads */}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <InvoiceDocument ref={docRef} invoice={{ ...doc, public_url: pageUrl }} />
      </div>
    </main>
  )
}
