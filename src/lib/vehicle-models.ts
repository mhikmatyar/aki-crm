import { VEHICLE_BRAND_GROUPS } from '@/lib/types'

export interface VehicleModelEntry {
  merek_mobil: string
  nama_model: string
}

export interface VehicleBrandModelGroup {
  brand: string
  models: string[]
}

/**
 * Daftar master awal model kendaraan per merek (berdasarkan data riil Pusat Aki).
 * Akan digabungkan dengan isi tabel `vehicle_models` di database jika tersedia.
 */
export const DEFAULT_VEHICLE_MODELS_BY_BRAND: Record<string, string[]> = {
  TOYOTA: [
    'AVANZA',
    'VELOZ',
    'RUSH',
    'FORTUNER',
    'INNOVA',
    'INNOVA REBORN',
    'INNOVA ZENIX',
    'CALYA',
    'AGYA',
    'RAIZE',
    'KIJANG',
    'YARIS',
    'HILUX',
    'HIACE',
    'SIENTA',
    'VIOS',
    'CAMRY',
    'COROLLA',
    'ALPHARD',
    'VOXY',
  ],
  HONDA: [
    'BRIO',
    'CRV',
    'HRV',
    'BRV',
    'JAZZ',
    'MOBILIO',
    'CIVIC',
    'CITY',
    'CITY HATCHBACK',
    'WRV',
    'ACCORD',
    'FREED',
  ],
  DAIHATSU: [
    'SIGRA',
    'TERIOS',
    'AYLA',
    'XENIA',
    'GRAN MAX',
    'ROCKY',
    'SIRION',
    'TAFT',
    'TARUNA',
    'ESPAS',
    'CHARADE',
  ],
  MITSUBISHI: [
    'PAJERO',
    'XPANDER',
    'XPANDER CROSS',
    'L300',
    'TRITON',
    'OUTLANDER',
    'MIRAGE',
    'XFORCE',
    'CANTER',
    'FUSO',
    'STRADA',
  ],
  SUZUKI: [
    'ERTIGA',
    'CARRY',
    'KARIMUN',
    'XL7',
    'SPLASH',
    'IGNIS',
    'APV',
    'GRAND VITARA',
    'SX4',
    'JIMNY',
    'SWIFT',
    'BALENO',
    'KATANA',
  ],
  NISSAN: [
    'GRAND LIVINA',
    'MARCH',
    'X-TRAIL',
    'JUKE',
    'EVALIA',
    'TERRANO',
  ],
  HYUNDAI: [
    'STARGAZER',
    'CRETA',
    'IONIQ 5',
    'PALISADE',
    'VERNA',
    'SANTA FE',
  ],
  WULING: [
    'CONFERO',
    'CORTEZ',
    'ALMAZ',
    'ALVEZ',
    'AIR EV',
    'BINGUO',
  ],
  MAZDA: [
    'CX-5',
    'CX-3',
    'MAZDA 2',
    'MAZDA 3',
    'BIANTE',
  ],
  ISUZU: [
    'PANTHER',
    'ELF',
    'TRAGA',
    'MU-X',
  ],
  HINO: [
    'DUTRO',
    'FM',
    'TRUK LOHAN',
  ],
  CHEVROLET: [
    'SPIN',
    'TRAILBLAZER',
    'BLAZER',
    'COLORADO',
    'CAPTIVA',
  ],
  FORD: [
    'ECOSPORT',
    'ESCAPE',
    'FIESTA',
    'RANGER',
  ],
  'MERCEDES-BENZ': [
    'C200',
    'E200',
    'GLB',
    'GLC 200',
  ],
  BMW: [
    'E46',
    'X1',
    'X3',
    '320i',
  ],
  MINI: ['MINI COOPER'],
  KIA: ['PICANTO', 'VISTO', 'SONET', 'SELTOS'],
  DATSUN: ['DATSUN GO'],
  MG: ['MG HS', 'MG GT', 'MG ZS'],
  CHERY: ['OMODA', 'TIGGO'],
  BYD: ['BYD M6', 'ATTO 3', 'DOLPHIN', 'SEAL'],
  VOLVO: ['VOLVO'],
  PEUGEOT: ['PEUGEOT'],
  LEXUS: ['LEXUS'],
  TIMOR: ['TIMOR'],
  VW: ['VW'],
  DFSK: ['GLORY', 'SUPER CAB'],
  'HONDA (Motor)': [
    'VARIO',
    'BEAT',
    'PCX',
    'SCOOPY',
    'GENIO',
    'REVO',
    'STYLO',
    'CBR 150',
    'CBR 250',
    'SPACY',
    'BLADE',
    'SUPRA',
  ],
  'YAMAHA (Motor)': [
    'NMAX',
    'AEROX',
    'XMAX',
    'MIO',
    'JUPITER',
    'GEAR',
    'VIXION',
    'FREEGO',
    'FAZZIO',
    'SCORPIO',
  ],
  'KAWASAKI (Motor)': ['NINJA', 'NINJA 250', 'ZX-25R', 'KLX'],
  'VESPA (Motor)': ['VESPA MATIC', 'VESPA'],
  'QJ MOTOR': ['QJ SRV 250'],
  'MOTOR LISTRIK': ['MOTOR LISTRIK'],
  'MOTOR (Lainnya)': ['MOTOR'],
  'GENSET / BATERAI': ['GENSET'],
  'ALAT BERAT / INDUSTRI': ['EXCAVATOR', 'FORKLIFT', 'TRAKTOR', 'ALAT BERAT'],
  'KAPAL / MARINE': ['KAPAL'],
  'MAINAN / HOBI': ['MAINAN ANAK'],
  LAINNYA: ['TRUK', 'LAINNYA'],
}

