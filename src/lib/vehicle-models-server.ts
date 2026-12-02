import type { SupabaseClient } from '@supabase/supabase-js'
import {
  canonicalizeBrand,
  mergeVehicleModelGroups,
  type VehicleBrandModelGroup,
  type VehicleModelEntry,
} from '@/lib/vehicle-models'

export async function fetchVehicleModelCatalog(supabase: SupabaseClient): Promise<{
  groups: VehicleBrandModelGroup[]
  customBrands: string[]
  allModels: string[]
}> {
  let dbRows: VehicleModelEntry[] = []

  try {
    const { data, error } = await supabase
      .from('vehicle_models')
      .select('merek_mobil, nama_model')
      .order('nama_model', { ascending: true })
      .limit(2000)

    if (!error && data) {
      dbRows = data as VehicleModelEntry[]
    }
  } catch {
    // Fallback to built-in default catalog if table doesn't exist yet
  }

  return mergeVehicleModelGroups(dbRows)
}

export async function ensureVehicleModelInMaster(
  supabase: SupabaseClient,
  merekMobil: string | null | undefined,
  jenisMobil: string | null | undefined
): Promise<void> {
  const brand = canonicalizeBrand(merekMobil || '')
  const model = (jenisMobil || '').trim()
  if (!brand || !model || model === '-') return

  try {
    const { error } = await supabase.from('vehicle_models').insert({
      merek_mobil: brand,
      nama_model: model.toUpperCase(),
    })

    // Ignore duplicate (23505) or table-not-created-yet (42P01 / PGRST205)
    if (error && !['23505', '42P01', 'PGRST205'].includes(error.code || '')) {
      console.warn('Could not save vehicle_models entry:', error.message)
    }
  } catch {
    // Non-blocking
  }
}

