'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Search, SlidersHorizontal, X, ChevronDown, ChevronUp } from 'lucide-react'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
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
}

const AGE_FILTERS = [
  { value: 'all', label: 'Semua Usia' },
  { value: '<3', label: 'Kurang dari 3 bulan (<3 bln)' },
  { value: '3-6', label: '3 - 6 bulan' },
  { value: '6-12', label: '6 - 12 bulan' },
  { value: '12-18', label: '12 - 18 bulan' },
  { value: '>18', label: 'Lebih dari 18 bulan (>18 bln)' },
]

const AGE_SHORT_LABELS: Record<string, string> = {
  '<3': '<3 bln',
  '3-6': '3-6 bln',
  '6-12': '6-12 bln',
  '12-18': '12-18 bln',
  '>18': '>18 bln',
}

const WARRANTY_LABELS: Record<string, string> = {
  valid: 'Garansi Valid (Aktif)',
  expiring: 'Akan Habis (≤ 30 hari)',
  expired: 'Garansi Expired',
}

export default function CustomerFilterBar({ filters, options }: CustomerFilterBarProps) {
  const router = useRouter()
  const activeFilterCount = countActiveAdvancedFilters(filters)
  const anyActive = hasAnyActiveFilters(filters) || filters.sort !== 'newest'

  const [searchInput, setSearchInput] = useState(filters.search)
  const [showAdvanced, setShowAdvanced] = useState(activeFilterCount > 0)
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

  useEffect(() => {
    if (activeFilterCount > 0) {
      setShowAdvanced(true)
    }
  }, [activeFilterCount])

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

  const selectClass =
    'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
  const filterLabelClass = 'block text-xs font-medium text-gray-600 mb-1'

  const activeChips: Array<{
    key: string
    label: string
    onClear: () => void
  }> = []
  if (filters.age !== 'all') {
    activeChips.push({
      key: 'age',
      label: `Usia Beli: ${AGE_SHORT_LABELS[filters.age] || filters.age}`,
      onClear: () => navigateWith({ age: 'all' }),
    })
  }
  if (isDateFilterActive(filters)) {
    const presetLabel = PURCHASE_DATE_RANGE_OPTIONS.find((o) => o.value === filters.dateRange)?.label
    const bounds = resolvePurchaseDateBounds(filters.dateRange, filters.dateFrom, filters.dateTo)
    const rangeDetail = bounds.from && bounds.to
      ? `${formatFilterDate(bounds.from)} s/d ${formatFilterDate(bounds.to)}`
      : bounds.from
      ? `Mulai ${formatFilterDate(bounds.from)}`
      : `Sampai ${formatFilterDate(bounds.to)}`
    activeChips.push({
      key: 'dateRange',
      label:
        filters.dateRange !== 'custom' && presetLabel
          ? `Penjualan: ${presetLabel} (${rangeDetail})`
          : `Penjualan: ${rangeDetail}`,
      onClear: () => navigateWith({ dateRange: 'all', dateFrom: '', dateTo: '' }),
    })
  }
  if (filters.brand) activeChips.push({ key: 'brand', label: `Merek Mobil: ${filters.brand}`, onClear: () => navigateWith({ brand: '' }) })
  if (filters.model) activeChips.push({ key: 'model', label: `Model Mobil: ${filters.model}`, onClear: () => navigateWith({ model: '' }) })
  if (filters.branch) activeChips.push({ key: 'branch', label: `Cabang: ${filters.branch}`, onClear: () => navigateWith({ branch: '' }) })
  if (filters.customerType !== 'all') {
    activeChips.push({
      key: 'customerType',
      label: `Tipe: ${filters.customerType === 'agen' ? 'Agen / Dealer' : 'Regular'}`,
      onClear: () => navigateWith({ customerType: 'all' }),
    })
  }
  if (filters.warranty !== 'all') {
    activeChips.push({
      key: 'warranty',
      label: `Garansi: ${WARRANTY_LABELS[filters.warranty] || filters.warranty}`,
      onClear: () => navigateWith({ warranty: 'all' }),
    })
  }
  if (filters.warrantyMonths) {
    activeChips.push({
      key: 'warrantyMonths',
      label: `Durasi Garansi: ${filters.warrantyMonths} bln`,
      onClear: () => navigateWith({ warrantyMonths: '' }),
    })
  }
  if (filters.batteryBrand) {
    activeChips.push({
      key: 'batteryBrand',
      label: `Merek Aki: ${filters.batteryBrand}`,
      onClear: () => navigateWith({ batteryBrand: '' }),
    })
  }
  if (filters.batteryType) {
    activeChips.push({
      key: 'batteryType',
      label: `Tipe Aki: ${filters.batteryType}`,
      onClear: () => navigateWith({ batteryType: '' }),
    })
  }
  if (filters.tradeIn !== 'all') {
    activeChips.push({
      key: 'tradeIn',
      label: `Tukar Tambah: ${filters.tradeIn === 'yes' ? 'Ya' : 'Tidak'}`,
      onClear: () => navigateWith({ tradeIn: 'all' }),
    })
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      {/* Baris Utama: Search, Sort, Toggle Filter, Cari, Reset */}
      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            name="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari nama, nomor, plat, mobil, atau aki..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <select
          name="sort"
          value={filters.sort}
          onChange={(e) => navigateWith({ sort: e.target.value })}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          aria-label="Urutkan customer"
        >
          <option value="newest">Pembelian terbaru</option>
          <option value="oldest">Pembelian terlama</option>
          <option value="name">Nama A-Z</option>
        </select>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm rounded-lg border font-medium transition-colors ${
              showAdvanced || activeFilterCount > 0
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <SlidersHorizontal size={15} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-semibold rounded-full bg-blue-600 text-white">
                {activeFilterCount}
              </span>
            )}
            {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          <button
            type="submit"
            className="px-4 py-2 text-sm rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors"
          >
            Cari
          </button>

          {anyActive && (
            <Link
              href="/customers"
              onClick={() => setSearchInput('')}
              className="px-3.5 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 font-medium hover:bg-gray-50 transition-colors"
            >
              Reset
            </Link>
          )}
        </div>
      </form>

      {/* Panel Filter */}
      {showAdvanced && (
        <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="filter-age" className={filterLabelClass}>
              Usia Pembelian
            </label>
            <select
              id="filter-age"
              value={filters.age}
              onChange={(e) => navigateWith({ age: e.target.value })}
              className={selectClass}
            >
              {AGE_FILTERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-brand" className={filterLabelClass}>
              Merek Kendaraan
            </label>
            <SearchableSelect
              id="filter-brand"
              value={filters.brand}
              onChange={handleBrandChange}
              groups={brandGroups}
              placeholder="Semua Merek"
              emptyOptionLabel="Semua Merek"
              searchPlaceholder="Cari merek..."
              clearable
            />
          </div>

          <div>
            <label htmlFor="filter-model" className={filterLabelClass}>
              Model / Jenis Kendaraan
            </label>
            <SearchableSelect
              id="filter-model"
              value={filters.model}
              onChange={(val) => navigateWith({ model: val })}
              groups={visibleModelGroups}
              placeholder={filters.brand ? `Semua Model ${filters.brand}` : 'Semua Model'}
              emptyOptionLabel={filters.brand ? `Semua Model ${filters.brand}` : 'Semua Model'}
              searchPlaceholder="Cari model (cth: Avanza, Xpander)..."
              clearable
            />
          </div>

          <div>
            <label htmlFor="filter-branch" className={filterLabelClass}>
              Cabang Pembelian
            </label>
            <select
              id="filter-branch"
              value={filters.branch}
              onChange={(e) => navigateWith({ branch: e.target.value })}
              className={selectClass}
            >
              <option value="">Semua Cabang</option>
              {options.branches.map((branch) => (
                <option key={branch} value={branch}>
                  {branch}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-customer-type" className={filterLabelClass}>
              Tipe Customer
            </label>
            <select
              id="filter-customer-type"
              value={filters.customerType}
              onChange={(e) => navigateWith({ customerType: e.target.value })}
              className={selectClass}
            >
              <option value="all">Semua Tipe</option>
              <option value="agen">Agen / Dealer</option>
              <option value="regular">Regular</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-warranty" className={filterLabelClass}>
              Status Garansi
            </label>
            <select
              id="filter-warranty"
              value={filters.warranty}
              onChange={(e) => navigateWith({ warranty: e.target.value })}
              className={selectClass}
            >
              <option value="all">Semua Status Garansi</option>
              <option value="valid">Garansi Valid (Aktif)</option>
              <option value="expiring">Akan Habis (≤ 30 hari)</option>
              <option value="expired">Garansi Expired</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-warranty-months" className={filterLabelClass}>
              Durasi / Usia Garansi
            </label>
            <select
              id="filter-warranty-months"
              value={filters.warrantyMonths}
              onChange={(e) => navigateWith({ warrantyMonths: e.target.value })}
              className={selectClass}
            >
              <option value="">Semua Durasi</option>
              {options.warrantyMonthsList.map((m) => (
                <option key={m} value={String(m)}>
                  {m} Bulan
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-battery-brand" className={filterLabelClass}>
              Merek Aki
            </label>
            <SearchableSelect
              id="filter-battery-brand"
              value={filters.batteryBrand}
              onChange={(val) => navigateWith({ batteryBrand: val })}
              options={options.batteryBrands}
              placeholder="Semua Merek Aki"
              emptyOptionLabel="Semua Merek Aki"
              searchPlaceholder="Cari merek aki..."
              clearable
            />
          </div>

          <div>
            <label htmlFor="filter-battery-type" className={filterLabelClass}>
              Tipe Aki
            </label>
            <SearchableSelect
              id="filter-battery-type"
              value={filters.batteryType}
              onChange={(val) => navigateWith({ batteryType: val })}
              options={options.batteryTypes}
              placeholder="Semua Tipe Aki"
              emptyOptionLabel="Semua Tipe Aki"
              searchPlaceholder="Cari tipe aki..."
              clearable
            />
          </div>

          <div>
            <label htmlFor="filter-trade-in" className={filterLabelClass}>
              Tukar Tambah
            </label>
            <select
              id="filter-trade-in"
              value={filters.tradeIn}
              onChange={(e) => navigateWith({ tradeIn: e.target.value })}
              className={selectClass}
            >
              <option value="all">Semua Transaksi</option>
              <option value="yes">Ya (Tukar Tambah)</option>
              <option value="no">Tidak (Non Tukar Tambah)</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-date-range" className={filterLabelClass}>
              Periode Penjualan
            </label>
            <select
              id="filter-date-range"
              value={dateRangeMode}
              onChange={(e) => handleDateRangeSelect(e.target.value)}
              className={selectClass}
            >
              {PURCHASE_DATE_RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {dateRangeMode === 'custom' && (
            <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-end gap-3 pt-1 bg-gray-50/70 p-3 rounded-lg border border-gray-200/70">
              <div>
                <label htmlFor="filter-date-from" className={filterLabelClass}>
                  Dari Tanggal
                </label>
                <input
                  id="filter-date-from"
                  type="date"
                  value={customDateFrom}
                  onChange={(e) => setCustomDateFrom(e.target.value)}
                  className={selectClass}
                />
              </div>
              <div>
                <label htmlFor="filter-date-to" className={filterLabelClass}>
                  Sampai Tanggal
                </label>
                <input
                  id="filter-date-to"
                  type="date"
                  value={customDateTo}
                  onChange={(e) => setCustomDateTo(e.target.value)}
                  className={selectClass}
                />
              </div>
              <button
                type="button"
                onClick={handleApplyCustomDate}
                disabled={!customDateFrom && !customDateTo}
                className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                Terapkan Tanggal
              </button>
            </div>
          )}
        </div>
      )}

      {/* Chip Filter Aktif */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-gray-500">Filter aktif:</span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
            >
              <span>{chip.label}</span>
              <X size={12} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
