import { NextResponse } from 'next/server'
import { normalizePhone } from '@/lib/phone'

/** Customer yang sudah memakai sebuah nomor (dikirim balik ke form saat nomor dobel). */
export interface PhoneOwner {
  id: string
  kode_customer: string | null
  nama: string
  nomor_telp: string
}

/**
 * Cari customer lain yang sudah memakai nomor ini (setelah diseragamkan).
 * Nomor tanpa nilai valid (kosong, "-", < 8 digit) tidak pernah dianggap dobel.
 */
export async function findPhoneOwner(
  supabase: any,
  rawPhone: string | null | undefined,
  excludeId?: string
): Promise<PhoneOwner | null> {
  const norm = normalizePhone(rawPhone)
  if (!norm) return null

  let query = supabase
    .from('customer_profiles')
    .select('id, kode_customer, nama, nomor_telp')
    .eq('nomor_telp_norm', norm)
    .limit(1)
  if (excludeId) query = query.neq('id', excludeId)

  const { data, error } = await query
  if (error) throw error
  return data?.[0] ?? null
}

/** Pelanggaran aturan unik dari database (dua admin menyimpan nomor sama bersamaan). */
export function isPhoneUniqueViolation(error: { code?: string; message?: string } | null | undefined) {
  return error?.code === '23505' && /nomor_telp_norm/.test(error.message ?? '')
}

/** Respons 409 standar: form bisa menampilkan siapa pemilik nomor itu. */
export function phoneTakenResponse(owner: PhoneOwner | null) {
  const who = owner ? ` atas nama "${owner.nama}"` : ''
  return NextResponse.json(
    {
      error: `Nomor ini sudah terdaftar${who}. Satu nomor hanya untuk satu customer.`,
      code: 'PHONE_EXISTS',
      existing: owner,
    },
    { status: 409 }
  )
}
