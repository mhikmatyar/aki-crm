'use client'

import { useEffect, useMemo, useState } from 'react'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
import {
  canonicalizeBrand,
  mergeVehicleModelGroups,
  type VehicleBrandModelGroup,
} from '@/lib/vehicle-models'
import { SearchableSelect, type SearchableSelectGroup } from '@/components/ui/searchable-select'

interface VehicleBrandModelFieldsProps {
  brandValue: string
  customBrandValue: string
  modelValue: string
  customModelValue: string
  onBrandChange: (val: string) => void
  onCustomBrandChange: (val: string) => void
  onModelChange: (val: string) => void
  onCustomModelChange: (val: string) => void
  disabled?: boolean
  fieldClassName?: string
  labelClassName?: string
  /** Keeps ids unique when the fields appear more than once on a page */
  idPrefix?: string
}

const DEFAULT_CATALOG = mergeVehicleModelGroups([])

export function VehicleBrandModelFields({
  brandValue,
  customBrandValue,
  modelValue,
  customModelValue,
  onBrandChange,
  onCustomBrandChange,
  onModelChange,
  onCustomModelChange,
  disabled = false,
  fieldClassName = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white',
  labelClassName = 'block text-sm font-medium text-gray-700 mb-1.5',
  idPrefix = '',
}: VehicleBrandModelFieldsProps) {
  const brandId = `${idPrefix}merek_mobil_select`
  const modelId = `${idPrefix}jenis_mobil_select`
  const [catalog, setCatalog] = useState<{
    groups: VehicleBrandModelGroup[]
    customBrands: string[]
    allModels: string[]
  }>(DEFAULT_CATALOG)

  useEffect(() => {
    let active = true
    fetch('/api/vehicle-models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.groups)) {
          setCatalog(data)
        }
      })
      .catch(() => {
        // Keep built-in default catalog
      })
    return () => {
      active = false
    }
  }, [])

  const brandSelectGroups = useMemo<SearchableSelectGroup[]>(() => {
    const groups: SearchableSelectGroup[] = VEHICLE_BRAND_GROUPS.map((g) => ({
      label: g.group,
      options: [...g.brands],
    }))
    if (catalog.customBrands.length > 0) {
      groups.push({
        label: 'Merek Custom Lainnya',
        options: catalog.customBrands,
      })
    }
    return groups
  }, [catalog.customBrands])

  const effectiveBrand = useMemo(() => {
    if (brandValue === '__CUSTOM__') {
      return canonicalizeBrand(customBrandValue)
    }
    return brandValue
  }, [brandValue, customBrandValue])

  const modelSelectGroups = useMemo<SearchableSelectGroup[]>(() => {
    const groups: SearchableSelectGroup[] = []
    if (effectiveBrand) {
      const matched = catalog.groups.find(
        (g) => g.brand.toUpperCase() === effectiveBrand.toUpperCase()
      )
      if (matched && matched.models.length > 0) {
        groups.push({
          label: `Model ${effectiveBrand}`,
          options: matched.models,
        })
      }
      for (const g of catalog.groups) {
        if (g.brand.toUpperCase() !== effectiveBrand.toUpperCase() && g.models.length > 0) {
          groups.push({ label: g.brand, options: g.models })
        }
      }
    } else {
      for (const g of catalog.groups) {
        if (g.models.length > 0) {
          groups.push({ label: g.brand, options: g.models })
        }
      }
    }
    return groups
  }, [catalog.groups, effectiveBrand])

  const handleBrandSelect = (nextBrand: string) => {
    onBrandChange(nextBrand)
    if (nextBrand && nextBrand !== '__CUSTOM__' && modelValue && modelValue !== '__CUSTOM__') {
      const nextGroup = catalog.groups.find(
        (g) => g.brand.toUpperCase() === nextBrand.toUpperCase()
      )
      const stillValid = nextGroup?.models.some(
        (m) => m.toUpperCase() === modelValue.toUpperCase()
      )
      if (!stillValid) {
        onModelChange('')
      }
    }
  }

  return (
    <>
      <div>
        <label htmlFor={brandId} className={labelClassName}>
          Merek Kendaraan / Mobil <span className="text-red-500">*</span>
        </label>
        <SearchableSelect
          id={brandId}
          value={brandValue}
          onChange={handleBrandSelect}
          groups={brandSelectGroups}
          placeholder="-- Pilih Merek --"
          searchPlaceholder="Cari merek kendaraan..."
          customOptionValue="__CUSTOM__"
          customOptionLabel="➕ Input Merek Sendiri (Manual)..."
          onSelectCustom={(typed) => {
            onBrandChange('__CUSTOM__')
            if (typed) onCustomBrandChange(typed)
          }}
          disabled={disabled}
        />

        {brandValue === '__CUSTOM__' && (
          <div className="mt-2.5">
            <input
              type="text"
              value={customBrandValue}
              onChange={(e) => onCustomBrandChange(e.target.value)}
              disabled={disabled}
              required
              placeholder="Ketik nama merek kendaraan di sini..."
              className={fieldClassName}
              autoFocus
            />
          </div>
        )}
      </div>

      <div>
        <label htmlFor={modelId} className={labelClassName}>
          Jenis / Model Mobil <span className="text-red-500">*</span>
        </label>
        <SearchableSelect
          id={modelId}
          value={modelValue}
          onChange={onModelChange}
          groups={modelSelectGroups}
          placeholder={
            effectiveBrand ? `-- Pilih Model ${effectiveBrand} --` : '-- Pilih Model Kendaraan --'
          }
          searchPlaceholder="Cari model mobil (cth: Avanza, Xpander)..."
          customOptionValue="__CUSTOM__"
          customOptionLabel="➕ Input Model Sendiri (Manual)..."
          onSelectCustom={(typed) => {
            onModelChange('__CUSTOM__')
            if (typed) onCustomModelChange(typed)
          }}
          disabled={disabled}
        />

        {modelValue === '__CUSTOM__' && (
          <div className="mt-2.5">
            <input
              type="text"
              value={customModelValue}
              onChange={(e) => onCustomModelChange(e.target.value)}
              disabled={disabled}
              required
              placeholder="Ketik model kendaraan (cth: Innova Zenix, BYD M6)..."
              className={fieldClassName}
              autoFocus
            />
          </div>
        )}
      </div>
    </>
  )
}
