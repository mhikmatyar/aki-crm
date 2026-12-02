'use client'

import { useEffect, useMemo, useState } from 'react'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
import {
  canonicalizeBrand,
  mergeVehicleModelGroups,
  type VehicleBrandModelGroup,
} from '@/lib/vehicle-models'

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
}: VehicleBrandModelFieldsProps) {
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

  const effectiveBrand = useMemo(() => {
    if (brandValue === '__CUSTOM__') {
      return canonicalizeBrand(customBrandValue)
    }
    return brandValue
  }, [brandValue, customBrandValue])

  const selectedBrandModels = useMemo(() => {
    if (!effectiveBrand) return []
    const group = catalog.groups.find(
      (g) => g.brand.toUpperCase() === effectiveBrand.toUpperCase()
    )
    return group?.models || []
  }, [catalog.groups, effectiveBrand])

  const otherGroups = useMemo(() => {
    if (!effectiveBrand) return catalog.groups
    return catalog.groups.filter(
      (g) => g.brand.toUpperCase() !== effectiveBrand.toUpperCase()
    )
  }, [catalog.groups, effectiveBrand])

  const handleBrandSelect = (nextBrand: string) => {
    onBrandChange(nextBrand)
    // Reset dropdown-selected model if it belongs to a different brand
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
        <label htmlFor="merek_mobil_select" className={labelClassName}>
          Merek Kendaraan / Mobil <span className="text-red-500">*</span>
        </label>
        <select
          id="merek_mobil_select"
          value={brandValue}
          onChange={(e) => handleBrandSelect(e.target.value)}
          disabled={disabled}
          required
          className={fieldClassName}
        >
          <option value="">-- Pilih Merek --</option>
          {VEHICLE_BRAND_GROUPS.map((group) => (
            <optgroup key={group.group} label={group.group}>
              {group.brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </optgroup>
          ))}
          {catalog.customBrands.length > 0 && (
            <optgroup label="Merek Custom Lainnya">
              {catalog.customBrands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </optgroup>
          )}
          <option value="__CUSTOM__">➕ Input Merek Sendiri (Manual)...</option>
        </select>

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
        <label htmlFor="jenis_mobil_select" className={labelClassName}>
          Jenis / Model Mobil <span className="text-red-500">*</span>
        </label>
        <select
          id="jenis_mobil_select"
          value={modelValue}
          onChange={(e) => onModelChange(e.target.value)}
          disabled={disabled}
          required
          className={fieldClassName}
        >
          <option value="">
            {effectiveBrand ? `-- Pilih Model ${effectiveBrand} --` : '-- Pilih Model Kendaraan --'}
          </option>

          {selectedBrandModels.length > 0 && (
            <optgroup label={`Model ${effectiveBrand}`}>
              {selectedBrandModels.map((model) => (
                <option key={`${effectiveBrand}:${model}`} value={model}>
                  {model}
                </option>
              ))}
            </optgroup>
          )}

          {otherGroups.map((group) => (
            <optgroup key={group.brand} label={group.brand}>
              {group.models.map((model) => (
                <option key={`${group.brand}:${model}`} value={model}>
                  {model}
                </option>
              ))}
            </optgroup>
          ))}

          <option value="__CUSTOM__">➕ Input Model Sendiri (Manual)...</option>
        </select>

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

