'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Ban, Check, Copy, FileDown, Loader2, MessageCircle, RefreshCw, RotateCcw, Send, X } from 'lucide-react'
import { copyInvoiceImage, downloadInvoicePdf } from '@/lib/invoice-export'
import { createClient } from '@/lib/supabase/client'
import { buildWALink, formatDateTime } from '@/lib/utils'
import {
  INVOICE_STATUS_LABEL,
  buildInvoiceDocWAMessage,
  formatAngka,
  invoicePublicUrl,
  invoiceStatus,
  itemDiffers,
  itemKendaraan,
  toInvoiceDoc,
  type InvoiceRecord,
  type PurchaseLike,
  type InvoiceStatus,
} from '@/lib/invoice'
import InvoiceDocument from './InvoiceDocument'

interface Props {
  customer: {
    id: string
    nama: string
    nomor_telp: string
    kode_customer?: string | null
  }
  /** Purchase to open the invoice for. Left out: the customer's latest purchase. */
  purchaseId?: string | null
  currentUserId?: string
  onClose: () => void
  onSent?: () => void
  /** Shown right after a transaction is saved (B8): title, note and close label change. */
  justSaved?: boolean
}

const STATUS_STYLE: Record<InvoiceStatus, string> = {
  belum: 'bg-amber-100 text-amber-800',
  terkirim: 'bg-green-100 text-green-800',
  batal: 'bg-red-100 text-red-800',
}

const PREVIEW_SCALE = 0.46
const DOC_WIDTH = 794

