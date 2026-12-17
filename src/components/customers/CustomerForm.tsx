'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { customerHref } from '@/lib/customer-code'
import { normalizePhone } from '@/lib/phone'
import { formatAngka } from '@/lib/invoice'
import type { PhoneOwner } from '@/lib/phone-duplicate'
import type { PhoneLookupCustomer, PhoneLookupVehicle } from '@/app/api/customer-profiles/lookup/route'
import { VehicleBrandModelFields } from '@/components/vehicle/VehicleBrandModelFields'
import InvoiceModal from '@/components/invoice/InvoiceModal'

interface CustomerFormProps {
  userId: string
  /** Phone to fill in (from "Tambah transaksi" on the customer detail page) */
  initialPhone?: string
  /** Use the customer that owns initialPhone straight away (repeat order) */
  autoUseExisting?: boolean
}

interface Branch {
  id: string
  nama_cabang: string
  kota: string
}

const NEW_VEHICLE = '__NEW__'
/** Aki #2+ for the same vehicle as aki #1 */
const MAIN_VEHICLE = '__MAIN__'
const MAX_ITEMS = 10

interface VehicleFields {
  plat_nomor: string
  merek_mobil: string
  custom_merek_mobil: string
  jenis_mobil: string
  custom_jenis_mobil: string
}

interface AkiItem extends VehicleFields {
  key: number
  /** Only for aki #2+: MAIN_VEHICLE, an existing vehicle id, or NEW_VEHICLE */
  vehicle: string
  merek_aki: string
  tipe_aki: string
  harga_beli: string
  durasi_garansi_bulan: string
  reminder_bulan: string
  tukar_tambah: boolean
}

const EMPTY_VEHICLE: VehicleFields = {
  plat_nomor: '',
  merek_mobil: '',
  custom_merek_mobil: '',
  jenis_mobil: '',
  custom_jenis_mobil: '',
}

