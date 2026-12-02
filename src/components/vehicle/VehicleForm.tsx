'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Vehicle, VehicleFormData } from '@/lib/types'
import { VEHICLE_BRAND_GROUPS } from '@/lib/types'
import { mergeVehicleModelGroups } from '@/lib/vehicle-models'
import { VehicleBrandModelFields } from './VehicleBrandModelFields'

interface VehicleFormProps {
  customerId: string
  vehicle?: Vehicle | null
  onSubmit: (data: VehicleFormData) => Promise<void>
  onCancel: () => void
}

const PREDEFINED_BRAND_BY_UPPER = new Map(
  VEHICLE_BRAND_GROUPS.flatMap((g) => g.brands.map((b) => [b.toUpperCase(), b] as const))
)

const PREDEFINED_MODEL_BY_UPPER = new Map(
  mergeVehicleModelGroups([]).allModels.map((m) => [m.toUpperCase(), m] as const)
)

export function VehicleForm({ customerId, vehicle, onSubmit, onCancel }: VehicleFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const initialBrand = vehicle?.merek_mobil || ''
  const canonicalBrand = PREDEFINED_BRAND_BY_UPPER.get(initialBrand.trim().toUpperCase())
  const isPredefinedBrand = initialBrand ? Boolean(canonicalBrand) : true

  const [selectedBrand, setSelectedBrand] = useState<string>(
    initialBrand ? (canonicalBrand ?? '__CUSTOM__') : ''
  )
  const [customBrand, setCustomBrand] = useState<string>(
    initialBrand && !isPredefinedBrand ? initialBrand : ''
  )

  const initialModel = vehicle?.jenis_mobil || ''
  const canonicalModel = PREDEFINED_MODEL_BY_UPPER.get(initialModel.trim().toUpperCase())
  const isPredefinedModel = initialModel ? Boolean(canonicalModel) : true

  const [selectedModel, setSelectedModel] = useState<string>(
    initialModel ? (canonicalModel ?? '__CUSTOM__') : ''
  )
  const [customModel, setCustomModel] = useState<string>(
    initialModel && !isPredefinedModel ? initialModel : ''
  )

  const [platNomor, setPlatNomor] = useState<string>(vehicle?.plat_nomor || '')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const finalMerek = (selectedBrand === '__CUSTOM__' ? customBrand : selectedBrand).trim()
    if (!finalMerek) {
      setError('Merek mobil harus dipilih atau diisi')
      return
    }

    const finalModel = (selectedModel === '__CUSTOM__' ? customModel : selectedModel).trim()
    if (!finalModel) {
      setError('Jenis / model mobil harus dipilih atau diisi')
      return
    }

    const brandOrModelChanged =
      !vehicle ||
      finalMerek !== (vehicle.merek_mobil || '') ||
      finalModel !== (vehicle.jenis_mobil || '')

    setIsSubmitting(true)

    try {
      await onSubmit({
        customer_id: customerId,
        plat_nomor: platNomor,
        jenis_mobil: finalModel,
        merek_mobil: finalMerek,
        save_to_master:
          (selectedBrand === '__CUSTOM__' || selectedModel === '__CUSTOM__') &&
          brandOrModelChanged,
      })
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan data kendaraan')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="plat_nomor">
          Plat Nomor <span className="text-gray-400 text-sm">(opsional)</span>
        </Label>
        <Input
          id="plat_nomor"
          placeholder="Contoh: B 1234 ABC"
          value={platNomor}
          onChange={(e) => setPlatNomor(e.target.value)}
          disabled={isSubmitting}
        />
      </div>

      <div className="space-y-4">
        <VehicleBrandModelFields
          brandValue={selectedBrand}
          customBrandValue={customBrand}
          modelValue={selectedModel}
          customModelValue={customModel}
          onBrandChange={setSelectedBrand}
          onCustomBrandChange={setCustomBrand}
          onModelChange={setSelectedModel}
          onCustomModelChange={setCustomModel}
          disabled={isSubmitting}
        />
      </div>

      <div className="flex gap-2 pt-4">
        <Button type="submit" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? 'Menyimpan...' : vehicle ? 'Update Kendaraan' : 'Tambah Kendaraan'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Batal
        </Button>
      </div>
    </form>
  )
}
