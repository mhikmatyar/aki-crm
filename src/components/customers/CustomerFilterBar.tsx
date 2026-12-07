'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Search, SlidersHorizontal, X, ChevronDown, ChevronUp, Check } from 'lucide-react'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
import { cn } from '@/lib/utils'
import { SearchableSelect, type SearchableSelectGroup } from '@/components/ui/searchable-select'
import {
  buildCustomerFilterQueryString,
  countActiveAdvancedFilters,
  hasAnyActiveFilters,
  isDateFilterActive,
  PURCHASE_DATE_RANGE_OPTIONS,
  resolvePurchaseDateBounds,
  formatFilterDate,
  type CustomerFilterOptions,
  type CustomerFilterParams,
} from '@/lib/customer-search'

interface CustomerFilterBarProps {
  filters: CustomerFilterParams
  options: CustomerFilterOptions
  /** Jumlah customer sesuai filter aktif (ditampilkan di baris hasil). */
  resultCount: number
}

// "Terakhir Beli" = sudah berapa lama sejak pembelian terakhir customer (param `age`)
const LAST_PURCHASE_OPTIONS = [
  { value: 'all', label: 'Kapan saja' },
  { value: '<3', label: '< 3 bulan lalu' },
  { value: '3-6', label: '3 – 6 bulan lalu' },
  { value: '6-12', label: '6 – 12 bulan lalu' },
  { value: '12-18', label: '12 – 18 bulan lalu' },
  { value: '>18', label: '> 18 bulan lalu' },
]

const WARRANTY_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  { value: 'valid', label: 'Masih berlaku' },
  { value: 'expiring', label: 'Habis ≤ 30 hari lagi' },
  { value: 'expired', label: 'Sudah habis' },
]

const WARRANTY_CHIP_LABELS: Record<string, string> = {
  valid: 'masih berlaku',
  expiring: 'habis ≤ 30 hari',
  expired: 'sudah habis',
}

// Tombol satu klik untuk kebutuhan harian. Klik lagi untuk mematikan.
const QUICK_FILTERS: Array<{
  key: string
  label: string
  isActive: (f: CustomerFilterParams) => boolean
  on: Partial<CustomerFilterParams>
  off: Partial<CustomerFilterParams>
}> = [
  {
    key: 'expiring',
    label: 'Garansi habis ≤ 30 hari',
    isActive: (f) => f.warranty === 'expiring',
    on: { warranty: 'expiring' },
    off: { warranty: 'all' },
  },
  {
    key: 'this_month',
    label: 'Penjualan bulan ini',
    isActive: (f) => f.dateRange === 'this_month',
    on: { dateRange: 'this_month', dateFrom: '', dateTo: '' },
    off: { dateRange: 'all', dateFrom: '', dateTo: '' },
  },
  {
    key: 'agen',
    label: 'Agen / Dealer',
    isActive: (f) => f.customerType === 'agen',
    on: { customerType: 'agen' },
    off: { customerType: 'all' },
  },
  {
    key: 'trade_in',
    label: 'Tukar tambah',
    isActive: (f) => f.tradeIn === 'yes',
    on: { tradeIn: 'yes' },
    off: { tradeIn: 'all' },
  },
  {
    key: 'expired',
    label: 'Garansi sudah habis',
    isActive: (f) => f.warranty === 'expired',
    on: { warranty: 'expired' },
    off: { warranty: 'all' },
  },
]

const baseControl =
  'w-full px-3 py-2 text-sm text-gray-900 border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
const idleBorder = 'border-gray-300'
const activeBorder = 'border-blue-500 ring-1 ring-blue-500 bg-blue-50/40'
const controlClass = (active: boolean) => cn(baseControl, active ? activeBorder : idleBorder)
const labelClass = 'block text-xs font-medium text-gray-700 mb-1'

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-xl border border-gray-200 bg-white p-3.5 space-y-3">
      <legend className="px-1 -ml-1 text-[11px] font-bold tracking-wider text-gray-600 uppercase">
        {title}
      </legend>
      {children}
    </fieldset>
  )
}

