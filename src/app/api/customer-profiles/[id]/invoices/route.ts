import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { applyCustomerLookup } from '@/lib/customer-code'
import { INVOICE_SELECT, type InvoiceRecord } from '@/lib/invoice'

export const dynamic = 'force-dynamic'

/**
 * GET /api/customer-profiles/:id/invoices
 * Every invoice of the customer, newest first. Creates nothing.
 */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login terlebih dahulu' }, { status: 401 })
    }

    const { data: customer, error: customerError } = await applyCustomerLookup(
      supabase.from('customer_profiles').select('id'),
      params.id
    ).maybeSingle()
    if (customerError) throw customerError
    if (!customer) {
      return NextResponse.json({ error: 'Customer tidak ditemukan' }, { status: 404 })
    }

    const { data: invoices, error } = await supabase
      .from('invoices')
      .select(INVOICE_SELECT)
      .eq('customer_profile_id', customer.id)
      .order('created_at', { ascending: false })
    if (error) throw error

    return NextResponse.json({ invoices: (invoices || []) as unknown as InvoiceRecord[] })
  } catch (error: any) {
    console.error('Invoice list error:', error)
    return NextResponse.json({ error: error?.message || 'Gagal memuat invoice' }, { status: 500 })
  }
}

/**
 * POST /api/customer-profiles/:id/invoices   body: { purchase_id?: string }
 *
 * Opens the invoice modal: makes sure the purchase (default: the customer's
 * latest purchase) has an invoice, then returns every invoice of the customer,
 * newest first, and which one to select.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login terlebih dahulu' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const requestedPurchaseId: string | null =
      typeof body?.purchase_id === 'string' && body.purchase_id ? body.purchase_id : null

    const { data: customer, error: customerError } = await applyCustomerLookup(
      supabase.from('customer_profiles').select('id, kode_customer, nama, nomor_telp'),
      params.id
    ).maybeSingle()

    if (customerError) throw customerError
    if (!customer) {
      return NextResponse.json({ error: 'Customer tidak ditemukan' }, { status: 404 })
    }

    // Purchases of this customer, latest first (date, then input time)
    const { data: purchases, error: purchasesError } = await supabase
      .from('vehicle_purchases')
      .select('id, merek_aki, tipe_aki, harga_beli, tanggal_pembelian, durasi_garansi_bulan, tukar_tambah, created_at, vehicles!inner(customer_id)')
      .eq('vehicles.customer_id', customer.id)
      .order('tanggal_pembelian', { ascending: false })
      .order('created_at', { ascending: false })

    if (purchasesError) throw purchasesError

    let purchaseId: string | null = null
    if (requestedPurchaseId) {
      if (!(purchases || []).some((p) => p.id === requestedPurchaseId)) {
        return NextResponse.json({ error: 'Pembelian ini bukan milik customer tersebut' }, { status: 400 })
      }
      purchaseId = requestedPurchaseId
    } else {
      purchaseId = purchases?.[0]?.id ?? null
    }

    let selectedId: string | null = null
    if (purchaseId) {
      const { data: invoiceId, error: rpcError } = await supabase.rpc('create_invoice_for_purchase', {
        p_purchase_id: purchaseId,
      })
      if (rpcError) throw rpcError
      selectedId = invoiceId as string
    }

    const { data: invoices, error: invoicesError } = await supabase
      .from('invoices')
      .select(INVOICE_SELECT)
      .eq('customer_profile_id', customer.id)
      .order('created_at', { ascending: false })

    if (invoicesError) throw invoicesError

    const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).single()

    return NextResponse.json({
      customer,
      // current purchase data, to flag invoices whose purchases were edited
      purchases: (purchases || []).map(({ vehicles: _v, created_at: _c, ...p }: any) => p),
      can_manage: ['super_admin', 'owner'].includes(profile?.role),
      invoices: (invoices || []) as unknown as InvoiceRecord[],
      selected_id: selectedId ?? invoices?.[0]?.id ?? null,
    })
  } catch (error: any) {
    console.error('Invoice open error:', error)
    return NextResponse.json({ error: error?.message || 'Gagal menyiapkan invoice' }, { status: 500 })
  }
}
