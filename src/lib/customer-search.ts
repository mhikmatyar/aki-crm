import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns'
import type { SupabaseClient } from '@supabase/supabase-js'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
import { type VehicleBrandModelGroup } from '@/lib/vehicle-models'
import { fetchVehicleModelCatalog } from '@/lib/vehicle-models-server'

export const PURCHASE_DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'Semua Tanggal' },
  { value: 'today', label: 'Hari Ini' },
  { value: '7d', label: '7 Hari Terakhir' },
  { value: '14d', label: '14 Hari Terakhir' },
  { value: '30d', label: '30 Hari Terakhir' },
  { value: '60d', label: '60 Hari Terakhir' },
  { value: '90d', label: '90 Hari Terakhir' },
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'last_month', label: 'Bulan Lalu' },
  { value: 'custom', label: 'Pilih Rentang Tanggal...' },
] as const

export interface CustomerFilterParams {
  search: string
  age: string
  sort: string
  brand: string
  model: string
  branch: string
  customerType: string
  warranty: string
  warrantyMonths: string
  batteryBrand: string
  batteryType: string
  tradeIn: string
  dateRange: string
  dateFrom: string
  dateTo: string
}

export interface CustomerFilterOptions {
  customBrands: string[]
  modelGroups: VehicleBrandModelGroup[]
  branches: string[]
  batteryBrands: string[]
  batteryTypes: string[]
  warrantyMonthsList: number[]
}

const PREDEFINED_BRAND_UPPER = new Set(
  VEHICLE_BRAND_GROUPS.flatMap((g) => g.brands.map((b) => b.toUpperCase()))
)

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : ''
}

function cleanDateStr(val: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : ''
}