const PREDEFINED_BRAND_CANONICAL = new Map(
  VEHICLE_BRAND_GROUPS.flatMap((g) => g.brands.map((b) => [b.toUpperCase(), b] as const))
)

export function canonicalizeBrand(brand: string): string {
  const trimmed = brand.trim()
  if (!trimmed) return ''
  return PREDEFINED_BRAND_CANONICAL.get(trimmed.toUpperCase()) || trimmed.toUpperCase()
}

export function getDefaultModelEntries(): VehicleModelEntry[] {
  const entries: VehicleModelEntry[] = []
  for (const [brand, models] of Object.entries(DEFAULT_VEHICLE_MODELS_BY_BRAND)) {
    for (const model of models) {
      entries.push({ merek_mobil: brand, nama_model: model })
    }
  }
  return entries
}

export function mergeVehicleModelGroups(
  dbRows: VehicleModelEntry[] = []
): {
  groups: VehicleBrandModelGroup[]
  customBrands: string[]
  allModels: string[]
} {
  const byBrand = new Map<string, Map<string, string>>()

  const addEntry = (rawBrand: string, rawModel: string) => {
    const brand = canonicalizeBrand(rawBrand)
    const model = rawModel.trim()
    if (!brand || !model) return

    if (!byBrand.has(brand)) {
      byBrand.set(brand, new Map())
    }
    const modelMap = byBrand.get(brand)!
    const modelKey = model.toUpperCase()
    if (!modelMap.has(modelKey)) {
      modelMap.set(modelKey, model)
    }
  }

  for (const entry of getDefaultModelEntries()) {
    addEntry(entry.merek_mobil, entry.nama_model)
  }
  for (const row of dbRows) {
    addEntry(row.merek_mobil, row.nama_model)
  }

  const orderedBrands: string[] = []
  const seenBrands = new Set<string>()
  for (const g of VEHICLE_BRAND_GROUPS) {
    for (const b of g.brands) {
      if (byBrand.has(b)) {
        orderedBrands.push(b)
        seenBrands.add(b)
      }
    }
  }
  const customBrands: string[] = []
  for (const b of Array.from(byBrand.keys()).sort((a, c) => a.localeCompare(c, 'id'))) {
    if (!seenBrands.has(b)) {
      orderedBrands.push(b)
      customBrands.push(b)
    }
  }

  const allModelsMap = new Map<string, string>()
  const groups: VehicleBrandModelGroup[] = orderedBrands.map((brand) => {
    const models = Array.from(byBrand.get(brand)!.values()).sort((a, b) =>
      a.localeCompare(b, 'id')
    )
    for (const m of models) {
      const k = m.toUpperCase()
      if (!allModelsMap.has(k)) {
        allModelsMap.set(k, m)
      }
    }
    return { brand, models }
  })

  const allModels = Array.from(allModelsMap.values()).sort((a, b) => a.localeCompare(b, 'id'))

  return { groups, customBrands, allModels }
}