function Segmented({
  label,
  value,
  onChange,
  items,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  items: Array<{ value: string; label: string }>
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <span className={labelClass}>{label}</span>
      <div className="flex rounded-lg border border-gray-300 overflow-hidden text-xs">
        {items.map((item, i) => {
          const selected = value === item.value
          return (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(item.value)}
              className={cn(
                'flex-1 px-2 py-2 font-medium transition-colors',
                i > 0 && 'border-l border-gray-300',
                selected ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function CustomerFilterBar({ filters, options, resultCount }: CustomerFilterBarProps) {
  const router = useRouter()
  const activeFilterCount = countActiveAdvancedFilters(filters)
  const anyActive = hasAnyActiveFilters(filters) || filters.sort !== 'newest'

  const [searchInput, setSearchInput] = useState(filters.search)
  // Panel tertutup secara default: tabel langsung terlihat; jumlah filter aktif ada di tombol Filter
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [dateRangeMode, setDateRangeMode] = useState(filters.dateRange)
  const [customDateFrom, setCustomDateFrom] = useState(filters.dateFrom)
  const [customDateTo, setCustomDateTo] = useState(filters.dateTo)

  useEffect(() => {
    setSearchInput(filters.search)
  }, [filters.search])

  useEffect(() => {
    setDateRangeMode(filters.dateRange)
    setCustomDateFrom(filters.dateFrom)
    setCustomDateTo(filters.dateTo)
  }, [filters.dateRange, filters.dateFrom, filters.dateTo])

  // Panel dari bawah di HP: kunci scroll halaman selama terbuka
  useEffect(() => {
    if (!showAdvanced) return
    const isMobile = window.matchMedia('(max-width: 639px)').matches
    if (!isMobile) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [showAdvanced])

  const visibleModelGroups = useMemo<SearchableSelectGroup[]>(() => {
    const groups = !filters.brand
      ? options.modelGroups
      : options.modelGroups.filter(
          (g) => g.brand.toUpperCase() === filters.brand.toUpperCase()
        )
    return groups.map((g) => ({ label: g.brand, options: g.models }))
  }, [options.modelGroups, filters.brand])

  const brandGroups = useMemo<SearchableSelectGroup[]>(() => {
    const groups: SearchableSelectGroup[] = VEHICLE_BRAND_GROUPS.map((g) => ({
      label: g.group,
      options: [...g.brands],
    }))
    if (options.customBrands.length > 0) {
      groups.push({ label: 'Merek Custom Lainnya', options: options.customBrands })
    }
    return groups
  }, [options.customBrands])

  const navigateWith = (overrides: Partial<CustomerFilterParams>) => {
    const qs = buildCustomerFilterQueryString(
      { ...filters, search: searchInput.trim() },
      { ...overrides, page: 1 }
    )
    router.push(qs ? `/customers?${qs}` : '/customers')
  }

  const resetAll = () => {
    setSearchInput('')
    router.push('/customers')
  }

  const handleBrandChange = (nextBrand: string) => {
    if (nextBrand && filters.model) {
      const nextGroup = options.modelGroups.find(
        (g) => g.brand.toUpperCase() === nextBrand.toUpperCase()
      )
      const keepModel = nextGroup?.models.some(
        (m) => m.toUpperCase() === filters.model.toUpperCase()
      )
      navigateWith({ brand: nextBrand, model: keepModel ? filters.model : '' })
      return
    }
    navigateWith({ brand: nextBrand })
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    navigateWith({ search: searchInput.trim() })
  }

  const handleDateRangeSelect = (nextRange: string) => {
    setDateRangeMode(nextRange)
    if (nextRange === 'custom') {
      if (customDateFrom || customDateTo) {
        navigateWith({ dateRange: 'custom', dateFrom: customDateFrom, dateTo: customDateTo })
      }
      return
    }
    setCustomDateFrom('')
    setCustomDateTo('')
    navigateWith({ dateRange: nextRange, dateFrom: '', dateTo: '' })
  }

  const handleApplyCustomDate = () => {
    if (!customDateFrom && !customDateTo) return
    navigateWith({
      dateRange: 'custom',
      dateFrom: customDateFrom,
      dateTo: customDateTo,
    })
  }

  const searchableTrigger = (active: boolean) =>
    cn('px-3 py-2 text-sm text-gray-900', active && activeBorder)

  const activeChips: Array<{
    key: string
    label: string
    onClear: () => void
  }> = []
  if (filters.search) {
    activeChips.push({
      key: 'search',
      label: `Cari: "${filters.search}"`,
      onClear: () => {
        setSearchInput('')
        navigateWith({ search: '' })
      },
    })
  }
  if (isDateFilterActive(filters)) {
    const presetLabel = PURCHASE_DATE_RANGE_OPTIONS.find((o) => o.value === filters.dateRange)?.label
    const bounds = resolvePurchaseDateBounds(filters.dateRange, filters.dateFrom, filters.dateTo)
    const rangeDetail = bounds.from && bounds.to
      ? `${formatFilterDate(bounds.from)} s/d ${formatFilterDate(bounds.to)}`
      : bounds.from
      ? `mulai ${formatFilterDate(bounds.from)}`
      : `sampai ${formatFilterDate(bounds.to)}`
    activeChips.push({
      key: 'dateRange',
      label:
        filters.dateRange !== 'custom' && presetLabel
          ? `Tanggal: ${presetLabel} (${rangeDetail})`
          : `Tanggal: ${rangeDetail}`,
      onClear: () => navigateWith({ dateRange: 'all', dateFrom: '', dateTo: '' }),
    })
  }
  if (filters.age !== 'all') {
    activeChips.push({
      key: 'age',
      label: `Terakhir beli: ${LAST_PURCHASE_OPTIONS.find((o) => o.value === filters.age)?.label || filters.age}`,
      onClear: () => navigateWith({ age: 'all' }),
    })
  }
  if (filters.brand) activeChips.push({ key: 'brand', label: `Merek: ${filters.brand}`, onClear: () => navigateWith({ brand: '' }) })
  if (filters.model) activeChips.push({ key: 'model', label: `Model: ${filters.model}`, onClear: () => navigateWith({ model: '' }) })
  if (filters.batteryBrand) {
    activeChips.push({ key: 'batteryBrand', label: `Merek aki: ${filters.batteryBrand}`, onClear: () => navigateWith({ batteryBrand: '' }) })
  }
  if (filters.batteryType) {
    activeChips.push({ key: 'batteryType', label: `Tipe aki: ${filters.batteryType}`, onClear: () => navigateWith({ batteryType: '' }) })
  }
  if (filters.branch) activeChips.push({ key: 'branch', label: `Cabang: ${filters.branch}`, onClear: () => navigateWith({ branch: '' }) })
  if (filters.tradeIn !== 'all') {
    activeChips.push({
      key: 'tradeIn',
      label: `Tukar tambah: ${filters.tradeIn === 'yes' ? 'Ya' : 'Tidak'}`,
      onClear: () => navigateWith({ tradeIn: 'all' }),
    })
  }
  if (filters.warranty !== 'all') {
    activeChips.push({
      key: 'warranty',
      label: `Garansi: ${WARRANTY_CHIP_LABELS[filters.warranty] || filters.warranty}`,
      onClear: () => navigateWith({ warranty: 'all' }),
    })
  }
  if (filters.warrantyMonths) {
    activeChips.push({
      key: 'warrantyMonths',
      label: `Lama garansi: ${filters.warrantyMonths} bln`,
      onClear: () => navigateWith({ warrantyMonths: '' }),
    })
  }
  if (filters.customerType !== 'all') {
    activeChips.push({
      key: 'customerType',
      label: `Tipe: ${filters.customerType === 'agen' ? 'Agen / Dealer' : 'Regular'}`,
      onClear: () => navigateWith({ customerType: 'all' }),
    })
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200">
      {/* Baris utama: cari, urutkan, tombol Filter */}
      <form onSubmit={handleSearchSubmit} className="p-4 flex flex-col sm:flex-row gap-2.5">
        <div className="flex-1 relative">
          <label htmlFor="customer-search" className="sr-only">
            Cari customer
          </label>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 w-4 h-4" aria-hidden="true" />
          <input
            id="customer-search"
            type="search"
            name="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari nama, nomor, plat, mobil, atau aki…"
            className="w-full pl-9 pr-16 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-medium text-gray-700 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100"
          >
            Cari
          </button>
        </div>

        <div className="flex gap-2.5">
          <label htmlFor="customer-sort" className="sr-only">
            Urutkan customer
          </label>
          <select
            id="customer-sort"
            name="sort"
            value={filters.sort}
            onChange={(e) => navigateWith({ sort: e.target.value })}
            className="min-w-0 flex-1 sm:flex-none px-3 py-2 text-sm text-gray-900 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="newest">Urut: Pembelian terbaru</option>
            <option value="oldest">Urut: Pembelian terlama</option>
            <option value="name">Urut: Nama A–Z</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            aria-controls="customer-filter-panel"
            className={cn(
              'shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-sm rounded-lg border font-medium transition-colors',
              showAdvanced || activeFilterCount > 0
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            )}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-semibold rounded-full bg-blue-600 text-white">
                {activeFilterCount}
              </span>
            )}
            {showAdvanced ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          </button>
        </div>
      </form>

      {/* Filter cepat */}
      <div className="px-4 pb-3.5 flex gap-2 items-center overflow-x-auto sm:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span className="shrink-0 text-xs font-medium text-gray-600 mr-1">Filter cepat:</span>
        {QUICK_FILTERS.map((q) => {
          const active = q.isActive(filters)
          return (
            <button
              key={q.key}
              type="button"
              aria-pressed={active}
              onClick={() => navigateWith(active ? q.off : q.on)}
              className={cn(
                'shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
                active
                  ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
              )}
            >
              {active && <Check size={12} aria-hidden="true" />}
              {q.label}
            </button>
          )
        })}
      </div>

      {/* Panel filter: di desktop menempel di bawah, di HP muncul dari bawah layar */}
      {showAdvanced && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 sm:hidden"
            onClick={() => setShowAdvanced(false)}
            aria-hidden="true"
          />
          <div
            id="customer-filter-panel"
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-2xl bg-white shadow-2xl sm:static sm:z-auto sm:max-h-none sm:rounded-none sm:shadow-none sm:border-t sm:border-gray-100 sm:bg-gray-50/60"
          >
            <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-gray-100 sm:hidden">
              <span className="text-base font-bold text-gray-900">Filter</span>
              <button
                type="button"
                onClick={() => setShowAdvanced(false)}
                aria-label="Tutup filter"
                className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <FilterGroup title="Waktu">
                <div>
                  <label htmlFor="filter-date-range" className={labelClass}>
                    Tanggal Pembelian
                  </label>
                  <select
                    id="filter-date-range"
                    value={dateRangeMode}
                    onChange={(e) => handleDateRangeSelect(e.target.value)}
                    className={controlClass(isDateFilterActive(filters))}
                  >
                    {PURCHASE_DATE_RANGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                {dateRangeMode === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="filter-date-from" className={labelClass}>
                        Dari
                      </label>
                      <input
                        id="filter-date-from"
                        type="date"
                        value={customDateFrom}
                        onChange={(e) => setCustomDateFrom(e.target.value)}
                        className={controlClass(false)}
                      />
                    </div>
                    <div>
                      <label htmlFor="filter-date-to" className={labelClass}>
                        Sampai
                      </label>
                      <input
                        id="filter-date-to"
                        type="date"
                        value={customDateTo}
                        onChange={(e) => setCustomDateTo(e.target.value)}
                        className={controlClass(false)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCustomDate}
                      disabled={!customDateFrom && !customDateTo}
                      className="col-span-2 px-3 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                    >
                      Terapkan tanggal
                    </button>
                  </div>
                )}
                <div>
                  <label htmlFor="filter-age" className={labelClass}>
                    Terakhir Beli
                  </label>
                  <select
                    id="filter-age"
                    value={filters.age}
                    onChange={(e) => navigateWith({ age: e.target.value })}
                    className={controlClass(filters.age !== 'all')}
                  >
                    {LAST_PURCHASE_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] leading-snug text-gray-600">
                    Sudah berapa lama sejak pembelian terakhir customer.
                  </p>
                </div>
              </FilterGroup>

              <FilterGroup title="Kendaraan">
                <div>
                  <label htmlFor="filter-brand" className={labelClass}>
                    Merek
                  </label>
                  <SearchableSelect
                    id="filter-brand"
                    value={filters.brand}
                    onChange={handleBrandChange}
                    groups={brandGroups}
                    placeholder="Semua merek"
                    emptyOptionLabel="Semua merek"
                    searchPlaceholder="Cari merek..."
                    clearable
                    triggerClassName={searchableTrigger(Boolean(filters.brand))}
                  />
                </div>
                <div>
                  <label htmlFor="filter-model" className={labelClass}>
                    Model
                  </label>
                  <SearchableSelect
                    id="filter-model"
                    value={filters.model}
                    onChange={(val) => navigateWith({ model: val })}
                    groups={visibleModelGroups}
                    placeholder={filters.brand ? `Semua model ${filters.brand}` : 'Semua model'}
                    emptyOptionLabel={filters.brand ? `Semua model ${filters.brand}` : 'Semua model'}
                    searchPlaceholder="Cari model (cth: Avanza, Xpander)..."
                    clearable
                    triggerClassName={searchableTrigger(Boolean(filters.model))}
                  />
                </div>
              </FilterGroup>

              <FilterGroup title="Aki & Transaksi">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label htmlFor="filter-battery-brand" className={labelClass}>
                      Merek Aki
                    </label>
                    <SearchableSelect
                      id="filter-battery-brand"
                      value={filters.batteryBrand}
                      onChange={(val) => navigateWith({ batteryBrand: val })}
                      options={options.batteryBrands}
                      placeholder="Semua"
                      emptyOptionLabel="Semua merek aki"
                      searchPlaceholder="Cari merek aki..."
                      clearable
                      triggerClassName={searchableTrigger(Boolean(filters.batteryBrand))}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="filter-battery-type" className={labelClass}>
                      Tipe Aki
                    </label>
                    <SearchableSelect
                      id="filter-battery-type"
                      value={filters.batteryType}
                      onChange={(val) => navigateWith({ batteryType: val })}
                      options={options.batteryTypes}
                      placeholder="Semua"
                      emptyOptionLabel="Semua tipe aki"
                      searchPlaceholder="Cari tipe aki..."
                      clearable
                      triggerClassName={searchableTrigger(Boolean(filters.batteryType))}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="filter-branch" className={labelClass}>
                    Cabang
                  </label>
                  <select
                    id="filter-branch"
                    value={filters.branch}
                    onChange={(e) => navigateWith({ branch: e.target.value })}
                    className={controlClass(Boolean(filters.branch))}
                  >
                    <option value="">Semua cabang</option>
                    {options.branches.map((branch) => (
                      <option key={branch} value={branch}>
                        {branch}
                      </option>
                    ))}
                  </select>
                </div>
                <Segmented
                  label="Tukar Tambah"
                  value={filters.tradeIn || 'all'}
                  onChange={(v) => navigateWith({ tradeIn: v })}
                  items={[
                    { value: 'all', label: 'Semua' },
                    { value: 'yes', label: 'Ya' },
                    { value: 'no', label: 'Tidak' },
                  ]}
                />
              </FilterGroup>

              <FilterGroup title="Garansi & Customer">
                <div>
                  <label htmlFor="filter-warranty" className={labelClass}>
                    Status Garansi
                  </label>
                  <select
                    id="filter-warranty"
                    value={filters.warranty}
                    onChange={(e) => navigateWith({ warranty: e.target.value })}
                    className={controlClass(filters.warranty !== 'all')}
                  >
                    {WARRANTY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="filter-warranty-months" className={labelClass}>
                    Lama Garansi
                  </label>
                  <select
                    id="filter-warranty-months"
                    value={filters.warrantyMonths}
                    onChange={(e) => navigateWith({ warrantyMonths: e.target.value })}
                    className={controlClass(Boolean(filters.warrantyMonths))}
                  >
                    <option value="">Semua</option>
                    {options.warrantyMonthsList.map((m) => (
                      <option key={m} value={String(m)}>
                        {m} bulan
                      </option>
                    ))}
                  </select>
                </div>
                <Segmented
                  label="Tipe Customer"
                  value={filters.customerType || 'all'}
                  onChange={(v) => navigateWith({ customerType: v })}
                  items={[
                    { value: 'all', label: 'Semua' },
                    { value: 'regular', label: 'Regular' },
                    { value: 'agen', label: 'Agen' },
                  ]}
                />
              </FilterGroup>
            </div>

            <div className="flex gap-2.5 px-4 pt-3 pb-5 border-t border-gray-200 sm:hidden">
              <button
                type="button"
                onClick={resetAll}
                className="flex-1 py-3 text-sm font-medium rounded-lg border border-gray-300 text-gray-700"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setShowAdvanced(false)}
                className="flex-[2] py-3 text-sm font-semibold rounded-lg bg-blue-600 text-white"
              >
                Lihat {resultCount} hasil
              </button>
            </div>
          </div>
        </>
      )}

      {/* Baris hasil: jumlah, filter aktif, reset */}
      <div className="px-4 py-3 border-t border-gray-100 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-gray-900">
          <b>{resultCount}</b> customer ditemukan
        </span>
        {activeChips.length > 0 && <span className="text-gray-400" aria-hidden="true">·</span>}
        {activeChips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={chip.onClear}
            aria-label={`Hapus filter ${chip.label}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
          >
            <span>{chip.label}</span>
            <X size={12} aria-hidden="true" />
          </button>
        ))}
        {anyActive && (
          <button
            type="button"
            onClick={resetAll}
            className="ml-auto text-xs font-medium text-red-700 hover:text-red-800 hover:underline"
          >
            Reset semua
          </button>
        )}
      </div>
    </div>
  )
}