export function getJakartaTodayStr(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function resolvePurchaseDateBounds(
  dateRange: string,
  dateFrom = '',
  dateTo = '',
  now = new Date()
): { from: string | null; to: string | null } {
  const range = cleanStr(dateRange) || 'all'
  const todayStr = getJakartaTodayStr(now)
  const today = parseISO(todayStr)

  if (range === 'today') {
    return { from: todayStr, to: todayStr }
  }
  if (range === '7d') {
    return { from: format(subDays(today, 6), 'yyyy-MM-dd'), to: todayStr }
  }
  if (range === '14d') {
    return { from: format(subDays(today, 13), 'yyyy-MM-dd'), to: todayStr }
  }
  if (range === '30d') {
    return { from: format(subDays(today, 29), 'yyyy-MM-dd'), to: todayStr }
  }
  if (range === '60d') {
    return { from: format(subDays(today, 59), 'yyyy-MM-dd'), to: todayStr }
  }
  if (range === '90d') {
    return { from: format(subDays(today, 89), 'yyyy-MM-dd'), to: todayStr }
  }
  if (range === 'this_month') {
    return { from: format(startOfMonth(today), 'yyyy-MM-dd'), to: todayStr }
  }
  if (range === 'last_month') {
    const prev = subMonths(today, 1)
    return {
      from: format(startOfMonth(prev), 'yyyy-MM-dd'),
      to: format(endOfMonth(prev), 'yyyy-MM-dd'),
    }
  }
  if (range === 'custom') {
    const f = cleanDateStr(cleanStr(dateFrom))
    const t = cleanDateStr(cleanStr(dateTo))
    if (f && t && f > t) {
      return { from: t, to: f }
    }
    return { from: f || null, to: t || null }
  }
  return { from: null, to: null }
}

/** "2026-11-10" → "10/11/2026" untuk label filter (format tanggal yang dipakai di seluruh aplikasi). */
export function formatFilterDate(iso: string | null | undefined): string {
  if (!iso) return '...'
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

export function isDateFilterActive(filters: Pick<CustomerFilterParams, 'dateRange' | 'dateFrom' | 'dateTo'>): boolean {
  const bounds = resolvePurchaseDateBounds(filters.dateRange, filters.dateFrom, filters.dateTo)
  return Boolean(bounds.from || bounds.to)
}

export function parseCustomerFilterParams(
  raw: Record<string, string | string[] | undefined | null>
): CustomerFilterParams {
  const get = (key: string) => {
    const v = raw[key]
    return typeof v === 'string' ? v.trim() : ''
  }

  const rawDateFrom = cleanDateStr(get('dateFrom'))
  const rawDateTo = cleanDateStr(get('dateTo'))
  let dateRange = get('dateRange') || 'all'
  if (dateRange === 'all' && (rawDateFrom || rawDateTo)) {
    dateRange = 'custom'
  }

  return {
    search: get('search'),
    age: get('age') || 'all',
    sort: get('sort') || 'newest',
    brand: get('brand'),
    model: get('model'),
    branch: get('branch'),
    customerType: get('customerType') || 'all',
    warranty: get('warranty') || 'all',
    warrantyMonths: get('warrantyMonths'),
    batteryBrand: get('batteryBrand'),
    batteryType: get('batteryType'),
    tradeIn: get('tradeIn') || 'all',
    dateRange,
    dateFrom: rawDateFrom,
    dateTo: rawDateTo,
  }
}

export function hasAdvancedFilters(filters: CustomerFilterParams): boolean {
  return Boolean(
    filters.brand ||
      filters.model ||
      filters.branch ||
      (filters.customerType && filters.customerType !== 'all') ||
      (filters.warranty && filters.warranty !== 'all') ||
      filters.warrantyMonths ||
      filters.batteryBrand ||
      filters.batteryType ||
      (filters.tradeIn && filters.tradeIn !== 'all') ||
      isDateFilterActive(filters)
  )
}

export function hasAnyActiveFilters(filters: CustomerFilterParams): boolean {
  return Boolean(
    filters.search ||
      (filters.age && filters.age !== 'all') ||
      hasAdvancedFilters(filters)
  )
}

export function countActiveAdvancedFilters(filters: CustomerFilterParams): number {
  let count = 0
  if (filters.age && filters.age !== 'all') count++
  if (filters.brand) count++
  if (filters.model) count++
  if (filters.branch) count++
  if (filters.customerType && filters.customerType !== 'all') count++
  if (filters.warranty && filters.warranty !== 'all') count++
  if (filters.warrantyMonths) count++
  if (filters.batteryBrand) count++
  if (filters.batteryType) count++
  if (filters.tradeIn && filters.tradeIn !== 'all') count++
  if (isDateFilterActive(filters)) count++
  return count
}

export function buildCustomerFilterQueryString(
  filters: CustomerFilterParams,
  overrides: Partial<CustomerFilterParams & { page?: number }> = {}
): string {
  const merged = { ...filters, ...overrides }
  const params = new URLSearchParams()

  if (merged.search) params.set('search', merged.search)
  if (merged.age && merged.age !== 'all') params.set('age', merged.age)
  if (merged.sort && merged.sort !== 'newest') params.set('sort', merged.sort)
  if (merged.brand) params.set('brand', merged.brand)
  if (merged.model) params.set('model', merged.model)
  if (merged.branch) params.set('branch', merged.branch)
  if (merged.customerType && merged.customerType !== 'all') {
    params.set('customerType', merged.customerType)
  }
  if (merged.warranty && merged.warranty !== 'all') params.set('warranty', merged.warranty)
  if (merged.warrantyMonths) params.set('warrantyMonths', merged.warrantyMonths)
  if (merged.batteryBrand) params.set('batteryBrand', merged.batteryBrand)
  if (merged.batteryType) params.set('batteryType', merged.batteryType)
  if (merged.tradeIn && merged.tradeIn !== 'all') params.set('tradeIn', merged.tradeIn)
  if (merged.dateRange && merged.dateRange !== 'all') {
    params.set('dateRange', merged.dateRange)
    if (merged.dateRange === 'custom') {
      if (merged.dateFrom) params.set('dateFrom', merged.dateFrom)
      if (merged.dateTo) params.set('dateTo', merged.dateTo)
    }
  }
  if (overrides.page && overrides.page > 1) params.set('page', String(overrides.page))

  return params.toString()
}

export function dedupeCaseInsensitive(values: Array<string | null | undefined>, preferUpper = false): string[] {
  const map = new Map<string, string>()
  for (const raw of values) {
    const trimmed = cleanStr(raw)
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    const existing = map.get(key)
    if (!existing) {
      map.set(key, trimmed)
    } else if (preferUpper && trimmed === trimmed.toUpperCase() && existing !== existing.toUpperCase()) {
      map.set(key, trimmed)
    }
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'))
}

async function fetchPaginatedRows<T>(
  queryBuilder: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<T[]> {
  const all: T[] = []
  let from = 0
  const step = 1000

  while (true) {
    const { data, error } = await queryBuilder(from, from + step - 1)
    if (error) {
      console.error('Error paginating rows:', error)
      break
    }
    if (data && data.length > 0) {
      all.push(...data)
    }
    if (!data || data.length < step) break
    from += step
  }

  return all
}

export async function getCustomerFilterOptions(
  supabase: SupabaseClient
): Promise<CustomerFilterOptions> {
  const [vehicleRows, purchaseRows, modelCatalog] = await Promise.all([
    fetchPaginatedRows<{ merek_mobil: string | null }>((from, to) =>
      supabase.from('vehicles').select('merek_mobil').range(from, to)
    ),
    fetchPaginatedRows<{
      lokasi_cabang: string | null
      merek_aki: string | null
      tipe_aki: string | null
      durasi_garansi_bulan: number | null
    }>((from, to) =>
      supabase
        .from('vehicle_purchases')
        .select('lokasi_cabang, merek_aki, tipe_aki, durasi_garansi_bulan')
        .range(from, to)
    ),
    fetchVehicleModelCatalog(supabase),
  ])

  const allBrands = dedupeCaseInsensitive(
    [...vehicleRows.map((v) => v.merek_mobil), ...modelCatalog.customBrands],
    true
  )
  const customBrands = allBrands.filter((b) => !PREDEFINED_BRAND_UPPER.has(b.toUpperCase()))

  const branches = dedupeCaseInsensitive(purchaseRows.map((p) => p.lokasi_cabang))
  const batteryBrands = dedupeCaseInsensitive(
    purchaseRows.map((p) => p.merek_aki),
    true
  )
  const batteryTypes = dedupeCaseInsensitive(
    purchaseRows.map((p) => p.tipe_aki),
    true
  )
  const warrantyMonthsList = Array.from(
    new Set(
      purchaseRows
        .map((p) => p.durasi_garansi_bulan)
        .filter((n): n is number => typeof n === 'number' && n > 0)
    )
  ).sort((a, b) => a - b)

  return {
    customBrands,
    modelGroups: modelCatalog.groups,
    branches,
    batteryBrands,
    batteryTypes,
    warrantyMonthsList,
  }
}

export function matchesWarrantyFilter(
  tanggalPembelian: string | null | undefined,
  durasiGaransiBulan: number | null | undefined,
  warrantyFilter: string,
  now = new Date()
): boolean {
  if (!warrantyFilter || warrantyFilter === 'all') return true
  if (!tanggalPembelian) return warrantyFilter === 'expired'

  const parsed = parseISO(tanggalPembelian)
  if (!isValid(parsed)) return warrantyFilter === 'expired'

  const today = startOfDay(now)
  const endDate = startOfDay(addMonths(parsed, durasiGaransiBulan || 0))
  const expiringCutoff = startOfDay(addDays(today, 30))

  if (warrantyFilter === 'valid') {
    return endDate >= today
  }
  if (warrantyFilter === 'expiring') {
    return endDate >= today && endDate <= expiringCutoff
  }
  if (warrantyFilter === 'expired') {
    return endDate < today
  }
  return true
}

export function purchaseMatchesFilters(
  vehicle: { merek_mobil?: string | null; jenis_mobil?: string | null } | null | undefined,
  purchase: {
    lokasi_cabang?: string | null
    merek_aki?: string | null
    tipe_aki?: string | null
    durasi_garansi_bulan?: number | null
    tanggal_pembelian?: string | null
    tukar_tambah?: boolean | null
  },
  filters: CustomerFilterParams,
  now = new Date()
): boolean {
  const brandNorm = filters.brand.toLowerCase()
  const modelNorm = filters.model.toLowerCase()
  const branchNorm = filters.branch.toLowerCase()
  const batteryBrandNorm = filters.batteryBrand.toLowerCase()
  const batteryTypeNorm = filters.batteryType.toLowerCase()
  const warrantyMonthsNum = filters.warrantyMonths ? parseInt(filters.warrantyMonths, 10) : null

  if (brandNorm && cleanStr(vehicle?.merek_mobil).toLowerCase() !== brandNorm) {
    return false
  }
  if (modelNorm && !cleanStr(vehicle?.jenis_mobil).toLowerCase().includes(modelNorm)) {
    return false
  }
  if (branchNorm && cleanStr(purchase.lokasi_cabang).toLowerCase() !== branchNorm) {
    return false
  }
  if (warrantyMonthsNum && purchase.durasi_garansi_bulan !== warrantyMonthsNum) {
    return false
  }
  if (batteryBrandNorm && cleanStr(purchase.merek_aki).toLowerCase() !== batteryBrandNorm) {
    return false
  }
  if (batteryTypeNorm && cleanStr(purchase.tipe_aki).toLowerCase() !== batteryTypeNorm) {
    return false
  }
  if (filters.tradeIn === 'yes' && purchase.tukar_tambah !== true) {
    return false
  }
  if (filters.tradeIn === 'no' && Boolean(purchase.tukar_tambah) !== false) {
    return false
  }
  if (!matchesWarrantyFilter(purchase.tanggal_pembelian, purchase.durasi_garansi_bulan, filters.warranty, now)) {
    return false
  }

  const dateBounds = resolvePurchaseDateBounds(filters.dateRange, filters.dateFrom, filters.dateTo, now)
  if (dateBounds.from || dateBounds.to) {
    const pDate = cleanStr(purchase.tanggal_pembelian).slice(0, 10)
    if (!pDate) return false
    if (dateBounds.from && pDate < dateBounds.from) return false
    if (dateBounds.to && pDate > dateBounds.to) return false
  }

  return true
}

function getLatestPurchaseDateStr(cust: any): string | null {
  if (cust.last_purchase_at) return cust.last_purchase_at
  let maxDate: string | null = null
  for (const v of cust.vehicles || []) {
    for (const p of v.vehicle_purchases || []) {
      if (p.tanggal_pembelian && (!maxDate || p.tanggal_pembelian > maxDate)) {
        maxDate = p.tanggal_pembelian
      }
    }
  }
  return maxDate
}

export function matchesAgeFilter(lastPurchaseDateStr: string | null, age: string, now = new Date()): boolean {
  if (!age || age === 'all') return true
  if (!lastPurchaseDateStr) return false

  const parsed = parseISO(lastPurchaseDateStr)
  if (!isValid(parsed)) return false

  const today = startOfDay(now)
  const d = startOfDay(parsed)
  const m3 = startOfDay(subMonths(today, 3))
  const m6 = startOfDay(subMonths(today, 6))
  const m12 = startOfDay(subMonths(today, 12))
  const m18 = startOfDay(subMonths(today, 18))

  if (age === '<3') return d >= m3
  if (age === '3-6') return d < m3 && d >= m6
  if (age === '6-12') return d < m6 && d >= m12
  if (age === '12-18') return d < m12 && d >= m18
  if (age === '>18') return d < m18
  return true
}

function customerMatchesFiltersJS(
  cust: any,
  filters: CustomerFilterParams,
  now = new Date()
): boolean {
  // 1. Text search
  if (filters.search) {
    const q = filters.search.toLowerCase()
    const custHit =
      cleanStr(cust.nama).toLowerCase().includes(q) ||
      cleanStr(cust.nomor_telp).toLowerCase().includes(q) ||
      cleanStr(cust.kode_customer).toLowerCase().includes(q)

    const vehicleOrPurchaseHit = (cust.vehicles || []).some((v: any) => {
      if (
        cleanStr(v.plat_nomor).toLowerCase().includes(q) ||
        cleanStr(v.jenis_mobil).toLowerCase().includes(q) ||
        cleanStr(v.merek_mobil).toLowerCase().includes(q)
      ) {
        return true
      }
      return (v.vehicle_purchases || []).some(
        (p: any) =>
          cleanStr(p.merek_aki).toLowerCase().includes(q) ||
          cleanStr(p.tipe_aki).toLowerCase().includes(q)
      )
    })

    if (!custHit && !vehicleOrPurchaseHit) return false
  }

  // 2. Age filter
  const lastPurchaseDate = getLatestPurchaseDateStr(cust)
  if (!matchesAgeFilter(lastPurchaseDate, filters.age, now)) {
    return false
  }

  // 3. Customer type
  if (filters.customerType === 'agen' && cust.is_agen !== true) return false
  if (filters.customerType === 'regular' && Boolean(cust.is_agen) !== false) return false

  // 4. Vehicle brand & model (without purchase filters)
  const brandNorm = filters.brand.toLowerCase()
  const modelNorm = filters.model.toLowerCase()
  const vehicles = cust.vehicles || []
  if (brandNorm || modelNorm) {
    const hasVehicleMatch = vehicles.some((v: any) => {
      const okBrand = !brandNorm || cleanStr(v.merek_mobil).toLowerCase() === brandNorm
      const okModel = !modelNorm || cleanStr(v.jenis_mobil).toLowerCase().includes(modelNorm)
      return okBrand && okModel
    })
    if (!hasVehicleMatch) return false
  }

  // 5. Purchase-level filters
  const hasPurchaseFilter = Boolean(
    filters.branch ||
      (filters.warranty && filters.warranty !== 'all') ||
      filters.warrantyMonths ||
      filters.batteryBrand ||
      filters.batteryType ||
      (filters.tradeIn && filters.tradeIn !== 'all') ||
      isDateFilterActive(filters)
  )

  if (hasPurchaseFilter) {
    const anyPurchaseMatches = vehicles.some((v: any) =>
      (v.vehicle_purchases || []).some((p: any) => purchaseMatchesFilters(v, p, filters, now))
    )
    if (!anyPurchaseMatches) return false
  }

  return true
}

function sortCustomersJS(customers: any[], sort: string): any[] {
  return [...customers].sort((a, b) => {
    if (sort === 'name') {
      return cleanStr(a.nama).toLowerCase().localeCompare(cleanStr(b.nama).toLowerCase(), 'id')
    }
    const dateA = getLatestPurchaseDateStr(a) || a.created_at || ''
    const dateB = getLatestPurchaseDateStr(b) || b.created_at || ''
    if (sort === 'oldest') {
      return String(dateA).localeCompare(String(dateB)) || String(a.id).localeCompare(String(b.id))
    }
    return String(dateB).localeCompare(String(dateA)) || String(a.id).localeCompare(String(b.id))
  })
}

async function fetchCustomersByIds(supabase: SupabaseClient, ids: string[]): Promise<any[]> {
  if (ids.length === 0) return []
  const byId = new Map<string, any>()
  const chunkSize = 200

  for (let i = 0; i < ids.length; i += chunkSize) {
    const batch = ids.slice(i, i + chunkSize)
    const { data, error } = await supabase
      .from('customer_profiles')
      .select(`
        *,
        vehicles (
          *,
          vehicle_purchases (*)
        )
      `)
      .in('id', batch)

    if (error) {
      console.error('Error fetching customers by IDs:', error)
      throw new Error(error.message)
    }

    for (const row of data || []) {
      byId.set(row.id, row)
    }
  }

  return ids.map((id) => byId.get(id)).filter(Boolean)
}

async function fetchAllCustomersNested(supabase: SupabaseClient): Promise<any[]> {
  return fetchPaginatedRows<any>((from, to) =>
    supabase
      .from('customer_profiles')
      .select(`
        *,
        vehicles (
          *,
          vehicle_purchases (*)
        )
      `)
      .order('created_at', { ascending: false })
      .range(from, to)
  )
}

function buildRpcSearchParams(
  filters: CustomerFilterParams,
  limit: number,
  offset: number,
  useAdvancedRpc: boolean
): Record<string, any> {
  const rpcParams: Record<string, any> = {
    p_search: filters.search || null,
    p_age: filters.age || 'all',
    p_sort: filters.sort || 'newest',
    p_limit: limit,
    p_offset: offset,
  }

  if (useAdvancedRpc) {
    rpcParams.p_brand = filters.brand || null
    rpcParams.p_branch = filters.branch || null
    rpcParams.p_customer_type = filters.customerType || 'all'
    rpcParams.p_warranty = filters.warranty || 'all'
    rpcParams.p_warranty_months = filters.warrantyMonths
      ? parseInt(filters.warrantyMonths, 10) || null
      : null
    rpcParams.p_battery_brand = filters.batteryBrand || null
    rpcParams.p_battery_type = filters.batteryType || null
    rpcParams.p_trade_in = filters.tradeIn || 'all'
    // Hanya kirim p_model / p_date_from / p_date_to jika diisi, agar tetap kompatibel dengan migration 010/011/012
    if (filters.model) {
      rpcParams.p_model = filters.model
    }
    const dateBounds = resolvePurchaseDateBounds(filters.dateRange, filters.dateFrom, filters.dateTo)
    if (dateBounds.from || dateBounds.to) {
      rpcParams.p_date_from = dateBounds.from
      rpcParams.p_date_to = dateBounds.to
    }
  }

  return rpcParams
}

export async function searchCustomersPaged(
  supabase: SupabaseClient,
  filters: CustomerFilterParams,
  page: number,
  pageSize = 20
): Promise<{ customers: any[]; totalCount: number; error: string | null }> {
  const offset = (page - 1) * pageSize
  const useAdvancedRpc = hasAdvancedFilters(filters)
  const rpcParams = buildRpcSearchParams(filters, pageSize, offset, useAdvancedRpc)

  const { data: pageResult, error: searchError } = await supabase.rpc(
    'search_customer_page',
    rpcParams
  )

  if (!searchError) {
    const pageIds: string[] = (pageResult as { ids?: string[] } | null)?.ids || []
    const totalCount = Number((pageResult as { total?: number } | null)?.total || 0)
    const customers = await fetchCustomersByIds(supabase, pageIds)
    return { customers, totalCount, error: null }
  }

  // Fallback jika migration 010–012 belum dijalankan di Supabase namun filter lanjutan dipakai
  const isMissingRpcSignature =
    useAdvancedRpc &&
    (searchError.code === 'PGRST202' ||
      String(searchError.message || '').includes('search_customer_page'))

  if (!isMissingRpcSignature) {
    console.error('Error searching customers:', searchError)
    return { customers: [], totalCount: 0, error: searchError.message }
  }

  const allCustomers = await fetchAllCustomersNested(supabase)
  const now = new Date()
  const filtered = sortCustomersJS(
    allCustomers.filter((c) => customerMatchesFiltersJS(c, filters, now)),
    filters.sort
  )

  return {
    customers: filtered.slice(offset, offset + pageSize),
    totalCount: filtered.length,
    error: null,
  }
}

export async function fetchAllFilteredCustomers(
  supabase: SupabaseClient,
  filters: CustomerFilterParams
): Promise<any[]> {
  // Jika tidak ada filter sama sekali, langsung fetch batch penuh
  if (!hasAnyActiveFilters(filters) && filters.sort === 'newest') {
    return fetchAllCustomersNested(supabase)
  }

  const useAdvancedRpc = hasAdvancedFilters(filters)
  const batchLimit = 100
  const allIds: string[] = []
  let offset = 0

  while (true) {
    const rpcParams = buildRpcSearchParams(filters, batchLimit, offset, useAdvancedRpc)

    const { data: pageResult, error: searchError } = await supabase.rpc(
      'search_customer_page',
      rpcParams
    )

    if (searchError) {
      const isMissingRpcSignature =
        useAdvancedRpc &&
        (searchError.code === 'PGRST202' ||
          String(searchError.message || '').includes('search_customer_page'))

      if (!isMissingRpcSignature) {
        throw new Error(searchError.message)
      }

      // Fallback JS filtering
      const allCustomers = await fetchAllCustomersNested(supabase)
      const now = new Date()
      return sortCustomersJS(
        allCustomers.filter((c) => customerMatchesFiltersJS(c, filters, now)),
        filters.sort
      )
    }

    const pageIds: string[] = (pageResult as { ids?: string[] } | null)?.ids || []
    const total = Number((pageResult as { total?: number } | null)?.total || 0)
    allIds.push(...pageIds)

    if (pageIds.length < batchLimit || allIds.length >= total) {
      break
    }
    offset += batchLimit
  }

  return fetchCustomersByIds(supabase, allIds)
}

