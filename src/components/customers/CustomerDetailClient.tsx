'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Phone, User, Briefcase, MessageCircle, Pencil, Plus } from 'lucide-react'
import { VehicleList } from '@/components/vehicle'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { CustomerWithVehicles } from '@/lib/types'
import { getWarrantyStatus } from '@/lib/utils'
import InvoiceModal from '@/components/invoice/InvoiceModal'
import { invoiceInfoByPurchase, type InvoiceRecord } from '@/lib/invoice'
import { customerHref } from '@/lib/customer-code'
import { normalizePhone } from '@/lib/phone'
import type { PhoneOwner } from '@/lib/phone-duplicate'

interface CustomerDetailClientProps {
  customerId: string
  initialData?: CustomerWithVehicles | null
  isSuperAdmin: boolean
  currentUserId: string
}

export function CustomerDetailClient({ 
  customerId, 
  initialData,
  isSuperAdmin,
  currentUserId 
}: CustomerDetailClientProps) {
  const router = useRouter()
  const [customer, setCustomer] = useState<CustomerWithVehicles | null>(initialData || null)
  const [isLoading, setIsLoading] = useState(!initialData)
  const [error, setError] = useState<string | null>(null)
  const [showInvoiceModal, setShowInvoiceModal] = useState(false)
  // Purchase whose invoice the modal opens; null = the latest purchase
  const [invoicePurchaseId, setInvoicePurchaseId] = useState<string | null>(null)
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([])
  // Modal opened right after "Tambah Pembelian" was saved
  const [invoiceJustSaved, setInvoiceJustSaved] = useState(false)
  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileForm, setProfileForm] = useState({
    nama: initialData?.nama || '',
    nomor_telp: initialData?.nomor_telp || '',
    catatan_umum: initialData?.catatan_umum || '',
    is_agen: Boolean(initialData?.is_agen),
    detail_agen: initialData?.detail_agen || '',
  })

  // Nomor baru tidak boleh milik customer lain (cek saat diketik)
  const [phoneConflict, setPhoneConflict] = useState<PhoneOwner | null>(null)
  const [checkingPhone, setCheckingPhone] = useState(false)
  const editedPhoneNorm = normalizePhone(profileForm.nomor_telp)
  const ownPhoneNorm = normalizePhone(customer?.nomor_telp)

  useEffect(() => {
    if (!isEditingProfile || !editedPhoneNorm || editedPhoneNorm === ownPhoneNorm) {
      setPhoneConflict(null)
      setCheckingPhone(false)
      return
    }
    let cancelled = false
    setCheckingPhone(true)
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/customer-profiles/lookup?phone=${encodeURIComponent(editedPhoneNorm)}`)
        const data = await res.json()
        const owner = res.ok ? data.customer : null
        if (!cancelled) setPhoneConflict(owner && owner.id !== customer?.id ? owner : null)
      } catch {
        if (!cancelled) setPhoneConflict(null)
      } finally {
        if (!cancelled) setCheckingPhone(false)
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [isEditingProfile, editedPhoneNorm, ownPhoneNorm, customer?.id])

  const openEditProfile = () => {
    if (!customer) return
    setProfileForm({
      nama: customer.nama || '',
      nomor_telp: customer.nomor_telp || '',
      catatan_umum: customer.catatan_umum || '',
      is_agen: Boolean(customer.is_agen),
      detail_agen: customer.detail_agen || '',
    })
    setProfileError(null)
    setIsEditingProfile(true)
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customer) return
    setProfileError(null)

    if (!profileForm.nama.trim()) {
      setProfileError('Nama customer harus diisi')
      return
    }
    if (!profileForm.nomor_telp.trim()) {
      setProfileError('Nomor telepon harus diisi')
      return
    }

    setIsSavingProfile(true)
    try {
      const res = await fetch(`/api/customer-profiles/${customer.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: profileForm.nama.trim(),
          nomor_telp: profileForm.nomor_telp.trim(),
          catatan_umum: profileForm.catatan_umum.trim(),
          is_agen: profileForm.is_agen,
          detail_agen: profileForm.is_agen ? profileForm.detail_agen.trim() : '',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.code === 'PHONE_EXISTS' && data.existing) {
          setPhoneConflict(data.existing)
          return
        }
        throw new Error(data.error || 'Gagal memperbarui data customer')
      }

      setCustomer((prev) => (prev ? { ...prev, ...data } : prev))
      setIsEditingProfile(false)
      router.refresh()
    } catch (err: any) {
      setProfileError(err.message || 'Gagal memperbarui data customer')
    } finally {
      setIsSavingProfile(false)
    }
  }

  const loadInvoices = useCallback(async () => {
    try {
      const res = await fetch(`/api/customer-profiles/${customerId}/invoices`)
      if (!res.ok) return
      const json = await res.json()
      setInvoices(json.invoices || [])
    } catch {
      // The cards then show "Belum ada invoice"; nothing else depends on it.
    }
  }, [customerId])

  useEffect(() => {
    loadInvoices()
  }, [loadInvoices])

  const invoiceInfo = useMemo(
    () =>
      invoiceInfoByPurchase(
        invoices,
        (customer?.vehicles || []).flatMap((v) => v.purchases || [])
      ),
    [invoices, customer]
  )

  const openInvoice = (purchaseId: string | null, justSaved = false) => {
    setInvoicePurchaseId(purchaseId)
    setInvoiceJustSaved(justSaved)
    setShowInvoiceModal(true)
  }

  const fetchCustomer = async () => {
    try {
      setIsLoading(true)
      setError(null)
      
      const res = await fetch(`/api/customer-profiles/${customerId}`)
      if (!res.ok) {
        throw new Error('Failed to fetch customer data')
      }
      
      const data = await res.json()
      setCustomer(data)
      loadInvoices()
    } catch (err: any) {
      setError(err.message || 'Failed to load customer')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!initialData) {
      fetchCustomer()
    }
  }, [customerId])

  const handleDelete = async () => {
    if (!confirm('Hapus customer ini? Semua kendaraan, riwayat pembelian, klaim, dan log WhatsApp terkait akan ikut terhapus.')) {
      return
    }

    try {
      const res = await fetch(`/api/customer-profiles/${customerId}`, {
        method: 'DELETE',
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || 'Gagal menghapus data customer')
      }

      router.push('/customers')
      router.refresh()
    } catch (err: any) {
      alert(err.message)
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <div className="text-center py-12">
          <p className="text-gray-500">Memuat data customer...</p>
        </div>
      </div>
    )
  }

  if (error || !customer) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <div className="text-center py-12">
          <p className="text-red-600">{error || 'Customer tidak ditemukan'}</p>
          <Link href="/customers" className="text-red-600 hover:underline mt-4 inline-block">
            Kembali ke Database Customer
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <Link 
          href="/customers" 
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
        >
          <ChevronLeft size={16} />
          Kembali ke Database Customer
        </Link>
        
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{customer.nama}</h1>
            <div className="flex items-center gap-3 mt-2">
              <p className="text-gray-600 flex items-center gap-1">
                <Phone size={14} />
                {customer.nomor_telp}
              </p>
              {customer.is_agen && (
                <Badge variant="outline" className="gap-1">
                  <Briefcase size={12} />
                  Agen
                </Badge>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href={`/customers/new?telp=${encodeURIComponent(customer.nomor_telp || '')}&repeat=1`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus size={15} aria-hidden="true" />
              Tambah Transaksi
            </Link>
            <Button
              type="button"
              onClick={() => openInvoice(null)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
              size="sm"
            >
              <MessageCircle size={15} />
              Kirim Invoice WhatsApp
            </Button>
            {isSuperAdmin && (
              <Button variant="destructive" onClick={handleDelete} size="sm">
                Hapus Customer
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Customer Info */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2">
            <User size={18} />
            Informasi Customer
          </CardTitle>
          {!isEditingProfile && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openEditProfile}
              className="gap-1.5 text-xs"
            >
              <Pencil size={14} />
              Edit Customer
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {isEditingProfile ? (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {profileError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">
                  {profileError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="edit-nama" className="block text-sm font-medium text-gray-700 mb-1">
                    Nama Customer <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="edit-nama"
                    type="text"
                    value={profileForm.nama}
                    onChange={(e) => setProfileForm((prev) => ({ ...prev, nama: e.target.value }))}
                    disabled={isSavingProfile}
                    required
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="edit-telp" className="block text-sm font-medium text-gray-700 mb-1">
                    Nomor Telepon <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="edit-telp"
                    type="tel"
                    value={profileForm.nomor_telp}
                    onChange={(e) => setProfileForm((prev) => ({ ...prev, nomor_telp: e.target.value }))}
                    disabled={isSavingProfile}
                    required
                    aria-invalid={phoneConflict ? true : undefined}
                    aria-describedby="edit-telp-status"
                    className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${phoneConflict ? 'border-red-400' : 'border-gray-300'}`}
                  />
                  <p id="edit-telp-status" className="mt-1 text-xs text-gray-500" aria-live="polite">
                    {checkingPhone ? 'Mengecek nomor...' : ''}
                  </p>
                </div>
              </div>

              {phoneConflict && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <p className="font-medium">
                    Nomor ini sudah dipakai customer lain: {phoneConflict.nama}
                  </p>
                  <p className="mt-0.5">
                    Satu nomor hanya untuk satu customer. Pakai nomor lain, atau{' '}
                    <Link href={customerHref(phoneConflict)} className="font-semibold underline hover:text-red-900">
                      buka data {phoneConflict.nama}
                    </Link>
                    {' '}kalau ternyata orangnya sama.
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="edit-catatan" className="block text-sm font-medium text-gray-700 mb-1">
                  Catatan Customer
                </label>
                <textarea
                  id="edit-catatan"
                  rows={2}
                  value={profileForm.catatan_umum}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, catatan_umum: e.target.value }))}
                  disabled={isSavingProfile}
                  placeholder="Catatan umum customer..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={profileForm.is_agen}
                    onChange={(e) => setProfileForm((prev) => ({ ...prev, is_agen: e.target.checked }))}
                    disabled={isSavingProfile}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  Customer ini agen/dealer
                </label>

                {profileForm.is_agen && (
                  <div>
                    <label htmlFor="edit-detail-agen" className="block text-sm font-medium text-gray-700 mb-1">
                      Detail Agen
                    </label>
                    <input
                      id="edit-detail-agen"
                      type="text"
                      value={profileForm.detail_agen}
                      onChange={(e) => setProfileForm((prev) => ({ ...prev, detail_agen: e.target.value }))}
                      disabled={isSavingProfile}
                      placeholder="Contoh: Bengkel Wijaya Motor"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button type="submit" size="sm" disabled={isSavingProfile || Boolean(phoneConflict) || checkingPhone}>
                  {isSavingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSavingProfile}
                  onClick={() => {
                    setIsEditingProfile(false)
                    setPhoneConflict(null)
                  }}
                >
                  Batal
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-600">Nama</p>
                  <p className="font-medium">{customer.nama}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Nomor Telepon</p>
                  <p className="font-medium">{customer.nomor_telp}</p>
                </div>
              </div>

              {customer.is_agen && customer.detail_agen && (
                <div className="pt-3 border-t">
                  <p className="text-sm text-gray-600">Detail Agen</p>
                  <p className="text-sm mt-1">{customer.detail_agen}</p>
                </div>
              )}

              {customer.catatan_umum && (
                <div className="pt-3 border-t">
                  <p className="text-sm text-gray-600">Catatan Umum</p>
                  <p className="text-sm mt-1 whitespace-pre-wrap">{customer.catatan_umum}</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Ringkasan Kendaraan & Aki */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Briefcase size={18} />
            Ringkasan Kendaraan & Aki
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(!customer.vehicles || customer.vehicles.length === 0) ? (
            <p className="text-sm text-gray-500">Belum ada data kendaraan terdaftar.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customer.vehicles.map((vehicle) => {
                const latestPurchase = vehicle.purchases && vehicle.purchases.length > 0
                  ? [...vehicle.purchases].sort((a, b) => new Date(b.tanggal_pembelian).getTime() - new Date(a.tanggal_pembelian).getTime())[0]
                  : null;
                const warrantyStatus = latestPurchase
                  ? getWarrantyStatus(latestPurchase.tanggal_pembelian, latestPurchase.durasi_garansi_bulan)
                  : null
                  
                return (
                  <div key={vehicle.id} className="border border-gray-150 rounded-xl p-4 bg-gray-50">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="font-semibold text-gray-900">{vehicle.jenis_mobil}</p>
                        {vehicle.plat_nomor && (
                          <p className="text-xs font-mono font-medium text-gray-500 bg-gray-200/60 rounded px-1.5 py-0.5 inline-block mt-1">
                            {vehicle.plat_nomor}
                          </p>
                        )}
                      </div>
                      {latestPurchase && (
                        <Badge 
                          variant={warrantyStatus === 'valid' ? 'default' : 'destructive'} 
                          className={
                            warrantyStatus === 'valid'
                              ? 'bg-green-100 text-green-700 text-xs hover:bg-green-100'
                              : 'bg-red-100 text-red-700 text-xs hover:bg-red-100'
                          }
                        >
                          {warrantyStatus === 'valid' ? 'VALID' : 'EXPIRED'}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 mt-2 space-y-1">
                      {latestPurchase ? (
                        <>
                          <p><span className="font-medium text-gray-800">Aki Terpasang:</span> {latestPurchase.merek_aki} {latestPurchase.tipe_aki}</p>
                          <p><span className="font-medium text-gray-800">Tanggal Beli:</span> {new Date(latestPurchase.tanggal_pembelian).toLocaleDateString('id-ID')} {latestPurchase.lokasi_cabang ? `(${latestPurchase.lokasi_cabang})` : ''}</p>
                          <p><span className="font-medium text-gray-800">Tukar Tambah:</span> {latestPurchase.tukar_tambah ? 'Ya' : 'Tidak'}</p>
                        </>
                      ) : (
                        <p className="text-gray-400 italic">Belum ada pembelian aki untuk kendaraan ini</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Vehicles & Purchases */}
      <VehicleList
        customerId={customer.id}
        vehicles={customer.vehicles || []}
        onRefresh={fetchCustomer}
        isSuperAdmin={isSuperAdmin}
        invoiceInfo={invoiceInfo}
        onOpenInvoice={(purchaseId) => openInvoice(purchaseId)}
        onPurchaseCreated={(purchaseId) => openInvoice(purchaseId, true)}
      />

      {/* Statistics Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-gray-600">Total Kendaraan</p>
            <p className="text-2xl font-bold mt-1">{customer.vehicles?.length || 0}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-gray-600">Total Pembelian Aki</p>
            <p className="text-2xl font-bold mt-1">
              {customer.vehicles?.reduce((sum, v) => sum + (v.purchases?.length || 0), 0) || 0}
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-gray-600">Garansi Valid</p>
            <p className="text-2xl font-bold mt-1 text-green-600">
              {customer.vehicles?.reduce((sum, v) => 
                sum + (v.purchases?.filter((p: any) =>
                  getWarrantyStatus(p.tanggal_pembelian, p.durasi_garansi_bulan) === 'valid'
                ).length || 0), 0
              ) || 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {showInvoiceModal && customer && (
        <InvoiceModal
          customer={{
            id: customer.id,
            nama: customer.nama,
            nomor_telp: customer.nomor_telp,
            kode_customer: (customer as any).kode_customer,
          }}
          purchaseId={invoicePurchaseId}
          justSaved={invoiceJustSaved}
          currentUserId={currentUserId}
          onClose={() => {
            setShowInvoiceModal(false)
            loadInvoices()
          }}
        />
      )}
    </div>
  )
}
