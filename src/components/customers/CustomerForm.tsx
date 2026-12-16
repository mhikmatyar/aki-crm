'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { customerHref } from '@/lib/customer-code'
import { normalizePhone } from '@/lib/phone'
import type { PhoneOwner } from '@/lib/phone-duplicate'
import type { PhoneLookupCustomer, PhoneLookupVehicle } from '@/app/api/customer-profiles/lookup/route'
import { VehicleBrandModelFields } from '@/components/vehicle/VehicleBrandModelFields'

interface CustomerFormProps {
  userId: string
}

interface Branch {
  id: string
  nama_cabang: string
  kota: string
}

const NEW_VEHICLE = '__NEW__'

function formatDate(iso: string | null | undefined) {
  if (!iso) return '-'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

function vehicleLabel(v: Pick<PhoneLookupVehicle, 'merek_mobil' | 'jenis_mobil' | 'plat_nomor'>) {
  return [v.merek_mobil, v.jenis_mobil].filter(Boolean).join(' ') + (v.plat_nomor ? ` · ${v.plat_nomor}` : '')
}

export default function CustomerForm({ userId }: CustomerFormProps) {
  const router = useRouter()
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phoneOwner, setPhoneOwner] = useState<PhoneOwner | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)

  // Cek nomor saat diketik: customer yang sudah memakai nomor ini
  const [phoneMatch, setPhoneMatch] = useState<PhoneLookupCustomer | null>(null)
  const [checkingPhone, setCheckingPhone] = useState(false)
  // Mode repeat order: pembelian ditambahkan ke customer lama
  const [existingCustomer, setExistingCustomer] = useState<PhoneLookupCustomer | null>(null)
  const [vehicleChoice, setVehicleChoice] = useState<string>('')

  // Pesan error ada di atas form; tombol Simpan di bawah. Gulir ke pesan supaya terlihat.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])

  const [form, setForm] = useState({
    nama: '',
    nomor_telp: '',
    catatan_umum: '',
    is_agen: false,
    detail_agen: '',
    plat_nomor: '',
    jenis_mobil: '',
    custom_jenis_mobil: '',
    merek_mobil: '',
    custom_merek_mobil: '',
    merek_aki: '',
    tipe_aki: '',
    harga_beli: '',
    tanggal_pembelian: '',
    lokasi_cabang: '',
    durasi_garansi_bulan: '12',
    tukar_tambah: false,
    reminder_bulan: '12',
    catatan_transaksi: '',
  })

  useEffect(() => {
    fetch('/api/admin/branches')
      .then((res) => res.json())
      .then((data) => setBranches(data || []))
      .catch(() => setBranches([]))
  }, [])

  const normalizedPhone = normalizePhone(form.nomor_telp)

  useEffect(() => {
    if (existingCustomer) return
    if (!normalizedPhone) {
      setPhoneMatch(null)
      setCheckingPhone(false)
      return
    }
    let cancelled = false
    setCheckingPhone(true)
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/customer-profiles/lookup?phone=${encodeURIComponent(normalizedPhone)}`)
        const data = await res.json()
        if (!cancelled) setPhoneMatch(res.ok ? data.customer ?? null : null)
      } catch {
        if (!cancelled) setPhoneMatch(null)
      } finally {
        if (!cancelled) setCheckingPhone(false)
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [normalizedPhone, existingCustomer])

  function handleChange(
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const target = event.target
    const value = target instanceof HTMLInputElement && target.type === 'checkbox'
      ? target.checked
      : target.value

    setForm((prev) => ({ ...prev, [target.name]: value }))
  }

  function selectExistingCustomer(customer: PhoneLookupCustomer) {
    setExistingCustomer(customer)
    setVehicleChoice(customer.vehicles.length === 1 ? customer.vehicles[0].id : '')
    setError(null)
    setPhoneOwner(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelExistingCustomer() {
    setExistingCustomer(null)
    setPhoneMatch(null)
    setVehicleChoice('')
    setForm((prev) => ({ ...prev, nomor_telp: '' }))
  }

  async function postJson(url: string, body: unknown) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    const data = await res.json()

    if (!res.ok) {
      const err = new Error(data.error || 'Gagal menyimpan data.') as Error & { existing?: PhoneOwner }
      if (data.code === 'PHONE_EXISTS' && data.existing) err.existing = data.existing
      throw err
    }

    return data
  }

  function purchaseBody(vehicleId: string) {
    return {
      vehicle_id: vehicleId,
      merek_aki: form.merek_aki.trim(),
      tipe_aki: form.tipe_aki.trim(),
      harga_beli: Number(form.harga_beli) || 0,
      tanggal_pembelian: form.tanggal_pembelian,
      lokasi_cabang: form.lokasi_cabang || undefined,
      durasi_garansi_bulan: Number(form.durasi_garansi_bulan) || 12,
      tukar_tambah: form.tukar_tambah,
      reminder_bulan: Number(form.reminder_bulan) || 12,
      catatan_transaksi: form.catatan_transaksi.trim() || undefined,
    }
  }

  function newVehicleFields() {
    const merek =
      form.merek_mobil === '__CUSTOM__' ? form.custom_merek_mobil.trim() : form.merek_mobil.trim()
    const jenis =
      form.jenis_mobil === '__CUSTOM__' ? form.custom_jenis_mobil.trim() : form.jenis_mobil.trim()
    if (!merek) throw new Error('Merek kendaraan / mobil harus dipilih atau diisi.')
    if (!jenis) throw new Error('Jenis / model mobil harus dipilih atau diisi.')
    return {
      plat_nomor: form.plat_nomor.trim() || undefined,
      jenis_mobil: jenis,
      merek_mobil: merek || undefined,
      save_to_master: form.merek_mobil === '__CUSTOM__' || form.jenis_mobil === '__CUSTOM__',
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setPhoneOwner(null)

    try {
      // Repeat order: tambah pembelian ke customer lama
      if (existingCustomer) {
        if (!vehicleChoice) {
          throw new Error('Pilih kendaraan untuk pembelian ini, atau pilih "Kendaraan lain".')
        }
        let vehicleId = vehicleChoice
        if (vehicleChoice === NEW_VEHICLE) {
          const vehicle = await postJson('/api/vehicles', {
            customer_id: existingCustomer.id,
            ...newVehicleFields(),
          })
          vehicleId = vehicle.id
        }
        await postJson('/api/vehicle-purchases', purchaseBody(vehicleId))
        router.push(customerHref(existingCustomer))
        router.refresh()
        return
      }

      if (phoneMatch) {
        throw Object.assign(
          new Error(`Nomor ini sudah terdaftar atas nama "${phoneMatch.nama}". Pakai customer ini untuk menambah pembelian.`),
          { existing: phoneMatch }
        )
      }

      const vehicleFields = newVehicleFields()

      const customer = await postJson('/api/customer-profiles', {
        nama: form.nama.trim(),
        nomor_telp: form.nomor_telp.trim(),
        catatan_umum: form.catatan_umum.trim() || undefined,
        is_agen: form.is_agen,
        detail_agen: form.is_agen ? form.detail_agen.trim() || undefined : undefined,
      })

      const vehicle = await postJson('/api/vehicles', {
        customer_id: customer.id,
        ...vehicleFields,
      })

      await postJson('/api/vehicle-purchases', purchaseBody(vehicle.id))

      router.push(customerHref(customer))
      router.refresh()
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan customer.')
      setPhoneOwner(err.existing ?? null)
      setLoading(false)
    }
  }

  const fieldClass =
    'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors'
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1.5'
  const sectionTitleClass = 'text-base font-semibold text-gray-900'

  const showNewVehicleFields = !existingCustomer || vehicleChoice === NEW_VEHICLE

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {error && (
        <div ref={errorRef} role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
          {error}
          {phoneOwner && !existingCustomer && (
            <div className="mt-2">
              <Link
                href={customerHref(phoneOwner)}
                className="font-semibold text-red-800 underline hover:text-red-900"
              >
                Buka data {phoneOwner.nama} →
              </Link>
            </div>
          )}
        </div>
      )}

      {existingCustomer ? (
        <section className="space-y-4">
          <div>
            <h2 className={sectionTitleClass}>1. Customer</h2>
            <p className="text-sm text-gray-500 mt-1">Repeat order: pembelian ditambahkan ke customer yang sudah terdaftar.</p>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-gray-900">
                {existingCustomer.nama}
                {existingCustomer.is_agen && (
                  <span className="ml-2 rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">Agen</span>
                )}
              </p>
              <p className="text-sm text-gray-600">
                {existingCustomer.nomor_telp}
                {existingCustomer.kode_customer ? ` · ${existingCustomer.kode_customer}` : ''}
                {' · '}
                {existingCustomer.vehicles.length} kendaraan · terakhir beli {formatDate(existingCustomer.last_purchase_at)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link
                href={customerHref(existingCustomer)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                Lihat data
              </Link>
              <button
                type="button"
                onClick={cancelExistingCustomer}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                Ganti nomor
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div>
            <h2 className={sectionTitleClass}>1. Data Customer</h2>
            <p className="text-sm text-gray-500 mt-1">Identitas utama customer. Isi nomor dulu supaya terlihat kalau customer sudah terdaftar.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="new-nama" className={labelClass}>
                Nama Customer <span className="text-red-500">*</span>
              </label>
              <input
                id="new-nama"
                type="text"
                name="nama"
                value={form.nama}
                onChange={handleChange}
                required
                placeholder="Budi Santoso"
                className={fieldClass}
              />
            </div>

            <div>
              <label htmlFor="new-telp" className={labelClass}>
                Nomor Telepon <span className="text-red-500">*</span>
              </label>
              <input
                id="new-telp"
                type="tel"
                name="nomor_telp"
                value={form.nomor_telp}
                onChange={handleChange}
                required
                placeholder="08123456789"
                aria-describedby="new-telp-status"
                className={`${fieldClass} ${phoneMatch ? 'border-amber-400 ring-1 ring-amber-300' : ''}`}
              />
              <p id="new-telp-status" className="mt-1 text-xs text-gray-500" aria-live="polite">
                {checkingPhone ? 'Mengecek nomor...' : normalizedPhone && !phoneMatch ? 'Nomor belum terdaftar.' : ''}
              </p>
            </div>

            {phoneMatch && (
              <div className="md:col-span-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3" role="status">
                <p className="text-sm font-semibold text-amber-900">
                  Nomor ini sudah terdaftar atas nama {phoneMatch.nama}
                </p>
                <p className="mt-0.5 text-sm text-amber-800">
                  {phoneMatch.vehicles.length} kendaraan · terakhir beli {formatDate(phoneMatch.last_purchase_at)}
                </p>
                {phoneMatch.vehicles.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm text-amber-900">
                    {phoneMatch.vehicles.slice(0, 3).map((v) => (
                      <li key={v.id}>
                        • {vehicleLabel(v)}
                        {v.last_purchase && (
                          <span className="text-amber-700">
                            {' '}— {v.last_purchase.merek_aki} {v.last_purchase.tipe_aki}, {formatDate(v.last_purchase.tanggal_pembelian)}
                          </span>
                        )}
                      </li>
                    ))}
                    {phoneMatch.vehicles.length > 3 && (
                      <li className="text-amber-700">+ {phoneMatch.vehicles.length - 3} kendaraan lain</li>
                    )}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => selectExistingCustomer(phoneMatch)}
                    className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
                  >
                    Pakai customer ini
                  </button>
                  <Link
                    href={customerHref(phoneMatch)}
                    className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm text-amber-900 hover:bg-amber-100"
                  >
                    Lihat data
                  </Link>
                </div>
              </div>
            )}

            <div className="md:col-span-2">
              <label htmlFor="new-catatan" className={labelClass}>Catatan Customer</label>
              <textarea
                id="new-catatan"
                name="catatan_umum"
                value={form.catatan_umum}
                onChange={handleChange}
                rows={3}
                placeholder="Contoh: customer agen, minta harga khusus, prefer follow-up pagi..."
                className={fieldClass}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                name="is_agen"
                checked={form.is_agen}
                onChange={handleChange}
                className="h-4 w-4 rounded border-gray-300"
              />
              Customer ini agen/dealer
            </label>

            {form.is_agen && (
              <div>
                <label htmlFor="new-detail-agen" className={labelClass}>Detail Agen</label>
                <input
                  id="new-detail-agen"
                  type="text"
                  name="detail_agen"
                  value={form.detail_agen}
                  onChange={handleChange}
                  placeholder="Contoh: Bengkel Wijaya Motor"
                  className={fieldClass}
                />
              </div>
            )}
          </div>
        </section>
      )}

      <section className="space-y-4 border-t border-gray-100 pt-6">
        <div>
          <h2 className={sectionTitleClass}>{existingCustomer ? '2. Kendaraan' : '2. Kendaraan Pertama'}</h2>
          <p className="text-sm text-gray-500 mt-1">
            {existingCustomer
              ? 'Pilih kendaraan yang dibelikan aki, atau tambah kendaraan baru.'
              : 'Nanti kendaraan kedua bisa ditambahkan dari detail customer.'}
          </p>
        </div>

        {existingCustomer && (
          <fieldset className="space-y-2">
            <legend className="sr-only">Kendaraan untuk pembelian ini</legend>
            {existingCustomer.vehicles.map((v) => (
              <label
                key={v.id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
                  vehicleChoice === v.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type="radio"
                  name="vehicle_choice"
                  value={v.id}
                  checked={vehicleChoice === v.id}
                  onChange={() => setVehicleChoice(v.id)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  <span className="font-medium text-gray-900">{vehicleLabel(v)}</span>
                  <span className="block text-gray-500">
                    {v.last_purchase
                      ? `Terakhir: ${v.last_purchase.merek_aki} ${v.last_purchase.tipe_aki}, ${formatDate(v.last_purchase.tanggal_pembelian)}`
                      : 'Belum ada pembelian'}
                  </span>
                </span>
              </label>
            ))}
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
                vehicleChoice === NEW_VEHICLE ? 'border-blue-500 bg-blue-50' : 'border-dashed border-gray-300 hover:bg-gray-50'
              }`}
            >
              <input
                type="radio"
                name="vehicle_choice"
                value={NEW_VEHICLE}
                checked={vehicleChoice === NEW_VEHICLE}
                onChange={() => setVehicleChoice(NEW_VEHICLE)}
                className="h-4 w-4"
              />
              <span className="font-medium text-gray-900">+ Kendaraan lain (baru)</span>
            </label>
          </fieldset>
        )}

        {showNewVehicleFields && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label htmlFor="new-plat" className={labelClass}>Plat Nomor</label>
              <input
                id="new-plat"
                type="text"
                name="plat_nomor"
                value={form.plat_nomor}
                onChange={handleChange}
                placeholder="B 1234 ABC"
                className={fieldClass}
              />
            </div>

            <VehicleBrandModelFields
              brandValue={form.merek_mobil}
              customBrandValue={form.custom_merek_mobil}
              modelValue={form.jenis_mobil}
              customModelValue={form.custom_jenis_mobil}
              onBrandChange={(val) => setForm((prev) => ({ ...prev, merek_mobil: val }))}
              onCustomBrandChange={(val) =>
                setForm((prev) => ({ ...prev, custom_merek_mobil: val }))
              }
              onModelChange={(val) => setForm((prev) => ({ ...prev, jenis_mobil: val }))}
              onCustomModelChange={(val) =>
                setForm((prev) => ({ ...prev, custom_jenis_mobil: val }))
              }
              disabled={loading}
              fieldClassName={fieldClass}
              labelClassName={labelClass}
            />
          </div>
        )}
      </section>

      <section className="space-y-4 border-t border-gray-100 pt-6">
        <div>
          <h2 className={sectionTitleClass}>{existingCustomer ? '3. Pembelian Aki' : '3. Pembelian Aki Pertama'}</h2>
          <p className="text-sm text-gray-500 mt-1">
            {existingCustomer
              ? 'Data pembelian aki kali ini.'
              : 'Pembelian berikutnya ditambahkan dari kendaraan yang sama.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="new-merek-aki" className={labelClass}>
              Merek Aki <span className="text-red-500">*</span>
            </label>
            <input
              id="new-merek-aki"
              type="text"
              name="merek_aki"
              value={form.merek_aki}
              onChange={handleChange}
              required
              placeholder="GS Astra"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="new-tipe-aki" className={labelClass}>
              Tipe Aki <span className="text-red-500">*</span>
            </label>
            <input
              id="new-tipe-aki"
              type="text"
              name="tipe_aki"
              value={form.tipe_aki}
              onChange={handleChange}
              required
              placeholder="NS60LS"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="new-harga" className={labelClass}>Harga Beli (Rp)</label>
            <input
              id="new-harga"
              type="number"
              name="harga_beli"
              value={form.harga_beli}
              onChange={handleChange}
              min="0"
              placeholder="850000"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="new-tanggal" className={labelClass}>
              Tanggal Pembelian <span className="text-red-500">*</span>
            </label>
            <input
              id="new-tanggal"
              type="date"
              name="tanggal_pembelian"
              value={form.tanggal_pembelian}
              onChange={handleChange}
              required
              max={new Date().toISOString().split('T')[0]}
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="new-cabang" className={labelClass}>Lokasi Cabang</label>
            <select
              id="new-cabang"
              name="lokasi_cabang"
              value={form.lokasi_cabang}
              onChange={handleChange}
              className={fieldClass}
            >
              <option value="">Tidak dipilih</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.nama_cabang} - {branch.kota}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="new-garansi" className={labelClass}>Durasi Garansi</label>
            <select
              id="new-garansi"
              name="durasi_garansi_bulan"
              value={form.durasi_garansi_bulan}
              onChange={handleChange}
              className={fieldClass}
            >
              <option value="6">6 bulan</option>
              <option value="12">12 bulan</option>
              <option value="18">18 bulan</option>
              <option value="24">24 bulan</option>
              <option value="36">36 bulan</option>
            </select>
          </div>

          <div>
            <label htmlFor="new-reminder" className={labelClass}>Reminder Follow-up</label>
            <select
              id="new-reminder"
              name="reminder_bulan"
              value={form.reminder_bulan}
              onChange={handleChange}
              className={fieldClass}
            >
              <option value="12">12 bulan</option>
              <option value="18">18 bulan</option>
              <option value="24">24 bulan</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700 md:pt-8">
            <input
              type="checkbox"
              name="tukar_tambah"
              checked={form.tukar_tambah}
              onChange={handleChange}
              className="h-4 w-4 rounded border-gray-300"
            />
            Transaksi tukar tambah
          </label>

          <div className="md:col-span-2">
            <label htmlFor="new-catatan-transaksi" className={labelClass}>Catatan Transaksi</label>
            <textarea
              id="new-catatan-transaksi"
              name="catatan_transaksi"
              value={form.catatan_transaksi}
              onChange={handleChange}
              rows={3}
              placeholder="Catatan khusus transaksi ini..."
              className={fieldClass}
            />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg transition-colors"
        >
          {loading
            ? 'Menyimpan...'
            : existingCustomer
              ? `Simpan Pembelian untuk ${existingCustomer.nama}`
              : 'Simpan Customer + Pembelian Pertama'}
        </button>
      </div>
    </form>
  )
}
