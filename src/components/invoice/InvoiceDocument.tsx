/* eslint-disable @next/next/no-img-element */
import { forwardRef, type CSSProperties } from 'react'
import {
  INVOICE_STORE,
  formatAngka,
  formatTanggalInvoice,
  formatTelpInvoice,
  garansiSampai,
  itemKendaraan,
  type InvoiceDoc,
} from '@/lib/invoice'

/**
 * A4 invoice document (794 px wide = A4 at 96 dpi).
 *
 * Styled with inline styles only, not Tailwind classes, so the same node can
 * be turned into an image (B4) or a PDF without depending on the page's CSS.
 * The page grows taller than A4 when there are many items.
 */
const A4_WIDTH = 794
const A4_HEIGHT = 1123

const C = {
  text: '#1F2937',
  strong: '#111827',
  muted: '#4B5563',
  line: '#D1D5DB',
  lineSoft: '#E5E7EB',
  red: '#B91C1C',
  redFill: '#DC2626',
  green: '#15803D',
}

const COLS = '150px minmax(0, 1fr) 40px 104px 112px'

const row: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: COLS,
  gap: 12,
  padding: '14px 12px',
  borderBottom: `1px solid ${C.lineSoft}`,
  fontSize: 12.5,
  lineHeight: 1.5,
}

const totalRow: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 32,
  padding: 12,
  borderBottom: `1px solid ${C.lineSoft}`,
  fontSize: 13,
}

const boxCell: CSSProperties = {
  padding: '12px 8px',
  textAlign: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
}

const boxLabel: CSSProperties = { fontSize: 12, fontWeight: 700, letterSpacing: 0.4 }

interface Props {
  invoice: InvoiceDoc
}

