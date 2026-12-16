import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { normalizePhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

export interface PhoneLookupVehicle {
  id: string
  jenis_mobil: string
  merek_mobil: string | null
  plat_nomor: string | null
  last_purchase: { tanggal_pembelian: string; merek_aki: string; tipe_aki: string } | null
}

export interface PhoneLookupCustomer {
  id: string
  kode_customer: string | null
  nama: string
  nomor_telp: string
  is_agen: boolean
  last_purchase_at: string | null
  vehicles: PhoneLookupVehicle[]
}

// GET /api/customer-profiles/lookup?phone=0812... — customer pemilik nomor ini (atau null)
export async function GET(request: Request) {
  try {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login terlebih dahulu' }, { status: 401 })
    }

    const phone = new URL(request.url).searchParams.get('phone')
    const norm = normalizePhone(phone)
    if (!norm) {
      return NextResponse.json({ customer: null })
    }

    const { data, error } = await supabase
      .from('customer_profiles')
      .select(
        'id, kode_customer, nama, nomor_telp, is_agen, last_purchase_at, vehicles(id, jenis_mobil, merek_mobil, plat_nomor, created_at, vehicle_purchases(tanggal_pembelian, merek_aki, tipe_aki))'
      )
      .eq('nomor_telp_norm', norm)
      .limit(1)
      .maybeSingle()

    if (error) {
      console.error('Error looking up phone:', error)
      return NextResponse.json({ error: 'Gagal mengecek nomor' }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json({ customer: null })
    }

    const vehicles: PhoneLookupVehicle[] = (data.vehicles || [])
      .map((v: any) => {
        const purchases = [...(v.vehicle_purchases || [])].sort((a: any, b: any) =>
          String(b.tanggal_pembelian).localeCompare(String(a.tanggal_pembelian))
        )
        return {
          id: v.id,
          jenis_mobil: v.jenis_mobil,
          merek_mobil: v.merek_mobil,
          plat_nomor: v.plat_nomor,
          last_purchase: purchases[0] ?? null,
        }
      })
      .sort((a: PhoneLookupVehicle, b: PhoneLookupVehicle) =>
        String(b.last_purchase?.tanggal_pembelian ?? '').localeCompare(String(a.last_purchase?.tanggal_pembelian ?? ''))
      )

    const customer: PhoneLookupCustomer = {
      id: data.id,
      kode_customer: data.kode_customer,
      nama: data.nama,
      nomor_telp: data.nomor_telp,
      is_agen: data.is_agen,
      last_purchase_at: data.last_purchase_at,
      vehicles,
    }
    return NextResponse.json({ customer })
  } catch (error) {
    console.error('Unexpected error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
