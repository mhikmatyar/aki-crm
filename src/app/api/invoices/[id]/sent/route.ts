import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/invoices/:id/sent
 *
 * Records that the invoice was sent through WhatsApp: sent_at = now,
 * send_count + 1. Staff cannot update invoices directly (RLS), so after the
 * login check this one change is made with the service key.
 */
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login terlebih dahulu' }, { status: 401 })
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY belum diatur.' }, { status: 500 })
    }

    // Read with the user's own session, so RLS still decides what they can see.
    const { data: invoice, error: readError } = await supabase
      .from('invoices')
      .select('id, send_count, revoked_at')
      .eq('id', params.id)
      .maybeSingle()

    if (readError) throw readError
    if (!invoice) {
      return NextResponse.json({ error: 'Invoice tidak ditemukan' }, { status: 404 })
    }
    if (invoice.revoked_at) {
      return NextResponse.json({ error: 'Invoice ini sudah dibatalkan' }, { status: 409 })
    }

    const admin = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const sentAt = new Date().toISOString()
    const { data: updated, error: updateError } = await admin
      .from('invoices')
      .update({ sent_at: sentAt, send_count: (invoice.send_count || 0) + 1 })
      .eq('id', invoice.id)
      .is('revoked_at', null)
      .select('id, sent_at, send_count')
      .single()

    if (updateError) throw updateError

    return NextResponse.json({ invoice: updated })
  } catch (error: any) {
    console.error('Invoice sent error:', error)
    return NextResponse.json({ error: error?.message || 'Gagal mencatat pengiriman invoice' }, { status: 500 })
  }
}