const InvoiceDocument = forwardRef<HTMLDivElement, Props>(function InvoiceDocument({ invoice }, ref) {
  const revoked = !!invoice.revoked_at
  const total = Number(invoice.total) || 0

  return (
    <div
      ref={ref}
      data-invoice-document
      style={{
        position: 'relative',
        width: A4_WIDTH,
        minHeight: A4_HEIGHT,
        boxSizing: 'border-box',
        padding: '56px 52px 40px',
        background: '#FFFFFF',
        fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        color: C.text,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {revoked && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 420,
            left: 0,
            right: 0,
            textAlign: 'center',
            transform: 'rotate(-18deg)',
            fontSize: 96,
            fontWeight: 800,
            letterSpacing: 8,
            color: 'rgba(185, 28, 28, 0.16)',
            pointerEvents: 'none',
          }}
        >
          DIBATALKAN
        </div>
      )}

      {/* Header: logo + store */}
      <div style={{ display: 'flex', gap: 48, alignItems: 'flex-start' }}>
        <div style={{ width: 230, flex: 'none', paddingTop: 4 }}>
          <img
            src={INVOICE_STORE.logo}
            alt={INVOICE_STORE.nama}
            crossOrigin="anonymous"
            style={{ width: 230, height: 'auto', display: 'block' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, lineHeight: 1.55, color: C.muted }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: C.strong }}>{INVOICE_STORE.nama}</div>
          <div>{INVOICE_STORE.alamat}</div>
          <div>Telp / WA: {INVOICE_STORE.telp}</div>
        </div>
      </div>

      {/* Bill to + number / date / total */}
      <div style={{ display: 'flex', gap: 24, marginTop: 40, borderTop: `2px solid ${C.line}`, paddingTop: 16 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12.5, lineHeight: 1.55, color: C.muted }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.strong, letterSpacing: 0.5 }}>TAGIHAN KEPADA</div>
          <div style={{ color: C.strong, fontWeight: 600, overflowWrap: 'anywhere' }}>{invoice.customer_nama}</div>
          <div>Telp: {formatTelpInvoice(invoice.customer_telp)}</div>
          {invoice.kode_customer && <div>Kode customer: {invoice.kode_customer}</div>}
        </div>
        <div style={{ display: 'flex', border: `2px solid ${C.line}`, alignSelf: 'flex-start', marginTop: -18 }}>
          <div style={{ ...boxCell, width: 132 }}>
            <div style={{ ...boxLabel, color: C.strong }}>NO. INVOICE</div>
            <div style={{ fontSize: 13 }}>{invoice.invoice_number}</div>
          </div>
          <div style={{ ...boxCell, width: 132, borderLeft: `2px solid ${C.line}` }}>
            <div style={{ ...boxLabel, color: C.strong }}>TANGGAL</div>
            <div style={{ fontSize: 13 }}>{formatTanggalInvoice(invoice.tanggal)}</div>
          </div>
          <div style={{ ...boxCell, width: 150, background: revoked ? C.muted : C.redFill, color: '#FFFFFF' }}>
            <div style={boxLabel}>{revoked ? 'DIBATALKAN' : 'TOTAL · LUNAS'}</div>
            <div style={{ fontSize: 13 }}>Rp {formatAngka(total)}</div>
          </div>
        </div>
      </div>

      {/* Items */}
      <div style={{ marginTop: 36, display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            ...row,
            padding: '0 12px 10px',
            borderBottom: `3px solid ${C.line}`,
            fontWeight: 700,
            color: C.red,
          }}
        >
          <div>Produk</div>
          <div>Deskripsi</div>
          <div style={{ textAlign: 'center' }}>Qty</div>
          <div style={{ textAlign: 'right' }}>Harga</div>
          <div style={{ textAlign: 'right' }}>Jumlah</div>
        </div>

        {invoice.items.map((item) => (
          <div key={item.id} style={row}>
            <div style={{ color: C.strong, fontWeight: 600, overflowWrap: 'anywhere' }}>
              {item.merek_aki} {item.tipe_aki}
            </div>
            <div style={{ overflowWrap: 'anywhere' }}>
              {itemKendaraan(item)}
              <br />
              {item.tukar_tambah ? 'Tukar tambah' : 'Non tukar tambah'} · Garansi {item.durasi_garansi_bulan} bln
              {item.durasi_garansi_bulan > 0 && ` (s.d. ${garansiSampai(item.tanggal_pembelian, item.durasi_garansi_bulan)})`}
            </div>
            <div style={{ textAlign: 'center' }}>1</div>
            <div style={{ textAlign: 'right' }}>{formatAngka(item.harga)}</div>
            <div style={{ textAlign: 'right' }}>{formatAngka(item.harga)}</div>
          </div>
        ))}

        <div style={totalRow}>
          <div style={{ fontWeight: 700, color: C.red }}>Subtotal</div>
          <div style={{ width: 112, textAlign: 'right', fontWeight: 700, color: C.strong }}>Rp {formatAngka(total)}</div>
        </div>
        <div style={totalRow}>
          <div style={{ fontWeight: 700, color: C.red }}>Total</div>
          <div style={{ width: 112, textAlign: 'right', fontWeight: 700, color: C.strong }}>Rp {formatAngka(total)}</div>
        </div>
        <div style={totalRow}>
          <div style={{ fontWeight: 700, color: C.red }}>Status Pembayaran</div>
          <div style={{ width: 112, textAlign: 'right', fontWeight: 700, color: revoked ? C.red : C.green }}>
            {revoked ? 'DIBATALKAN' : 'LUNAS'}
          </div>
        </div>
      </div>

      {/* Warranty terms + signature */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginTop: 44, padding: '0 12px' }}>
        {INVOICE_STORE.ketentuanGaransi.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 400, fontSize: 12.5, lineHeight: 1.55, color: C.red }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Ketentuan Garansi</div>
            {INVOICE_STORE.ketentuanGaransi.map((t, i) => (
              <div key={i}>
                {i + 1}. {t}
              </div>
            ))}
          </div>
        ) : (
          <div />
        )}
        <div style={{ width: 210, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, fontSize: 13, color: C.strong }}>
          <div>Dengan Hormat,</div>
          {/* Store stamp only, no signer name */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INVOICE_STORE.cap} alt={`Cap ${INVOICE_STORE.nama}`} style={{ width: 190, height: 'auto', transform: 'rotate(-4deg)', opacity: 0.92 }} />
        </div>
      </div>

      {/* Footer */}
      <div style={{ marginTop: 'auto', paddingTop: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <div style={{ fontSize: 13, color: C.red }}>{INVOICE_STORE.ucapan}</div>
        {invoice.public_url && (
          <div style={{ fontSize: 11, color: C.muted, overflowWrap: 'anywhere', textAlign: 'center' }}>
            Cek keaslian invoice: {invoice.public_url.replace(/^https?:\/\/(www\.)?/, '')}
          </div>
        )}
      </div>
    </div>
  )
})

export default InvoiceDocument
