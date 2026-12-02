import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ensureVehicleModelInMaster, fetchVehicleModelCatalog } from '@/lib/vehicle-models-server'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = createClient()
    const catalog = await fetchVehicleModelCatalog(supabase)
    return NextResponse.json(catalog)
  } catch (error) {
    console.error('Error fetching vehicle models:', error)
    return NextResponse.json({ error: 'Failed to fetch vehicle models' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const merekMobil = typeof body.merek_mobil === 'string' ? body.merek_mobil.trim() : ''
    const namaModel = typeof body.nama_model === 'string' ? body.nama_model.trim() : ''

    if (!merekMobil || !namaModel) {
      return NextResponse.json(
        { error: 'Merek mobil dan nama model harus diisi' },
        { status: 400 }
      )
    }

    await ensureVehicleModelInMaster(supabase, merekMobil, namaModel)
    const catalog = await fetchVehicleModelCatalog(supabase)
    return NextResponse.json(catalog, { status: 201 })
  } catch (error) {
    console.error('Error adding vehicle model:', error)
    return NextResponse.json({ error: 'Failed to add vehicle model' }, { status: 500 })
  }
}