export default function InvoiceModal({ customer, purchaseId, currentUserId = '', onClose, onSent, justSaved = false }: Props) {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pesan, setPesan] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [purchases, setPurchases] = useState<PurchaseLike[]>([])
  const [canManage, setCanManage] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch(`/api/customer-profiles/${customer.id}/invoices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purchase_id: purchaseId || undefined }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Gagal menyiapkan invoice')
      setInvoices(json.invoices || [])
      setSelectedId(json.selected_id || null)
      setPurchases(json.purchases || [])
      setCanManage(Boolean(json.can_manage))
    } catch (err: any) {
      setLoadError(err?.message || 'Gagal menyiapkan invoice')
    } finally {
      setLoading(false)
    }
  }, [customer.id, purchaseId])

  useEffect(() => {
    load()
  }, [load])

  // Close with Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, sending])

  const selected = invoices.find((inv) => inv.id === selectedId) || null
  // Link for the customer (B7); a cancelled invoice has none
  const publicUrl = useMemo(
    () =>
      selected && !selected.revoked_at && typeof window !== 'undefined'
        ? invoicePublicUrl(window.location.origin, selected.public_token)
        : null,
    [selected]
  )
  const doc = useMemo(
    () => (selected ? toInvoiceDoc(selected, customer.kode_customer, publicUrl) : null),
    [selected, customer.kode_customer, publicUrl]
  )
  const defaultPesan = useMemo(() => (doc ? buildInvoiceDocWAMessage(doc, publicUrl) : ''), [doc, publicUrl])

  // New invoice selected -> fresh message
  useEffect(() => {
    setPesan(defaultPesan)
    setSendError(null)
  }, [selectedId, defaultPesan])

  // Scaled preview: fit the box width (max PREVIEW_SCALE) and measure the
  // real document height.
  const docRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [docHeight, setDocHeight] = useState(1123)
  const [scale, setScale] = useState(PREVIEW_SCALE)
  useLayoutEffect(() => {
    if (docRef.current) setDocHeight(docRef.current.offsetHeight)
  }, [doc])
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    const fit = () => setScale(Math.min(PREVIEW_SCALE, (box.clientWidth - 16) / DOC_WIDTH)) // 16 = p-2 padding
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    return () => ro.disconnect()
  }, [doc])

  // Purchases edited after this invoice copied their data
  const changedItems = useMemo(() => {
    if (!selected || selected.revoked_at) return []
    const byId = new Map(purchases.map((p) => [p.id, p]))
    return [...selected.invoice_items]
      .sort((a, b) => a.position - b.position)
      .filter((it) => {
        const p = it.vehicle_purchase_id ? byId.get(it.vehicle_purchase_id) : null
        return p ? itemDiffers(it, p) : false
      })
  }, [selected, purchases])

  // Cancel invoice (Owner / Super Admin)
  const [revokeOpen, setRevokeOpen] = useState(false)
  const [revokeReason, setRevokeReason] = useState('')
  const [revoking, setRevoking] = useState<'only' | 'recreate' | null>(null)
  const [revokeError, setRevokeError] = useState<string | null>(null)
  const [revokeNote, setRevokeNote] = useState<string | null>(null)
  useEffect(() => {
    setRevokeOpen(false)
    setRevokeReason('')
    setRevokeError(null)
  }, [selectedId])

  function openRevoke(defaultReason = '') {
    setRevokeReason(defaultReason)
    setRevokeError(null)
    setRevokeOpen(true)
  }

  async function handleRevoke(recreate: boolean) {
    if (!selected) return
    const reason = revokeReason.trim()
    if (!reason) {
      setRevokeError('Tulis alasan pembatalan dulu.')
      return
    }
    setRevoking(recreate ? 'recreate' : 'only')
    setRevokeError(null)
    try {
      const res = await fetch(`/api/invoices/${selected.id}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, recreate }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Gagal membatalkan invoice')

      const listRes = await fetch(`/api/customer-profiles/${customer.id}/invoices`)
      const list = await listRes.json()
      if (listRes.ok) setInvoices(list.invoices || [])
      const newId: string | undefined = json.new_invoice_ids?.[0]
      const newNumber = (list.invoices || []).find((inv: InvoiceRecord) => inv.id === newId)?.invoice_number
      if (newId) setSelectedId(newId)
      setRevokeOpen(false)
      setRevokeNote(
        json.warning ||
          (newNumber
            ? `Invoice ${json.revoked} dibatalkan. Invoice baru ${newNumber} dibuat dari data terbaru.`
            : `Invoice ${json.revoked} dibatalkan.`)
      )
      onSent?.()
    } catch (err: any) {
      setRevokeError(err?.message || 'Gagal membatalkan invoice')
    } finally {
      setRevoking(null)
    }
  }

  // Copy image / PDF
  const [exporting, setExporting] = useState<'copy' | 'pdf' | null>(null)
  const [exportNote, setExportNote] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => setExportNote(null), [selectedId])

  async function handleCopyImage() {
    if (!docRef.current) return
    setExporting('copy')
    setExportNote(null)
    try {
      await copyInvoiceImage(docRef.current)
      setExportNote({ ok: true, text: 'Gambar invoice tersalin. Buka chat WhatsApp customer, lalu tekan Ctrl+V.' })
    } catch (err: any) {
      setExportNote({ ok: false, text: err?.message || 'Gagal menyalin gambar invoice.' })
    } finally {
      setExporting(null)
    }
  }

  async function handleDownloadPdf() {
    if (!docRef.current || !selected) return
    setExporting('pdf')
    setExportNote(null)
    try {
      await downloadInvoicePdf(docRef.current, `Invoice-${selected.invoice_number}.pdf`)
      setExportNote({ ok: true, text: `PDF ${selected.invoice_number} sudah diunduh.` })
    } catch (err: any) {
      setExportNote({ ok: false, text: err?.message || 'Gagal membuat PDF invoice.' })
    } finally {
      setExporting(null)
    }
  }

  const status = selected ? invoiceStatus(selected) : null
  const canSend = !!selected && status !== 'batal' && !!customer.nomor_telp && !sending && !revoking

  async function handleSend() {
    if (!selected || !doc) return
    if (!pesan.trim()) {
      setSendError('Pesan tidak boleh kosong')
      return
    }

    // Open WhatsApp first, inside the click, so the browser does not block it.
    window.open(buildWALink(customer.nomor_telp, pesan), '_blank')

    setSending(true)
    setSendError(null)
    try {
      const supabase = createClient()
      const firstItem = [...selected.invoice_items].sort((a, b) => a.position - b.position)[0]
      const jenisMobil =
        Array.from(new Set(selected.invoice_items.map((it) => it.jenis_mobil).filter(Boolean))).join(', ') || '-'

      const [logResult, sentResult] = await Promise.all([
        supabase.from('wa_logs').insert({
          customer_id: null,
          customer_profile_id: customer.id,
          nama_customer: customer.nama,
          nomor_telp: customer.nomor_telp,
          jenis_mobil: jenisMobil,
          tanggal_pembelian: selected.tanggal,
          durasi_saat_kirim: 0,
          pesan_dikirim: `[INVOICE ${selected.invoice_number}] ${pesan}`,
          dikirim_oleh: currentUserId || null,
          vehicle_purchase_id: firstItem?.vehicle_purchase_id || null,
          waktu_kirim: new Date().toISOString(),
        }),
        fetch(`/api/invoices/${selected.id}/sent`, { method: 'POST' }).then(async (r) => ({
          ok: r.ok,
          json: await r.json().catch(() => ({})),
        })),
      ])

      if (logResult.error) console.warn('Gagal mencatat log WA:', logResult.error.message)
      if (!sentResult.ok) throw new Error(sentResult.json?.error || 'Gagal mencatat status terkirim')

      setInvoices((prev) =>
        prev.map((inv) => (inv.id === selected.id ? { ...inv, ...sentResult.json.invoice } : inv))
      )
      onSent?.()
      window.setTimeout(onClose, 400)
    } catch (err: any) {
      setSendError(
        `WhatsApp sudah dibuka, tetapi status belum tercatat: ${err?.message || 'kesalahan tidak diketahui'}`
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !sending) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-modal-title"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-green-100 text-green-600 rounded-lg">
              <MessageCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="invoice-modal-title" className="font-semibold text-gray-900 text-base">
                {justSaved ? 'Transaksi tersimpan' : 'Kirim Invoice via WhatsApp'}
              </h2>
              <p className="text-xs text-gray-500">
                {justSaved && selected
                  ? `Invoice ${selected.invoice_number} dibuat otomatis (${selected.invoice_items.length} aki). Kirim sekarang ke WhatsApp customer?`
                  : 'Struk & bukti garansi elektronik untuk customer'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label="Tutup"
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center gap-2 py-24 text-sm text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Menyiapkan invoice...
          </div>
        ) : loadError ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-20 px-6 text-center">
            <p role="alert" className="text-sm text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={load}
              className="px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Coba lagi
            </button>
          </div>
        ) : !selected || !doc ? (
          <div className="flex-1 flex items-center justify-center py-20 px-6 text-sm text-gray-500 text-center">
            Customer ini belum punya pembelian, jadi belum ada invoice yang bisa dikirim.
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row">
            {/* Left: customer, invoice list, preview */}
            <div className="lg:w-[420px] lg:flex-none lg:overflow-y-auto border-b lg:border-b-0 lg:border-r border-gray-100 p-5 sm:p-6 space-y-3">
              <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="min-w-0">
                  <span className="text-gray-500">Customer:</span>{' '}
                  <strong className="text-gray-900 break-words">{customer.nama}</strong>{' '}
                  {customer.kode_customer && (
                    <span className="text-[10px] bg-gray-200 px-1 py-0.5 rounded text-gray-700">
                      {customer.kode_customer}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-gray-500">No. WhatsApp:</span>{' '}
                  <strong className="text-gray-900">{customer.nomor_telp || '-'}</strong>
                </div>
              </div>

              {invoices.length > 1 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-gray-700">Invoice customer ini ({invoices.length})</h3>
                  <ul className="space-y-2">
                    {invoices.map((inv) => {
                      const st = invoiceStatus(inv)
                      const active = inv.id === selectedId
                      return (
                        <li key={inv.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(inv.id)}
                            aria-pressed={active}
                            className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors ${
                              active
                                ? 'border-2 border-green-600 bg-green-50'
                                : 'border border-gray-200 hover:bg-gray-50'
                            }`}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span
                                className={`font-bold text-[13px] ${
                                  st === 'batal' ? 'text-gray-500 line-through' : 'text-gray-900'
                                }`}
                              >
                                {inv.invoice_number}
                              </span>
                              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLE[st]}`}>
                                {INVOICE_STATUS_LABEL[st]}
                              </span>
                            </span>
                            <span className="block text-xs text-gray-600 mt-0.5">
                              {formatDateTime(inv.created_at)} · {inv.invoice_items.length} aki · Rp{' '}
                              {formatAngka(inv.total)}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-gray-700">Pratinjau invoice</h3>
                  {invoices.length === 1 && status && (
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLE[status]}`}>
                      {INVOICE_STATUS_LABEL[status]}
                    </span>
                  )}
                </div>
                <div ref={boxRef} className="rounded-lg border border-gray-200 bg-gray-100 p-2 overflow-hidden">
                  <div
                    className="mx-auto shadow-sm"
                    style={{ width: DOC_WIDTH * scale, height: docHeight * scale }}
                  >
                    <div style={{ width: DOC_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                      <InvoiceDocument ref={docRef} invoice={doc} />
                    </div>
                  </div>
                </div>
                {selected.sent_at && (
                  <p className="text-[11px] text-gray-500">
                    Terakhir dikirim {formatDateTime(selected.sent_at)}
                    {selected.send_count > 1 && ` · ${selected.send_count} kali`}
                  </p>
                )}
              </div>
            </div>

            {/* Right: message */}
            <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col gap-2">
              {sendError && (
                <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                  {sendError}
                </div>
              )}
              {revokeNote && (
                <div role="status" className="p-3 bg-green-50 border border-green-200 text-green-800 text-xs rounded-lg flex items-start gap-1.5">
                  <Check size={14} className="flex-none mt-px" aria-hidden="true" />
                  {revokeNote}
                </div>
              )}
              {status === 'batal' && (
                <div role="status" className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                  Invoice ini sudah dibatalkan dan tidak bisa dikirim.
                  {selected?.revoke_reason && (
                    <span className="block mt-1">
                      Alasan: <b>{selected.revoke_reason}</b>
                      {selected.revoked_at && <> · {formatDateTime(selected.revoked_at)}</>}
                    </span>
                  )}
                </div>
              )}
              {changedItems.length > 0 && (
                <div role="status" className="p-3 bg-orange-50 border border-orange-200 text-orange-900 text-xs rounded-lg">
                  <p className="flex items-start gap-1.5 font-semibold">
                    <AlertTriangle size={14} className="flex-none mt-px" aria-hidden="true" />
                    Data pembelian berubah setelah invoice ini dibuat
                  </p>
                  <p className="mt-1">
                    {changedItems.map((it) => itemKendaraan(it)).join(', ')}. Invoice masih memakai data lama.
                  </p>
                  {canManage ? (
                    !revokeOpen && (
                      <button
                        type="button"
                        onClick={() => openRevoke('Data pembelian diperbaiki')}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-orange-900 bg-white border border-orange-300 rounded-lg hover:bg-orange-100"
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        Buat ulang invoice dari data terbaru
                      </button>
                    )
                  ) : (
                    <p className="mt-1">Minta Owner atau Super Admin untuk membuat ulang invoice ini.</p>
                  )}
                </div>
              )}
              {canManage && status !== 'batal' && revokeOpen && (
                <div className="p-3 bg-white border border-red-200 rounded-lg space-y-2">
                  <label htmlFor="invoice-revoke-reason" className="block text-xs font-semibold text-gray-800">
                    Batalkan invoice {selected?.invoice_number}
                  </label>
                  <p className="text-[11px] text-gray-600">
                    Invoice tetap tercatat dengan status Dibatalkan, dan linknya berhenti berlaku.
                  </p>
                  <input
                    id="invoice-revoke-reason"
                    type="text"
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    maxLength={300}
                    placeholder="Alasan, misalnya: harga salah ketik"
                    className="w-full text-xs px-2.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-400 focus:border-red-400"
                  />
                  {revokeError && (
                    <p role="alert" className="text-xs text-red-700">{revokeError}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleRevoke(true)}
                      disabled={!!revoking}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50"
                    >
                      {revoking === 'recreate' ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
                      Batalkan &amp; buat invoice baru
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevoke(false)}
                      disabled={!!revoking}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-50 rounded-lg disabled:opacity-50"
                    >
                      {revoking === 'only' ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Ban size={13} aria-hidden="true" />}
                      Batalkan saja
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevokeOpen(false)}
                      disabled={!!revoking}
                      className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 disabled:opacity-50"
                    >
                      Tidak jadi
                    </button>
                  </div>
                </div>
              )}
              {!customer.nomor_telp && (
                <div role="status" className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-lg">
                  Customer ini belum punya nomor WhatsApp.
                </div>
              )}
              <div className="flex items-center justify-between">
                <label htmlFor="invoice-pesan" className="text-xs font-semibold text-gray-700">
                  Pesan WhatsApp (bisa diedit):
                </label>
                <button
                  type="button"
                  onClick={() => setPesan(defaultPesan)}
                  className="text-[11px] text-blue-600 hover:text-blue-700 flex items-center gap-1 hover:underline"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  Reset ke format awal
                </button>
              </div>
              <textarea
                id="invoice-pesan"
                value={pesan}
                onChange={(e) => setPesan(e.target.value)}
                className="w-full flex-1 min-h-[280px] resize-none text-xs font-mono p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 leading-relaxed bg-white"
              />
              {exportNote && (
                <div
                  role={exportNote.ok ? 'status' : 'alert'}
                  className={`p-2.5 text-xs rounded-lg border flex items-start gap-1.5 ${
                    exportNote.ok
                      ? 'bg-green-50 border-green-200 text-green-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {exportNote.ok && <Check size={14} className="flex-none mt-px" aria-hidden="true" />}
                  {exportNote.text}
                </div>
              )}
              <p className="text-[11px] text-gray-500">
                Mau invoice masuk sebagai gambar? Klik <b>Salin gambar invoice</b>, buka chat WhatsApp, lalu tekan{' '}
                <b>Ctrl+V</b>. Kirim ulang memakai nomor invoice yang sama.
              </p>
              {publicUrl && (
                <p className="text-[11px] text-gray-500">
                  Link invoice untuk customer:{' '}
                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline break-all"
                  >
                    buka halaman invoice
                  </a>
                </p>
              )}
              {canManage && status !== 'batal' && !revokeOpen && (
                <button
                  type="button"
                  onClick={() => openRevoke()}
                  className="self-start inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700 hover:underline"
                >
                  <Ban size={12} aria-hidden="true" />
                  Batalkan invoice ini
                </button>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            {justSaved ? 'Nanti saja' : 'Batal'}
          </button>
          <div className="flex flex-wrap items-center justify-end gap-2">
          {selected && (
            <>
              <button
                type="button"
                onClick={handleCopyImage}
                disabled={!!exporting || sending}
                className="flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                {exporting === 'copy' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                Salin gambar invoice
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!!exporting || sending}
                className="flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                {exporting === 'pdf' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <FileDown size={14} aria-hidden="true" />}
                Unduh PDF
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {sending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
            {sending ? 'Mencatat pengiriman...' : status === 'terkirim' ? 'Kirim ulang via WhatsApp' : 'Kirim via WhatsApp'}
          </button>
          </div>
        </div>
      </div>
    </div>
  )
}
