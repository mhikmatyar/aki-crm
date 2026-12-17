import { createClient as createServiceClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Server-only helpers for changing invoices. Staff cannot write invoices
 * directly (RLS), so these run with the service key, always after the route
 * has checked the user's login and role.
 */
export function invoiceAdminClient(): SupabaseClient {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY belum diatur.')
  }
  return createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Never serve invoice data from Next.js' fetch cache (a cancelled
    // invoice must disappear from its public page at once).
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
}

/** Active (not cancelled) invoices that contain one of these purchases. */
export async function activeInvoicesForPurchases(
  supabase: SupabaseClient,
  purchaseIds: string[]
): Promise<{ id: string; invoice_number: string }[]> {
  if (purchaseIds.length === 0) return []
  const { data, error } = await supabase
    .from('invoice_items')
    .select('invoice_id, invoices!inner(id, invoice_number, revoked_at)')
    .in('vehicle_purchase_id', purchaseIds)
    .eq('revoked', false)
  if (error) throw error
  const seen = new Map<string, string>()
  for (const row of (data || []) as any[]) {
    const inv = Array.isArray(row.invoices) ? row.invoices[0] : row.invoices
    if (inv && !inv.revoked_at) seen.set(inv.id, inv.invoice_number)
  }
  return Array.from(seen, ([id, invoice_number]) => ({ id, invoice_number }))
}

/**
 * Cancel invoices: they stay on record (struck through), their purchases are
 * freed for a new invoice, and their public link stops working.
 */
export async function revokeInvoices(
  invoiceIds: string[],
  userId: string,
  reason: string
): Promise<void> {
  if (invoiceIds.length === 0) return
  const admin = invoiceAdminClient()

  const { error: invError } = await admin
    .from('invoices')
    .update({ revoked_at: new Date().toISOString(), revoked_by: userId, revoke_reason: reason })
    .in('id', invoiceIds)
    .is('revoked_at', null)
  if (invError) throw invError

  const { error: itemError } = await admin
    .from('invoice_items')
    .update({ revoked: true })
    .in('invoice_id', invoiceIds)
  if (itemError) throw itemError
}