let itemKey = 0
function newItem(vehicle = MAIN_VEHICLE): AkiItem {
  itemKey += 1
  return {
    key: itemKey,
    vehicle,
    ...EMPTY_VEHICLE,
    merek_aki: '',
    tipe_aki: '',
    harga_beli: '',
    durasi_garansi_bulan: '12',
    reminder_bulan: '12',
    tukar_tambah: false,
  }
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return '-'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

function vehicleLabel(v: Pick<PhoneLookupVehicle, 'merek_mobil' | 'jenis_mobil' | 'plat_nomor'>) {
  return [v.merek_mobil, v.jenis_mobil].filter(Boolean).join(' ') + (v.plat_nomor ? ` · ${v.plat_nomor}` : '')
}

function resolvedBrand(v: VehicleFields) {
  return (v.merek_mobil === '__CUSTOM__' ? v.custom_merek_mobil : v.merek_mobil).trim()
}

function resolvedModel(v: VehicleFields) {
  return (v.jenis_mobil === '__CUSTOM__' ? v.custom_jenis_mobil : v.jenis_mobil).trim()
}

function typedVehicleLabel(v: VehicleFields) {
  const name = [resolvedBrand(v), resolvedModel(v)].filter(Boolean).join(' ')
  return (name || 'kendaraan baru') + (v.plat_nomor.trim() ? ` · ${v.plat_nomor.trim()}` : '')
}

function vehiclePayload(v: VehicleFields, label: string) {
  const merek = resolvedBrand(v)
  const jenis = resolvedModel(v)
  if (!merek) throw new Error(`${label}: merek kendaraan / mobil harus dipilih atau diisi.`)
  if (!jenis) throw new Error(`${label}: jenis / model mobil harus dipilih atau diisi.`)
  return {
    plat_nomor: v.plat_nomor.trim() || undefined,
    jenis_mobil: jenis,
    merek_mobil: merek || undefined,
    save_to_master: v.merek_mobil === '__CUSTOM__' || v.jenis_mobil === '__CUSTOM__',
  }
}

export default function CustomerForm({ userId: _userId, initialPhone = '', autoUseExisting = false }: CustomerFormProps) {
  const router = useRouter()
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState<'save' | 'send' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phoneOwner, setPhoneOwner] = useState<PhoneOwner | null>(null)
  // Customer that was already saved when a later step failed
  const [partialCustomer, setPartialCustomer] = useState<PhoneOwner | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)

  // Cek nomor saat diketik: customer yang sudah memakai nomor ini
  const [phoneMatch, setPhoneMatch] = useState<PhoneLookupCustomer | null>(null)
  const [checkingPhone, setCheckingPhone] = useState(false)
  // Mode repeat order: pembelian ditambahkan ke customer lama
  const [existingCustomer, setExistingCustomer] = useState<PhoneLookupCustomer | null>(null)
  const [vehicleChoice, setVehicleChoice] = useState<string>('')
  const autoUsed = useRef(false)

  // After saving with "Simpan & Kirim Invoice"
  const [saved, setSaved] = useState<{
    customer: { id: string; nama: string; nomor_telp: string; kode_customer?: string | null }
    purchaseId: string
    href: string
  } | null>(null)

  // Pesan error ada di atas form; tombol Simpan di bawah. Gulir ke pesan supaya terlihat.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])

  const [form, setForm] = useState({
    nama: '',
    nomor_telp: initialPhone,
    catatan_umum: '',
    is_agen: false,
    detail_agen: '',
    tanggal_pembelian: '',
    lokasi_cabang: '',
    catatan_transaksi: '',
  })
  // Vehicle of section 2 (new customer, or "Kendaraan lain" for a repeat order)
  const [mainVehicle, setMainVehicle] = useState<VehicleFields>(EMPTY_VEHICLE)
  const [items, setItems] = useState<AkiItem[]>(() => [newItem()])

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

  // Opened from a customer's detail page: go straight to repeat order
  useEffect(() => {
    if (autoUseExisting && phoneMatch && !existingCustomer && !autoUsed.current) {
      autoUsed.current = true
      selectExistingCustomer(phoneMatch)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUseExisting, phoneMatch, existingCustomer])

  function handleChange(
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const target = event.target
    const value = target instanceof HTMLInputElement && target.type === 'checkbox'
      ? target.checked
      : target.value

    setForm((prev) => ({ ...prev, [target.name]: value }))
  }

  function updateItem(key: number, patch: Partial<AkiItem>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)))
  }

  function addItem() {
    setItems((prev) => (prev.length >= MAX_ITEMS ? prev : [...prev, newItem()]))
  }

  function removeItem(key: number) {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.key !== key)))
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
    // Aki #2+ may point at the old customer's vehicles
    setItems((prev) => prev.map((it) => (it.vehicle === MAIN_VEHICLE || it.vehicle === NEW_VEHICLE ? it : { ...it, vehicle: MAIN_VEHICLE })))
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

  // ---- labels for the item cards and the summary ----
  const existingVehicles = existingCustomer?.vehicles ?? []
  const mainIsExisting = !!existingCustomer && vehicleChoice !== '' && vehicleChoice !== NEW_VEHICLE
  const mainVehicleLabel = mainIsExisting
    ? vehicleLabel(existingVehicles.find((v) => v.id === vehicleChoice)!)
    : typedVehicleLabel(mainVehicle)

  function itemVehicleLabel(it: AkiItem, index: number) {
    if (index === 0 || it.vehicle === MAIN_VEHICLE) return mainVehicleLabel
    if (it.vehicle === NEW_VEHICLE) return typedVehicleLabel(it)
    const v = existingVehicles.find((x) => x.id === it.vehicle)
    return v ? vehicleLabel(v) : mainVehicleLabel
  }

  const total = items.reduce((sum, it) => sum + (Number(it.harga_beli) || 0), 0)

  async function save(mode: 'save' | 'send') {
    setLoading(mode)
    setError(null)
    setPhoneOwner(null)
    setPartialCustomer(null)

    let customerRef: PhoneOwner | null = null
    const savedCount = { vehicles: 0, purchases: 0 }

    try {
      // 1. Check everything before saving anything
      if (!form.tanggal_pembelian) throw new Error('Tanggal pembelian harus diisi.')
      items.forEach((it, i) => {
        if (!it.merek_aki.trim() || !it.tipe_aki.trim()) {
          throw new Error(`Aki #${i + 1}: merek dan tipe aki harus diisi.`)
        }
      })
      if (existingCustomer && !vehicleChoice) {
        throw new Error('Pilih kendaraan untuk aki #1, atau pilih "Kendaraan lain".')
      }
      if (!existingCustomer && phoneMatch) {
        throw Object.assign(
          new Error(`Nomor ini sudah terdaftar atas nama "${phoneMatch.nama}". Pakai customer ini untuk menambah pembelian.`),
          { existing: phoneMatch }
        )
      }
      const mainPayload = mainIsExisting ? null : vehiclePayload(mainVehicle, 'Kendaraan')
      const extraPayloads = items.map((it, i) =>
        i > 0 && it.vehicle === NEW_VEHICLE ? vehiclePayload(it, `Kendaraan aki #${i + 1}`) : null
      )

      // 2. Customer
      let customer: { id: string; nama: string; nomor_telp: string; kode_customer?: string | null }
      if (existingCustomer) {
        customer = existingCustomer
      } else {
        customer = await postJson('/api/customer-profiles', {
          nama: form.nama.trim(),
          nomor_telp: form.nomor_telp.trim(),
          catatan_umum: form.catatan_umum.trim() || undefined,
          is_agen: form.is_agen,
          detail_agen: form.is_agen ? form.detail_agen.trim() || undefined : undefined,
        })
      }
      customerRef = { id: customer.id, nama: customer.nama, kode_customer: customer.kode_customer ?? null } as PhoneOwner

      // 3. Vehicles
      let mainId = mainIsExisting ? vehicleChoice : ''
      if (mainPayload) {
        const vehicle = await postJson('/api/vehicles', { customer_id: customer.id, ...mainPayload })
        mainId = vehicle.id
        savedCount.vehicles += 1
      }
      const vehicleIds: string[] = []
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        if (i === 0 || it.vehicle === MAIN_VEHICLE) {
          vehicleIds.push(mainId)
        } else if (it.vehicle === NEW_VEHICLE) {
          const vehicle = await postJson('/api/vehicles', { customer_id: customer.id, ...extraPayloads[i]! })
          savedCount.vehicles += 1
          vehicleIds.push(vehicle.id)
        } else {
          vehicleIds.push(it.vehicle)
        }
      }

      // 4. Purchases, in form order
      const purchaseIds: string[] = []
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        const purchase = await postJson('/api/vehicle-purchases', {
          vehicle_id: vehicleIds[i],
          merek_aki: it.merek_aki.trim(),
          tipe_aki: it.tipe_aki.trim(),
          harga_beli: Number(it.harga_beli) || 0,
          tanggal_pembelian: form.tanggal_pembelian,
          lokasi_cabang: form.lokasi_cabang || undefined,
          durasi_garansi_bulan: Number(it.durasi_garansi_bulan) || 12,
          tukar_tambah: it.tukar_tambah,
          reminder_bulan: Number(it.reminder_bulan) || 12,
          catatan_transaksi: form.catatan_transaksi.trim() || undefined,
        })
        purchaseIds.push(purchase.id)
        savedCount.purchases += 1
      }

      // 5. One save = one invoice, made now so later purchases never join it
      const invoiceRes = await postJson(`/api/customer-profiles/${customer.id}/invoices`, {
        purchase_id: purchaseIds[0],
      })
      const invoice = (invoiceRes.invoices || []).find((inv: any) => inv.id === invoiceRes.selected_id)
      const inInvoice = new Set((invoice?.invoice_items || []).map((it: any) => it.vehicle_purchase_id))
      for (const id of purchaseIds) {
        // Only if the visit rule split them (should not happen): give the rest an invoice too
        if (!inInvoice.has(id)) await postJson(`/api/customer-profiles/${customer.id}/invoices`, { purchase_id: id })
      }

      const href = customerHref(customerRef)
      if (mode === 'send') {
        setSaved({
          customer: {
            id: customer.id,
            nama: customer.nama,
            nomor_telp: customer.nomor_telp,
            kode_customer: customer.kode_customer ?? null,
          },
          purchaseId: purchaseIds[0],
          href,
        })
        setLoading(null)
        return
      }
      router.push(href)
      router.refresh()
    } catch (err: any) {
      const partial = customerRef && (!existingCustomer || savedCount.vehicles > 0 || savedCount.purchases > 0)
      setError(
        partial
          ? `${err.message || 'Gagal menyimpan.'} Sebagian data sudah tersimpan (${
              existingCustomer ? '' : 'customer, '
            }${savedCount.vehicles} kendaraan, ${savedCount.purchases} dari ${items.length} aki). Cek di detail customer sebelum mengulang.`
          : err.message || 'Gagal menyimpan customer.'
      )
      setPhoneOwner(err.existing ?? null)
      setPartialCustomer(partial ? customerRef : null)
      setLoading(null)
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    save('send')
  }

  const fieldClass =
    'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors'
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1.5'
  const sectionTitleClass = 'text-base font-semibold text-gray-900'

  const showNewVehicleFields = !existingCustomer || vehicleChoice === NEW_VEHICLE
  const busy = loading !== null

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        className="w-full lg:flex-1 min-w-0 bg-white rounded-xl border border-gray-200 p-6 space-y-8"
      >
        {error && (
          <div ref={errorRef} role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
            {error}
            {(partialCustomer || (phoneOwner && !existingCustomer)) && (
              <div className="mt-2">
                <Link
                  href={customerHref((partialCustomer || phoneOwner)!)}
                  className="font-semibold text-red-800 underline hover:text-red-900"
                >
                  Buka data {(partialCustomer || phoneOwner)!.nama} →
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
                ? 'Pilih kendaraan untuk aki #1, atau tambah kendaraan baru.'
                : 'Kendaraan untuk aki #1. Aki lain bisa untuk kendaraan lain (lihat bagian 3).'}
            </p>
          </div>

          {existingCustomer && (
            <fieldset className="space-y-2">
              <legend className="sr-only">Kendaraan untuk aki #1</legend>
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
            <VehicleFieldsGrid
              idPrefix="new"
              value={mainVehicle}
              onChange={(patch) => setMainVehicle((prev) => ({ ...prev, ...patch }))}
              disabled={busy}
              fieldClass={fieldClass}
              labelClass={labelClass}
            />
          )}
        </section>

        <section className="space-y-4 border-t border-gray-100 pt-6">
          <div>
            <h2 className={sectionTitleClass}>3. Pembelian Aki</h2>
            <p className="text-sm text-gray-500 mt-1">
              Semua aki di bagian ini menjadi <b>1 invoice</b>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
          </div>

          {items.map((it, i) => (
            <div key={it.key} className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {i === 0 ? (
                  <p className="text-sm font-semibold text-gray-900">
                    Aki #1 · untuk {mainVehicleLabel}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={`aki-${it.key}-vehicle`} className="text-sm font-semibold text-gray-900">
                      Aki #{i + 1} · untuk
                    </label>
                    <select
                      id={`aki-${it.key}-vehicle`}
                      value={it.vehicle}
                      onChange={(e) => updateItem(it.key, { vehicle: e.target.value })}
                      className="px-2.5 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
                    >
                      <option value={MAIN_VEHICLE}>Sama dengan aki #1 ({mainVehicleLabel})</option>
                      {existingVehicles
                        .filter((v) => v.id !== vehicleChoice)
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {vehicleLabel(v)}
                          </option>
                        ))}
                      <option value={NEW_VEHICLE}>+ Kendaraan baru</option>
                    </select>
                  </div>
                )}
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => removeItem(it.key)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-red-700 hover:text-red-800"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Hapus
                  </button>
                )}
              </div>

              {i > 0 && it.vehicle === NEW_VEHICLE && (
                <div className="rounded-lg border border-dashed border-gray-300 bg-white p-3">
                  <VehicleFieldsGrid
                    idPrefix={`aki-${it.key}`}
                    value={it}
                    onChange={(patch) => updateItem(it.key, patch)}
                    disabled={busy}
                    fieldClass={fieldClass}
                    labelClass={labelClass}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor={`aki-${it.key}-merek`} className={labelClass}>
                    Merek Aki <span className="text-red-500">*</span>
                  </label>
                  <input
                    id={`aki-${it.key}-merek`}
                    type="text"
                    value={it.merek_aki}
                    onChange={(e) => updateItem(it.key, { merek_aki: e.target.value })}
                    required
                    placeholder="GS Astra"
                    className={`${fieldClass} bg-white`}
                  />
                </div>
                <div>
                  <label htmlFor={`aki-${it.key}-tipe`} className={labelClass}>
                    Tipe Aki <span className="text-red-500">*</span>
                  </label>
                  <input
                    id={`aki-${it.key}-tipe`}
                    type="text"
                    value={it.tipe_aki}
                    onChange={(e) => updateItem(it.key, { tipe_aki: e.target.value })}
                    required
                    placeholder="NS60LS"
                    className={`${fieldClass} bg-white`}
                  />
                </div>
                <div>
                  <label htmlFor={`aki-${it.key}-harga`} className={labelClass}>Harga Beli (Rp)</label>
                  <input
                    id={`aki-${it.key}-harga`}
                    type="number"
                    value={it.harga_beli}
                    onChange={(e) => updateItem(it.key, { harga_beli: e.target.value })}
                    min="0"
                    placeholder="850000"
                    className={`${fieldClass} bg-white`}
                  />
                </div>
                <div>
                  <label htmlFor={`aki-${it.key}-garansi`} className={labelClass}>Durasi Garansi</label>
                  <select
                    id={`aki-${it.key}-garansi`}
                    value={it.durasi_garansi_bulan}
                    onChange={(e) => updateItem(it.key, { durasi_garansi_bulan: e.target.value })}
                    className={`${fieldClass} bg-white`}
                  >
                    <option value="6">6 bulan</option>
                    <option value="12">12 bulan</option>
                    <option value="18">18 bulan</option>
                    <option value="24">24 bulan</option>
                    <option value="36">36 bulan</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={`aki-${it.key}-reminder`} className={labelClass}>Reminder Follow-up</label>
                  <select
                    id={`aki-${it.key}-reminder`}
                    value={it.reminder_bulan}
                    onChange={(e) => updateItem(it.key, { reminder_bulan: e.target.value })}
                    className={`${fieldClass} bg-white`}
                  >
                    <option value="12">12 bulan</option>
                    <option value="18">18 bulan</option>
                    <option value="24">24 bulan</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700 lg:pt-8">
                  <input
                    type="checkbox"
                    checked={it.tukar_tambah}
                    onChange={(e) => updateItem(it.key, { tukar_tambah: e.target.checked })}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  Transaksi tukar tambah
                </label>
              </div>
            </div>
          ))}

          {items.length < MAX_ITEMS && (
            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center gap-2 rounded-lg border border-dashed border-gray-400 bg-white px-3.5 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              <Plus size={14} aria-hidden="true" />
              Tambah aki lain di transaksi ini
            </button>
          )}

          <div>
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
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-gray-100">
          <button
            type="button"
            onClick={() => router.back()}
            disabled={busy}
            className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={(e) => {
              const formEl = (e.currentTarget as HTMLButtonElement).form
              if (formEl && !formEl.reportValidity()) return
              save('save')
            }}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            {loading === 'save' ? 'Menyimpan...' : 'Simpan saja'}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-6 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg transition-colors"
          >
            {loading === 'send' ? 'Menyimpan...' : 'Simpan & Kirim Invoice'}
          </button>
        </div>
      </form>

      <aside className="w-full lg:w-[320px] lg:sticky lg:top-6 bg-white rounded-xl border border-gray-200 p-5 space-y-2.5">
        <h2 className="text-base font-semibold text-gray-900">Ringkasan Invoice</h2>
        <p className="text-xs text-gray-500">Kode invoice dibuat otomatis setelah disimpan.</p>
        <div className="flex justify-between text-[11px] font-bold text-red-700 border-b-2 border-gray-300 pb-1.5 pt-1">
          <span>Produk</span>
          <span>Jumlah</span>
        </div>
        {items.map((it, i) => (
          <div key={it.key} className="flex justify-between gap-2 text-sm">
            <span className="min-w-0">
              {[it.merek_aki.trim(), it.tipe_aki.trim()].filter(Boolean).join(' ') || `Aki #${i + 1}`}
              <span className="block text-xs text-gray-500 truncate">{itemVehicleLabel(it, i)}</span>
            </span>
            <span className="whitespace-nowrap">{formatAngka(Number(it.harga_beli) || 0)}</span>
          </div>
        ))}
        <div className="flex justify-between text-[15px] font-bold border-t border-gray-200 pt-2">
          <span className="text-red-700">Total</span>
          <span>Rp {formatAngka(total)}</span>
        </div>
        <p className="text-xs text-gray-600 leading-relaxed pt-1">
          Klik <b>Simpan &amp; Kirim Invoice</b> untuk langsung membuka kirim invoice ke WhatsApp customer.
        </p>
      </aside>

      {saved && (
        <InvoiceModal
          customer={saved.customer}
          purchaseId={saved.purchaseId}
          justSaved
          onClose={() => {
            router.push(saved.href)
            router.refresh()
          }}
          onSent={() => {
            router.push(saved.href)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function VehicleFieldsGrid({
  idPrefix,
  value,
  onChange,
  disabled,
  fieldClass,
  labelClass,
}: {
  idPrefix: string
  value: VehicleFields
  onChange: (patch: Partial<VehicleFields>) => void
  disabled: boolean
  fieldClass: string
  labelClass: string
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      <div>
        <label htmlFor={`${idPrefix}-plat`} className={labelClass}>Plat Nomor</label>
        <input
          id={`${idPrefix}-plat`}
          type="text"
          value={value.plat_nomor}
          onChange={(e) => onChange({ plat_nomor: e.target.value })}
          placeholder="B 1234 ABC"
          className={fieldClass}
        />
      </div>

      <VehicleBrandModelFields
        brandValue={value.merek_mobil}
        customBrandValue={value.custom_merek_mobil}
        modelValue={value.jenis_mobil}
        customModelValue={value.custom_jenis_mobil}
        onBrandChange={(val) => onChange({ merek_mobil: val })}
        onCustomBrandChange={(val) => onChange({ custom_merek_mobil: val })}
        onModelChange={(val) => onChange({ jenis_mobil: val })}
        onCustomModelChange={(val) => onChange({ custom_jenis_mobil: val })}
        disabled={disabled}
        fieldClassName={fieldClass}
        labelClassName={labelClass}
        idPrefix={idPrefix === 'new' ? '' : `${idPrefix}-`}
      />
    </div>
  )
}
