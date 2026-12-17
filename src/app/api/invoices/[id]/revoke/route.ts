import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { revokeInvoices } from '@/lib/invoice-server'

export const dynamic = 'force-dynamic'

const MANAGER_ROLES = ['super_admin', 'owner']

/**
 * POST /api/invoices/:id/revoke   body: { reason: string, recreate?: boolean }
 *
 * Owner / Super Admin only. Cancels the invoice: it stays on record (struck
 * through), its link stops working and its purchases are freed. With
 * recreate, a new invoice is made right away from the purchases' current data.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login terlebih dahulu' }, { status: 401 })
    }

    const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).single()
    if (!MANAGER_ROLES.includes(profile?.role)) {
      return NextResponse.json(
        { error: 'Hanya Owner dan Super Admin yang dapat membatalkan invoice.' },
        { status: 403 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 300) : ''
    const recreate = body?.recreate === true
    if (!reason) {
      return NextResponse.json({ error: 'Alasan pembatalan wajib diisi.' }, { status: 400 })
    }

    const { data: invoice, error: readError } = await supabase
      .from('invoices')
      .select('id, invoice_number, revoked_at, invoice_items(vehicle_purchase_id, position)')
      .eq('id', params.id)
      .maybeSingle()
    if (readError) throw readError
    if (!invoice) {
      return NextResponse.json({ error: 'Invoice tidak ditemukan' }, { status: 404 })
    }
    if (invoice.revoked_at) {
      return NextResponse.json({ error: `Invoice ${invoice.invoice_number} sudah dibatalkan.` }, { status: 409 })
    }

    await revokeInvoices([invoice.id], user.id, reason)

    // New invoice(s) from the current purchase data. One call usually covers
    // every purchase of the visit; a purchase it did not cover gets its own.
    const newInvoiceIds: string[] = []
    if (recreate) {
      const purchaseIds = [...(invoice.invoice_items || [])]
        .sort((a: any, b: any) => a.position - b.position)
        .map((it: any) => it.vehicle_purchase_id as string | null)
        .filter((id): id is string => !!id)
      const covered = new Set<string>()
      for (const purchaseId of purchaseIds) {
        if (covered.has(purchaseId)) continue
        const { data: newId, error: rpcError } = await supabase.rpc('create_invoice_for_purchase', {
          p_purchase_id: purchaseId,
        })
        if (rpcError) {
          return NextResponse.json({
            revoked: invoice.invoice_number,
            new_invoice_ids: newInvoiceIds,
            warning: `Invoice ${invoice.invoice_number} sudah dibatalkan, tetapi invoice baru gagal dibuat: ${rpcError.message}`,
          })
        }
        if (!newInvoiceIds.includes(newId as string)) newInvoiceIds.push(newId as string)
        const { data: items } = await supabase
          .from('invoice_items')
          .select('vehicle_purchase_id')
          .eq('invoice_id', newId as string)
        for (const it of items || []) if (it.vehicle_purchase_id) covered.add(it.vehicle_purchase_id)
      }
    }

    return NextResponse.json({ revoked: invoice.invoice_number, new_invoice_ids: newInvoiceIds, warning: null })
  } catch (error: any) {
    console.error('Invoice revoke error:', error)
    return NextResponse.json({ error: error?.message || 'Gagal membatalkan invoice' }, { status: 500 })
  }
}
