import type { Metadata } from 'next'
import { invoiceAdminClient } from '@/lib/invoice-server'
import {
  INVOICE_SELECT,
  INVOICE_STORE,
  isInvoiceToken,
  maskTelp,
  toInvoiceDoc,
  type InvoiceRecord,
} from '@/lib/invoice'
import PublicInvoiceView from '@/components/invoice/PublicInvoiceView'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const revalidate = 0

// Customer data: never indexed, never cached, no referrer to other sites
export const metadata: Metadata = {
  title: 'Invoice Pusat Aki',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
}

/**
 * Public invoice page, opened from the link in the WhatsApp message.
 * No login: the long random token is the key. Only that one invoice is read,
 * by token, on the server; the phone number is masked. A cancelled invoice
 * shows no data at all.
 */
export default async function PublicInvoicePage({ params }: { params: { token: string } }) {
  const token = String(params.token || '').toLowerCase()

  let invoice: InvoiceRecord | null = null
  if (isInvoiceToken(token)) {
    const { data } = await invoiceAdminClient()
      .from('invoices')
      .select(INVOICE_SELECT)
      .eq('public_token', token)
      .maybeSingle()
    invoice = (data as unknown as InvoiceRecord) || null
  }

  if (!invoice || invoice.revoked_at) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-gray-200 rounded-xl p-6 text-center space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INVOICE_STORE.logo} alt="Pusat Aki" className="w-32 h-auto mx-auto" />
          <h1 className="text-base font-semibold text-gray-900">Invoice tidak tersedia</h1>
          <p className="text-sm text-gray-600">
            {invoice
              ? 'Invoice ini sudah tidak berlaku. Silakan hubungi Pusat Aki untuk invoice terbaru.'
              : 'Link invoice tidak ditemukan. Pastikan link yang dibuka sama persis dengan yang dikirim Pusat Aki.'}
          </p>
        </div>
      </main>
    )
  }

  const doc = toInvoiceDoc({ ...invoice, customer_telp: maskTelp(invoice.customer_telp) })
  return <PublicInvoiceView doc={doc} />
}
